// Ideas, light (docs/after-figma.md, docs/ideas-light.md): every idea of every ticket is shown by ONE
// git worktree and ONE dev server, however many ideas there are. Showing an idea = put main in the
// worktree, then lay the idea's own change on top (git diff from where the idea started, applied
// with --3way). Only the few files an idea touches change on disk, so the dev server rebuilds in
// seconds and nothing is built or copied per idea. The idea is always shown on today's main, and
// its branch is never rewritten. When it no longer fits on main, Loom says so in plain words and
// shows the idea as it was made.
//
// Project neutral: it needs git, a branch prefix for ideas, and a dev server command that takes a
// port. Defaults fit the claim prototype (Angular, ng serve); a project can set them in
// loom.project.json { "ideas": { "prefix": "idea/", "serve": ["npx", "ng", "serve", "--port", "{port}"] } }.
const { execFile, spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');

const PORT = 4310;
const git = (cwd, args, input) => new Promise((resolve) => {
  const p = execFile('git', args, { cwd, timeout: 60000, maxBuffer: 16 * 1024 * 1024 }, (err, out, errOut) =>
    resolve({ ok: !err, out: String(out ?? ''), err: String(errOut ?? err?.message ?? '') }));
  if (input !== undefined) { p.stdin.write(input); p.stdin.end(); }
});

function projectConfig(repo) {
  try {
    const c = JSON.parse(fs.readFileSync(path.join(repo, 'loom.project.json'), 'utf8'));
    return c.ideas ?? {};
  } catch { return {}; }
}

class IdeaRunner {
  constructor(dataDir, send) {
    this.dataDir = dataDir;
    this.send = send; // (event) => void, to the window
    this.repo = '';
    this.server = null;
    this.state = { status: 'off', showing: null, note: '', url: `http://localhost:${PORT}/`, log: '' };
    this.builds = 0;
    this.lastDiff = '';
    this.lastMain = '';
    this.busy = Promise.resolve();
  }
  get dir() { return path.join(this.dataDir, 'ideas', path.basename(this.repo || 'repo')); }
  get prefix() { return projectConfig(this.repo).prefix ?? 'idea/'; }
  set(patch) { this.state = { ...this.state, ...patch }; this.send({ ...this.state }); }

  /** Every idea branch with its title (from the project's own register when it has one), size and freshness. */
  async list(repo) {
    this.repo = repo;
    if (!repo) return { ideas: [], error: 'No project folder picked yet' };
    const r = await git(repo, ['for-each-ref', `refs/heads/${this.prefix}`, '--format=%(refname:short)\t%(subject)\t%(committerdate:iso-strict)']);
    if (!r.ok) return { ideas: [], error: r.err.trim() };
    let titles = {};
    try {
      const reg = JSON.parse(fs.readFileSync(path.join(repo, 'public', 'workspace', 'versions.json'), 'utf8'));
      for (const p of reg.proposals ?? []) titles[p.branch] = { id: p.id, ticket: p.ticket, title: p.title, status: p.status };
    } catch { /* no register: titles come from the last commit */ }
    const ideas = [];
    for (const line of r.out.trim().split('\n').filter(Boolean)) {
      const [branch, subject, date] = line.split('\t');
      const base = (await git(repo, ['merge-base', 'main', branch])).out.trim();
      const files = (await git(repo, ['diff', '--name-only', `${base}..${branch}`])).out.trim().split('\n').filter(Boolean);
      const behind = Number((await git(repo, ['rev-list', '--count', `${branch}..main`])).out.trim()) || 0;
      const t = titles[branch];
      const ticket = t?.ticket ?? (/^[a-z]+\/([a-z]+-\d+)/i.exec(branch)?.[1] ?? '').toUpperCase();
      ideas.push({ branch, id: t?.id ?? branch, ticket, title: t?.title ?? subject, status: t?.status ?? 'open', date, files, behind });
    }
    return { ideas };
  }

  /** Show main (branch = null) or one idea on top of today's main. Queued: one switch at a time. */
  show(repo, branch) {
    this.busy = this.busy.then(() => this.doShow(repo, branch)).catch((e) => this.set({ status: 'failed', note: String(e?.message ?? e) }));
    return this.busy.then(() => ({ ...this.state }));
  }

  async doShow(repo, branch) {
    this.repo = repo;
    if (!repo) throw new Error('No project folder picked yet');
    if (branch && !branch.startsWith(this.prefix)) throw new Error('That is not an idea branch');
    this.set({ status: 'switching', showing: branch, note: '' });
    // Counted before any file changes, so a rebuild the switch causes can never be missed.
    const before = this.builds;
    await this.ensureWorktree();
    const main = (await git(repo, ['rev-parse', 'main'])).out.trim();
    // Back to main exactly: drop the last idea's change, keep the dev server's caches.
    await git(this.dir, ['checkout', '--detach', '--force', main]);
    await git(this.dir, ['clean', '-fdq', '-e', 'node_modules', '-e', '.angular']);
    let note = '';
    if (branch) {
      const base = (await git(repo, ['merge-base', 'main', branch])).out.trim();
      const diff = await git(repo, ['diff', '--binary', `${base}..${branch}`]);
      if (diff.out.trim()) {
        const applied = await git(this.dir, ['apply', '--3way', '--whitespace=nowarn'], diff.out);
        if (!applied.ok || /conflict/i.test(applied.err)) {
          // It does not fit on today's main: show it as it was made, and say what is in the way.
          const clash = [...new Set([...applied.err.matchAll(/(?:conflicts? in|patch failed:|error: ) ?([\w./-]+\.\w+)/g)].map((m) => m[1]))].slice(0, 4);
          await git(this.dir, ['checkout', '--detach', '--force', branch]);
          await git(this.dir, ['clean', '-fdq', '-e', 'node_modules', '-e', '.angular']);
          note = `This idea no longer fits on today's main${clash.length ? ` (both changed ${clash.join(', ')})` : ''}. You see it as it was made, without the newer work.`;
        }
      }
    }
    // What differs from main on disk now, and what differed before the switch: if both are empty and
    // main did not move, the dev server has nothing to rebuild and there is nothing to wait for.
    const now = (await git(this.dir, ['diff', '--name-only', main])).out.trim();
    const changed = Boolean(now || this.lastDiff || this.lastMain !== main);
    this.lastDiff = now;
    this.lastMain = main;
    const fresh = !this.server;
    await this.ensureServer();
    if (this.server && !fresh && changed && this.state.status !== 'failed') await this.waitBuild(before, 90000);
    this.set({ status: this.server ? 'ready' : 'failed', note: note || this.state.note });
  }

  async ensureWorktree() {
    if (fs.existsSync(path.join(this.dir, '.git'))) return;
    fs.mkdirSync(path.dirname(this.dir), { recursive: true });
    const r = await git(this.repo, ['worktree', 'add', '--detach', this.dir, 'main']);
    if (!r.ok) throw new Error(`Could not make the idea folder: ${r.err.trim().split('\n').pop()}`);
    // Packages are shared with the project (same lockfile), never installed per idea.
    const nm = path.join(this.dir, 'node_modules');
    if (!fs.existsSync(nm)) fs.symlinkSync(path.join(this.repo, 'node_modules'), nm);
  }

  ensureServer() {
    if (this.server) return Promise.resolve();
    const cmd = (projectConfig(this.repo).serve ?? ['npx', 'ng', 'serve', '--port', '{port}', '--host', '127.0.0.1'])
      .map((x) => String(x).replace('{port}', String(PORT)));
    this.set({ status: 'starting', log: '' });
    const child = spawn(cmd[0], cmd.slice(1), { cwd: this.dir, env: { ...process.env, NG_CLI_ANALYTICS: 'false', FORCE_COLOR: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
    this.server = child;
    const onOut = (b) => {
      const s = String(b);
      this.state.log = (this.state.log + s).slice(-4000);
      // The dev server prints one of these once per finished build (Angular: "Application bundle
      // generation complete" or "... failed"; Vite: "page reload"). Each counts as one build.
      const done = (s.match(/bundle generation (complete|failed)|page reload|hmr update/gi) ?? []).length;
      if (done) this.builds += done;
      if (/bundle generation failed|\[ERROR\]/i.test(s)) this.state.note = 'This idea does not build. Ask Claude in its room to fix it.';
      else if (/bundle generation complete/i.test(s) && /does not build/.test(this.state.note)) this.state.note = '';
    };
    child.stdout.on('data', onOut);
    child.stderr.on('data', onOut);
    child.on('exit', () => { if (this.server === child) { this.server = null; this.set({ status: 'off' }); } });
    return this.waitUp(180000);
  }

  waitUp(ms) {
    const end = Date.now() + ms;
    return new Promise((resolve) => {
      const tick = () => {
        const req = http.get(`http://127.0.0.1:${PORT}/`, (res) => { res.resume(); resolve(); });
        req.on('error', () => (Date.now() > end || !this.server ? (this.set({ status: 'failed', note: 'The idea server did not start. ' + this.state.log.split('\n').filter(Boolean).slice(-2).join(' ') }), resolve()) : setTimeout(tick, 700)));
        req.setTimeout(1500, () => req.destroy());
      };
      tick();
    });
  }

  waitBuild(before, ms) {
    const end = Date.now() + ms;
    return new Promise((resolve) => {
      const tick = () => (this.builds > before || Date.now() > end || !this.server ? resolve() : setTimeout(tick, 250));
      tick();
    });
  }

  stop() { if (this.server) { this.server.kill(); this.server = null; } this.set({ status: 'off' }); }
}

module.exports = { IdeaRunner, IDEA_PORT: PORT };
