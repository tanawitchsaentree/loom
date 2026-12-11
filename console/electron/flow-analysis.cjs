// User flow v2 (docs/user-flow-v2.md): build the project's map of the work once, then analyse one
// ticket at a time onto it. Loom gathers every input itself (no tools for Claude, one fresh session,
// a thin base, JSON back: docs/cheap-runs.md), checks the answer (flow-schema.cjs), asks once more
// with the reasons if it fails, and only then writes the file into the prototype repo. Nothing is
// pushed. No person's name from Jira goes in or out (workspace-contract.md): roles only.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { checkDomain, checkTicket, jsonFrom, KINDS, CHANGES, FLOW_TYPES } = require('./flow-schema.cjs');
const { AgentManager, claudePath, cleanEnv } = require('./agent.cjs');

const DIR = (repo) => path.join(repo, 'docs', 'ux', 'flows');
// This project's ticket keys (loom.project.json ticketKey); any other tracker key is another project's.
let projectKey = '[A-Z][A-Z0-9]+-\\d+';
const useProjectKey = (repo) => { try { projectKey = require('./project-config.cjs').load(repo).ticketKey || projectKey; } catch { /* default */ } };
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const readJson = (f) => { const t = read(f); try { return t ? JSON.parse(t) : null; } catch { return null; } };
const hash = (s) => (s == null ? '' : crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 12));
const clip = (s, n) => (String(s ?? '').length > n ? `${String(s).slice(0, n)} [cut]` : String(s ?? ''));
const MODEL = 'sonnet';
const NO_EM = 'Never use the em dash character; use commas, colons or full stops.';

/** The routes of the prototype, read from src/app/app.routes.ts (paths only). */
function routes(repo) {
  const src = read(path.join(repo, 'src', 'app', 'app.routes.ts')) ?? '';
  return [...new Set([...src.matchAll(/path:\s*'([^']*)'/g)].map((m) => `/${m[1]}`).filter((r) => !/^\/(\*\*|mock\/|w\b|workspace|tracker)/.test(r)))];
}
/** The Jira snapshot (public/workspace/jira.json) without people: key, type, title, status, epic, team. */
function jiraIssues(repo) {
  const j = readJson(path.join(repo, 'public', 'workspace', 'jira.json'));
  return (j?.issues ?? []).map((i) => ({ key: i.key, type: i.type, title: i.title, status: i.status, epic: i.epic ?? null, team: i.team ?? null, pis: i.pis ?? [] }));
}
/**
 * What may never be in these files, because they go to the prototype repo and its public copy: Jira team
 * names, keys of other Jira projects, and people from the snapshot (workspace-contract.md).
 */
function forbidden(repo) {
  useProjectKey(repo);
  const j = readJson(path.join(repo, 'public', 'workspace', 'jira.json'));
  const words = new Set();
  for (const i of j?.issues ?? []) {
    if (i.team) words.add(i.team);
    for (const part of String(i.team ?? '').split(/\s+-\s+/).slice(1)) if (part.length >= 4) words.add(part.trim());
    if (i.assignee) { const n = String(i.assignee).replace(/\s*\([^)]*\)\s*$/, '').trim(); words.add(n); const m = /^([^,]+),\s*(.+)$/.exec(n); if (m) { words.add(`${m[2]} ${m[1]}`); words.add(m[1].trim()); } }
  }
  // A word the prototype's own ticket files and UX docs already use (Commercial, Smart, a persona) is not new.
  let known = '';
  try {
    for (const d of [path.join(repo, 'public', 'tickets'), path.join(repo, 'docs', 'ux')]) {
      for (const f of fs.readdirSync(d)) if (/\.(json|md)$/.test(f)) known += `${read(path.join(d, f)) ?? ''}\n`;
    }
  } catch { /* nothing known */ }
  const said = (w) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(known);
  return [...words].filter((w) => w && w.length >= 4 && !said(w));
}
function leaks(data, words, ownKey = projectKey) {
  const text = JSON.stringify(data);
  const out = [];
  const own = new RegExp(`^(?:${ownKey})$`);
  const other = (text.match(/\b[A-Z][A-Z0-9]+-\d{3,}\b/g) ?? []).filter((k) => !own.test(k));
  if (other.length) out.push(`It names keys from other Jira projects (${[...new Set(other)].slice(0, 3).join(', ')}); leave them out, these files can be public.`);
  for (const w of words) if (new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text)) { out.push(`It names "${w}" from the Jira snapshot (a team or a person); use the work area or the role, these files can be public.`); if (out.length > 4) break; }
  return out;
}

const ticketFile = (repo, key) => path.join(repo, 'public', 'tickets', `${key.toLowerCase()}.json`);
const uxFile = (repo, key) => path.join(repo, 'docs', 'ux', `${key.toLowerCase()}.md`);
const flowFile = (repo, key) => path.join(DIR(repo), `${key.toUpperCase()}.json`);

/** What one ticket's analysis is made from, with a hash per source to tell when it went stale. */
function ticketInputs(repo, key) {
  const ticketText = read(ticketFile(repo, key));
  const ux = read(uxFile(repo, key));
  const jira = jiraIssues(repo).find((i) => i.key === key.toUpperCase()) ?? null;
  const domainText = read(path.join(DIR(repo), 'domain.json'));
  return {
    ticketText, ux, jira, domainText,
    hashes: { ticket: hash(ticketText), ux: hash(ux), jira: hash(jira && JSON.stringify(jira)), domain: hash(domainText) },
  };
}
const SOURCE_NAME = { ticket: 'the ticket file', ux: 'the UX doc', jira: 'Jira', domain: 'the map of the work' };

/** Every saved analysis of this repo, keyed by ticket. */
function all(repo) {
  const out = {};
  try {
    for (const f of fs.readdirSync(DIR(repo))) {
      if (!/^[A-Z]+-\d+\.json$/.test(f)) continue;
      const a = readJson(path.join(DIR(repo), f));
      if (a?.key) out[a.key] = a;
    }
  } catch { /* no folder yet */ }
  return out;
}

/** Where one ticket stands, for the tab: the state of docs/user-flow-v2.md section 5. */
function status(repo, key) {
  const domain = readJson(path.join(DIR(repo || '/nonexistent'), 'domain.json'));
  if (!repo) return { state: 'no-repo', domain: null, analysis: null, changed: [] };
  const analysis = readJson(flowFile(repo, key));
  const base = { domain, analysis, changed: [], hasUx: !!read(uxFile(repo, key)), hasTicket: !!read(ticketFile(repo, key)) };
  if (!domain) return { ...base, state: 'needs-domain' };
  if (!analysis) return { ...base, state: 'not-analysed' };
  const now = ticketInputs(repo, key).hashes;
  const changed = Object.keys(now).filter((k) => (analysis.inputs?.[k] ?? '') !== now[k]).map((k) => SOURCE_NAME[k]);
  if (changed.length) return { ...base, state: 'stale', changed };
  if (analysis.kind !== 'flow') return { ...base, state: 'no-flow' };
  if (analysis.questions?.some((q) => q.changesFlow)) return { ...base, state: 'needs-answers' };
  return { ...base, state: 'analysed' };
}

const DOMAIN_SHAPE = `{
  "version": 1,
  "title": "short name of the work, e.g. Commercial claims",
  "roles": ["Customer", "..."],
  "stages": [
    { "id": "order", "title": "Place an order", "steps": [
      { "id": "order-capture", "title": "Fill in the order", "roles": ["Customer"], "route": "/order", "domain": "area of the work in plain words, e.g. Financials" }
    ] }
  ],
  "sources": ["what each part came from, in words"]
}`;

const TICKET_SHAPE = `{
  "key": "PROJ-12345",
  "kind": "${KINDS.join(' | ')}",
  "kindWhy": "one line: why this kind (only when kind is not flow, say where people meet it)",
  "summary": "one line: what this ticket changes in the work",
  "anchors": [ { "step": "a step id from the map", "change": "${CHANGES.join(' | ')}", "what": "what changes at that step", "source": "AC-02 | description | UX doc: Journey | route /dashboard", "confidence": "stated | assumed" } ],
  "flows": [ { "type": "${FLOW_TYPES.join(' | ')}", "title": "short title", "where": "screen or route",
    "nodes": [ { "id": "n1", "text": "what happens, in the person's words", "shape": "step | decision | terminal", "role": "who does it", "route": "/route", "change": "new | changed | same | removed", "acs": ["AC-01"], "source": "AC-01", "confidence": "stated | assumed" } ],
    "edges": [ { "from": "n1", "to": "n2", "label": "only for a way out of a decision" } ] } ],
  "beforeAfter": { "summary": "e.g. 2 steps fewer for the user, 1 new decision", "before": ["how the work went before, short"], "after": ["how it goes now, short"] },
  "gaps": [ { "text": "what nobody wrote down (a step without an AC, a decision with no outcome for no rights, empty data, an error, many items at once, a role named but given no step)", "step": "map step id or flow box id", "question": "the question to ask the BA or PO, ready to paste" } ],
  "questions": [ { "text": "an open question already known", "step": "map step id or flow box id", "changesFlow": true } ]
}`;

class FlowAnalysis {
  constructor(agents, send) {
    this.agents = agents; // AgentManager: cost ledger and tally
    this.send = send; // (event) => void, to the window
    this.running = null; // { key, abort }
  }

  /** One fresh Claude turn with no tools; JSON back, checked, one retry with the reasons. */
  async ask({ key, label, system, prompt, check, progress }) {
    const exe = claudePath();
    if (!exe) throw Object.assign(new Error('Claude Code is not installed on this machine.'), { code: 'no-claude' });
    const { query } = await import('@anthropic-ai/claude-agent-sdk');
    const abort = new AbortController();
    this.running = { key, abort };
    let ask = prompt;
    let spent = 0;
    try {
      for (let round = 1; round <= 2; round++) {
        progress(round === 1 ? 'thinking' : 'fixing', round === 1 ? 'Claude is reading it and placing it on the map' : 'The answer missed a rule; Claude fixes it once');
        const tally = this.agents.tally();
        const at = new Date().toISOString();
        let text = '';
        const q = query({
          prompt: ask,
          options: {
            cwd: this.agents.repo, pathToClaudeCodeExecutable: exe, env: cleanEnv(), abortController: abort,
            tools: [], maxTurns: 2, settingSources: ['user'], mcpServers: {}, strictMcpConfig: true, model: MODEL, systemPrompt: system, // ['user'] carries the gateway's model names (MEMORY: [] picks a model the gateway refuses)
          },
        });
        for await (const m of q) {
          AgentManager.feed(tally, m);
          if (m.type === 'assistant') text += (m.message?.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('');
          if (m.type === 'result') {
            spent += m.total_cost_usd ?? 0;
            const row = await this.agents.record(tally, { at, roomId: `flow-${key}`, room: 'User flow', prompt: label, hint: 'flow', ticket: key === 'domain' ? '' : key, model: MODEL, durationMs: m.duration_ms, turns: m.num_turns, outcome: m.subtype === 'success' ? 'ok' : 'error' }, m.total_cost_usd);
            if (row) this.send({ t: 'cost', key, row });
            if (m.subtype !== 'success') throw new Error((m.errors ?? []).join(' ') || 'Claude stopped before it answered.');
          }
        }
        let data;
        let problems;
        try { data = jsonFrom(text); problems = check(data); } catch { problems = ['The answer was not one JSON object.']; }
        if (!problems.length) return { data, spent };
        if (round === 2) throw Object.assign(new Error(`The answer still breaks ${problems.length} rule${problems.length === 1 ? '' : 's'}: ${problems.slice(0, 4).join(' ')}`), { code: 'invalid', problems });
        ask = `${prompt}\n\nYour last answer broke these rules. Send the whole JSON again with them fixed:\n- ${problems.slice(0, 20).join('\n- ')}`;
      }
    } finally {
      this.running = null;
    }
    throw new Error('unreachable');
  }

  stop() { if (this.running) { this.stopAsked = true; this.running.abort.abort(); } }

  /** Build the map of the work for the whole project (once; the designer reviews it). */
  async buildDomain(repo) {
    const key = 'domain';
    const progress = (id, text) => this.send({ t: 'step', key, id, text });
    try {
      progress('read', 'Reading the routes, the ticket files, the epics and the screens');
      const tickets = readJson(path.join(repo, 'public', 'tickets', 'index.json'))?.tickets ?? [];
      const issues = jiraIssues(repo);
      const epics = [...new Set(issues.filter((i) => i.type === 'Epic').map((i) => i.title))].slice(0, 220); // titles only: no team, no other-project keys
      const frames = readJson(path.join(repo, 'docs', 'ux', 'screen-frames.json'))?.cases ?? {};
      const screens = [...new Map(Object.values(frames).map((c) => [c.route, `${c.route}: ${c.heading ?? ''}${c.sections?.length ? ` [${c.sections.join('; ')}]` : ''}`])).values()];
      const uxTitles = fs.readdirSync(path.join(repo, 'docs', 'ux')).filter((f) => f.endsWith('.md')).map((f) => (read(path.join(repo, 'docs', 'ux', f)) ?? '').split('\n')[0].replace(/^#\s*/, ''));
      const notes = read(path.join(DIR(repo), 'domain-notes.md'));
      const prompt = [
        'Build one map of the real work this prototype serves: the whole life of the thing (for claims: from the first notice of loss to closing and reopening), in stages, each stage with its steps, who does each step, and the prototype route where it happens when there is one.',
        'Every ticket of the project will be placed on this map later, so cover the whole life, not only what the prototype shows today. Steps are things a person or the system does, in a few words. 6 to 10 stages, 3 to 8 steps each. Step ids are short kebab-case and unique.',
        'Use roles, never a person\'s name. "domain" is the area of the work in plain words (for example Financials), never a team name. ' + NO_EM,
        `\nShape (JSON only, nothing else):\n${DOMAIN_SHAPE}`,
        `\nPrototype routes:\n${routes(repo).join('\n')}`,
        `\nScreens (route: heading [sections]):\n${screens.join('\n')}`,
        `\nTicket files in the prototype (id, module, title):\n${tickets.map((t) => `${t.id} | ${t.module} | ${t.title}`).join('\n')}`,
        `\nUX docs:\n${uxTitles.join('\n')}`,
        `\nEpic titles in Jira:\n${epics.join('\n')}`,
        notes ? `\nNotes from the designer (these win):\n${clip(notes, 6000)}` : '',
      ].join('\n');
      const { data, spent } = await this.ask({
        key, label: 'Build the map of the work', prompt, check: (d) => [...checkDomain(d), ...leaks(d, forbidden(repo))], progress,
        system: 'You map how real work flows, for designers who are not developers. You answer with one JSON object and nothing else.',
      });
      progress('write', 'Writing docs/ux/flows/domain.json');
      const out = { ...data, version: 1, builtAt: new Date().toISOString(), model: MODEL, costUsd: Math.round(spent * 1000) / 1000 };
      fs.mkdirSync(DIR(repo), { recursive: true });
      fs.writeFileSync(path.join(DIR(repo), 'domain.json'), `${JSON.stringify(out, null, 2)}\n`);
      this.send({ t: 'done', key, spent });
      return { ok: true };
    } catch (e) {
      return this.failed(key, e);
    }
  }

  /** Analyse one ticket onto the map. Keeps what the designer changed (overrides). */
  async analyse(repo, key) {
    key = key.toUpperCase();
    const progress = (id, text) => this.send({ t: 'step', key, id, text });
    try {
      progress('read', 'Reading the ticket file, its ACs and design notes, the UX doc and Jira');
      const inp = ticketInputs(repo, key);
      const domain = inp.domainText ? JSON.parse(inp.domainText) : null;
      if (!domain) throw Object.assign(new Error('There is no map of the work yet. Build it first.'), { code: 'needs-domain' });
      if (!inp.ticketText && !inp.ux && !inp.jira) throw new Error('Loom found nothing about this ticket: no ticket file, no UX doc, nothing in the Jira snapshot.');
      const t = inp.ticketText ? JSON.parse(inp.ticketText) : null;
      const acs = (t?.acceptanceCriteria ?? []).map((a) => `${a.id} [${a.buildStatus ?? '?'}] route ${a.howToTest?.route ?? '?'}: ${a.statement}\n  ${clip(String(a.plainStatement ?? '').replace(/\s+/g, ' '), 700)}`);
      const notes = (t?.designNotes ?? []).map((n) => `${n.id} (${n.status}${n.acs?.length ? `, ${n.acs.join(' ')}` : ''}): ${clip(n.text, 300)}`);
      progress('map', 'Putting the map of the work beside it');
      const map = domain.stages.map((s) => `${s.id} ${s.title}\n${s.steps.map((x) => `  ${x.id}: ${x.title}${x.roles?.length ? ` (${x.roles.join(', ')})` : ''}${x.route ? ` ${x.route}` : ''}`).join('\n')}`).join('\n');
      const others = Object.values(all(repo)).filter((a) => a.key !== key).map((a) => `${a.key}: ${(a.anchors ?? []).map((x) => `${x.step} (${x.change})`).join(', ')}`);
      const prompt = [
        `Analyse ticket ${key} for a designer. Answer: where in the real work it sits (anchors on the map), what it changes there, how the work goes before and after, which AC proves which part, what is still unknown, and what nobody wrote down (gaps).`,
        `If the ticket has no user flow, say which kind it is (${KINDS.filter((k) => k !== 'flow').join(', ')}), leave flows empty, and still anchor it where people meet it (a visual ticket: the screens it touches; data: where the data shows up; research: the step waiting for the answer). Never invent a flow to fill the page.`,
        'Each flow: only the types that really exist for this ticket. Boxes in the person\'s words. Every anchor and box says its source (an AC id, the description, a line of the UX doc, a route) and whether it is stated there or assumed by you. Prefer fewer, true boxes.',
        'Use roles, never a person\'s name. ' + NO_EM,
        `\nShape (JSON only, nothing else):\n${TICKET_SHAPE}`,
        `\nMap of the work (stage, then step id: title (roles) route):\n${map}`,
        `\nPrototype routes:\n${routes(repo).join(' ')}`,
        t ? `\nTicket file: ${t.title} (module ${t.module}, epic ${t.epicId ?? '?'})\nPages: ${(t.pages ?? []).map((p) => (typeof p === 'string' ? p : p.route ?? p.name ?? '')).join(', ')}\nACs:\n${acs.join('\n')}\nDesign notes:\n${notes.join('\n')}` : '\nNo ticket file in the prototype.',
        inp.jira ? `\nJira: ${inp.jira.title} | ${inp.jira.type} | ${inp.jira.status} ` : '\nNot in the Jira snapshot.',
        inp.ux ? `\nUX doc docs/ux/${key.toLowerCase()}.md:\n${clip(inp.ux, 24000)}` : '\nNo UX doc.',
        others.length ? `\nOther tickets already on the map (key: step (change)):\n${others.join('\n')}` : '',
      ].join('\n');
      const { data, spent } = await this.ask({
        key, label: `Analyse the flow of ${key}`, prompt, check: (a) => [...checkTicket({ ...a, key }, domain), ...leaks(a, forbidden(repo))], progress,
        system: 'You analyse how a ticket changes real work, for designers who are not developers. You answer with one JSON object and nothing else.',
      });
      progress('write', `Writing docs/ux/flows/${key}.json`);
      const before = readJson(flowFile(repo, key));
      const out = { ...data, key, version: 1, analysedAt: new Date().toISOString(), model: MODEL, costUsd: Math.round(spent * 1000) / 1000, inputs: inp.hashes, overrides: before?.overrides ?? {} };
      fs.mkdirSync(DIR(repo), { recursive: true });
      fs.writeFileSync(flowFile(repo, key), `${JSON.stringify(out, null, 2)}\n`);
      this.send({ t: 'done', key, spent });
      return { ok: true };
    } catch (e) {
      return this.failed(key, e);
    }
  }

  failed(key, e) {
    const msg = String(e?.message ?? e);
    const asked = this.stopAsked;
    this.stopAsked = false;
    const code = e?.code ?? (asked ? 'stopped' : /auth|login|401|403/i.test(msg) ? 'auth' : /ENOTFOUND|ECONN|network|fetch failed/i.test(msg) ? 'network' : 'other');
    const words = {
      stopped: 'Stopped. Nothing was written.',
      auth: 'Claude Code is not signed in on this machine.',
      network: 'Loom could not reach Claude. Check the network or the VPN.',
    }[code] ?? msg.slice(0, 400);
    this.send({ t: 'failed', key, code, message: words });
    return { ok: false, code, message: words };
  }
}

/** Save what the designer changed, kept apart from Claude's answer so a new analysis never overwrites it. */
function saveOverrides(repo, key, overrides) {
  const f = flowFile(repo, key);
  const a = readJson(f);
  if (!a) return false;
  a.overrides = overrides ?? {};
  fs.writeFileSync(f, `${JSON.stringify(a, null, 2)}\n`);
  return true;
}

module.exports = { FlowAnalysis, status, all, saveOverrides, ticketInputs, routes, forbidden, leaks };
