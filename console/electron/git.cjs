// Git for a designer (docs/git.md): clone a project, see where the work is on every remote, pull
// when it is safe, and push to a destination the designer picks. Runs only fixed git and gh commands.
// The company token is read from ~/.github_enterprise_pat at the moment it is needed and handed to git
// through environment config (never argv, never a remote URL, never a file, never logged).
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const { existsSync, readFileSync } = require('node:fs');
const { execFile, spawn } = require('node:child_process');

const COMPANY_HOST = 'github.developer.allianz.io';
const TOKEN_FILE = path.join(os.homedir(), '.github_enterprise_pat');
const FETCH_EVERY = 4 * 60 * 1000;
/** git's empty tree: the base when a remote has nothing yet, so every file is counted and checked. */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';
const FOCUS_GAP = 60 * 1000;

/** A remote URL with any user or token taken out, for showing and comparing. */
const cleanUrl = (u) => String(u ?? '').replace(/\/\/[^@/]*@/, '//');
/** host/owner/repo of a git URL (https, ssh or scp form), lower case, without .git. */
function slugOf(u) {
  const s = cleanUrl(u).trim();
  let m = /^[a-z+]+:\/\/([^/]+)\/(.+?)(?:\.git)?\/?$/i.exec(s);
  if (!m) m = /^[^@]+@([^:]+):(.+?)(?:\.git)?\/?$/.exec(s);
  if (!m) return null;
  return `${m[1].replace(/:\d+$/, '')}/${m[2]}`.toLowerCase();
}
const hostOf = (u) => slugOf(u)?.split('/')[0] ?? (/^(\/|file:)/.test(String(u)) ? 'local' : '');

function token() {
  try { return readFileSync(TOKEN_FILE, 'utf8').trim() || null; } catch { return null; }
}
/** Environment for git: never wait for a password on a terminal; the company host gets its token in a header. */
function gitEnv(url) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', LC_ALL: 'C' };
  if (hostOf(url) === COMPANY_HOST) {
    const t = token();
    if (t) {
      env.GIT_CONFIG_COUNT = '1';
      env.GIT_CONFIG_KEY_0 = `http.https://${COMPANY_HOST}/.extraheader`;
      env.GIT_CONFIG_VALUE_0 = `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${t}`).toString('base64')}`;
    }
  }
  return env;
}

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 20000, maxBuffer: 16 * 1024 * 1024, ...opts }, (err, out, errOut) =>
      resolve({ ok: !err, out: String(out ?? ''), err: String(errOut ?? '') || String(err?.message ?? ''), code: err?.code ?? 0 }));
  });
}
/** Words a designer can act on, for the git messages that matter. Never the raw output first. */
function plainError(text, what) {
  const t = String(text);
  if (/not possible to fast-forward|diverging|non-fast-forward|fetch first|rejected/i.test(t))
    return what === 'push'
      ? 'The destination has commits you do not have yet. Pull first (or ask Claude to combine them), then push again. Loom never overwrites what is there.'
      : 'Your branch and the remote both have new commits, so this is not a simple step forward. Loom only pulls when nothing has to be combined. Ask Claude to combine them, or push your work to a new branch first.';
  if (/would be overwritten|commit your changes or stash/i.test(t)) return 'You have changes in files this would replace. Commit them first (or ask Claude to put them aside), then try again.';
  if (/could not read Username|Authentication failed|403|401|terminal prompts disabled|Permission denied|access denied/i.test(t))
    return 'GitHub did not let Loom in. For Company GitHub, check the token file ~/.github_enterprise_pat; for GitHub.com, sign in with gh auth login in the terminal.';
  if (/Could not resolve host|unable to access|timed out|Connection refused|network/i.test(t)) return 'GitHub could not be reached from this machine right now (network or VPN). Your work is safe here; try again when connected.';
  if (/already exists and is not an empty directory/i.test(t)) return 'That folder already exists and is not empty. Pick another folder or name.';
  if (/Repository not found|not found/i.test(t)) return 'That repository was not found, or this account cannot see it.';
  if (/did not match any file|invalid reference|not a valid/i.test(t)) return 'That branch does not exist here.';
  return '';
}

const lines = (s) => String(s).split('\n').filter(Boolean);

class GitSync {
  /** getRepo: the current project folder. dataDir: Loom's data folder. send: event to the window. */
  constructor(getRepo, dataDir, send) {
    this.getRepo = getRepo;
    this.dataDir = dataDir;
    this.send = send ?? (() => {});
    this.fetched = {}; // repo -> remote -> { at, ok, message }
    this.remoteTags = {}; // repo -> remote -> Set of tag names
    this.visibility = {}; // slug -> 'public' | 'private' | 'internal'
    this.timer = null;
    this.lastFocusFetch = 0;
    this.busy = null; // 'fetch' | 'pull' | 'push' | 'clone' | 'switch'
  }

  // ── Loom's own notes: the last destination per project, and which commit passed the checks ──
  file() { return path.join(this.dataDir, 'loom-git.json'); }
  notes() { try { return JSON.parse(readFileSync(this.file(), 'utf8')); } catch { return {}; } }
  async saveNotes(n) { await fs.mkdir(this.dataDir, { recursive: true }); await fs.writeFile(this.file(), JSON.stringify(n, null, 1)); }
  async note(key, repo, value) { const n = this.notes(); n[key] = { ...(n[key] ?? {}), [repo]: value }; await this.saveNotes(n); }
  /** The repo's gate (npm run pre-commit) ran on this commit with this result. */
  async recordGate(repo, result) {
    const sha = (await this.git(repo, ['rev-parse', 'HEAD'])).out.trim();
    if (sha) await this.note('gates', repo, { sha, ok: !!result?.ok, passed: result?.passed ?? 0, total: result?.total ?? 0, at: new Date().toISOString() });
  }

  git(repo, args, opts = {}) { return run('git', args, { cwd: repo, env: gitEnv(opts.url ?? ''), ...opts }); }

  // ── What the remotes are, named by what they are ──
  async remotes(repo) {
    const r = await this.git(repo, ['remote', '-v']);
    const seen = new Map();
    for (const l of lines(r.out)) {
      const [name, url, kind] = l.split(/\s+/);
      if (kind === '(push)' || !seen.has(name)) seen.set(name, { name, url: cleanUrl(url) });
    }
    return [...seen.values()].map((x) => {
      const host = hostOf(x.url);
      const slug = slugOf(x.url);
      const kind = host === COMPANY_HOST ? 'company' : host === 'github.com' ? 'github' : host === 'local' || !host ? 'local' : 'other';
      // Tests only: treat a local folder remote as a public GitHub, to walk the public guard without a real push.
      if (process.env.LOOM_TEST_PUBLIC_REMOTE && process.env.LOOM_TEST_PUBLIC_REMOTE === x.name) return { ...x, host: 'github.com', slug, kind: 'github', public: true, label: 'Personal GitHub (public)', web: null };
      const vis = kind === 'company' ? 'internal' : kind === 'github' ? this.visibility[slug] ?? 'public' : 'private';
      const label = kind === 'company' ? 'Company GitHub' : kind === 'github' ? (vis === 'public' ? 'Personal GitHub (public)' : 'Personal GitHub (private)') : kind === 'local' ? `Folder on this machine (${x.name})` : host;
      const web = slug && kind !== 'local' ? `https://${slug}` : null;
      return { ...x, host, slug, kind, public: kind === 'github' && vis === 'public', label, web };
    });
  }
  /** Ask GitHub once whether a github.com repo is public; until known, Loom treats it as public. */
  async learnVisibility(slug) {
    if (!slug?.startsWith('github.com/') || this.visibility[slug]) return;
    const r = await run('gh', ['api', `repos/${slug.slice('github.com/'.length)}`, '--jq', '.visibility'], { timeout: 10000 });
    if (r.ok && r.out.trim()) { this.visibility[slug] = r.out.trim(); return; }
    // Without gh: a public repo answers the public API; a private one does not, and stays treated as public (the safe side).
    try {
      const res = await fetch(`https://api.github.com/repos/${slug.slice('github.com/'.length)}`, { headers: { 'User-Agent': 'Loom' }, signal: AbortSignal.timeout(8000) });
      if (res.ok) this.visibility[slug] = (await res.json()).visibility ?? 'public';
    } catch { /* offline: ask again next time */ }
  }

  // ── The picture: branch, changes, every remote, the workspace on each remote ──
  async snapshot() {
    const repo = this.getRepo();
    if (!repo || !existsSync(path.join(repo, '.git'))) return { repo, ok: false };
    const [branchR, headR, statusR, localR, remoteBranchesR, logR, upR] = await Promise.all([
      this.git(repo, ['rev-parse', '--abbrev-ref', 'HEAD']),
      this.git(repo, ['rev-parse', 'HEAD']),
      this.git(repo, ['status', '--porcelain=v1', '-z', '--untracked-files=all']),
      this.git(repo, ['for-each-ref', '--format=%(refname:short)\x1f%(upstream:short)\x1f%(committerdate:iso-strict)', 'refs/heads']),
      this.git(repo, ['for-each-ref', '--format=%(refname:short)', 'refs/remotes']),
      this.git(repo, ['log', '-6', '--format=%h\x1f%cI\x1f%s']),
      this.git(repo, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']),
    ]);
    const branch = branchR.out.trim();
    const upstream = upR.ok ? upR.out.trim() : '';
    const changes = this.parseStatus(statusR.out);
    const remoteBranches = lines(remoteBranchesR.out).filter((b) => !b.endsWith('/HEAD'));
    const remotes = await this.remotes(repo);
    for (const r of remotes) await this.learnVisibility(r.slug);
    const named = await this.remotes(repo);
    const fetched = this.fetched[repo] ?? {};
    const out = [];
    for (const r of named) {
      const here = remoteBranches.filter((b) => b.startsWith(`${r.name}/`)).map((b) => b.slice(r.name.length + 1));
      const def = (await this.git(repo, ['symbolic-ref', '--short', `refs/remotes/${r.name}/HEAD`])).out.trim().replace(`${r.name}/`, '') || (here.includes('main') ? 'main' : here[0] ?? '');
      const same = here.includes(branch) ? branch : null;
      const count = async (ref) => {
        const c = await this.git(repo, ['rev-list', '--left-right', '--count', `HEAD...${r.name}/${ref}`]);
        const [ahead, behind] = c.out.trim().split(/\s+/).map(Number);
        return c.ok ? { ahead, behind } : null;
      };
      out.push({
        ...r, branches: here, defaultBranch: def,
        current: same ? { branch: same, ...(await count(same)) } : null,
        main: def && def !== same ? { branch: def, ...(await count(def)) } : null,
        tracked: upstream.startsWith(`${r.name}/`),
        fetch: fetched[r.name] ?? null,
      });
    }
    const commits = lines(logR.out).map((l) => { const [sha, date, subject] = l.split('\x1f'); return { sha, date, subject }; });
    const local = lines(localR.out).map((l) => { const [name, up, date] = l.split('\x1f'); return { name, upstream: up, date }; });
    const notes = this.notes();
    return {
      repo, ok: true, branch, head: headR.out.trim(), upstream, changes, local, remotes: out, commits,
      workspace: await this.workspace(repo, out),
      gate: notes.gates?.[repo] ?? null,
      lastPush: notes.lastPush?.[repo] ?? null,
      busy: this.busy,
      fetchedAt: Object.values(fetched).map((f) => f.at).sort().pop() ?? null,
    };
  }

  /** Porcelain v1 -z: plain groups (changed, new, deleted, renamed, conflict) with the staged ones marked. */
  parseStatus(raw) {
    const parts = String(raw).split('\0').filter(Boolean);
    const files = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const x = p[0], y = p[1], file = p.slice(3);
      let kind = 'changed';
      if (x === '?' && y === '?') kind = 'new';
      else if ('UDA'.includes(x) && 'UDA'.includes(y) && (x === 'U' || y === 'U' || (x === y && x !== ' '))) kind = 'conflict';
      else if (x === 'R' || y === 'R') { kind = 'renamed'; i++; }
      else if (x === 'D' || y === 'D') kind = 'deleted';
      else if (x === 'A') kind = 'new';
      files.push({ file, kind, staged: x !== ' ' && x !== '?' });
    }
    return files;
  }

  /** The prototype's workspace (public/workspace/versions.json): is each version and idea on each remote? */
  async workspace(repo, remotes) {
    let v = null;
    try { v = JSON.parse(await fs.readFile(path.join(repo, 'public', 'workspace', 'versions.json'), 'utf8')); } catch { return null; }
    const tags = this.remoteTags[repo] ?? {};
    const versions = [];
    for (const x of v.versions ?? []) {
      const on = {};
      for (const r of remotes) {
        const inBranch = r.defaultBranch && x.commit ? (await this.git(repo, ['merge-base', '--is-ancestor', x.commit, `${r.name}/${r.defaultBranch}`])).ok : false;
        on[r.name] = { commit: inBranch, tag: x.tag ? (tags[r.name] ? tags[r.name].has(x.tag) : null) : null };
      }
      versions.push({ ticket: x.ticket, version: x.version, status: x.status, tag: x.tag ?? null, commit: String(x.commit ?? '').slice(0, 8), on });
    }
    const ideas = (v.proposals ?? []).filter((p) => p.branch).map((p) => ({
      ticket: p.ticket, title: p.title, branch: p.branch, status: p.status,
      on: Object.fromEntries(remotes.map((r) => [r.name, r.branches.includes(p.branch)])),
    }));
    return { versions, ideas };
  }

  // ── Fetch: in the background every few minutes and when the window comes back; quiet on failure ──
  start() {
    if (this.timer) return;
    this.timer = setInterval(() => void this.fetchAll({ quiet: true }), FETCH_EVERY);
    setTimeout(() => void this.fetchAll({ quiet: true }), 6000);
  }
  stop() { clearInterval(this.timer); this.timer = null; }
  async focus() {
    if (Date.now() - this.lastFocusFetch < FOCUS_GAP) return this.snapshot();
    this.lastFocusFetch = Date.now();
    return this.fetchAll({ quiet: true });
  }
  async fetchAll({ quiet = false } = {}) {
    const repo = this.getRepo();
    if (!repo || !existsSync(path.join(repo, '.git')) || this.busy) return this.snapshot();
    this.busy = 'fetch';
    this.tell(quiet ? null : { t: 'busy', what: 'fetch' });
    try {
      for (const r of await this.remotes(repo)) {
        const f = await this.git(repo, ['fetch', '--prune', '--no-tags', r.name], { url: r.url, timeout: 60000 });
        const tagsR = f.ok ? await this.git(repo, ['ls-remote', '--tags', '--refs', r.name], { url: r.url, timeout: 30000 }) : null;
        if (tagsR?.ok) ((this.remoteTags[repo] ??= {})[r.name] = new Set(lines(tagsR.out).map((l) => l.split('refs/tags/')[1]).filter(Boolean)));
        (this.fetched[repo] ??= {})[r.name] = { at: new Date().toISOString(), ok: f.ok, message: f.ok ? '' : plainError(f.err, 'fetch') || 'Could not check this remote.' };
      }
    } finally { this.busy = null; }
    const s = await this.snapshot();
    this.tell({ t: 'snapshot', snapshot: s });
    return s;
  }
  tell(ev) { if (ev) this.send(ev); }

  // ── Pull: fast-forward only ──
  async pull(remoteName, branch) {
    const repo = this.getRepo();
    const r = (await this.remotes(repo)).find((x) => x.name === remoteName);
    if (!r) return { ok: false, message: 'That remote is not in this project.' };
    const b = String(branch ?? '');
    if (!/^[\w./-]+$/.test(b)) return { ok: false, message: 'That branch name is not valid.' };
    this.busy = 'pull';
    try {
      const res = await this.git(repo, ['pull', '--ff-only', '--no-rebase', '--no-tags', r.name, b], { url: r.url, timeout: 120000 });
      const message = res.ok ? (/Already up to date/i.test(res.out) ? 'Already up to date.' : 'Pulled. Your branch moved forward.') : plainError(res.err, 'pull') || `Pull did not work: ${res.err.split('\n').find(Boolean) ?? ''}`;
      return { ok: res.ok, message, snapshot: await this.fetchAfter() };
    } finally { this.busy = null; }
  }
  async fetchAfter() { this.busy = null; return this.fetchAll({ quiet: true }); }

  // ── Switch branch: a local one, or a remote one (made local and tracking it) ──
  async switchBranch(name) {
    const repo = this.getRepo();
    const n = String(name ?? '');
    if (!/^[\w./-]+$/.test(n)) return { ok: false, message: 'That branch name is not valid.' };
    this.busy = 'switch';
    try {
      const local = (await this.git(repo, ['show-ref', '--verify', '--quiet', `refs/heads/${n}`])).ok;
      let res;
      if (local) res = await this.git(repo, ['switch', n]);
      else {
        const remote = (await this.remotes(repo)).find((r) => n.startsWith(`${r.name}/`));
        res = remote ? await this.git(repo, ['switch', '--track', n]) : { ok: false, err: 'invalid reference' };
      }
      const shown = local ? n : n.slice(n.indexOf('/') + 1);
      return { ok: res.ok, message: res.ok ? `On ${shown} now.` : plainError(res.err, 'switch') || res.err.split('\n')[0], snapshot: await this.snapshot() };
    } finally { this.busy = null; }
  }

  // ── Push: preview, guard, then push for real (no force, no tags) ──
  /** dest: { remote, mode: 'current' | 'new' | 'existing', branch } */
  async preview(dest) {
    const repo = this.getRepo();
    const remotes = await this.remotes(repo);
    const r = remotes.find((x) => x.name === dest?.remote);
    if (!r) return { ok: false, message: 'Pick where to push.' };
    const current = (await this.git(repo, ['rev-parse', '--abbrev-ref', 'HEAD'])).out.trim();
    const branch = dest.mode === 'current' ? current : String(dest.branch ?? '').trim();
    if (!branch || !/^[\w./-]+$/.test(branch) || branch.startsWith('-') || /\.\.|\.lock$|\/$/.test(branch)) return { ok: false, message: 'That branch name is not valid. Use letters, numbers, - _ . /' };
    if (current === 'HEAD') return { ok: false, message: 'You are not on a branch right now. Switch to a branch first.' };
    const exists = (await this.git(repo, ['show-ref', '--verify', '--quiet', `refs/remotes/${r.name}/${branch}`])).ok;
    if (dest.mode === 'new' && exists) return { ok: false, message: `${r.label} already has a branch ${branch}. Pick another name, or choose it under Existing branch.` };
    const target = `${r.name}/${branch}`;
    const range = exists ? [`${target}..HEAD`] : ['HEAD', '--not', `--remotes=${r.name}`];
    const logR = await this.git(repo, ['log', '--format=%h\x1f%cI\x1f%s', ...range]);
    const commits = lines(logR.out).map((l) => { const [sha, date, subject] = l.split('\x1f'); return { sha, date, subject }; });
    const behind = exists ? Number((await this.git(repo, ['rev-list', '--count', `HEAD..${target}`])).out.trim() || 0) : 0;
    // The base the files are counted from: the remote branch, or where this work left the remote's main line.
    let base = exists ? target : '';
    if (!base) {
      const def = (await this.git(repo, ['symbolic-ref', '--short', `refs/remotes/${r.name}/HEAD`])).out.trim() || `${r.name}/main`;
      base = (await this.git(repo, ['merge-base', 'HEAD', def])).out.trim();
      // A remote with nothing on it yet: everything goes, so count from the empty tree.
      if (!base) base = EMPTY_TREE;
    }
    const filesR = base ? await this.git(repo, ['diff', '--name-status', '-M', `${base}..HEAD`]) : await this.git(repo, ['ls-files']);
    const files = lines(filesR.out).map((l) => { const p = l.split('\t'); return base ? { status: p[0][0], file: p[p.length - 1] } : { status: 'A', file: p[0] }; });
    const guard = r.public ? await this.guard(repo, base, files) : [];
    const dirty = this.parseStatus((await this.git(repo, ['status', '--porcelain=v1', '-z', '--untracked-files=all'])).out).length;
    const head = (await this.git(repo, ['rev-parse', 'HEAD'])).out.trim();
    const gate = this.notes().gates?.[repo] ?? null;
    return {
      ok: true, remote: r, branch, mode: dest.mode, exists, commits, behind, files, guard, dirty,
      gate: gate ? { ...gate, current: gate.sha === head } : null,
      blocked: guard.length > 0 || behind > 0 || (!commits.length && exists),
      why: guard.length ? 'This destination is public, and some of what would go must not be public.' : behind ? `${r.label} has ${behind} commit${behind === 1 ? '' : 's'} on ${branch} that you do not have. Pull first, or push to a new branch.` : !commits.length && exists ? 'Nothing to push: this branch is already there.' : '',
    };
  }

  /** What may never go to a public place: Jira data, people's names, company addresses, secrets. */
  async guard(repo, base, files) {
    const out = [];
    const PRIVATE_PATH = /^(public\/workspace\/jira\.json|\.agents\/jira-clone\/|tracker-data\/|TRACKER\.md$|supabase\/|\.env(\.|$)|.*_pat$|.*\.pem$|\.claude\/settings\.local\.json$)/;
    for (const f of files) if (f.status !== 'D' && PRIVATE_PATH.test(f.file)) out.push({ file: f.file, why: /jira/.test(f.file) ? 'Jira data (it has company names and people)' : 'a private or secret file' });
    // People's names from the Jira snapshot on this machine, and company addresses and secrets, in added lines.
    const names = new Set();
    try {
      const j = JSON.parse(await fs.readFile(path.join(repo, 'public', 'workspace', 'jira.json'), 'utf8'));
      const walk = (o) => {
        if (Array.isArray(o)) return o.forEach(walk);
        if (!o || typeof o !== 'object') return;
        for (const [k, v] of Object.entries(o)) {
          if (/^(assignee|reporter|creator|author|owner|displayName|updatedBy|by)$/i.test(k) && typeof v === 'string' && v.trim()) {
            const s = v.replace(/\s*\([^)]*\)\s*$/, '').trim();
            names.add(s);
            const m = /^([^,]+),\s*(.+)$/.exec(s);
            if (m) names.add(`${m[2]} ${m[1]}`);
          } else walk(v);
        }
      };
      walk(j);
    } catch { /* no snapshot on this machine */ }
    const nameList = [...names].filter((n) => n.length >= 5 && /\s|,/.test(n));
    if (!base) return out;
    const diff = await this.git(repo, ['diff', '-U0', '--no-color', `${base}..HEAD`]);
    let file = '';
    let lineNo = 0;
    const hits = new Map();
    for (const l of String(diff.out).split('\n')) {
      if (l.startsWith('+++ ')) { file = l.slice(6); continue; }
      const h = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(l);
      if (h) { lineNo = Number(h[1]) - 1; continue; }
      if (!l.startsWith('+') || l.startsWith('+++')) continue;
      lineNo++;
      if (PRIVATE_PATH.test(file)) continue;
      const add = l.slice(1);
      let why = '';
      if (/\b(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[abp]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/.test(add)) why = 'what looks like a password or token';
      else if (/[A-Za-z0-9._%+-]+@allianz[a-z.-]*\.[a-z]{2,}/i.test(add)) why = 'a company email address';
      else if (nameList.some((n) => add.toLowerCase().includes(n.toLowerCase()))) why = "a person's name from Jira";
      if (why && !hits.has(`${file}:${why}`)) hits.set(`${file}:${why}`, { file, line: lineNo, why });
    }
    return [...out, ...hits.values()].slice(0, 30);
  }

  async push(dest, onProgress) {
    const repo = this.getRepo();
    const p = await this.preview(dest);
    if (!p.ok) return p;
    if (p.blocked) return { ok: false, message: p.why, preview: p };
    this.busy = 'push';
    try {
      const upstream = dest.mode === 'current' && !(await this.git(repo, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])).ok;
      const args = ['push', '--progress', '--no-follow-tags', ...(upstream ? ['--set-upstream'] : []), p.remote.name, `HEAD:refs/heads/${p.branch}`];
      const res = await this.stream(repo, args, p.remote.url, onProgress, 180000);
      await this.note('lastPush', repo, { remote: p.remote.name, mode: dest.mode, branch: dest.mode === 'current' ? '' : p.branch, at: new Date().toISOString() });
      if (!res.ok) return { ok: false, message: plainError(res.err, 'push') || `Push did not work: ${res.err.split('\n').filter(Boolean).pop() ?? ''}`, preview: p };
      const link = p.remote.web ? (p.exists || p.branch === p.remote.defaultBranch ? `${p.remote.web}/tree/${p.branch}` : `${p.remote.web}/compare/${p.branch}?expand=1`) : null;
      return { ok: true, message: `Pushed ${p.commits.length} commit${p.commits.length === 1 ? '' : 's'} to ${p.remote.label}, branch ${p.branch}.`, link, pr: !!link && !p.exists && p.branch !== p.remote.defaultBranch, snapshot: await this.fetchAfter() };
    } finally { this.busy = null; }
  }

  /** Run git with --progress and tell the window how far it is. */
  stream(cwd, args, url, onProgress, timeout) {
    return new Promise((resolve) => {
      const child = spawn('git', args, { cwd, env: gitEnv(url) });
      let err = '';
      let out = '';
      const timer = setTimeout(() => child.kill('SIGTERM'), timeout);
      const read = (chunk) => {
        const s = String(chunk);
        err += s;
        if (err.length > 200000) err = err.slice(-100000);
        for (const part of s.split(/[\r\n]/)) {
          const m = /^(?:remote: )?([A-Za-z ]+):\s+(\d+)%/.exec(part.trim());
          if (m) onProgress?.({ phase: m[1].trim(), pct: Number(m[2]) });
        }
      };
      child.stderr.on('data', read);
      child.stdout.on('data', (c) => { out += String(c); });
      child.on('close', (code) => { clearTimeout(timer); resolve({ ok: code === 0, err, out }); });
      child.on('error', (e) => { clearTimeout(timer); resolve({ ok: false, err: String(e?.message ?? e), out }); });
    });
  }

  // ── Clone ──
  /** Is each GitHub connected? GitHub.com through gh; Company GitHub through the token file (checked with one read-only call). */
  async hosts() {
    const gh = await run('gh', ['auth', 'status', '--hostname', 'github.com'], { timeout: 8000 });
    const ghInstalled = gh.ok || !/ENOENT/.test(gh.err);
    const t = token();
    let company = t ? 'ok' : 'missing';
    if (t) {
      try {
        const res = await fetch(`https://${COMPANY_HOST}/api/v3/user`, { headers: { Authorization: `token ${t}`, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(8000) });
        company = res.ok ? 'ok' : res.status === 401 ? 'invalid' : 'unreachable';
      } catch { company = 'unreachable'; }
    }
    let mode = '';
    try { mode = ((await fs.stat(TOKEN_FILE)).mode & 0o777).toString(8); } catch { /* no file */ }
    return { github: gh.ok, githubState: gh.ok ? 'ok' : ghInstalled ? 'missing' : 'no-gh', company: company === 'ok', companyState: company, tokenOpen: !!mode && mode !== '600' && mode !== '400' };
  }

  /** What a pasted address points to: host, name, default branch and visibility, asked before cloning. */
  async resolve(input) {
    const raw = String(input ?? '').trim().replace(/\/+$/, '');
    if (!raw) return { ok: false, message: 'Paste a repository address.' };
    if (/^(\/|file:\/\/|~\/)/.test(raw)) {
      const p = raw.replace(/^file:\/\//, '').replace(/^~(?=\/)/, os.homedir());
      return existsSync(p) ? { ok: true, host: 'local', name: path.basename(p).replace(/\.git$/, ''), url: p, defaultBranch: '', visibility: 'local' } : { ok: false, message: 'That folder does not exist.' };
    }
    let host = '';
    let repo = '';
    const full = slugOf(raw) ?? slugOf(`https://${raw}`);
    if (full && full.split('/').length >= 3) { host = full.split('/')[0]; repo = full.split('/').slice(1, 3).join('/'); }
    else if (/^[\w.-]+\/[\w.-]+$/.test(raw)) repo = raw.replace(/\.git$/, '');
    else return { ok: false, message: 'That does not look like a repository address. Use https://github.com/owner/repo, git@..., or owner/repo.' };
    const ask = async (h) => {
      if (h === 'github.com') {
        const r = await run('gh', ['api', `repos/${repo}`, '--jq', '{full_name, default_branch, visibility, description}'], { timeout: 12000 });
        if (r.ok) { const j = JSON.parse(r.out); return { ok: true, host: 'github', name: j.full_name, url: `https://github.com/${j.full_name}.git`, defaultBranch: j.default_branch, visibility: j.visibility, description: j.description ?? '' }; }
        // No gh (or not signed in): a public repository still answers without signing in.
        try {
          const res = await fetch(`https://api.github.com/repos/${repo}`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Loom' }, signal: AbortSignal.timeout(12000) });
          if (res.ok) { const j = await res.json(); return { ok: true, host: 'github', name: j.full_name, url: j.clone_url, defaultBranch: j.default_branch, visibility: j.visibility ?? (j.private ? 'private' : 'public'), description: j.description ?? '' }; }
          if (res.status === 404) return { ok: false, needs: r.ok ? '' : 'github', message: 'Not found on GitHub.com. If it is private, connect GitHub.com first.' };
        } catch { /* offline */ }
        return { ok: false, needs: 'github', message: 'GitHub.com did not answer.' };
      }
      if (h === COMPANY_HOST) {
        const t = token();
        if (!t) return { ok: false, needs: 'company', message: 'Company GitHub is not connected yet.' };
        try {
          const res = await fetch(`https://${COMPANY_HOST}/api/v3/repos/${repo}`, { headers: { Authorization: `token ${t}`, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(12000) });
          if (res.ok) { const j = await res.json(); return { ok: true, host: 'company', name: j.full_name, url: j.clone_url, defaultBranch: j.default_branch, visibility: j.visibility ?? (j.private ? 'private' : 'internal'), description: j.description ?? '' }; }
          return { ok: false, needs: res.status === 401 ? 'company' : '', message: res.status === 404 ? 'Not found on Company GitHub (or this token cannot see it).' : `Company GitHub answered ${res.status}.` };
        } catch { return { ok: false, message: 'Company GitHub could not be reached (VPN?).' }; }
      }
      return { ok: true, host: 'other', name: repo, url: /^[a-z]+:\/\/|@/.test(raw) ? raw : `https://${h}/${repo}.git`, defaultBranch: '', visibility: '' };
    };
    if (host) return ask(host);
    // owner/repo alone: the company first (where the team's work lives), then GitHub.com.
    const c = await ask(COMPANY_HOST);
    if (c.ok) return c;
    const g = await ask('github.com');
    return g.ok ? g : { ok: false, needs: c.needs || g.needs || '', message: `Not found on Company GitHub or GitHub.com: ${repo}.` };
  }

  /** What a fresh clone needs before it runs: packages, and Loom's own project file. Read only. */
  async firstRun(dir) {
    const has = (f) => existsSync(path.join(dir, f));
    let scripts = {};
    try { scripts = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')).scripts ?? {}; } catch { /* not a node project */ }
    return {
      dir,
      install: has('package.json') && !has('node_modules') ? (has('package-lock.json') ? 'npm ci' : 'npm install') : null,
      start: scripts.start ? 'npm start' : null,
      loomProject: has('loom.project.json'),
      claude: has('CLAUDE.md'),
    };
  }

  /** Repositories this account can see on a host, newest first; q filters (and searches GitHub.com). */
  async listRepos(host, q) {
    const term = String(q ?? '').trim();
    if (host === 'github') {
      // The repositories of this account and its organisations, filtered here (gh search would search all of GitHub).
      const r = await run('gh', ['repo', 'list', '--limit', '200', '--json', 'nameWithOwner,description,visibility,updatedAt,url'], { timeout: 20000 });
      if (!r.ok) return { ok: false, message: /ENOENT/.test(r.err) ? 'The list needs GitHub CLI (gh). Paste the address instead, or connect GitHub.com below.' : 'GitHub.com did not answer. Connect it below (gh auth login).', repos: [] };
      const list = JSON.parse(r.out || '[]').map((x) => ({ name: x.nameWithOwner, description: x.description ?? '', visibility: String(x.visibility ?? '').toLowerCase(), updatedAt: x.updatedAt, url: `${x.url}.git` }));
      return { ok: true, repos: term ? list.filter((x) => `${x.name} ${x.description}`.toLowerCase().includes(term.toLowerCase())) : list };
    }
    if (host === 'company') {
      const t = token();
      if (!t) return { ok: false, message: 'No company GitHub token on this machine (~/.github_enterprise_pat).', repos: [] };
      const url = term ? `https://${COMPANY_HOST}/api/v3/search/repositories?per_page=40&q=${encodeURIComponent(term)}` : `https://${COMPANY_HOST}/api/v3/user/repos?per_page=100&sort=updated`;
      try {
        const res = await fetch(url, { headers: { Authorization: `token ${t}`, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000) });
        if (!res.ok) return { ok: false, message: res.status === 401 ? 'Company GitHub did not accept the token. Make a new one and save it in ~/.github_enterprise_pat.' : `Company GitHub answered ${res.status}.`, repos: [] };
        const j = await res.json();
        const items = Array.isArray(j) ? j : j.items ?? [];
        return { ok: true, repos: items.map((x) => ({ name: x.full_name, description: x.description ?? '', visibility: x.visibility ?? (x.private ? 'private' : 'internal'), updatedAt: x.pushed_at ?? x.updated_at, url: x.clone_url })) };
      } catch (e) {
        return { ok: false, message: plainError(String(e?.message ?? e)) || 'Company GitHub could not be reached (VPN?).', repos: [] };
      }
    }
    return { ok: false, message: 'Pick GitHub.com or Company GitHub.', repos: [] };
  }

  /** Folders on this machine that are already a clone of this URL: known projects first, then usual places. */
  async findClones(url, known = []) {
    const want = slugOf(url) ?? path.resolve(String(url));
    const match = async (dir) => {
      if (!existsSync(path.join(dir, '.git'))) return false;
      const r = await run('git', ['remote', '-v'], { cwd: dir, timeout: 4000 });
      return lines(r.out).some((l) => { const u = l.split(/\s+/)[1]; return (slugOf(u) ?? path.resolve(u ?? '')) === want; });
    };
    const found = new Set();
    for (const d of known) if (d && (await match(d))) found.add(d);
    const home = os.homedir();
    const roots = ['Downloads', 'Projects', 'Developer', 'code', 'src', 'repos', 'Documents/GitHub', 'Downloads/enterprise-repos'].map((r) => path.join(home, r));
    for (const root of roots) {
      let entries = [];
      try { entries = await fs.readdir(root, { withFileTypes: true }); } catch { continue; }
      for (const e of entries.slice(0, 300)) {
        if (!e.isDirectory() || e.name.startsWith('.') || e.name === 'node_modules') continue;
        const d = path.join(root, e.name);
        if (await match(d)) found.add(d);
      }
    }
    return [...found];
  }

  async clone({ url, parent, name }, onProgress) {
    const u = String(url ?? '').trim();
    if (!/^(https:\/\/|git@|ssh:\/\/|file:\/\/|\/)/.test(u)) return { ok: false, message: 'Paste a git address (https://... or git@...) or pick a repository.' };
    const folderName = String(name || (slugOf(u)?.split('/').pop() ?? path.basename(u).replace(/\.git$/, ''))).trim();
    if (!/^[\w.-]+$/.test(folderName)) return { ok: false, message: 'The folder name may only have letters, numbers, - _ .' };
    const parentDir = String(parent ?? '').replace(/^~(?=\/|$)/, os.homedir());
    if (!parentDir || !path.isAbsolute(parentDir)) return { ok: false, message: 'Pick the folder to put it in.' };
    const dest = path.join(parentDir, folderName);
    if (existsSync(dest) && (await fs.readdir(dest)).length) return { ok: false, message: 'That folder already exists and is not empty. Pick another folder or name.' };
    await fs.mkdir(parentDir, { recursive: true });
    this.busy = 'clone';
    try {
      const res = await this.stream(parentDir, ['clone', '--progress', '--', u, dest], u, onProgress, 15 * 60 * 1000);
      if (!res.ok) return { ok: false, message: plainError(res.err, 'clone') || `Clone did not work: ${res.err.split('\n').filter(Boolean).pop() ?? ''}` };
      // The remote URL in the clone never carries a token (it was never in the URL), but make sure.
      const remote = (await run('git', ['remote', 'get-url', 'origin'], { cwd: dest })).out.trim();
      if (remote !== cleanUrl(remote)) await run('git', ['remote', 'set-url', 'origin', cleanUrl(remote)], { cwd: dest });
      return { ok: true, dest, message: `Cloned into ${dest}.` };
    } finally { this.busy = null; }
  }
}

/** The same abilities for Claude, as tools in the room's own MCP server. git_push asks the designer first (agent.cjs). */
function gitTools(tool, z, sync) {
  const text = (t) => ({ content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 1).slice(0, 12000) }] });
  const brief = (s) => s.ok ? {
    branch: s.branch, changes: s.changes.length, changedFiles: s.changes.slice(0, 40).map((c) => `${c.kind}: ${c.file}`),
    remotes: s.remotes.map((r) => ({ name: r.name, is: r.label, public: r.public, current: r.current, main: r.main, lastFetch: r.fetch })),
    lastCommits: s.commits.map((c) => `${c.sha} ${c.subject.slice(0, 100)}`),
  } : { ok: false, message: 'No git project picked.' };
  const dest = { remote: z.string().describe('remote name, for example origin'), mode: z.enum(['current', 'new', 'existing']).describe('current = same branch name there; new = a new branch; existing = a branch that is already there'), branch: z.string().optional() };
  return [
    tool('git_sync', 'Where the work is: current branch, local changes, and every remote (what it is, public or not, ahead/behind) after a fresh fetch.', {}, async () => text(brief(await sync.fetchAll({ quiet: true })))),
    tool('git_push_preview', 'What a push would send to a destination: commits, files, and anything blocked for a public place. Changes nothing.', dest, async (d) => {
      const p = await sync.preview(d);
      return text(p.ok ? { to: `${p.remote.label} (${p.remote.name}), branch ${p.branch}`, commits: p.commits.map((c) => `${c.sha} ${c.subject.slice(0, 100)}`), files: p.files.length, blocked: p.blocked, why: p.why, guard: p.guard, notCommitted: p.dirty } : p);
    }),
    tool('git_push', 'Push the current commits to a destination. Loom shows the designer a card first; never force, never tags.', dest, async (d) => text(await sync.push(d, () => {}))),
    tool('git_pull', 'Pull a branch from a remote, only when it is a simple step forward.', { remote: z.string(), branch: z.string() }, async ({ remote, branch }) => { const r = await sync.pull(remote, branch); return text({ ok: r.ok, message: r.message }); }),
  ];
}

module.exports = { GitSync, gitTools, slugOf, cleanUrl, plainError, COMPANY_HOST };
