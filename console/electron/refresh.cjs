// Refresh: get the latest tickets (Jira) and PI plan (Confluence) into the prototype's workspace
// snapshot, and keep the Confluence pages a ticket links to fresh in Loom's data folder.
// Everything is read only. Tokens stay in ~/.jira_pat and ~/.confluence_pat; Loom never shows,
// logs or copies them. Nothing here keeps people's names: Confluence page versions drop "by".
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

// The tracker hosts are the project's (loom.project.local.json: jira.host, confluence.host), never Loom's:
// before 2026-12-11 the company hosts were fixed here and went into the public copy.
const hosts = (repo) => { const c = require('./project-config.cjs').load(repo); return { JIRA: (c.jira?.host ?? '').replace(/\/$/, ''), CONFLUENCE: (c.confluence?.host ?? '').replace(/\/$/, '') }; };
// LOOM_TOKEN_DIR lets the walk test point at a folder without tokens; it is never set for real use.
const tokenFile = (name) => path.join(process.env.LOOM_TOKEN_DIR || os.homedir(), name);
const hasToken = (name) => fs.existsSync(tokenFile(name));
const token = (name) => fs.readFileSync(tokenFile(name), 'utf8').trim();

/** What went wrong, in plain words, with the one step that fixes it. */
function explain(source, raw) {
  const r = String(raw ?? '');
  const file = source === 'Jira' ? '~/.jira_pat' : '~/.confluence_pat';
  const fix = `pbpaste > ${file} && chmod 600 ${file}`;
  if (/missing|ENOENT|no such file/i.test(r)) return { source, kind: 'token', why: `There is no ${source} token on this Mac.`, fix, step: `Copy a personal access token from ${source} (your profile, Personal Access Tokens), then run:` };
  if (/\b401\b|\b403\b|unauthor|forbidden/i.test(r)) return { source, kind: 'token', why: `${source} did not accept the token (it may have expired).`, fix, step: `Copy a fresh token from ${source}, then run:` };
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ECONNRESET|fetch failed|network|timed? ?out|UND_ERR/i.test(r)) return { source, kind: 'network', why: `${source} could not be reached. Are you on the company network or VPN?`, fix: '', step: '' };
  if (/no snapshot yet/i.test(r)) return { source, kind: 'first', why: 'There is no ticket snapshot yet. Refresh all tickets once first.', fix: '', step: '' };
  if (/not found/i.test(r)) return { source, kind: 'missing', why: r, fix: '', step: '' };
  return { source, kind: 'other', why: `${source}: ${r.slice(0, 200)}`, fix: '', step: '' };
}

const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

class Refresh {
  constructor(dataDir, send) {
    this.dataDir = dataDir;
    this.send = send; // (state) => void, to the window
    this.child = null;
    this.state = { status: 'idle', key: '', startedAt: 0, finishedAt: 0, ms: 0, problems: [], auto: false };
  }
  set(patch) { this.state = { ...this.state, ...patch }; this.send({ ...this.state, ...this.times(this.repo) }); }

  /** When Jira was last read (the whole snapshot) and when single tickets were. Times only. */
  times(repo) {
    const j = readJson(path.join(repo || '/nonexistent', 'public', 'workspace', 'jira.json'));
    return { jiraAt: j?.takenAt ?? null, refreshed: j?.refreshed ?? {}, planAt: j?.openPoints?.[0]?.editedAt ?? null, tokens: { jira: hasToken('.jira_pat'), confluence: hasToken('.confluence_pat') } };
  }
  status(repo) { this.repo = repo; return { ...this.state, ...this.times(repo) }; }

  /** Run the prototype's own sync (all tickets, or one with key). Resolves with the state when done. */
  run(repo, { key = '', auto = false } = {}) {
    this.repo = repo;
    if (this.child) return this.done ?? Promise.resolve(this.status(repo));
    if (!repo || !fs.existsSync(path.join(repo, 'scripts', 'workspace-sync.mjs'))) {
      this.set({ status: 'failed', key, finishedAt: Date.now(), problems: [{ source: 'Loom', kind: 'other', why: 'This project has no workspace sync script (scripts/workspace-sync.mjs).', fix: '', step: '' }] });
      return Promise.resolve(this.status(repo));
    }
    if (!hasToken('.jira_pat')) {
      this.set({ status: 'failed', key, auto, finishedAt: Date.now(), problems: [explain('Jira', 'missing')] });
      return Promise.resolve(this.status(repo));
    }
    const args = [path.join('scripts', 'workspace-sync.mjs'), ...(key ? ['--key', key] : [])];
    this.set({ status: 'running', key, auto, startedAt: Date.now(), problems: [] });
    const child = spawn(process.execPath, args, { cwd: repo, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
    this.child = child;
    let out = '';
    child.stdout.on('data', (b) => { out += b; });
    child.stderr.on('data', (b) => { out += b; });
    this.done = new Promise((resolve) => {
      child.on('close', (code) => {
        this.child = null;
        // The script keeps the last snapshot and goes on when a source fails; it says so in a line.
        const problems = [];
        const jira = /Jira not reached \((.*)\); kept/.exec(out);
        if (jira) problems.push(explain('Jira', jira[1]));
        const conf = /Confluence open points not read \((.*)\); kept/.exec(out);
        if (conf && !key) problems.push(explain('Confluence', /confluence_pat/.test(conf[1]) && !hasToken('.confluence_pat') ? 'missing' : conf[1]));
        if (code && !problems.length) problems.push(explain('Jira', out.split('\n').filter(Boolean).slice(-1)[0] ?? `stopped (${code})`));
        const ms = Date.now() - this.state.startedAt;
        this.set({ status: problems.some((p) => p.source === 'Jira') ? 'failed' : 'done', finishedAt: Date.now(), ms, problems });
        resolve(this.status(repo));
      });
    });
    return this.done;
  }

  /** On start: once, quietly, when the last full read of Jira is older than six hours. */
  autoRun(repo) {
    const at = this.times(repo).jiraAt;
    if (!repo || !hasToken('.jira_pat')) return null;
    // A project with no sync script has nothing to refresh: say nothing (2026-12-11, it showed a
    // red bar on every project that is not claim-management).
    if (!fs.existsSync(path.join(repo, 'scripts', 'workspace-sync.mjs'))) return null;
    if (at && Date.now() - Date.parse(at) < 6 * 3600 * 1000) return null;
    return this.run(repo, { auto: true });
  }

  stop() { if (this.child) { try { this.child.kill(); } catch { /* gone */ } this.child = null; } }

  // ── Confluence pages a ticket links to ─────────────────────────────────────────────────────
  docsDir() { return path.join(this.dataDir, 'docs'); }
  seenFile() { return path.join(this.dataDir, 'loom-docs.json'); }
  seen() { return readJson(this.seenFile()) ?? {}; }

  /** Confluence links for a ticket: its UX doc, its ticket file, and in Jira its description and remote links. */
  async links(repo, key) {
    const { JIRA, CONFLUENCE } = hosts(repo);
    const found = new Map(); // url -> where it was found
    const add = (text, from) => {
      if (!CONFLUENCE) return;
      const re = new RegExp(`${CONFLUENCE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/[^\\s)"'<>\\]|]+`, 'g');
      for (const m of String(text ?? '').matchAll(re)) {
        const url = m[0].replace(/[.,;]+$/, '');
        if (!found.has(url)) found.set(url, from);
      }
    };
    const k = String(key).toUpperCase();
    try { add(await fsp.readFile(path.join(repo, 'docs', 'ux', `${k.toLowerCase()}.md`), 'utf8'), 'UX doc'); } catch { /* none */ }
    try { add(await fsp.readFile(path.join(repo, 'public', 'tickets', `${k.toLowerCase()}.json`), 'utf8'), 'Ticket file'); } catch { /* none */ }
    let jiraProblem = null;
    if (JIRA && hasToken('.jira_pat')) {
      const h = { Authorization: `Bearer ${token('.jira_pat')}`, Accept: 'application/json' };
      try {
        const [issue, remote] = await Promise.all([
          fetch(`${JIRA}/rest/api/2/issue/${encodeURIComponent(k)}?fields=description`, { headers: h, signal: AbortSignal.timeout(15000) }),
          fetch(`${JIRA}/rest/api/2/issue/${encodeURIComponent(k)}/remotelink`, { headers: h, signal: AbortSignal.timeout(15000) }),
        ]);
        if (!issue.ok) throw new Error(String(issue.status));
        add((await issue.json())?.fields?.description, 'Jira');
        if (remote.ok) for (const l of await remote.json()) add(l?.object?.url, 'Jira link');
      } catch (e) { jiraProblem = explain('Jira', e?.cause?.code ?? e?.message ?? e); }
    }
    return { links: [...found.entries()].map(([url, from]) => ({ url, from })), jiraProblem };
  }

  /** A Confluence page id from its address, asking Confluence for /display/SPACE/Title addresses. */
  async pageId(url, h, CONFLUENCE) {
    const id = /[?&]pageId=(\d+)/.exec(url)?.[1] ?? /\/pages\/(\d+)/.exec(url)?.[1];
    if (id) return id;
    const d = /\/display\/([^/?#]+)\/([^?#]+)/.exec(url);
    if (!d) return null;
    const title = decodeURIComponent(d[2].replace(/\+/g, ' '));
    const r = await fetch(`${CONFLUENCE}/rest/api/content?spaceKey=${encodeURIComponent(d[1])}&title=${encodeURIComponent(title)}`, { headers: h, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json())?.results?.[0]?.id ?? null;
  }

  /** The ticket's docs as Loom last saved them, with "changed since you opened it". */
  async listDocs(repo, key) {
    const k = String(key).toUpperCase();
    const index = readJson(path.join(this.docsDir(), `${k}.json`));
    const seen = this.seen();
    const docs = (index?.docs ?? []).map((d) => {
      const page = d.id ? readJson(path.join(this.docsDir(), `page-${d.id}.json`)) : null;
      const opened = seen[d.id];
      return {
        id: d.id, url: page?.url ?? d.url, from: d.from, title: page?.title ?? d.url, space: page?.space ?? '', editedAt: page?.editedAt ?? null, version: page?.version ?? null,
        opened: opened ?? null, changed: !!(opened && page?.version && page.version > opened), problem: d.problem ?? null,
      };
    });
    return { key: k, checkedAt: index?.checkedAt ?? null, docs, problems: index?.problems ?? [] };
  }

  /** Look again: find the links, then read each page (title, version, edited time, body) into Loom's data folder. */
  async refreshDocs(repo, key) {
    const k = String(key).toUpperCase();
    const { CONFLUENCE } = hosts(repo);
    await fsp.mkdir(this.docsDir(), { recursive: true });
    const { links, jiraProblem } = await this.links(repo, k);
    const problems = jiraProblem ? [jiraProblem] : [];
    const docs = [];
    if (links.length && !hasToken('.confluence_pat')) problems.push(explain('Confluence', 'missing'));
    const h = hasToken('.confluence_pat') ? { Authorization: `Bearer ${token('.confluence_pat')}`, Accept: 'application/json' } : null;
    let confProblem = null;
    for (const l of links) {
      if (!h || confProblem) { docs.push({ id: null, url: l.url, from: l.from }); continue; }
      try {
        const id = await this.pageId(l.url, h, CONFLUENCE);
        if (!id) { docs.push({ id: null, url: l.url, from: l.from, problem: 'Not a page address Loom can read.' }); continue; }
        if (docs.some((d) => d.id === id)) continue;
        const r = await fetch(`${CONFLUENCE}/rest/api/content/${id}?expand=version,space,body.storage`, { headers: h, signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw new Error(String(r.status));
        const p = await r.json();
        // No people: the version's "by" is dropped; only number and time are kept.
        await fsp.writeFile(path.join(this.docsDir(), `page-${id}.json`), JSON.stringify({
          id, url: `${CONFLUENCE}/pages/viewpage.action?pageId=${id}`, title: p.title ?? '', space: p.space?.name ?? p.space?.key ?? '',
          version: p.version?.number ?? null, editedAt: p.version?.when ?? null, readAt: new Date().toISOString(), body: p.body?.storage?.value ?? '',
        }));
        docs.push({ id, url: l.url, from: l.from });
      } catch (e) {
        confProblem = explain('Confluence', e?.cause?.code ?? e?.message ?? e);
        docs.push({ id: null, url: l.url, from: l.from });
      }
    }
    if (confProblem) problems.push(confProblem);
    await fsp.writeFile(path.join(this.docsDir(), `${k}.json`), JSON.stringify({ key: k, checkedAt: new Date().toISOString(), docs, problems }));
    return this.listDocs(repo, k);
  }

  /** Opening a doc: remember which version you saw. */
  async opened(id) {
    const page = readJson(path.join(this.docsDir(), `page-${id}.json`));
    if (!page) return null;
    const s = this.seen();
    s[id] = page.version ?? 0;
    await fsp.mkdir(this.dataDir, { recursive: true });
    await fsp.writeFile(this.seenFile(), JSON.stringify(s));
    return page.url;
  }
}

module.exports = { Refresh, explain };
