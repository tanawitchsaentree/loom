// The only bridge between the window and Node. Keep it small and explicit: each new ability
// (run the agent, read git status) gets its own named call here, never raw ipcRenderer.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('loom', {
  info: () => ipcRenderer.invoke('loom:info'),
  setup: () => ipcRenderer.invoke('loom:setup'),
  pickRepo: () => ipcRenderer.invoke('loom:pick-repo'),
  gate: () => ipcRenderer.invoke('loom:gate'),
  log: (event) => ipcRenderer.invoke('loom:log', event),
  events: () => ipcRenderer.invoke('loom:events'),
  history: () => ipcRenderer.invoke('loom:history'),
  shareLesson: (lesson) => ipcRenderer.invoke('loom:share-lesson', lesson),
  fetchJson: (url) => ipcRenderer.invoke('loom:fetch-json', String(url)),
  workspace: () => ipcRenderer.invoke('loom:workspace'),
  figma: () => ipcRenderer.invoke('loom:figma'),
  figmaCheck: () => ipcRenderer.invoke('loom:figma-check'),
  repoStatus: () => ipcRenderer.invoke('loom:repo-status'),
  shot: (ticket, set, file) => ipcRenderer.invoke('loom:shot', String(ticket), String(set), String(file)),
  doctor: () => ipcRenderer.invoke('loom:doctor'),
  setTheme: (mode) => ipcRenderer.send('loom:theme', String(mode)),
  uxDoc: (key) => ipcRenderer.invoke('loom:ux-doc', String(key)),
  project: {
    get: () => ipcRenderer.invoke('loom:project'),
    saveDetected: () => ipcRenderer.invoke('loom:project-save-detected'),
    installChecks: () => ipcRenderer.invoke('loom:checks-install'),
    newFromFigma: (url) => ipcRenderer.invoke('loom:new-from-figma', String(url ?? '')),
    setKit: (key, name) => ipcRenderer.invoke('loom:project-set-kit', String(key), String(name ?? '')),
    onChange: (cb) => { const fn = () => cb(); ipcRenderer.on('loom:project-changed', fn); return () => ipcRenderer.removeListener('loom:project-changed', fn); },
  },
  rooms: {
    load: () => ipcRenderer.sendSync('loom:rooms-load'),
    save: (room) => ipcRenderer.send('loom:rooms-save', JSON.parse(JSON.stringify(room))),
    remove: (id) => ipcRenderer.send('loom:rooms-remove', String(id)),
  },
  flow: {
    status: (key) => ipcRenderer.invoke('loom:flow-status', String(key)),
    all: () => ipcRenderer.invoke('loom:flow-all'),
    buildDomain: () => ipcRenderer.invoke('loom:flow-domain'),
    analyse: (key) => ipcRenderer.invoke('loom:flow-analyse', String(key)),
    stop: () => ipcRenderer.invoke('loom:flow-stop'),
    overrides: (key, o) => ipcRenderer.invoke('loom:flow-overrides', String(key), JSON.parse(JSON.stringify(o ?? {}))),
    onEvent: (cb) => {
      const fn = (_e, ev) => cb(ev);
      ipcRenderer.on('loom:flow', fn);
      return () => ipcRenderer.removeListener('loom:flow', fn);
    },
  },
  ideas: {
    list: () => ipcRenderer.invoke('loom:ideas-list'),
    show: (branch) => ipcRenderer.invoke('loom:ideas-show', branch ? String(branch) : null),
    state: () => ipcRenderer.invoke('loom:ideas-state'),
    stop: () => ipcRenderer.invoke('loom:ideas-stop'),
    onState: (cb) => {
      const fn = (_e, s) => cb(s);
      ipcRenderer.on('loom:ideas', fn);
      return () => ipcRenderer.removeListener('loom:ideas', fn);
    },
  },
  // The prototype's own dev server for the Workspace page: found if it runs, started if not.
  proto: {
    state: () => ipcRenderer.invoke('loom:proto-state'),
    look: () => ipcRenderer.invoke('loom:proto-look'),
    ensure: () => ipcRenderer.invoke('loom:proto-ensure'),
    stop: () => ipcRenderer.invoke('loom:proto-stop'),
    data: () => ipcRenderer.invoke('loom:proto-data'),
    open: (url) => ipcRenderer.invoke('loom:proto-open', String(url)),
    onState: (cb) => {
      const fn = (_e, s) => cb(s);
      ipcRenderer.on('loom:proto', fn);
      return () => ipcRenderer.removeListener('loom:proto', fn);
    },
  },
  // Get the latest tickets and plan (Jira, Confluence) and a ticket's Confluence docs. Read only.
  refresh: {
    state: () => ipcRenderer.invoke('loom:refresh-state'),
    run: (key) => ipcRenderer.invoke('loom:refresh-run', key ? String(key) : ''),
    auto: () => ipcRenderer.invoke('loom:refresh-auto'),
    docs: (key) => ipcRenderer.invoke('loom:docs-list', String(key)),
    refreshDocs: (key) => ipcRenderer.invoke('loom:docs-refresh', String(key)),
    openDoc: (id) => ipcRenderer.invoke('loom:docs-open', String(id)),
    onState: (cb) => {
      const fn = (_e, s) => cb(s);
      ipcRenderer.on('loom:refresh', fn);
      return () => ipcRenderer.removeListener('loom:refresh', fn);
    },
  },
  // Versions and ideas (proto:version), committed by Loom. Never publishes or deploys.
  versions: {
    freeze: (a) => ipcRenderer.invoke('loom:version-freeze', a),
    propose: (a) => ipcRenderer.invoke('loom:idea-propose', a),
    preview: (id) => ipcRenderer.invoke('loom:idea-preview', String(id)),
    merge: (a) => ipcRenderer.invoke('loom:idea-merge', a),
    reject: (a) => ipcRenderer.invoke('loom:idea-reject', a),
  },
  // The built-in terminal: a real shell per tab. Output arrives in batches; the window answers with how much it drew.
  term: {
    create: (opts) => ipcRenderer.invoke('loom:term-create', opts),
    write: (id, data) => ipcRenderer.send('loom:term-write', String(id), String(data)),
    resize: (id, cols, rows) => ipcRenderer.send('loom:term-resize', String(id), cols | 0, rows | 0),
    ack: (id, n) => ipcRenderer.send('loom:term-ack', String(id), n | 0),
    kill: (id) => ipcRenderer.invoke('loom:term-kill', String(id)),
    list: () => ipcRenderer.invoke('loom:term-list'),
    onData: (cb) => { const fn = (_e, id, d) => cb(id, d); ipcRenderer.on('loom:term-data', fn); return () => ipcRenderer.removeListener('loom:term-data', fn); },
    onExit: (cb) => { const fn = (_e, id, code, sig) => cb(id, code, sig); ipcRenderer.on('loom:term-exit', fn); return () => ipcRenderer.removeListener('loom:term-exit', fn); },
    onProc: (cb) => { const fn = (_e, id, name) => cb(id, name); ipcRenderer.on('loom:term-proc', fn); return () => ipcRenderer.removeListener('loom:term-proc', fn); },
  },
  // Projects on this machine, and git: clone, where the work is, pull, push to a chosen place (electron/git.cjs).
  projects: () => ipcRenderer.invoke('loom:projects'),
  useProject: (dir) => ipcRenderer.invoke('loom:project-use', String(dir)),
  git: {
    snapshot: () => ipcRenderer.invoke('loom:git-snapshot'),
    fetch: () => ipcRenderer.invoke('loom:git-fetch'),
    focus: () => ipcRenderer.invoke('loom:git-focus'),
    pull: (remote, branch) => ipcRenderer.invoke('loom:git-pull', String(remote), String(branch)),
    switchBranch: (name) => ipcRenderer.invoke('loom:git-switch', String(name)),
    preview: (dest) => ipcRenderer.invoke('loom:git-preview', dest),
    push: (dest) => ipcRenderer.invoke('loom:git-push', dest),
    hosts: () => ipcRenderer.invoke('loom:git-hosts'),
    resolve: (input) => ipcRenderer.invoke('loom:git-resolve', String(input ?? '')),
    firstRun: () => ipcRenderer.invoke('loom:git-first-run'),
    repos: (host, q) => ipcRenderer.invoke('loom:git-repos', String(host), String(q ?? '')),
    find: (url) => ipcRenderer.invoke('loom:git-find', String(url)),
    pickParent: () => ipcRenderer.invoke('loom:git-pick-parent'),
    clone: (payload) => ipcRenderer.invoke('loom:git-clone', payload),
    onEvent: (cb) => { const fn = (_e, ev) => cb(ev); ipcRenderer.on('loom:git', fn); return () => ipcRenderer.removeListener('loom:git', fn); },
  },
  cost: {
    rows: () => ipcRenderer.invoke('loom:cost-rows'),
    refresh: () => ipcRenderer.invoke('loom:cost-refresh'),
    estimate: (kind) => ipcRenderer.invoke('loom:cost-estimate', String(kind)),
    onState: (cb) => { const fn = (_e, s) => cb(s); ipcRenderer.on('loom:cost', fn); return () => ipcRenderer.removeListener('loom:cost', fn); },
  },
  agent: {
    start: (roomId, payload) => ipcRenderer.invoke('loom:agent-start', String(roomId), payload),
    answer: (reqId, decision) => ipcRenderer.invoke('loom:agent-answer', String(reqId), decision),
    undo: (undoId) => ipcRenderer.invoke('loom:agent-undo', String(undoId)),
    stop: (roomId) => ipcRenderer.invoke('loom:agent-stop', String(roomId)),
    prewarm: (roomId, o) => ipcRenderer.invoke('loom:agent-prewarm', String(roomId), JSON.parse(JSON.stringify(o ?? {}))),
    models: () => ipcRenderer.invoke('loom:agent-models'),
    adjust: (roomId, adjId, payload) => ipcRenderer.invoke('loom:agent-adjust', String(roomId), String(adjId), payload),
    stopAdjust: (adjId) => ipcRenderer.invoke('loom:agent-adjust-stop', String(adjId)),
    review: (roomId, reviewId, payload) => ipcRenderer.invoke('loom:agent-review', String(roomId), String(reviewId), payload),
    saveImage: (base64) => ipcRenderer.invoke('loom:save-image', String(base64)),
    figmaMatch: (roomId, name, payload) => ipcRenderer.invoke('loom:figma-match', String(roomId), String(name), payload),
    figmaMatchable: () => ipcRenderer.invoke('loom:figma-matchable'),
    image: (file) => ipcRenderer.invoke('loom:image', String(file)),
    onEvent: (cb) => {
      const fn = (_e, roomId, event) => cb(roomId, event);
      ipcRenderer.on('loom:agent', fn);
      return () => ipcRenderer.removeListener('loom:agent', fn);
    },
  },
});
