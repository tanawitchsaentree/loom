// Real terminals for Loom: one pseudo terminal (PTY) per tab, each running the person's own login shell.
// Output is sent to the window in small batches and the window acknowledges what it has drawn, so a
// program that prints a lot (a build, `yes`) cannot flood the window: the PTY is paused until it catches up.
// Nothing here runs unless the window asks for it, and every shell is killed when its window goes away.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const HIGH_WATER = 400_000; // characters sent but not yet drawn: pause the PTY above this
const LOW_WATER = 100_000; // ...and resume below this
const MIN_GAP_MS = 8; // sends closer together than this are joined into one
const MAX_BATCH = 64 * 1024;
const MAX_SESSIONS = 16;

let ptyLib = null;
function loadPty() {
  if (ptyLib) return ptyLib;
  ptyLib = require('node-pty');
  // npm does not keep the executable bit on the helper node-pty ships; without it every spawn fails
  // with "posix_spawnp failed". Set it once, here, so a fresh `npm install` just works.
  try {
    const dir = path.join(path.dirname(require.resolve('node-pty/package.json')), 'prebuilds');
    for (const d of fs.readdirSync(dir)) {
      const helper = path.join(dir, d, 'spawn-helper');
      if (fs.existsSync(helper)) fs.chmodSync(helper, 0o755);
    }
  } catch { /* the build/Release helper (built from source) is already executable */ }
  return ptyLib;
}

/** What a shell should see: our own environment minus the things that only belong to Loom itself. */
function shellEnv() {
  const env = { ...process.env };
  for (const k of ['ELECTRON_RUN_AS_NODE', 'ELECTRON_NO_ATTACH_CONSOLE', 'LOOM_DEV_URL', 'NODE_OPTIONS', 'CHROME_DESKTOP', 'ORIGINAL_XDG_CURRENT_DESKTOP']) delete env[k];
  env.TERM = 'xterm-256color';
  env.COLORTERM = 'truecolor';
  env.TERM_PROGRAM = 'Loom';
  env.LANG = env.LANG && /UTF-?8/i.test(env.LANG) ? env.LANG : 'en_US.UTF-8';
  // Opened from Finder, an app gets almost no PATH. The login shell below rebuilds it from the person's own
  // profile; this is only the floor for a shell that ignores it.
  const floor = ['/opt/homebrew/bin', '/opt/homebrew/sbin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'];
  env.PATH = [...new Set([...(env.PATH ?? '').split(':').filter(Boolean), ...floor])].join(':');
  return env;
}

function userShell() {
  const wanted = process.env.SHELL;
  if (wanted && fs.existsSync(wanted)) return wanted;
  try { const s = os.userInfo().shell; if (s && fs.existsSync(s)) return s; } catch { /* fall through */ }
  return '/bin/zsh';
}

const isDir = (p) => { try { return !!p && fs.statSync(p).isDirectory(); } catch { return false; } };
const int = (n, lo, hi, dflt) => (Number.isFinite(+n) ? Math.min(hi, Math.max(lo, Math.round(+n))) : dflt);

class Terminals {
  /** @param {() => string} defaultCwd the prototype folder chosen on this machine, or '' */
  constructor(defaultCwd) {
    this.defaultCwd = defaultCwd;
    this.sessions = new Map(); // id -> session
    this.nextId = 1;
    this.poll = null;
  }

  create(sender, opts = {}) {
    if (this.sessions.size >= MAX_SESSIONS) throw new Error('Too many terminals are open. Close one first.');
    const pty = loadPty();
    const cols = int(opts.cols, 2, 500, 80);
    const rows = int(opts.rows, 1, 200, 24);
    const cwd = [opts.cwd, this.defaultCwd(), os.homedir()].find(isDir) ?? os.homedir();
    const shell = userShell();
    const id = `t${this.nextId++}`;
    // -l: a login shell, so the PATH, nvm and aliases are the ones the person has in Terminal.app.
    const proc = pty.spawn(shell, ['-l'], { name: 'xterm-256color', cols, rows, cwd, env: shellEnv(), encoding: 'utf8' });
    const s = { id, proc, sender, cwd, shell, buf: '', lastSend: 0, timer: null, unacked: 0, paused: false, exited: false, proc_name: '' };
    this.sessions.set(id, s);
    proc.onData((d) => this.#queue(s, d));
    proc.onExit(({ exitCode, signal }) => {
      s.exited = true;
      this.#flush(s);
      this.sessions.delete(id);
      if (!sender.isDestroyed()) sender.send('loom:term-exit', id, exitCode, signal ?? 0);
      if (!this.sessions.size) this.#stopPoll();
    });
    // Closing or reloading the window must not leave shells running behind it.
    const bye = () => this.killOwned(sender);
    if (!sender.__loomTermHooks) {
      sender.__loomTermHooks = true;
      sender.once('destroyed', bye);
      sender.on('did-start-navigation', (_e, _url, inPlace, isMain) => { if (isMain && !inPlace) bye(); });
    }
    this.#startPoll();
    return { id, shell, cwd, pid: proc.pid };
  }

  write(id, data) { const s = this.sessions.get(id); if (s && !s.exited && typeof data === 'string') s.proc.write(data); }
  resize(id, cols, rows) { const s = this.sessions.get(id); if (s && !s.exited) try { s.proc.resize(int(cols, 2, 500, 80), int(rows, 1, 200, 24)); } catch { /* the shell just ended */ } }

  /** The window tells us how many characters it has drawn; this is the brake for noisy programs. */
  ack(id, n) {
    const s = this.sessions.get(id);
    if (!s) return;
    s.unacked = Math.max(0, s.unacked - int(n, 0, 1e9, 0));
    if (s.paused && s.unacked < LOW_WATER) { s.paused = false; s.proc.resume(); }
  }

  kill(id) {
    const s = this.sessions.get(id);
    if (!s || s.exited) return;
    try { s.proc.kill(); } catch { /* already gone */ } // SIGHUP, as closing a Terminal window does
    // A program that ignores SIGHUP gets one second, then the whole process group is killed.
    setTimeout(() => { if (!s.exited) this.#hardKill(s); }, 1000).unref();
  }

  killOwned(sender) { for (const s of this.sessions.values()) if (s.sender === sender) this.kill(s.id); }

  /** On quit nothing may be left running: no waiting, straight to SIGKILL. */
  killAll() { for (const s of this.sessions.values()) this.#hardKill(s); this.#stopPoll(); }

  list() { return [...this.sessions.values()].map((s) => ({ id: s.id, pid: s.proc.pid, cwd: s.cwd, shell: s.shell })); }

  #hardKill(s) {
    for (const target of [-s.proc.pid, s.proc.pid]) { try { process.kill(target, 'SIGKILL'); } catch { /* not there */ } }
  }

  // Leading edge: output after a quiet moment goes out at once (typing feels instant); a burst is joined
  // into one message per MIN_GAP_MS so the window is not asked to handle thousands of tiny ones.
  #queue(s, d) {
    s.buf += d;
    if (s.buf.length >= MAX_BATCH) return this.#flush(s);
    if (s.timer) return;
    const wait = Math.max(0, s.lastSend + MIN_GAP_MS - Date.now());
    s.timer = setTimeout(() => this.#flush(s), wait);
  }

  #flush(s) {
    if (s.timer) { clearTimeout(s.timer); s.timer = null; }
    if (!s.buf || s.sender.isDestroyed()) { s.buf = ''; return; }
    const out = s.buf;
    s.buf = '';
    s.lastSend = Date.now();
    s.sender.send('loom:term-data', s.id, out);
    s.unacked += out.length;
    if (!s.paused && !s.exited && s.unacked > HIGH_WATER) { s.paused = true; s.proc.pause(); }
  }

  // What is running in the tab ("zsh", "vim", "claude"), for its label. One cheap check every 1.5 s, only while a tab exists.
  #startPoll() {
    if (this.poll) return;
    this.poll = setInterval(() => {
      for (const s of this.sessions.values()) {
        if (s.exited || s.sender.isDestroyed()) continue;
        let name = '';
        try { name = path.basename(s.proc.process || ''); } catch { /* the shell just ended */ }
        if (name && name !== s.proc_name) { s.proc_name = name; s.sender.send('loom:term-proc', s.id, name); }
      }
    }, 1500);
    this.poll.unref();
  }
  #stopPoll() { if (this.poll) { clearInterval(this.poll); this.poll = null; } }
}

module.exports = { Terminals };
