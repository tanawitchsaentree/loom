// Loom desktop shell. The window shows the Angular console; this Node process is where the
// Claude Agent SDK, git and checks will run later (see docs/runtime-plan.md), reached over IPC.
const { app, BrowserWindow, shell, ipcMain, dialog, session, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { AgentManager, SHOTS } = require('./agent.cjs');
const { Terminals } = require('./terminal.cjs');
const { CostBook } = require('./cost.cjs');
const { GitSync } = require('./git.cjs');
const { Worker } = require('node:worker_threads');
const os = require('node:os');
let mainWindow = null;

// Opened from the Dock or Finder (Loom.app), a Mac app gets PATH=/usr/bin:/bin:/usr/sbin:/sbin, so node, npm,
// claude and Homebrew git are not found. Take the PATH the person's own login shell builds, plus a floor.
(function fullPath() {
  if (process.platform !== 'darwin') return;
  let fromShell = '';
  try {
    const sh = process.env.SHELL || os.userInfo().shell || '/bin/zsh';
    fromShell = require('node:child_process').execFileSync(sh, ['-ilc', 'printf "%s" "$PATH"'], { encoding: 'utf8', timeout: 4000, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { /* the floor below still applies */ }
  const home = os.homedir();
  const floor = [`${home}/.local/bin`, '/opt/homebrew/bin', '/opt/homebrew/sbin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'];
  process.env.PATH = [...new Set([...(process.env.PATH ?? '').split(':'), ...fromShell.split(':'), ...floor].filter(Boolean))].join(':');
})();

const DEV_URL = process.env.LOOM_DEV_URL; // set by `npm run app:dev`, points at ng serve
const INDEX = path.join(__dirname, '..', 'dist', 'console', 'browser', 'index.html');

// The only places the Preview may open, and the only places Loom may read ticket data from.
// localhost:4310 is Loom's own idea server on this machine (electron/ideas.cjs): one dev server for every idea.
// The project's own settings (electron/project-config.cjs): shared link, real app hosts, Figma files.
const projectConfig = () => require('./project-config.cjs').load(repoPath());
const PROTOTYPE_ORIGINS_FIXED = ['http://localhost:4310/']; // Loom's idea server
const prototypeOrigins = () => {
  const c = projectConfig();
  return [...(c.sharedLink ? [`${c.sharedLink.replace(/\/$/, '')}/`] : []), ...c.devPorts.map((p) => `http://localhost:${p}/`), ...PROTOTYPE_ORIGINS_FIXED];
};
// Plus the prototype's dev server on whatever port it really runs (electron/proto-server.cjs).
const protoOrigin = () => (protoServer?.state.status === 'up' && protoServer.state.url ? `${protoServer.state.url}/` : '');
const allowed = (url) => [...prototypeOrigins(), protoOrigin()].filter(Boolean).some((o) => String(url).startsWith(o));
// The real app (the project's live product, from realApp) opens only in its own webview, with its own cookies,
// and may only go to its own hosts and the company login. Nothing from it is saved by Loom.
const realUrl = () => projectConfig().realApp?.url ?? '';
const realAllowed = (url) => {
  try {
    const u = new URL(String(url));
    const real = projectConfig().realApp;
    if (u.protocol !== 'https:' || !real) return false;
    return (real.hosts ?? []).some((h) => u.hostname === h.replace(/^\./, '') || u.hostname.endsWith(h.startsWith('.') ? h : `.${h}`))
      || (real.loginHosts ?? []).includes(u.hostname);
  } catch { return false; }
};
const openOutside = (url) => {
  const u = String(url);
  if (u.startsWith('https://') || prototypeOrigins().some((o) => o.startsWith('http://localhost') && u.startsWith(o)) || (protoOrigin() && u.startsWith(protoOrigin()))) shell.openExternal(u);
};

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 390,
    title: 'Loom',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    backgroundColor: '#ffffff',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true, // the Preview panel; every webview is locked down in will-attach-webview
    },
  });
  mainWindow = win;
  win.once('ready-to-show', () => win.show());
  win.webContents.on('did-finish-load', () => console.log('[loom] window loaded', win.webContents.getURL()));
  win.webContents.on('did-fail-load', (_e, code, desc, url) => console.log('[loom] window failed', code, desc, url));
  // If the page process dies (killed, crashed), load it again instead of leaving a white window.
  win.webContents.on('render-process-gone', (_e, d) => {
    console.log('[loom] renderer gone', d.reason);
    if (!win.isDestroyed()) setTimeout(() => (DEV_URL ? win.loadURL(DEV_URL) : win.loadFile(INDEX)), 500);
  });

  // Links that leave the app (Figma, GitHub) open in the normal browser, never inside Loom.
  win.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    // Inside means this app's own page; any other file:// address (a folder, another file) is not.
    const inside = DEV_URL ? url.startsWith(DEV_URL) : url.split('#')[0] === require('node:url').pathToFileURL(INDEX).href;
    if (!inside) {
      event.preventDefault();
      openOutside(url);
    }
  });

  // A Preview webview gets our measuring script and nothing else: no Node, isolated, sandboxed,
  // and only a prototype address. Anything else is refused before it attaches.
  win.webContents.on('will-attach-webview', (event, prefs, params) => {
    delete prefs.preloadURL;
    prefs.preload = path.join(__dirname, 'prototype-probe.cjs');
    prefs.nodeIntegration = false;
    prefs.contextIsolation = true;
    prefs.sandbox = true;
    const real = params.partition === 'persist:real';
    if (real) delete prefs.preload; // the real app gets no Loom script at all
    if (params.src && params.src !== 'about:blank' && !(real ? realAllowed(params.src) : allowed(params.src))) event.preventDefault();
  });
  win.webContents.on('did-attach-webview', (_event, guest) => {
    guest.setWindowOpenHandler(({ url }) => {
      openOutside(url);
      return { action: 'deny' };
    });
    const real = guest.session === session.fromPartition('persist:real');
    guest.on('will-navigate', (event, url) => {
      if (!(real ? realAllowed(url) : allowed(url))) {
        event.preventDefault();
        openOutside(url);
      }
    });
  });

  if (DEV_URL) win.loadURL(DEV_URL);
  else win.loadFile(INDEX);
}

// The prototype repo on this machine. /workspace data is read from here, read only: the
// workspace scripts (proto:version, workspace-sync) stay the only writers.
// Which prototype repo this machine works on. A new machine has none until the designer picks a folder;
// the choice is kept in Loom's own data folder (this machine only, never in the repo).
const MACHINE = () => path.join(app.getPath('userData'), 'loom-machine.json');
let machine = null;
function readMachine() {
  if (machine) return machine;
  try { machine = JSON.parse(require('node:fs').readFileSync(MACHINE(), 'utf8')); } catch { machine = {}; }
  return machine;
}
const repoPath = () => process.env.LOOM_PROTOTYPE_REPO || readMachine().repo || '';
const WORKSPACE_FILES = { data: 'data.json', versions: 'versions.json', jira: 'jira.json' };

ipcMain.handle('loom:workspace', async () => {
  const out = { repo: repoPath(), files: {}, missing: [] };
  for (const [key, name] of Object.entries(WORKSPACE_FILES)) {
    const file = path.join(repoPath(), 'public', 'workspace', name);
    try {
      const stat = await fs.stat(file);
      out.files[key] = { json: JSON.parse(await fs.readFile(file, 'utf8')), changedAt: stat.mtime.toISOString() };
    } catch {
      out.missing.push(name);
    }
  }
  return out;
});

// Read-only git facts about the prototype repo: recent commits and when the shared link was
// last deployed (the gh-pages branch). Only these fixed commands run; nothing is written.
const git = (args) =>
  new Promise((resolve) => execFile('git', args, { cwd: repoPath() || '/', timeout: 8000, maxBuffer: 4 * 1024 * 1024 }, (err, out) => resolve(err ? '' : out)));

ipcMain.handle('loom:repo-status', async () => {
  const [log, deployed, head] = await Promise.all([
    git(['log', '--since=4 days ago', '--name-only', '--pretty=format:@@%H%x1f%cI%x1f%s', 'main']),
    git(['log', '-1', '--pretty=%cI', 'origin/gh-pages']),
    git(['log', '-1', '--pretty=%cI', 'main']),
  ]);
  // Each commit with the files it touched, so a stream is told by its files, not guessed from words.
  const commits = log.split('@@').filter((b) => b.trim()).map((block) => {
    const [head, ...files] = block.split('\n');
    const [sha, date, subject] = head.split('\x1f');
    return { sha: sha.slice(0, 8), date, subject, files: files.filter(Boolean) };
  });
  return { repo: repoPath(), deployedAt: deployed.trim() || null, headAt: head.trim() || null, commits };
});

// One picture of a case from the workspace's picture sets, as a data URL. Names are checked so
// nothing outside public/workspace/shots can be read.
const SAFE = /^[A-Za-z0-9._-]+$/;
ipcMain.handle('loom:shot', async (_event, ticket, set, file) => {
  if (![ticket, set, file].every((x) => SAFE.test(String(x))) || !String(file).endsWith('.png')) throw new Error('Not a picture name.');
  const buf = await fs.readFile(path.join(repoPath(), 'public', 'workspace', 'shots', ticket, set, file));
  return `data:image/png;base64,${buf.toString('base64')}`;
});

// Check this machine for real: what Loom needs before a designer can work. Reads, never changes.
const run = (cmd, args, opts = {}) =>
  new Promise((resolve) => execFile(cmd, args, { timeout: 8000, ...opts }, (err, out) => resolve(err ? null : String(out).trim())));
// Figma pipeline (owned by the Kit session, in the prototype repo): read its manifest and router, and run
// its local link check. Both only read; writing to Figma happens through Claude, after a press.
const pipeDir = () => path.join(repoPath(), 'scripts', 'figma-pipeline');
ipcMain.handle('loom:figma', async () => {
  try {
    const [manifest, router] = await Promise.all(['manifest.json', 'router.json'].map((f) => fs.readFile(path.join(pipeDir(), f), 'utf8').then(JSON.parse)));
    const changedAt = (await fs.stat(path.join(pipeDir(), 'manifest.json'))).mtime.toISOString();
    return { manifest, router, changedAt };
  } catch (err) {
    return { error: String(err?.message ?? err) };
  }
});
ipcMain.handle('loom:figma-check', () => new Promise((resolve) => {
  // Electron runs the script as plain Node, so no separate Node install is needed.
  execFile(process.execPath, [path.join(pipeDir(), 'cli.mjs'), 'check'], { cwd: repoPath() || '/', timeout: 15000, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }, (err, out, errOut) => {
    const text = `${String(out ?? '')}${String(errOut ?? '')}`.trim();
    resolve({ ok: !err && /^ok/im.test(text), text: text || String(err?.message ?? 'The check did not run.') });
  });
}));

ipcMain.handle('loom:doctor', async () => {
  const home = require('node:os').homedir();
  const exists = (p) => fs.stat(p).then(() => true, () => false);
  const [gitV, claudeV, isRepo, ghPages, data, token] = await Promise.all([
    run('git', ['--version']),
    run('claude', ['--version'], { env: { ...process.env, PATH: `${home}/.local/bin:${process.env.PATH}` } }),
    repoPath() ? run('git', ['rev-parse', '--is-inside-work-tree'], { cwd: repoPath() }) : Promise.resolve(null),
    repoPath() ? run('git', ['log', '-1', '--pretty=%cI', 'origin/gh-pages'], { cwd: repoPath() }) : Promise.resolve(null),
    fs.stat(path.join(repoPath() || '/nonexistent', 'public', 'workspace', 'data.json')).then((s) => s.mtime.toISOString(), () => null),
    exists(path.join(home, '.github_enterprise_pat')),
  ]);
  const sdk = (() => { try { require.resolve('@anthropic-ai/claude-agent-sdk'); return true; } catch { return false; } })();
  const localUrl = await protoServer.find(); // whatever port it really runs on, never assumed
  const local = !!localUrl;
  const cfg = projectConfig();
  const hasWorkspace = (cfg.ui?.pages ?? []).includes('workspace');
  const hasShared = !!cfg.sharedLink || !!cfg.deploy;
  const remotes = repoPath() ? (await run('git', ['remote', '-v'], { cwd: repoPath() })) ?? '' : '';
  // Company GitHub = a remote on a GitHub host that is not github.com (git@host:x or https://host/x).
  const hosts = [...remotes.matchAll(/(?:@|https?:\/\/)([^/:\s]+)[:/]/g)].map((m) => m[1].toLowerCase());
  const companyGit = hosts.some((h) => h !== 'github.com' && /github/.test(h));
  return [
    { id: 'git', ok: !!gitV, detail: gitV ?? 'git does not run' },
    { id: 'node', ok: true, detail: `Node ${process.versions.node} inside Loom` },
    { id: 'claude', ok: !!claudeV, detail: claudeV ?? 'Claude Code is not installed or not on the path' },
    { id: 'chat', ok: sdk, detail: sdk ? 'Chat package is installed' : 'Chat package @anthropic-ai/claude-agent-sdk is missing' },
    { id: 'repo', ok: isRepo === 'true', detail: repoPath() || 'No folder picked yet' },
    // Only what this project has (2026-12-11): a repo with no workspace, no shared link or no
    // company GitHub is not "broken" for missing them.
    ...(hasWorkspace ? [{ id: 'workspace', ok: !!data, detail: data ? `workspace data from ${data}` : 'No workspace data yet' }] : []),
    ...(hasShared ? [{ id: 'shared', ok: !!ghPages, detail: ghPages ? `shared link deployed ${ghPages}` : 'No deploy branch found' }] : []),
    ...(companyGit ? [{ id: 'token', ok: token, detail: token ? 'Company GitHub token file is there (not read)' : 'No company GitHub token file' }] : []),
    { id: 'local', ok: local, warn: !local, detail: local ? `Prototype runs on ${localUrl.replace(/^https?:\/\//, '')}` : `Prototype is not running on your machine (${(cfg.start ?? ['npm', 'start']).join(' ')})` },
  ];
});

// Ideas: one worktree and one dev server show every idea (electron/ideas.cjs).
const { IdeaRunner } = require('./ideas.cjs');
let ideaRunner = null;
const ideas = () => (ideaRunner ??= new IdeaRunner(app.getPath('userData'), (state) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('loom:ideas', state);
}));
ipcMain.handle('loom:ideas-list', () => ideas().list(repoPath()));
ipcMain.handle('loom:ideas-show', (_e, branch) => ideas().show(repoPath(), branch ? String(branch) : null));
ipcMain.handle('loom:ideas-state', () => ({ ...ideas().state }));
ipcMain.handle('loom:ideas-stop', () => { ideas().stop(); return true; });
app.on('will-quit', () => ideaRunner?.stop());

// Workspace: the prototype's own dev server, found or started (electron/proto-server.cjs).
const { ProtoServer } = require('./proto-server.cjs');
var protoServer = new ProtoServer((state) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('loom:proto', state);
});
ipcMain.handle('loom:proto-state', () => ({ ...protoServer.state }));
ipcMain.handle('loom:proto-look', () => protoServer.look());
ipcMain.handle('loom:proto-ensure', () => protoServer.ensure(repoPath()));
ipcMain.handle('loom:proto-stop', () => { protoServer.stop(); return { ...protoServer.state }; });
ipcMain.handle('loom:proto-data', () => ProtoServer.data(repoPath()));
ipcMain.handle('loom:proto-open', (_e, url) => { openOutside(String(url)); return true; });
app.on('will-quit', () => protoServer.stop());

// Refresh: the latest tickets and PI plan into the workspace snapshot, and a ticket's Confluence docs (electron/refresh.cjs).
const { Refresh } = require('./refresh.cjs');
const refresh = new Refresh(app.getPath('userData'), (state) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('loom:refresh', state);
});
ipcMain.handle('loom:refresh-state', () => refresh.status(repoPath()));
ipcMain.handle('loom:refresh-run', (_e, key) => refresh.run(repoPath(), { key: key ? String(key).toUpperCase() : '' }));
ipcMain.handle('loom:refresh-auto', () => refresh.autoRun(repoPath()) ?? refresh.status(repoPath()));
ipcMain.handle('loom:docs-list', (_e, key) => refresh.listDocs(repoPath(), String(key)));
ipcMain.handle('loom:docs-refresh', (_e, key) => refresh.refreshDocs(repoPath(), String(key)));
ipcMain.handle('loom:docs-open', async (_e, id) => { const url = await refresh.opened(String(id)); if (url) openOutside(url); return !!url; });
app.on('will-quit', () => refresh.stop());

// Versions and ideas through proto:version (electron/versions.cjs). Publishing and deploying are not here.
const { Versions } = require('./versions.cjs');
const versions = new Versions();
ipcMain.handle('loom:version-freeze', (_e, a) => versions.freeze(repoPath(), a ?? {}));
ipcMain.handle('loom:idea-propose', (_e, a) => versions.propose(repoPath(), a ?? {}));
ipcMain.handle('loom:idea-preview', (_e, id) => versions.mergePreview(repoPath(), String(id)));
ipcMain.handle('loom:idea-merge', (_e, a) => versions.merge(repoPath(), a ?? {}));
ipcMain.handle('loom:idea-reject', (_e, a) => versions.reject(repoPath(), a ?? {}));
// The UX doc of a ticket (docs/ux/<key>.md): its Journey is the ticket's user flow. Read only.
// Light, dark or the Mac's: the window frame and scrollbars follow Loom's choice.
ipcMain.on('loom:theme', (_e, mode) => { const { nativeTheme } = require('electron'); nativeTheme.themeSource = ['light', 'dark'].includes(mode) ? mode : 'system'; });
ipcMain.handle('loom:ux-doc', async (_e, key) => {
  const k = String(key ?? '').toLowerCase();
  if (!/^[a-z]+-\d+$/.test(k) || !repoPath()) return null;
  try { return await fs.readFile(path.join(repoPath(), 'docs', 'ux', `${k}.md`), 'utf8'); } catch { return null; }
});

// Cost (docs/cost.md): one ledger line per command, plus history read from Claude Code's transcripts.
const costBook = new CostBook(app.getPath('userData'));
// Rooms on disk, one file each (electron/rooms-store.cjs). Load is the one sync call, at window start.
const { RoomsStore } = require('./rooms-store.cjs');
const roomsStore = new RoomsStore(app.getPath('userData'));
ipcMain.on('loom:rooms-load', (e) => { try { e.returnValue = roomsStore.load(); } catch { e.returnValue = []; } });
ipcMain.on('loom:rooms-save', (_e, room) => { try { roomsStore.save(room); } catch (err) { console.error('[rooms] save failed', err?.message); } });
ipcMain.on('loom:rooms-remove', (_e, id) => roomsStore.remove(id));
const history = { rows: [], state: 'idle', done: 0, total: 0, error: '', at: 0 };
let historyRun = null;
const tellCost = () => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('loom:cost', { ...history, rows: undefined, count: history.rows.length }); };
/** History rows that the ledger already has (a Loom room after the ledger started) are left out. */
function historyRows() {
  const first = new Map();
  for (const r of costBook.rows) if (r.sessionId && (!first.has(r.sessionId) || r.at < first.get(r.sessionId))) first.set(r.sessionId, r.at);
  return history.rows.filter((r) => !first.has(r.sessionId) || Date.parse(r.at) < Date.parse(first.get(r.sessionId)) - 60000);
}
function readHistory() {
  if (historyRun) return historyRun;
  history.state = 'loading'; history.error = ''; tellCost();
  historyRun = new Promise((resolve) => {
    const w = new Worker(path.join(__dirname, 'cost-backfill.cjs'), { workerData: { userDir: app.getPath('userData'), projectsDir: path.join(os.homedir(), '.claude', 'projects') } });
    w.on('message', (m) => {
      if (m.t === 'progress') { history.done = m.done; history.total = m.total; tellCost(); }
      else if (m.t === 'done') { history.rows = m.rows; history.state = 'ready'; history.at = Date.now(); }
      else if (m.t === 'error') { history.state = 'error'; history.error = m.message; }
    });
    w.on('error', (e) => { history.state = 'error'; history.error = String(e?.message ?? e); });
    w.on('exit', () => { if (history.state === 'loading') history.state = 'error'; historyRun = null; tellCost(); resolve(); });
  });
  return historyRun;
}
/** Median and 90th percentile of past commands of a kind in this project (all projects if fewer than 3). */
function estimate(kind) {
  const project = repoPath() ? path.basename(repoPath()) : '';
  const all = [...costBook.rows, ...historyRows()].filter((r) => r.kind === kind && r.usd > 0 && r.outcome !== 'error');
  let xs = all.filter((r) => r.project === project);
  const scope = xs.length >= 3 ? 'project' : 'all';
  if (xs.length < 3) xs = all;
  const v = xs.map((r) => r.usd).sort((a, b) => a - b);
  if (v.length < 3) return { kind, n: v.length };
  const q = (p) => v[Math.min(v.length - 1, Math.round(p * (v.length - 1)))];
  return { kind, n: v.length, median: q(0.5), p90: q(0.9), scope };
}
ipcMain.handle('loom:cost-rows', () => ({ ledger: costBook.rows, history: historyRows(), state: { ...history, rows: undefined, count: history.rows.length } }));
ipcMain.handle('loom:cost-refresh', async () => { costBook.reload(); await readHistory(); return true; });
ipcMain.handle('loom:cost-estimate', (_e, kind) => estimate(String(kind)));
setTimeout(() => void readHistory(), 4000);

// Claude: one session per room, events go back to the window as they happen.
const agents = new AgentManager(repoPath(), (roomId, event) => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('loom:agent', roomId, event);
}, costBook, estimate);
agents.dataDir = app.getPath('userData');
ipcMain.handle('loom:figma-match', (_e, roomId, name, payload) => {
  agents.matchScreen(String(roomId), String(name), payload ?? {}).catch((err) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('loom:agent', String(roomId), { t: 'error', code: 'other', message: String(err?.message ?? err) });
  });
  return true;
});
ipcMain.handle('loom:figma-matchable', () => agents.matchable());
/** A picture Loom took (Figma frames, screenshots), as a data URL. Only from Loom's own shots folder. */
ipcMain.handle('loom:image', async (_e, file) => {
  const f = path.resolve(String(file));
  if (!f.startsWith(SHOTS + path.sep)) return null;
  try { return 'data:image/png;base64,' + (await fs.readFile(f)).toString('base64'); } catch { return null; }
});
app.on('will-quit', () => { agents.closeAllWarm?.(); });
app.on('will-quit', () => { const t = require('./figma-room.cjs').figmaTools(agents, app.getPath('userData'), SHOTS); void t.exec.close(); t.job.stop(); });
ipcMain.handle('loom:agent-start', (_e, roomId, payload) => {
  agents.start(String(roomId), payload ?? {}).catch((err) => {
    const message = String(err?.message ?? err);
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('loom:agent', String(roomId), { t: 'error', code: /still working/.test(message) ? 'busy' : 'other', message });
  });
  return true;
});
ipcMain.handle('loom:agent-answer', (_e, reqId, decision) => agents.answer(String(reqId), decision ?? { allow: false }));
ipcMain.handle('loom:agent-models', () => agents.models().then((list) => ({ list }), (err) => ({ list: [], error: String(err?.message ?? err) })));
ipcMain.handle('loom:agent-adjust', (_e, roomId, adjId, payload) => { void agents.adjust(String(roomId), String(adjId), payload ?? {}); return true; });
ipcMain.handle('loom:agent-review', (_e, roomId, reviewId, payload) => { void agents.review(String(roomId), String(reviewId), payload ?? {}); return true; });

// User flow v2 (electron/flow-analysis.cjs, docs/user-flow-v2.md): the map of the work and one analysis per ticket.
const flowMod = require('./flow-analysis.cjs');
const flowJobs = new flowMod.FlowAnalysis(agents, (event) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('loom:flow', event); });
const flowKey = (k) => { const s = String(k ?? '').toUpperCase(); return /^[A-Z]+-\d+$/.test(s) ? s : null; };
ipcMain.handle('loom:flow-status', (_e, key) => (flowKey(key) ? flowMod.status(repoPath(), flowKey(key)) : null));
ipcMain.handle('loom:flow-all', () => ({ domain: flowMod.status(repoPath(), 'X-0').domain, analyses: repoPath() ? flowMod.all(repoPath()) : {} }));
ipcMain.handle('loom:flow-domain', () => (flowJobs.running ? { ok: false, message: 'Another analysis is running.' } : repoPath() ? flowJobs.buildDomain(repoPath()) : { ok: false, message: 'No prototype folder picked yet.' }));
ipcMain.handle('loom:flow-analyse', (_e, key) => (flowJobs.running ? { ok: false, message: 'Another analysis is running.' } : flowKey(key) && repoPath() ? flowJobs.analyse(repoPath(), flowKey(key)) : { ok: false, message: 'No prototype folder picked yet.' }));
ipcMain.handle('loom:flow-stop', () => { flowJobs.stop(); return true; });
ipcMain.handle('loom:flow-overrides', (_e, key, overrides) => (flowKey(key) && repoPath() ? flowMod.saveOverrides(repoPath(), flowKey(key), overrides) : false));
ipcMain.handle('loom:agent-adjust-stop', (_e, adjId) => agents.stopAdjust(String(adjId)));
ipcMain.handle('loom:agent-undo', (_e, undoId) => agents.undo(String(undoId)));
ipcMain.handle('loom:agent-stop', (_e, roomId) => agents.stop(String(roomId)));
ipcMain.handle('loom:agent-prewarm', (_e, roomId, o) => { void agents.prewarm(String(roomId), o ?? {}).catch(() => undefined); return true; });
ipcMain.handle('loom:save-image', (_e, base64) => agents.saveImage(String(base64)));

// The built-in terminal (electron/terminal.cjs). Typing and resizing use send (no reply, lowest delay);
// only starting a shell needs an answer.
const terminals = new Terminals(() => repoPath());
ipcMain.handle('loom:term-create', (e, opts) => terminals.create(e.sender, opts ?? {}));
ipcMain.on('loom:term-write', (_e, id, data) => terminals.write(String(id), data));
ipcMain.on('loom:term-resize', (_e, id, cols, rows) => terminals.resize(String(id), cols, rows));
ipcMain.on('loom:term-ack', (_e, id, n) => terminals.ack(String(id), n));
ipcMain.handle('loom:term-kill', (_e, id) => { terminals.kill(String(id)); return true; });
ipcMain.handle('loom:term-list', () => terminals.list());
app.on('will-quit', () => terminals.killAll());

/** What a new machine still needs: the repo folder and what is in it. */
async function setupState() {
  const repo = repoPath();
  const has = (...p) => fs.stat(path.join(repo, ...p)).then(() => true, () => false);
  const isGit = repo ? (await run('git', ['rev-parse', '--is-inside-work-tree'], { cwd: repo })) === 'true' : false;
  return {
    repo, fromEnv: !!process.env.LOOM_PROTOTYPE_REPO,
    exists: repo ? await has() : false, isGit,
    // 2026-12-11: a prototype is any app folder (package.json, index.html, or a project Loom just made
    // from Figma), not only one with public/tickets; workspace data is needed only by a project that
    // has a Workspace page. Before, every other repo stayed in setup on Today.
    prototype: repo ? (await has('package.json')) || (await has('index.html')) || (await has('loom.project.json')) : false,
    workspace: repo ? !(projectConfig().ui?.pages ?? []).includes('workspace') || (await has('public', 'workspace', 'data.json')) : false,
    pipeline: repo ? await has('scripts', 'figma-pipeline', 'manifest.json') : false,
    claude: !!require('./agent.cjs').claudePath(),
    // Where teammates clone it from: the company remote if there is one (never with credentials in it).
    remote: repo ? await run('git', ['remote', '-v'], { cwd: repo }).then((o) => {
      const urls = String(o ?? '').split('\n').map((l) => l.split(/\s+/)[1]).filter(Boolean).map((u) => u.replace(/\/\/[^@/]*@/, '//'));
      return urls.find((u) => /allianz/i.test(u)) ?? urls[0] ?? '';
    }) : '',
  };
}
ipcMain.handle('loom:setup', () => setupState());
ipcMain.handle('loom:pick-repo', async () => {
  const r = await dialog.showOpenDialog(mainWindow, { title: 'Pick the prototype folder', properties: ['openDirectory'], buttonLabel: 'Use this folder' });
  if (r.canceled || !r.filePaths[0]) return setupState();
  await useProject(r.filePaths[0]);
  return setupState();
});
/** Make a folder the current project and remember it in the list of projects on this machine. */
async function useProject(dir) {
  const m = readMachine();
  const projects = [{ path: dir, at: new Date().toISOString() }, ...(m.projects ?? []).filter((p) => p.path !== dir)].slice(0, 12);
  if (m.repo && !projects.some((p) => p.path === m.repo)) projects.push({ path: m.repo, at: new Date(0).toISOString() });
  machine = { ...m, repo: dir, projects };
  await fs.mkdir(path.dirname(MACHINE()), { recursive: true });
  await fs.writeFile(MACHINE(), JSON.stringify(machine, null, 1));
  agents.repo = repoPath();
  applyProject();
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('loom:project-changed');
}
/** The project's settings reach the parts that guard writes: the Figma Kit and which files are read-only. */
function applyProject() {
  const c = projectConfig();
  require('./figma-exec.cjs').setKit(c.figma?.kit ?? '');
  require('./agent.cjs').setFigmaFiles(c.figma?.files ?? {});
}
// What the window draws from the project (UI schema). Hosts of the real app stay in the main process.
ipcMain.handle('loom:project', () => {
  const c = projectConfig();
  return {
    found: c.found, problems: c.problems, name: c.name, sharedLink: c.sharedLink, firstPage: c.firstPage ?? '', defaultTicket: c.defaultTicket,
    ticketKey: c.ticketKey, personas: c.personas, devPorts: c.devPorts, ui: c.ui,
    figma: { kit: c.figma?.kit ?? '', kitName: c.figma?.kitName ?? '', files: Object.entries(c.figma?.files ?? {}).filter(([k]) => k !== c.figma?.kit).map(([key, v]) => ({ key, name: v?.name ?? key, from: v?.from ?? '' })) }, realApp: c.realApp ? { name: c.realApp.name ?? 'The real app', url: c.realApp.url } : null,
    owners: c.owners ?? null,
    streams: c.streams ?? [],
    // What Loom worked out by itself (project-detect.cjs), in plain words, for the Machine page.
    detected: c.detected ? { framework: c.detected.framework, designSystem: c.detected.designSystem, evidence: c.detected.evidence, routes: c.detected.routes?.length ?? 0, ms: c.detected.ms, loomChecks: !!c.detected.loomChecks } : null,
  };
});
// Put Loom's own checks into the open repo (electron/checks-install.cjs).
ipcMain.handle('loom:checks-install', () => {
  const repo = repoPath();
  if (!repo) return { ok: false, done: ['No project is open.'] };
  try {
    const r = require('./checks-install.cjs').install(repo);
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('loom:project-changed');
    return r;
  } catch (e) { return { ok: false, done: [`Could not add the checks: ${String(e.message ?? e).slice(0, 160)}`] }; }
});
// Pick which linked Figma file is the Kit (the one Loom may write).
ipcMain.handle('loom:project-set-kit', (_e, key, name) => {
  const repo = repoPath();
  if (!repo) return { written: false, reason: 'No project is open.' };
  const r = require('./project-config.cjs').setKit(repo, String(key), String(name ?? ''));
  if (r.written) { applyProject(); if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('loom:project-changed'); }
  return r;
});
// Save what Loom detected as the repo's loom.project.json (never over an existing file).
ipcMain.handle('loom:project-save-detected', () => {
  const repo = repoPath();
  if (!repo) return { written: false, reason: 'No project is open.' };
  const r = require('./project-config.cjs').saveDetected(repo);
  if (r.written && mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('loom:project-changed');
  return r;
});
const knownProjects = () => {
  const m = readMachine();
  const list = [...(m.projects ?? [])];
  if (m.repo && !list.some((p) => p.path === m.repo)) list.unshift({ path: m.repo, at: null });
  return list.filter((p) => require('node:fs').existsSync(p.path));
};
ipcMain.handle('loom:projects', () => ({ current: repoPath(), fromEnv: !!process.env.LOOM_PROTOTYPE_REPO, list: knownProjects() }));
ipcMain.handle('loom:project-use', async (_e, dir) => {
  const d = String(dir ?? '');
  if (!path.isAbsolute(d) || !require('node:fs').existsSync(path.join(d, '.git'))) return { ok: false, message: 'That folder is not a git project.' };
  await useProject(d);
  return { ok: true };
});

// Git (electron/git.cjs, docs/git.md): clone, where the work is on every remote, pull, push to a chosen place.
const sendGit = (ev) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('loom:git', ev); };
const sync = new GitSync(() => repoPath(), app.getPath('userData'), sendGit);
agents.gitSync = sync;
applyProject();
// A room may need to look at a page (npm run shots): have the prototype's dev server up, found or started.
agents.protoState = () => ({ ...protoServer.state });
agents.ensurePrototype = () => (repoPath() ? protoServer.ensure(repoPath()) : Promise.resolve(null));
ipcMain.handle('loom:git-snapshot', () => sync.snapshot());
ipcMain.handle('loom:git-fetch', () => sync.fetchAll());
ipcMain.handle('loom:git-focus', () => sync.focus());
ipcMain.handle('loom:git-pull', (_e, remote, branch) => sync.pull(String(remote), String(branch)));
ipcMain.handle('loom:git-switch', (_e, name) => sync.switchBranch(String(name)));
ipcMain.handle('loom:git-preview', (_e, dest) => sync.preview(dest ?? {}));
ipcMain.handle('loom:git-push', (_e, dest) => sync.push(dest ?? {}, (p) => sendGit({ t: 'progress', what: 'push', ...p })));
ipcMain.handle('loom:git-hosts', () => sync.hosts());
ipcMain.handle('loom:git-resolve', (_e, input) => sync.resolve(String(input ?? '')));
ipcMain.handle('loom:git-first-run', () => (repoPath() ? sync.firstRun(repoPath()) : null));
ipcMain.handle('loom:git-repos', (_e, host, q) => sync.listRepos(String(host), String(q ?? '')));
ipcMain.handle('loom:git-find', (_e, url) => sync.findClones(String(url), knownProjects().map((p) => p.path)));
ipcMain.handle('loom:git-pick-parent', async () => {
  const r = await dialog.showOpenDialog(mainWindow, { title: 'Where to put the project', properties: ['openDirectory', 'createDirectory'], buttonLabel: 'Put it here' });
  return r.canceled ? null : r.filePaths[0] ?? null;
});
// A new prototype from a Figma link: folder, project file, then the window starts the build room.
ipcMain.handle('loom:new-from-figma', async (_e, url) => {
  const r = require('./new-from-figma.cjs').create(String(url ?? ''), process.env.LOOM_NEW_PARENT || '');
  if (r.ok) await useProject(r.dest);
  return r;
});
ipcMain.handle('loom:git-clone', async (_e, payload) => {
  const res = await sync.clone(payload ?? {}, (p) => sendGit({ t: 'progress', what: 'clone', ...p }));
  if (res.ok && payload?.use !== false) await useProject(res.dest);
  return res;
});
app.on('will-quit', () => sync.stop());

// After work: the repo's own gate (npm run pre-commit), run the same way the git hook runs it.
// Read-only: the audits only read files.
ipcMain.handle('loom:gate', () => new Promise((resolve) => {
  const repo = repoPath();
  if (!repo) return resolve({ ran: false, text: 'No prototype folder picked yet.' });
  // 2026-12-11: only a repo with a pre-commit script gets the audit summary below. Any other repo gets
  // the checks it has (Loom's escape hatches, lint, typecheck), each run on its own, instead of a failing
  // "npm run pre-commit" in every project that is not claim-management.
  let scripts = {};
  try { scripts = JSON.parse(require('node:fs').readFileSync(path.join(repo, 'package.json'), 'utf8')).scripts ?? {}; } catch { /* no package.json */ }
  if (!scripts['pre-commit']) {
    const names = ['loom:hatches', 'lint', 'typecheck'].filter((k) => scripts[k]);
    if (!names.length) return resolve({ ran: false, text: 'This project has no checks yet. Machine > Add Loom\'s checks adds a starter set.' });
    const one = (n) => new Promise((done) => execFile('/bin/zsh', ['-lc', `npm run --silent ${n}`], { cwd: repo, timeout: 180000, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, CI: '1' } }, (err, out, errOut) => done({ name: n, ok: !err, lines: err ? `${out ?? ''}\n${errOut ?? ''}`.split('\n').map((l) => l.trim()).filter(Boolean).slice(-8) : [] })));
    return void Promise.all(names.map(one)).then((rs) => {
      const result = { ran: true, ok: rs.every((r) => r.ok), passed: rs.filter((r) => r.ok).length, total: rs.length, failed: rs.filter((r) => !r.ok).map(({ name, lines }) => ({ name, lines })), tail: '' };
      void sync.recordGate(repo, result).catch(() => {});
      resolve(result);
    });
  }
  execFile('/bin/zsh', ['-lc', 'npm run --silent pre-commit'], { cwd: repo, timeout: 180000, maxBuffer: 8 * 1024 * 1024 }, (err, out, errOut) => {
    const text = `${String(out ?? '')}\n${String(errOut ?? '')}`;
    const checks = [...text.matchAll(/(✅ PASS|❌ FAIL)[^\n]*?\s(audit:[\w-]+)/g)].map((m) => ({ name: m[2], ok: m[1].includes('PASS') }));
    // The lines each failing audit printed, so Claude (and the designer) see what to fix.
    // Each failing audit prints its own lines under "── audit:name ──" after the summary.
    const failed = checks.filter((c) => !c.ok).map((c) => {
      const start = text.indexOf(`── ${c.name} ──`);
      const block = start < 0 ? '' : text.slice(start).split('\n').slice(1).join('\n').split(/\n(?=── audit:|\d+\/\d+ checks)/)[0];
      return { name: c.name, lines: block.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 8) };
    });
    const result = { ran: true, ok: !err && checks.length > 0 && checks.every((c) => c.ok), passed: checks.filter((c) => c.ok).length, total: checks.length, failed, tail: checks.length ? '' : text.slice(-600) };
    // Which commit passed (or failed) the checks, so the push sheet can say it.
    void sync.recordGate(repo, result).catch(() => {});
    resolve(result);
  });
}));

// What happened while working, kept on this machine only (Loom's data folder), for the Learn page.
const EVENTS = () => path.join(app.getPath('userData'), 'loom-events.jsonl');
ipcMain.handle('loom:log', async (_e, event) => {
  const line = JSON.stringify({ at: new Date().toISOString(), ...(event ?? {}) }).slice(0, 2000);
  await fs.appendFile(EVENTS(), line + '\n');
});
ipcMain.handle('loom:events', async () => {
  try {
    const lines = (await fs.readFile(EVENTS(), 'utf8')).trim().split('\n').slice(-5000);
    return lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
});
// The repo's history, to see whether fixes are going down: subject lines of the last 26 weeks.
ipcMain.handle('loom:history', async () => {
  const repo = repoPath();
  if (!repo) return [];
  const out = await git(['log', '--since=26 weeks ago', '--format=%ad|%s', '--date=short']);
  return out.split('\n').filter(Boolean).map((l) => { const i = l.indexOf('|'); return { date: l.slice(0, i), subject: l.slice(i + 1) }; });
});

ipcMain.handle('loom:share-lesson', async (_e, lesson) => {
  const repo = repoPath();
  if (!repo) return { ok: false, message: 'No prototype folder picked yet.' };
  const taste = lesson?.kind === 'taste';
  const file = path.join(repo, 'docs', taste ? 'design-taste.md' : 'lessons.md');
  const head = taste
    ? '# Design taste\n\nWhat the designers said they like and hate, in their words, newest last. Written from Loom; every Claude session and the reviewer check UI work against it. Commit it like any other change.\n\n'
    : '# Lessons from work in Loom\n\nOne line each, newest last. Written from Loom when a designer shares a lesson; every Claude session reads this (CLAUDE.md points here). Commit it like any other change.\n\n';
  const exists = await fs.stat(file).then(() => true, () => false);
  const l = lesson ?? {};
  const line = `- ${new Date().toISOString().slice(0, 10)} ${String(l.text ?? '').replace(/\s+/g, ' ').trim()}${l.from ? ` (from: ${String(l.from).slice(0, 80)})` : ''}\n`;
  await fs.appendFile(file, (exists ? '' : head) + line);
  return { ok: true, file: taste ? 'docs/design-taste.md' : 'docs/lessons.md' };
});
ipcMain.handle('loom:info', () => ({ version: app.getVersion(), platform: process.platform }));

// Ticket data for the case picker, read from the prototype itself (public/tickets/*.json).
ipcMain.handle('loom:fetch-json', async (_event, url) => {
  if (!allowed(url)) throw new Error('Loom only reads from the prototype.');
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`The prototype answered ${res.status}.`);
  return res.json();
});

// One Loom at a time: opening it again brings the open window forward.
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  const [win] = BrowserWindow.getAllWindows();
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

// The standard menu, except that Close window is Shift+Cmd+W: Cmd+W belongs to the terminal tab that has focus.
function buildMenu() {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }] : []),
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }, { label: 'Close window', accelerator: 'Shift+CmdOrCtrl+W', role: 'close' }] },
  ]));
}

app.setName('Loom');
app.whenReady().then(() => {
  // The Loom mark in the Dock (an unpackaged Electron app shows Electron's own otherwise).
  if (process.platform === 'darwin') app.dock?.setIcon(path.join(__dirname, '..', 'build', 'icon.png'));
  buildMenu();
  createWindow();
  sync.start();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
