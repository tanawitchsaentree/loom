// Claude inside Loom: one Agent SDK session per room, run in the prototype repo with the Claude
// Code already installed on this machine (company gateway login, no API key). Every step is
// told to the window in plain words; every change asks first; anything that leaves this machine
// always asks, even when the designer has said go.
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const { existsSync } = require('node:fs');

const SHOTS = path.join(os.tmpdir(), 'loom-shots');
const { Tally, kindOf, kindBefore, ticketIn, round } = require('./cost.cjs');
const { runFigmaJob, detect, matchable } = require('./figma-room.cjs');
const { Briefs, decide, withBrief, writeBrief, roomServer, capHook, SCOUT, LIMITS } = require('./room-brief.cjs');
/** Built-in tools a room gets (docs/cheap-runs.md C1). ToolSearch must stay: without it every MCP schema is loaded up front (measured 88k tokens). */
/** Loom tools that change something, so they do not run without a card. */
const LOOM_ASKS = new Set(['mcp__loom__git_push', 'mcp__loom__git_pull']);
const ROOM_TOOLS = ['Read', 'Edit', 'Write', 'Bash', 'Grep', 'Glob', 'Skill', 'Agent', 'AskUserQuestion', 'ExitPlanMode', 'ToolSearch', 'TodoWrite', 'WebFetch', 'NotebookEdit'];
/** The cap on one command when the room has not set one (docs/cost.md C1). */
const DEFAULT_CAP = Number(process.env.LOOM_DEFAULT_CAP) > 0 ? Number(process.env.LOOM_DEFAULT_CAP) : 2; // LOOM_DEFAULT_CAP: walk tests only
const OUTWARD = /git\s+push|npm\s+run\s+deploy|gh-pages|version-build[^\n]*--publish|proto:announce[^\n]*--send|workspace:confluence[^\n]*--send|\bgh\s+(pr|issue|release)\s+(create|comment|merge|edit)|curl\b[^\n]*-X\s*(POST|PUT|PATCH|DELETE)/i;
const CHANGES = new Set(['Edit', 'Write', 'NotebookEdit', 'MultiEdit']);

// One Go per task (docs/chat-flow.md). Before the Go, Claude may only look. After it, everything inside
// the fence runs without a card; only what leaves the machine, what is hard to undo and what is
// protected still asks, and the team Figma file and libraries are still refused.
/** Paths (relative to the repo) that always ask, even after Go. */
const PROTECTED = /^(\.git(\/|$)|\.githooks\/|package(-lock)?\.json$|scripts\/audit-|\.env|node_modules\/|\.claude\/settings)/;
/** Shell commands that are hard to undo or reach out. They always ask. */
const DANGER = /\brm\s+-[a-z]*[rf]|\bgit\s+(reset\s+--hard|clean|checkout\s+(--|\.)|restore\s+\.|stash\s+(drop|clear))|\bsudo\b|\bnpm\s+(i|install|ci|uninstall|update)\b|\bchmod\b|\bkill(all)?\b/i;
const READ_BASH = /^\s*(git (diff|show|log|status|branch|rev-parse|ls-files)\b|cat |ls\b|head |tail |wc |pwd\b|grep |rg |find |npm run (--silent )?audit:|node scripts\/audit-)/;
/** The machine's temp folders. Claude writes logs and use_figma script bodies there; it is never the repo. */
const SCRATCH = [...new Set(['/tmp', '/private/tmp', os.tmpdir(), require('node:fs').realpathSync(os.tmpdir())])];
const isScratch = (abs) => SCRATCH.some((d) => abs === d || abs.startsWith(`${d}/`));
const isReadBash = (cmd) => {
  const c = String(cmd).replace(/2>\/dev\/null/g, '').replace(/\|\s*(head|tail|wc|grep|sort|uniq)\b[^|;&>]*/g, '');
  return READ_BASH.test(c) && !/[;&|>`]|\$\(/.test(c);
};

// Figma: which files are which. Our Kit may be written (always after a press); the team file and the
// Allianz libraries are never written, so a write there is refused without asking.
const FIGMA_FILES = {
  EjNi6o8f17n4Xg9CbKpQ8N: { name: 'Claims Kit', write: true },
  SEaqxbB0mm9SixeyOP2G9D: { name: 'the team file', write: false },
  '9y6ELcWWB89H6SZct3UbKN': { name: 'NDBX Web library', write: false },
  tpV5MXk9BqKoWnPvKHH6Ny: { name: 'NDBX Icons library', write: false },
  lp7p5wPxcwF1IvsbLlSkW1: { name: 'A1 Components library', write: false },
};
/** Figma tools that only look. They run without a card. */
const FIGMA_READ = /^mcp__figma__(whoami|create_session|get_metadata|get_screenshot|get_design_context|search_design_system|get_libraries|get_variable_defs|get_figjam|get_comments|get_code_connect_map|get_motion_context)$/;
const FIGMA_WRITE = /^mcp__figma__(use_figma|create_new_file|generate_figma_design|upload_assets|add_code_connect_map|send_code_connect_mappings|create_branch|generate_diagram)$/;
/** figma-console tools that only look. */
const FIGMA_CONSOLE_READ = /^mcp__figma-console__figma_(get_|list_|search_|capture_|audit_|lint_|diagnose|resolve_)/;
const figmaFile = (input) => {
  const key = String(input?.fileKey ?? input?.file_key ?? '');
  return { key, ...(FIGMA_FILES[key] ?? { name: key ? `Figma file ${key}` : 'a new Figma file', write: true }) };
};

const LOOM_RULES = [
  'You are working for a designer inside Loom, a desktop console. The designer is not a developer.',
  'Answer in the language the designer writes in (Thai if they write Thai). Short, plain words, no jargon without its plain meaning. Never use an em dash.',
  'Shape every answer so the eye finds it (Loom draws each part differently): first line = the answer itself in one sentence (shown larger). Then only what helps: a table for anything compared, counted or priced (before/after, options, files, numbers); numbered steps for things to do in order; "- [x]" / "- [ ]" for done and still open; "> [!WARNING]" for a risk or something that did not work, "> [!TIP]" for a good-to-know, "> [!NOTE]" for context; "## " headings only when the answer has 3 or more parts. Every link as [name it by what it opens](url), never a bare URL; file paths and commands in `code`; **bold** only for the one or two words that matter. No wall of paragraphs.',
  'There is no Ask or Build mode. Decide from the message: a question gets an answer and no changes; a request to make or change something gets done. Do not ask which one it is, and do not ask for approval in words: Loom shows one Go card at your first change.',
  'Before you change any file, say in two or three lines what you will change and why.',
  'Every message starts with a "Context from Loom" block: the page, ticket, case and the part of the screen the designer points at, with its owner layer. Use it; do not ask for what it already says.',
  'Owner layers: L5 ours (may change), L2 team kit (needs the kit owner), L3 CHAMP shell and L4 other teams (copies only: make a proposal, never treat a change there as real), L1 NDBX library (locked), L6 prototype tools (not product), "?" owner not known (ask first).',
  'Do not stop to ask. When something is unclear but a safe choice exists, take it and end your answer with a line "Assumed: ..." that names it. Use AskUserQuestion only when a "?" owner changes what you would edit, or when the choice cannot be undone.',
  'Loom shows the designer one "Go" card at your first change. After Go, finish the whole task in one run: edit, run the repo checks, fix what they report, with no questions between steps.',
  'Figma screens in the Kit: a screen that has a route, fit-run.mjs and a baseline is matched by Loom itself (the "Match the prototype" button); never redo that by hand. For a screen Loom cannot match yet (Flow B in Loom docs/cheap-runs.md): send the scout to find the prototype route and the closest existing screen spec, then write its entry in scripts/figma-doc/specs.json screens[] (name, route, page, frame) and say what is still missing for Loom to match it (a fit part in scripts/figma-doc/fit/ and a baseline). Never paste a long Plugin API script into use_figma: put it in a file under scripts/figma-doc/ first. Stop at the baseline; do not chase single pixels round after round.',
  'Searching across several files or folders: hand it to the scout agent (Agent tool, subagent_type "scout"); it reads and returns a short summary, which keeps this conversation small.',
  'At the end of any Figma job, show the result: get_screenshot of the frame you changed, and its Figma link (https://www.figma.com/design/<fileKey>/?node-id=<id with - instead of :>). Say in one line what changed and how many mismatches are left.',
  'Write scratch files (logs, script bodies) only under /tmp. That needs no card.',
  'Never deploy, push, or send anything to Jira, Confluence or GitHub unless the designer asked for exactly that.',
  'To see where the work is or to push, use mcp__loom__git_sync, mcp__loom__git_push_preview and mcp__loom__git_push (Loom names each destination, blocks Jira data and names going to a public one, and shows the designer the push card). Never force push and never push tags. If the destination is unclear, push to the remote the branch tracks; never pick the public one by guess.',
  'If you cannot do something or do not know, say so plainly and say what you can do instead.',
  'Loom shows the designer what you are doing from the description of each Bash call. Always give Bash a description that a designer understands, in the designer\'s language, saying what you look at and why (for example "อ่าน ticket BMPCC-22666 ใน Jira ว่า PO ขออะไร"), never the command itself.',
].join('\n');

const home = os.homedir();
const claudePath = () => [path.join(home, '.local', 'bin', 'claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude'].find((p) => existsSync(p));

/** The parent's Claude Code session variables would make the child think it is nested; drop them. */
function cleanEnv() {
  const env = { ...process.env, PATH: `${path.join(home, '.local', 'bin')}:${process.env.PATH ?? ''}` };
  for (const k of Object.keys(env)) if (k === 'CLAUDECODE' || k.startsWith('CLAUDE_CODE_')) delete env[k];
  // Claude Code finds the gateway sign-in by user name: without USER it says "Not signed in" (seen 2026-12-09).
  const me = (() => { try { return require('node:os').userInfo().username; } catch { return ''; } })();
  if (!env.USER && me) env.USER = me;
  if (!env.LOGNAME && me) env.LOGNAME = me;
  // The gateway's model names live in ~/.claude/settings.json "env". Rooms load project settings only,
  // so without this a fresh Loom asks for a model the gateway refuses (seen 2026-12-09). Only the
  // model and provider keys are taken; never hooks or MCP servers from user settings.
  try {
    const user = JSON.parse(require('node:fs').readFileSync(path.join(home, '.claude', 'settings.json'), 'utf8')).env ?? {};
    for (const [k, v] of Object.entries(user)) if (/^(ANTHROPIC_|AWS_|CLAUDE_CODE_USE_)/.test(k) && env[k] == null && typeof v === 'string') env[k] = v;
  } catch { /* no user settings */ }
  return env;
}

/** A command without the "cd <repo> &&" in front, with the repo path dropped. */
function plainCommand(repo, cmd) {
  const c = String(cmd ?? '').trim().replace(/^cd\s+("[^"]*"|'[^']*'|\S+)\s*&&\s*/, '');
  return c.split(`${repo}/`).join('').split(repo).join('.');
}
/** The file a shell command writes to, when it plainly does. */
function writesTo(cmd) {
  const first = String(cmd).split(/&&|;|\|\|/)[0] ?? '';
  const out = /(?:>>?|\btee(?:\s+-a)?)\s+("[^"]+"|'[^']+'|[^\s;&|]+)/.exec(cmd);
  if (out) return out[1].replace(/^["']|["']$/g, '');
  const m = /^\s*(sed\s+-i|rm|mv|cp)\b(.*)$/.exec(first);
  if (!m) return '';
  const args = m[2].match(/"[^"]*"|'[^']*'|\S+/g)?.filter((t) => !t.startsWith('-') && t !== "''") ?? [];
  const f = m[1].startsWith('sed') || m[1] === 'mv' || m[1] === 'cp' ? args[args.length - 1] : args[0];
  return (f ?? '').replace(/^["']|["']$/g, '');
}

/** The repo path as the disk sees it (/tmp is /private/tmp on a Mac), so a file is judged inside or outside correctly. */
function realRepo(repo) {
  try { return require('node:fs').realpathSync(repo); } catch { return repo; }
}
function rel(repo, p) {
  if (!p) return '';
  for (const root of [repo, realRepo(repo)]) {
    const r = path.relative(root, String(p));
    if (!r.startsWith('..')) return r;
  }
  return String(p);
}

/** A file, in a designer's words: what it is for, not where it lives. */
function fileWords(r) {
  const p = String(r ?? '');
  const base = path.basename(p);
  const name = base.replace(/\.(component\.)?(spec\.)?(html|scss|css|ts|json|md|mjs|cjs|js)$/, '').replace(/[-_.]+/g, ' ').trim();
  if (/(^|\/)public\/tickets\//.test(p)) return `the ticket ${base.replace(/\.json$/, '')}`;
  if (/(^|\/)(CLAUDE|PROJECT)\.md$/.test(p) || /(^|\/)\.claude\//.test(p)) return 'the project rules';
  if (/(^|\/)docs\/(lessons|design-taste|recurring-failures)\.md$/.test(p)) return `the team notes (${name})`;
  if (/(^|\/)core\/mock\//.test(p)) return `the sample data (${name})`;
  if (/(^|\/)scripts\/audit-/.test(p)) return `the check ${name.replace(/^audit /, '')}`;
  if (/\.spec\.ts$/.test(p)) return `the tests for ${name}`;
  if (/\.html$/.test(p)) return `how ${name} is laid out`;
  if (/\.s?css$/.test(p)) return `how ${name} is styled`;
  if (/\.ts$/.test(p)) return `how ${name} works`;
  if (/\.md$/.test(p)) return `the notes in ${base}`;
  return base || 'a file';
}

/** A shell command, in a designer's words, when Claude gave no description. Never the command itself:
 *  it means nothing to a designer and can name secret files. */
function commandWords(cmd) {
  const parts = String(cmd).split(/&&|\|\||;|\|/).map((x) => x.trim()).filter(Boolean)
    .filter((x) => !/^(cd|export|set|source)\b/.test(x) && !/^[A-Za-z_][A-Za-z0-9_]*=/.test(x));
  const main = parts[0] ?? '';
  const url = /https?:\/\/[^\s"'<>]+/.exec(String(cmd))?.[0] ?? '';
  if (/^(curl|wget)\b/.test(main) || (url && /\bcurl\b/.test(cmd))) {
    const key = /[A-Z][A-Z0-9]+-\d+/.exec(url)?.[0];
    if (/jira|jmp\./i.test(url)) return key ? `Reading Jira ticket ${key}` : 'Reading Jira';
    if (/confluence|wiki/i.test(url)) return 'Reading a Confluence page';
    if (/figma/i.test(url)) return 'Reading Figma';
    if (/github/i.test(url)) return 'Reading GitHub';
    try { return url ? `Reading ${new URL(url).host}` : 'Reading a web page'; } catch { return 'Reading a web page'; }
  }
  const w = main.split(/\s+/);
  const file = w.slice(1).filter((t) => !t.startsWith('-') && /[./]/.test(t)).pop();
  if (w[0] === 'git') {
    if (/^(log|show|blame)$/.test(w[1])) return 'Looking at what changed before';
    if (w[1] === 'diff') return 'Looking at what changed';
    if (w[1] === 'status') return 'Checking which files changed';
    return 'Looking at the history';
  }
  if (w[0] === 'npm' || w[0] === 'npx') {
    const script = w[1] === 'run' ? w.find((t, i) => i > 1 && !t.startsWith('-')) ?? '' : w[1] ?? '';
    if (script === 'pre-commit') return 'Running the repo checks';
    if (script.startsWith('audit:')) return `Running the check ${script.slice(6).replace(/-/g, ' ')}`;
    if (/build|^ng$/.test(script)) return 'Building the app';
    if (/test/.test(script)) return 'Running the tests';
    return script ? `Running ${script.replace(/[:-]/g, ' ')}` : 'Running a project task';
  }
  if (w[0] === 'node') return file ? `Running the script ${path.basename(file).replace(/\.[cm]?js$/, '')}` : 'Running a small script';
  if (/^(python3?|ruby|perl)$/.test(w[0])) return 'Running a small script';
  if (/^(grep|rg|ag|ugrep)$/.test(w[0])) return 'Searching the code';
  if (/^(ls|find|tree|fd)$/.test(w[0])) return 'Looking at the files';
  if (/^(cat|head|tail|less|wc|sed|awk|jq)$/.test(w[0])) return file ? `Reading ${fileWords(file)}` : 'Reading a file';
  if (/^(open)$/.test(w[0])) return 'Opening something on your machine';
  return 'Running a command';
}

/** What a tool call is, in a designer's words. */
function describe(repo, tool, input) {
  const i = input ?? {};
  switch (tool) {
    case 'Read': return String(i.file_path ?? '').startsWith(SHOTS) ? 'Looking at your screenshot' : `Reading ${fileWords(rel(repo, i.file_path))}`;
    case 'Grep': return /^[\w\s-]{2,40}$/.test(String(i.pattern ?? '')) ? `Looking for where "${i.pattern}" is used` : 'Searching the code';
    case 'Glob': return 'Looking for the right files';
    case 'Edit': case 'MultiEdit': return `Changing ${fileWords(rel(repo, i.file_path))}`;
    case 'Write': return `Writing ${fileWords(rel(repo, i.file_path))}`;
    case 'NotebookEdit': return `Changing ${fileWords(rel(repo, i.notebook_path))}`;
    case 'Bash': {
      if (i.description) return String(i.description);
      const cmd = plainCommand(repo, i.command);
      const file = writesTo(cmd);
      return file ? `Changing ${fileWords(rel(repo, file))}` : commandWords(cmd);
    }
    case 'WebFetch': return `Reading ${i.url ?? 'a web page'}`;
    case 'WebSearch': return `Searching the web for "${i.query ?? ''}"`;
    case 'TodoWrite': return 'Writing down the steps';
    case 'Task': case 'Agent': return `Asking a helper: ${i.description ?? ''}`;
    case 'ExitPlanMode': return 'Plan ready';
    case 'AskUserQuestion': return 'Has a question for you';
    case 'ToolSearch': return 'Getting the tools it needs';
    default: {
      if (tool.startsWith('mcp__figma__')) {
        const f = FIGMA_FILES[String(i.fileKey ?? '')]?.name ?? 'Figma';
        const what = tool.slice(12);
        if (what === 'use_figma') return `Running a script in ${f}`;
        if (what === 'create_session') return `Opening ${f}`;
        if (what === 'get_screenshot') return `Looking at a picture of ${f}`;
        if (what === 'whoami') return 'Checking the Figma login';
        return `Figma: ${what.replace(/_/g, ' ')} in ${f}`;
      }
      return tool;
    }
  }
}

class AgentManager {
  constructor(repo, send, book, estimate) {
    this.repo = repo;
    this.send = send; // (roomId, event) => void
    this.book = book ?? null; // CostBook (electron/cost.cjs): one ledger line per command
    this.estimate = estimate ?? (() => null); // kind => { n, median, p90 } from past commands
    this.rooms = new Map(); // roomId -> { q, abort }
    this.pending = new Map(); // reqId -> resolve
    this.seq = 0;
    this.adjusts = new Map(); // adjId -> AbortController
    this.modelList = null;
    this.undos = new Map(); // undoId -> Map(file -> original content)
  }

  /** The rooms' briefs (docs/cheap-runs.md C2), kept in Loom's data folder. */
  briefStore() { if (!this.briefs && this.dataDir) this.briefs = new Briefs(this.dataDir); return this.briefs ?? null; }

  /** A fresh cost tally for one command. */
  tally(opts = {}) {
    if (!this.book) return null;
    return new Tally(this.book.cfg, { describe: (n, i) => describe(this.repo, n, i), ...opts });
  }
  /** Feed one SDK message to a tally. */
  static feed(tally, m) {
    if (!tally) return;
    if (m.type === 'assistant') tally.assistant(m.message, !!m.parent_tool_use_id);
    else if (m.type === 'user' && Array.isArray(m.message?.content)) tally.results(m.message.content, !!m.parent_tool_use_id);
    else if (m.type === 'system' && m.subtype === 'compact_boundary') tally.compacted();
  }
  /**
   * Write one ledger line. `total` is what the SDK says this command cost (null when it cannot say,
   * e.g. a resumed session whose earlier total Loom never saw): then the split's own sum is used and marked.
   */
  async record(tally, meta, total) {
    if (!tally || !this.book || !tally.size) return null;
    const s = tally.summary(total);
    const row = {
      v: 1, id: `c${Date.now()}${Math.round(Math.random() * 1e4)}`, at: meta.at, src: 'loom', roomId: meta.roomId, room: meta.room ?? '',
      sessionId: meta.sessionId ?? '', project: this.repo ? path.basename(this.repo) : '', cwd: this.repo ?? '',
      prompt: String(meta.prompt ?? '').replace(/\s+/g, ' ').trim().slice(0, 120), kind: kindOf(s, meta.hint), ticket: meta.ticket ?? '',
      model: s.model || meta.model || '', usd: s.usd, sessionTotal: meta.sessionTotal, by: s.by, tokens: s.tokens, models: s.models,
      durationMs: meta.durationMs ?? 0, turns: meta.turns ?? s.turns, steps: s.steps.slice(0, 3), redraws: s.redraws, figma: s.figma,
      outcome: meta.outcome ?? 'ok', cap: meta.cap ?? null, ...(s.context ? { ctx: s.context } : {}), ...(meta.brief ? { brief: meta.brief } : {}), ...(total == null ? { estimated: true } : {}), ...(s.scaled ? { scaled: s.scaled } : {}),
    };
    try { await this.book.append(row); } catch { /* the window still gets the numbers */ }
    return row;
  }

  /** The models this machine's Claude Code offers (its own list, through the gateway). */
  async models() {
    if (this.modelList) return this.modelList;
    const exe = claudePath();
    if (!exe) return [];
    const { query } = await import('@anthropic-ai/claude-agent-sdk');
    let release;
    const hold = new Promise((r) => (release = r));
    const abort = new AbortController();
    const q = query({ prompt: (async function* () { await hold; })(), options: { cwd: this.repo, pathToClaudeCodeExecutable: exe, env: cleanEnv(), abortController: abort, settingSources: ['user'], mcpServers: {}, strictMcpConfig: true } });
    try {
      const list = await Promise.race([
        q.supportedModels(),
        new Promise((_, no) => setTimeout(() => no(new Error('Claude Code did not answer within 20 seconds.')), 20000)),
      ]);
      this.modelList = list.map((m) => ({ value: m.value, name: m.value === 'default' ? 'Default' : m.displayName, resolved: m.resolvedModel ?? '', description: m.description ?? '' }));
      return this.modelList;
    } finally {
      release();
      abort.abort();
    }
  }

  /**
   * Rewrite one answer in place: no tools, no files, one turn. The room's session is not touched;
   * the kept version is told to the session with the next message.
   */
  async adjust(roomId, adjId, { original, how, part, model }) {
    const exe = claudePath();
    if (!exe) { this.send(roomId, { t: 'adjust-error', adjId, code: 'no-claude', message: 'Claude Code is not installed on this machine.' }); return; }
    const { query } = await import('@anthropic-ai/claude-agent-sdk');
    const abort = new AbortController();
    this.adjusts.set(adjId, abort);
    const ask = part
      ? `Change only this part of the answer: <part>${part}</part>\nHow: ${how}\nKeep every other word of the answer exactly as it is.`
      : `How to change it: ${how}\nMake the change fully, so the difference is clear at a glance (shorter means clearly shorter, about half). Keep the facts true, keep file names and ticket keys, and keep the language unless the change is about language.`;
    const prompt = `This is an answer you wrote for a designer:\n<answer>\n${original}\n</answer>\n\n${ask}\n\nWrite the whole new answer and nothing else: no intro, no note about what you changed.`;
    let text = '';
    const tally = this.tally();
    const at = new Date().toISOString();
    try {
      const q = query({
        prompt,
        options: {
          cwd: this.repo, pathToClaudeCodeExecutable: exe, env: cleanEnv(), abortController: abort,
          tools: [], maxTurns: 2, settingSources: ['user'], mcpServers: {}, strictMcpConfig: true, includePartialMessages: true,
          systemPrompt: 'You rewrite your own earlier answer for a designer who is not a developer. Plain words. Never use an em dash. Keep the shape Loom draws: the answer in the first line, tables for comparisons and numbers, numbered steps, > [!WARNING] / > [!TIP] callouts, links as [name](url), `code` for paths.',
          ...(model && model !== 'default' ? { model } : {}),
        },
      });
      for await (const m of q) {
        AgentManager.feed(tally, m);
        if (m.type === 'result') {
          const row = await this.record(tally, { at, roomId, prompt: `Adjust: ${how}`, hint: 'adjust', ticket: ticketIn(original), model, durationMs: m.duration_ms, turns: m.num_turns, outcome: m.subtype === 'success' ? 'ok' : 'error' }, m.total_cost_usd);
          if (row) this.send(roomId, { t: 'cost-side', row });
        }
        if (m.type === 'stream_event') {
          const e = m.event;
          if (e?.type === 'content_block_delta' && e.delta?.type === 'text_delta') { text += e.delta.text; this.send(roomId, { t: 'adjust-delta', adjId, text: e.delta.text }); }
        } else if (m.type === 'assistant' && !text) {
          text = (m.message?.content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('');
        } else if (m.type === 'result' && m.subtype !== 'success') {
          throw new Error((m.errors ?? []).join(' ') || 'Claude could not rewrite it.');
        }
      }
      this.send(roomId, { t: 'adjust-done', adjId, text: text.trim() });
    } catch (err) {
      const msg = String(err?.message ?? err);
      this.send(roomId, abort.signal.aborted ? { t: 'adjust-stopped', adjId } : { t: 'adjust-error', adjId, code: /auth|login|401|403/i.test(msg) ? 'auth' : /ENOTFOUND|ECONN|network|fetch failed/i.test(msg) ? 'network' : 'other', message: msg.slice(0, 300) });
    } finally {
      this.adjusts.delete(adjId);
    }
  }

  stopAdjust(adjId) { this.adjusts.get(adjId)?.abort(); }

  /**
   * Self-review after a Build changed files: a second Claude that can only read, looking for what is
   * wrong from small to large, plus what is worth remembering. It never edits; the room decides what
   * to do with the findings.
   */
  async review(roomId, reviewId, { files, request, model }) {
    const exe = claudePath();
    if (!exe || !this.repo) { this.send(roomId, { t: 'review-error', reviewId, message: !exe ? 'Claude Code is not installed.' : 'No prototype folder picked yet.' }); return; }
    const { query } = await import('@anthropic-ai/claude-agent-sdk');
    const abort = new AbortController();
    this.adjusts.set(reviewId, abort);
    const READ = new Set(['Read', 'Grep', 'Glob', 'ToolSearch']);
    const SAFE_BASH = /^\s*(git (diff|show|log|status)|cat |ls |head |tail |wc |npm run --silent audit:[\w-]+|node scripts\/audit-[\w-]+\.mjs|node tools\/rhythm\.mjs)/;
    const canUseTool = async (tool, input) => {
      if (READ.has(tool)) return { behavior: 'allow', updatedInput: input };
      if (tool === 'Bash' && SAFE_BASH.test(String(input?.command ?? '')) && !/[;&|>]/.test(String(input?.command ?? '').replace(/2>\/dev\/null/g, ''))) return { behavior: 'allow', updatedInput: input };
      return { behavior: 'deny', message: 'The reviewer only reads. Do not change anything.' };
    };
    const prompt = [
      `Another Claude just made this change for a designer. What they asked: ${String(request ?? '').slice(0, 600)}`,
      `Files it changed: ${(files ?? []).join(', ')}`,
      'Review it. Read the diff (git diff -- <files>) and the files around it. Look from small to large:',
      '- small: typos, em dashes in screen text, raw colours or px, spacing or text sizes off the scale, missing aria labels, leftover debug code',
      '- medium: a pattern not copied from BLESSED.md or NDBX_RECIPES, NDBX misuse, a file over its size limit, duplicated code, mock data or STATE_VERSION, a check that would fail',
      '- large: changing something whose owner is not us (NDBX L1, shell L3, other teams L4), UX that contradicts the ticket ACs or docs/ux, missing states (empty, loading, error, long text, narrow screen)',
      'Also compare with docs/recurring-failures.md and docs/lessons.md if they exist: say when this repeats a known failure.',
      'For screen or UI changes, also read docs/design-taste.md if it exists and report anything that goes against what the designers said they like or hate (medium).',
      'Only report what you can point to (file and line). If it is right, say so; do not invent problems.',
      'Answer with ONE json block and nothing else:',
      '```json',
      '{"v":1,"kind":"review","findings":[{"level":"small|medium|large","file":"path","line":0,"problem":"plain words","fix":"plain words"}],"lessons":["a one-line lesson worth keeping, only if this mistake could happen again"],"good":"one line on what is right"}',
      '```',
    ].join('\n');
    let text = '';
    const tally = this.tally();
    const at = new Date().toISOString();
    try {
      const q = query({
        prompt,
        options: {
          cwd: this.repo, pathToClaudeCodeExecutable: exe, env: cleanEnv(), abortController: abort, canUseTool,
          permissionMode: 'default', settingSources: ['project'], mcpServers: {}, strictMcpConfig: true, maxTurns: 16,
          systemPrompt: { type: 'preset', preset: 'claude_code', append: 'You are a careful reviewer. You only read. Plain words for a designer. Never use an em dash.' },
          ...(model && model !== 'default' ? { model } : {}),
        },
      });
      for await (const m of q) {
        AgentManager.feed(tally, m);
        if (m.type === 'result') {
          const row = await this.record(tally, { at, roomId, prompt: `Review of ${(files ?? []).length} changed files`, hint: 'review', ticket: ticketIn(request), model, durationMs: m.duration_ms, turns: m.num_turns, outcome: m.subtype === 'success' ? 'ok' : 'error' }, m.total_cost_usd);
          if (row) this.send(roomId, { t: 'cost-side', row });
        }
        if (m.type === 'assistant') {
          for (const b of m.message?.content ?? []) {
            if (b.type === 'text') text = b.text;
            if (b.type === 'tool_use') this.send(roomId, { t: 'review-step', reviewId, text: describe(this.repo, b.name, b.input) });
          }
        } else if (m.type === 'result' && m.subtype === 'success' && m.result) text = m.result;
      }
      const raw = /```(?:json)?\s*(\{[\s\S]*\})\s*```/.exec(text)?.[1] ?? text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
      const out = JSON.parse(raw);
      this.send(roomId, { t: 'review-done', reviewId, findings: Array.isArray(out.findings) ? out.findings : [], lessons: Array.isArray(out.lessons) ? out.lessons : [], good: String(out.good ?? '') });
    } catch (err) {
      this.send(roomId, abort.signal.aborted ? { t: 'review-stopped', reviewId } : { t: 'review-error', reviewId, message: String(err?.message ?? err).slice(0, 300) });
    } finally {
      this.adjusts.delete(reviewId);
    }
  }

  async saveImage(base64) {
    await fs.mkdir(SHOTS, { recursive: true });
    const file = path.join(SHOTS, `shot-${Date.now()}-${Math.round(Math.random() * 1e6)}.png`);
    await fs.writeFile(file, Buffer.from(String(base64), 'base64'));
    return file;
  }

  answer(reqId, decision) {
    const resolve = this.pending.get(reqId);
    if (resolve) {
      this.pending.delete(reqId);
      resolve(decision);
    }
  }

  /** After a command: remember how big the session got, and fold the command into the room's brief (Haiku). */
  async foldRoom(roomId, { sessionId, ctx, ticket, message, answer, files, title }) {
    const briefs = this.briefStore();
    if (!briefs) return;
    await briefs.addSession(roomId, sessionId, this.repo);
    const old = briefs.get(roomId)?.brief ?? '';
    await briefs.set(roomId, { lastCtx: ctx?.max ?? 0, lastAt: Date.now(), ticket: ticket || briefs.get(roomId)?.ticket || '', sessionId });
    try {
      const b = await writeBrief({ exe: claudePath(), env: cleanEnv(), cwd: this.repo, old, message, answer, files, ticket });
      if (!b.text) return;
      await briefs.set(roomId, { brief: b.text, briefAt: Date.now() });
      const row = { v: 1, id: `c${Date.now()}${Math.round(Math.random() * 1e4)}`, at: new Date().toISOString(), src: 'loom', roomId, room: title ?? '', sessionId: '', project: this.repo ? path.basename(this.repo) : '', cwd: this.repo ?? '',
        prompt: 'Room brief', kind: 'brief', ticket: ticket ?? '', model: 'haiku', usd: round(b.usd), by: { helpers: round(b.usd) }, tokens: {}, models: {}, durationMs: 0, turns: 1, steps: [], redraws: 0, outcome: 'ok', cap: null };
      try { await this.book?.append(row); } catch { /* shown anyway */ }
      this.send(roomId, { t: 'cost-side', row });
    } catch { /* the next command resumes instead */ }
  }

  /** The "Match the prototype" button: the same Flow A, started from the Figma page. */
  async matchScreen(roomId, name, { title, go } = {}) {
    if (this.rooms.has(roomId)) throw new Error('This room is still working. Wait, or press Stop.');
    const screen = matchable(this.repo).find((s) => s.name === name);
    if (!screen) { this.send(roomId, { t: 'error', code: 'other', message: `Loom cannot match "${name}" by itself: it needs a route, fit-run.mjs and a baseline.` }); this.send(roomId, { t: 'ended' }); return; }
    return runFigmaJob(this, roomId, screen, { text: `Match ${name} in the Claims Kit to the prototype`, title, exe: claudePath(), env: cleanEnv(), dataDir: this.dataDir, shotsDir: SHOTS, go });
  }
  matchable() { return matchable(this.repo).map((s) => ({ name: s.name, baseline: s.baseline })); }

  async stop(roomId) {
    const r = this.rooms.get(roomId);
    if (!r) return;
    r.stopping = true;
    try { await r.q.interrupt(); } catch { r.abort.abort(); }
  }

  /** Put every file this task changed back as it was (created files are removed). */
  async undo(undoId) {
    const snaps = this.undos.get(undoId);
    if (!snaps) return { restored: 0, error: 'Loom no longer has the earlier copies (it was restarted).' };
    let restored = 0;
    for (const [file, content] of snaps) {
      try {
        if (content === null) await fs.rm(file, { force: true });
        else await fs.writeFile(file, content);
        restored += 1;
      } catch { /* keep going: report what was restored */ }
    }
    this.undos.delete(undoId);
    return { restored, total: snaps.size };
  }

  async start(roomId, { text, mode, context, shots, sessionId, model, kept, rules, go: goAlready, cap, title, roomKey }) {
    if (this.rooms.has(roomId)) throw new Error('This room is still working. Wait, or press Stop.');
    if (!this.repo) {
      this.send(roomId, { t: 'error', code: 'no-repo', message: 'No prototype folder is picked yet.' });
      this.send(roomId, { t: 'ended' });
      return;
    }
    const exe = claudePath();
    if (!exe) {
      this.send(roomId, { t: 'error', code: 'no-claude', message: 'Claude Code is not installed on this machine.' });
      return;
    }
    // Flow A (docs/cheap-runs.md): a Kit screen Loom can match by itself never starts a Claude session.
    const figmaScreen = !goAlready && this.dataDir ? detect(this.repo, text) : null;
    if (figmaScreen) return runFigmaJob(this, roomId, figmaScreen, { text, title, roomKey, ticket: ticketIn(roomKey, context, text), exe, env: cleanEnv(), dataDir: this.dataDir, shotsDir: SHOTS });
    const { query } = await import('@anthropic-ai/claude-agent-sdk');
    const abort = new AbortController();
    let go = !!goAlready; // the designer already said Go for this task (self-check rounds)
    const snaps = new Map(); // file -> original content, null when Claude created it
    const undoId = `u${++this.seq}`;
    this.undos.set(undoId, snaps);
    // What this command costs: counted as it runs, capped per command, written to the ledger at the end.
    const limit = cap === null ? null : typeof cap === 'number' && cap > 0 ? cap : DEFAULT_CAP;
    const ticket = ticketIn(roomKey, context, text);
    // Resume only while it is cheap; else start fresh with the room's brief (docs/cheap-runs.md C2).
    const briefs = this.briefStore();
    const last = briefs?.get(roomId) ?? null;
    const choice = decide({ sessionId, last, ticket });
    const fromBrief = !choice.resume && !!sessionId && !!last?.brief;
    if (!choice.resume) sessionId = undefined;
    if (fromBrief) this.send(roomId, { t: 'fresh', why: choice.why, brief: last.brief });
    const tally = this.tally({ resumed: !!sessionId, promptTokens: Math.round(`${context ?? ''}${text ?? ''}`.length / 3.5) });
    const startedAt = new Date().toISOString();
    let recorded = false, lastLive = 0;
    const live = (force) => {
      if (!tally || (!force && Date.now() - lastLive < 400)) return;
      lastLive = Date.now();
      this.send(roomId, { t: 'cost-live', usd: round(tally.compute().usd), cap: limit });
    };
    const ask = (event) => new Promise((resolve) => {
      const reqId = `r${++this.seq}`;
      this.pending.set(reqId, resolve);
      abort.signal.addEventListener('abort', () => this.answer(reqId, { allow: false, message: 'Stopped by the designer.' }));
      this.send(roomId, { ...event, reqId });
    });

    const canUseTool = async (tool, input) => {
      const summary = describe(this.repo, tool, input);
      if (tool === 'Read' && String(input?.file_path ?? '').startsWith(SHOTS)) return { behavior: 'allow', updatedInput: input };
      if (tool === 'AskUserQuestion') {
        const a = await ask({ t: 'question', questions: input?.questions ?? [] });
        return a.allow ? { behavior: 'allow', updatedInput: { ...input, answers: a.answers ?? {} } } : { behavior: 'deny', message: a.message || 'The designer did not answer.' };
      }
      if (tool === 'ExitPlanMode') {
        // One yes per task: a round that already has Go (self-check, review fixes) does not show the plan
        // again, and a yes to the plan is the Go, so no second card follows it.
        if (go) return { behavior: 'allow', updatedInput: input };
        const a = await ask({ t: 'plan', plan: String(input?.plan ?? '') });
        if (a.allow) go = true;
        return a.allow ? { behavior: 'allow', updatedInput: input } : { behavior: 'deny', message: a.message || 'Not yet. Keep planning, change nothing.' };
      }
      if (tool === 'ToolSearch' || FIGMA_READ.test(tool) || FIGMA_CONSOLE_READ.test(tool) || (tool.startsWith('mcp__loom__') && !LOOM_ASKS.has(tool))) return { behavior: 'allow', updatedInput: input };
      if (['WebFetch', 'WebSearch', 'TodoWrite', 'Task', 'Agent', 'Read', 'Grep', 'Glob', 'Skill', 'ReadMcpResourceTool', 'ListMcpResourcesTool'].includes(tool)) return { behavior: 'allow', updatedInput: input };
      const yes = { behavior: 'allow', updatedInput: input };
      const no = (a) => ({ behavior: 'deny', message: a.message || 'The designer said no.' });
      /** The one Go card of the task. */
      const goCard = async (figma) => {
        const a = await ask({ t: 'permission', go: true, tool, summary, detail: figma ? `The Claims Kit in Figma` : '', outward: false, change: true, figma, estimate: this.estimate(kindBefore({ figma: !!figma, change: true })), cap: limit });
        if (a.allow) go = true;
        return a.allow ? yes : no(a);
      };
      /** A card for the few things that always ask, with the reason in plain words. */
      const hardCard = async (why, detail, outward) => {
        const a = await ask({ t: 'permission', tool, summary, detail, outward, change: true, why });
        return a.allow ? yes : no(a);
      };
      // Push leaves the machine: always its own card, with what would go and where (even after Go).
      if (tool === 'mcp__loom__git_push') {
        const p = this.gitSync ? await this.gitSync.preview(input ?? {}) : { ok: false, message: 'Git is not ready.' };
        if (!p.ok) return { behavior: 'deny', message: p.message };
        if (p.blocked) return { behavior: 'deny', message: `Loom will not push this: ${p.why}${p.guard?.length ? ` (${p.guard.map((g) => `${g.file}: ${g.why}`).join('; ')})` : ''}` };
        return hardCard('', `Push ${p.commits.length} commit${p.commits.length === 1 ? '' : 's'} to ${p.remote.label}, branch ${p.branch}${p.remote.public ? ' (public)' : ''}:\n${p.commits.slice(0, 8).map((c) => `${c.sha} ${c.subject.slice(0, 90)}`).join('\n')}`, true);
      }
      // Pull changes files here: it is a change, so it needs the task's Go.
      if (tool === 'mcp__loom__git_pull') { if (!go) return goCard(); return yes; }

      if (tool.startsWith('mcp__figma__')) {
        const f = figmaFile(input);
        if (!f.write) return { behavior: 'deny', message: `Loom never writes to ${f.name}. Only the Claims Kit may be changed; read it with get_metadata or get_screenshot instead.` };
        const code = String(input?.code ?? input?.script ?? '');
        const detail = code ? code.slice(0, 1200) : JSON.stringify(input ?? {}).slice(0, 400);
        if (f.name !== 'Claims Kit') return hardCard(`This touches ${f.name}, not the Kit.`, detail, true);
        return go ? yes : goCard('Claims Kit');
      }
      // figma-console writes into whatever file is open in the desktop app; it gets the same one Go.
      if (tool.startsWith('mcp__figma-console__')) return go ? yes : goCard('Claims Kit');

      const command = tool === 'Bash' ? String(input?.command ?? '') : '';
      const plain = tool === 'Bash' ? plainCommand(this.repo, command) : '';
      const target = tool === 'Bash' ? writesTo(plain) : String(input?.file_path ?? input?.notebook_path ?? '');
      const abs = target ? path.resolve(this.repo, target) : '';
      const relPath = abs ? (rel(this.repo, abs) === abs ? `../${abs}` : rel(this.repo, abs)) : '';
      const detail = tool === 'Bash' ? plain : CHANGES.has(tool) ? rel(this.repo, target) : JSON.stringify(input ?? {}).slice(0, 400);

      if (tool === 'Bash') {
        if (OUTWARD.test(command)) {
          const r = await hardCard('', detail, true);
          // What leaves the machine runs in the foreground: a background deploy outlives the room, which
          // then says Done before the deploy is (seen 2026-12-09), and nothing checks what happened.
          return r.behavior === 'allow' && input?.run_in_background ? { ...r, updatedInput: { ...input, run_in_background: false, timeout: Math.max(Number(input.timeout) || 0, 600000) } } : r;
        }
        if (DANGER.test(command)) return hardCard('This is hard to undo or installs something.', detail, false);
        if (isReadBash(plain)) return yes;
      } else if (!CHANGES.has(tool)) {
        const a = await ask({ t: 'permission', tool, summary, detail, outward: false, change: false });
        return a.allow ? yes : no(a);
      }
      // Scratch files (logs, script bodies for use_figma) in the temp folder are not the repo: no card.
      // A repo that itself lives in the temp folder (test repos) is still the repo.
      if (abs && isScratch(abs) && relPath.startsWith('..')) return yes;
      if (relPath && (relPath.startsWith('..') || PROTECTED.test(relPath))) return hardCard('This file is protected: it changes how the repo guards itself.', detail, false);
      if (!go) { const g = await goCard(); if (g.behavior !== 'allow') return g; }
      if (abs && !snaps.has(abs)) snaps.set(abs, await fs.readFile(abs).catch(() => null));
      return yes;
    };

    const contextBlock = context ? `Context from Loom:\n${context}\n\n` : '';
    const keptBlock = kept?.length ? `The designer adjusted earlier answers of yours and kept these versions (treat them as what you said):\n${kept.map((k) => `<kept>\n${k}\n</kept>`).join('\n')}\n\n` : '';
    const shotsBlock = shots?.length ? `Screenshots from the designer (look at them first):\n${shots.join('\n')}\n\n` : '';
    // The rules from Learn change often, so they ride in the message, not the system prompt (keeps the cache whole).
    const rulesBlock = rules?.length ? `The designer asked, from what went wrong before:\n${rules.map((r) => `- ${r}`).join('\n')}\n\n` : '';
    const message = `${contextBlock}${rulesBlock}${keptBlock}${shotsBlock}${text}`;
    const q = query({
      prompt: fromBrief ? withBrief(last.brief, message) : message,
      options: {
        cwd: this.repo,
        pathToClaudeCodeExecutable: exe,
        env: cleanEnv(),
        abortController: abort,
        // No Ask or Build switch: reads run freely, the first change shows the one Go card.
        permissionMode: 'default',
        canUseTool,
        // A thin base (C1): the project's CLAUDE.md, skills and MCP; not every skill on this machine.
        settingSources: ['project', 'local'],
        tools: ROOM_TOOLS,
        ...(await roomServer(() => briefs?.get(roomId)?.sessions ?? [], this.gitSync ? (tool, z) => require('./git.cjs').gitTools(tool, z, this.gitSync) : null).then((loom) => (loom ? { mcpServers: { loom } } : {}))),
        mcpServersDelivery: 'argv',
        agents: SCOUT,
        hooks: { PostToolUse: [{ hooks: [capHook()] }] },
        settings: { autoCompactWindow: LIMITS.compactAt },
        systemPrompt: { type: 'preset', preset: 'claude_code', append: LOOM_RULES },
        includePartialMessages: true,
        ...(limit ? { maxBudgetUsd: limit } : {}),
        ...(sessionId ? { resume: sessionId } : {}),
        ...(model && model !== 'default' ? { model } : {}),
      },
    });
    const run = { q, abort, stopping: false };
    this.rooms.set(roomId, run);
    this.send(roomId, { t: 'started' });
    const touched = new Set();
    try {
      for await (const m of q) {
        AgentManager.feed(tally, m);
        if (m.type === 'assistant') live(false);
        if (m.type === 'system' && m.subtype === 'init') this.send(roomId, { t: 'session', id: m.session_id, model: m.model });
        else if (m.type === 'stream_event' && !m.parent_tool_use_id) {
          const e = m.event;
          if (e?.type === 'content_block_delta' && e.delta?.type === 'text_delta') this.send(roomId, { t: 'delta', text: e.delta.text });
        } else if (m.type === 'assistant' && !m.parent_tool_use_id) {
          for (const b of m.message?.content ?? []) {
            if (b.type === 'text' && b.text) this.send(roomId, { t: 'text', text: b.text });
            if (b.type === 'tool_use') {
              if (CHANGES.has(b.name)) touched.add(rel(this.repo, b.input?.file_path ?? b.input?.notebook_path));
              if (b.name !== 'AskUserQuestion' && b.name !== 'ExitPlanMode') this.send(roomId, { t: 'activity', text: describe(this.repo, b.name, b.input) });
            }
          }
        } else if (m.type === 'result') {
          // A resumed session's total includes what came before; the command is the difference.
          const base = sessionId ? this.book?.baseline(sessionId) : 0;
          const total = typeof m.total_cost_usd === 'number' && base != null && m.total_cost_usd >= base ? m.total_cost_usd - base : null;
          const budget = m.subtype === 'error_max_budget_usd';
          const row = await this.record(tally, {
            at: startedAt, roomId, room: title, sessionId: m.session_id, prompt: text, hint: mode, ticket, model,
            sessionTotal: m.total_cost_usd, durationMs: m.duration_ms, turns: m.num_turns, cap: limit,
            outcome: budget ? 'budget-stop' : run.stopping ? 'stopped' : m.subtype === 'success' && !m.is_error ? 'ok' : 'error',
          }, total);
          recorded = true;
          live(true);
          if (row) this.send(roomId, { t: 'cost', row });
          void this.foldRoom(roomId, { sessionId: m.session_id, ctx: row?.ctx, ticket, message: text, answer: m.subtype === 'success' ? m.result : '', files: [...touched], title });
          if (budget) { run.budget = true; this.send(roomId, { t: 'budget-stop', usd: row?.usd ?? 0, cap: limit, sessionId: m.session_id }); continue; }
          if (run.stopping) continue;
          this.send(roomId, {
            t: 'result', ok: m.subtype === 'success' && !m.is_error, text: m.subtype === 'success' ? m.result : '',
            errors: m.errors ?? [], files: [...touched, ...[...snaps.keys()].map((f) => rel(this.repo, f))].filter((f, i, a) => f && a.indexOf(f) === i), sessionId: m.session_id,
            ...(snaps.size ? { undo: undoId } : {}),
          });
        }
      }
    } catch (err) {
      const msg = String(err?.message ?? err);
      const code = run.stopping || /abort/i.test(msg) ? 'stopped' : /auth|login|401|403|credential/i.test(msg) ? 'auth' : /ENOTFOUND|ECONN|network|fetch failed/i.test(msg) ? 'network' : 'other';
      // The SDK also throws after a budget stop; that stop is already on screen as a stop.
      if (!run.stopping && !run.budget) this.send(roomId, { t: code === 'stopped' ? 'stopped' : 'error', code, message: msg.slice(0, 400) });
    } finally {
      // Stopped or failed before the SDK's own total: still write what was spent, from the split.
      if (!recorded && tally?.size) {
        const row = await this.record(tally, { at: startedAt, roomId, room: title, sessionId, prompt: text, hint: mode, ticket, model, cap: limit, outcome: run.stopping ? 'stopped' : 'error' }, null);
        if (row) this.send(roomId, { t: 'cost', row });
      }
      if (run.stopping) this.send(roomId, { t: 'stopped' });
      this.rooms.delete(roomId);
      if (!snaps.size) this.undos.delete(undoId);
      this.send(roomId, { t: 'ended' });
    }
  }
}

module.exports = { AgentManager, SHOTS, claudePath, describe, cleanEnv };
