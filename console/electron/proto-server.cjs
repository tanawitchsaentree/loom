// The prototype's own dev server on this machine, for the Workspace page (docs/workspace-contract.md,
// "Workspace in Loom"). The workspace runs only there: its data is never deployed. Loom first looks
// for a dev server that is already up (the designer's own npm start), and only starts one when there
// is none. The port is read from what the server prints, never assumed. A server Loom started is
// stopped when Loom quits; one the designer started is left alone.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');

const LOOK_PORTS = [4200, 4201, 4202, 4203, 4204, 4205];
const DAY = 24 * 60 * 60 * 1000;

function startCommand(repo) {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(repo, 'loom.project.json'), 'utf8'));
    if (Array.isArray(c.start) && c.start.length) return c.start.map(String);
  } catch { /* no project file: npm start */ }
  return ['npm', 'start'];
}

/** A page from the prototype answers with its workspace files (served from public/), others do not. */
async function isPrototype(base) {
  try {
    const r = await fetch(`${base}/workspace/versions.json`, { signal: AbortSignal.timeout(1500) });
    if (!r.ok) return false;
    const t = await r.text();
    return t.trim().startsWith('{') || t.trim().startsWith('[');
  } catch { return false; }
}
const freePort = (p) => new Promise((resolve) => {
  const s = net.createServer();
  s.once('error', () => resolve(false));
  s.once('listening', () => s.close(() => resolve(true)));
  s.listen(p, '127.0.0.1');
});

class ProtoServer {
  constructor(send) {
    this.send = send; // (state) => void, to the window
    this.child = null;
    this.repo = '';
    this.state = { status: 'off', url: '', ours: false, note: '', log: '', startedAt: 0 };
  }
  set(patch) { this.state = { ...this.state, ...patch }; this.send({ ...this.state }); }

  /** The base URL of a running prototype dev server for this repo, or ''. */
  async find() {
    if (this.state.status === 'up' && this.state.url && (await isPrototype(this.state.url))) return this.state.url;
    for (const p of LOOK_PORTS) {
      for (const host of ['localhost', '127.0.0.1']) {
        const base = `http://${host}:${p}`;
        if (await isPrototype(base)) return base;
      }
    }
    return '';
  }

  /** Find a running one without starting anything (Preview's "My machine"). */
  async look() {
    const found = await this.find();
    if (found && this.state.url !== found) this.set({ status: 'up', url: found, ours: !!this.child && this.state.ours });
    if (!found && this.state.status === 'up') this.set({ status: 'off', url: '', ours: false });
    return { ...this.state };
  }

  /** Find it, or start it. Resolves with the state once it is up or has failed. */
  async ensure(repo) {
    if (!repo) { this.set({ status: 'failed', note: 'No prototype folder is picked yet. Pick it in the project menu.' }); return this.state; }
    if (this.state.status === 'starting' && this.waiting) return this.waiting;
    this.repo = repo;
    this.set({ status: 'checking', note: '' });
    const found = await this.find();
    if (found) { this.set({ status: 'up', url: found, ours: !!this.child && this.state.ours }); return this.state; }
    this.waiting = this.start(repo).finally(() => { this.waiting = null; });
    return this.waiting;
  }

  async start(repo, port = 0) {
    if (!fs.existsSync(path.join(repo, 'node_modules'))) {
      this.set({ status: 'failed', note: 'The prototype has no packages installed yet. Run npm install in its folder first (Show the terminal does it for you).' });
      return this.state;
    }
    const base = startCommand(repo);
    // npm scripts take extra flags after "--"; a project's own command can carry {port}.
    const cmd = port
      ? (base.some((x) => x.includes('{port}')) ? base.map((x) => x.replace('{port}', String(port))) : [...base, ...(base[0] === 'npm' ? ['--'] : []), '--port', String(port)])
      : base.filter((x) => !x.includes('{port}'));
    this.set({ status: 'starting', url: '', ours: true, log: '', note: '', startedAt: Date.now() });
    const child = spawn(cmd[0], cmd.slice(1), {
      cwd: repo,
      env: { ...process.env, NG_CLI_ANALYTICS: 'false', FORCE_COLOR: '0', NO_COLOR: '1', BROWSER: 'none' },
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true, // its own process group, so stop() ends ng serve and everything under it
    });
    this.child = child;
    let busy = false;
    const onOut = (b) => {
      const s = String(b).replace(/\x1b\[[0-9;]*m/g, '');
      this.state.log = (this.state.log + s).slice(-6000);
      if (/already in use|EADDRINUSE/i.test(s)) busy = true;
      // Angular: "Local:   http://localhost:4200/"; Vite: "Local:   http://localhost:5173/".
      const m = /(?:Local:|listening on|running at)\s*(https?:\/\/[^\s/]+)/i.exec(s) ?? /(https?:\/\/(?:localhost|127\.0\.0\.1):\d{2,5})\/?\s*$/m.exec(s);
      if (m && !this.state.url) this.state.url = m[1].replace('0.0.0.0', 'localhost');
    };
    child.stdout.on('data', onOut);
    child.stderr.on('data', onOut);
    const exited = new Promise((resolve) => child.on('exit', (code) => resolve(code)));
    child.on('exit', () => { if (this.child === child) { this.child = null; if (this.state.status === 'up') this.set({ status: 'off', url: '', ours: false }); } });

    const end = Date.now() + 180000;
    for (;;) {
      const gone = await Promise.race([exited.then(() => true), new Promise((r) => setTimeout(() => r(false), 700))]);
      if (gone) {
        if (busy && !port) {
          // The usual port is taken by something else: start on a free one.
          for (let p = 4201; p < 4220; p++) if (await freePort(p)) return this.start(repo, p);
        }
        const last = this.state.log.split('\n').map((l) => l.trim()).filter(Boolean).slice(-2).join(' ');
        this.set({ status: 'failed', url: '', ours: false, note: busy ? 'Every port Loom tried is in use.' : `The prototype stopped while starting. ${last}`.trim() });
        return this.state;
      }
      if (this.state.url && (await isPrototype(this.state.url))) { this.set({ status: 'up' }); return this.state; }
      if (Date.now() > end) {
        this.stop();
        this.set({ status: 'failed', note: 'The prototype took more than 3 minutes to start.' });
        return this.state;
      }
      this.send({ ...this.state }); // the window counts the seconds
    }
  }

  /** Stop only a server Loom started. */
  stop() {
    const c = this.child;
    this.child = null;
    if (c && c.pid) { try { process.kill(-c.pid, 'SIGTERM'); } catch { try { c.kill('SIGTERM'); } catch { /* gone */ } } }
    if (this.state.ours) this.set({ status: 'off', url: '', ours: false });
  }

  /**
   * How fresh the workspace data is: missing, older than a day, or older than the files it is made
   * from (ticket files, versions). Only times and file names; never what jira.json says.
   */
  static data(repo) {
    const ws = path.join(repo || '/nonexistent', 'public', 'workspace');
    const mtime = (f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
    const at = mtime(path.join(ws, 'data.json'));
    let newest = mtime(path.join(ws, 'versions.json'));
    let newestFile = newest ? 'versions.json' : '';
    try {
      const dir = path.join(repo, 'public', 'tickets');
      for (const f of fs.readdirSync(dir)) {
        if (!f.endsWith('.json')) continue;
        const m = mtime(path.join(dir, f));
        if (m > newest) { newest = m; newestFile = `tickets/${f}`; }
      }
    } catch { /* no tickets folder */ }
    const jiraToken = fs.existsSync(path.join(os.homedir(), '.jira_pat'));
    const why = !at ? 'missing' : newest > at + 1000 ? 'changed' : Date.now() - at > DAY ? 'old' : '';
    return { at: at ? new Date(at).toISOString() : null, stale: !!why, why, changedFile: why === 'changed' ? newestFile : '', jiraToken };
  }
}

module.exports = { ProtoServer };
