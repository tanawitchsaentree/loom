// What each command cost, and what it was spent on (docs/cost.md).
// One engine for live runs (agent.cjs feeds it SDK messages) and for history (cost-backfill.cjs feeds it
// Claude Code transcripts). Everything stays on this machine.
//
// How a command's money is split, turn by turn (one turn = one model request, deduped by message id):
//  - cache reads (the context carried from turn to turn) go to "Carrying context";
//  - new input (fresh tokens and cache writes) is mostly what the tools just returned, so it goes to the
//    tools whose results arrived since the last turn, weighted by result size; the first turn of a command
//    goes to "Your message and setup", and a turn right after compaction to "Carrying context";
//  - output goes to the tools that turn called, split evenly, or to "Thinking and answering" if none;
//  - a helper (subagent) turn goes whole to "Helpers".
// The SDK's own total is the truth for live runs. When the split adds up to less, the gap is shown as
// "Unallocated" (background calls such as titles); when it adds up to more, it is scaled down.
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');

const HERE = __dirname;
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

/** Prices and categories, with the designer's own copies in Loom's data folder merged over ours. */
function loadConfig(userDir) {
  const prices = readJson(path.join(HERE, 'cost-prices.json')) ?? { models: {}, multiplier: 1 };
  const cats = readJson(path.join(HERE, 'cost-categories.json')) ?? { categories: {}, rules: [] };
  if (userDir) {
    const p = readJson(path.join(userDir, 'cost-prices.json'));
    if (p) Object.assign(prices, { ...p, models: { ...prices.models, ...(p.models ?? {}) } });
    const c = readJson(path.join(userDir, 'cost-categories.json'));
    if (c) Object.assign(cats, { ...c, categories: { ...cats.categories, ...(c.categories ?? {}) }, rules: c.rules ?? cats.rules });
  }
  const rules = (cats.rules ?? []).map((r) => ({ cat: r.cat, tool: new RegExp(r.tool), input: r.input ? new RegExp(r.input, 'i') : null }));
  return { prices, cats, rules, shot: new RegExp(cats.screenshot ?? 'screenshot', 'i') };
}

/** The price row for a model id like "eu.anthropic.claude-opus-5-5" or "claude-sonnet-4-5-20250929". */
function priceOf(cfg, model) {
  const m = String(model ?? '');
  if (!m || m === '<synthetic>') return null;
  const id = m.toLowerCase().replace(/^.*?claude-/, '').replace(/@.*$/, '').replace(/-\d{8}$/, '').replace(/\[.*\]$/, '');
  const models = cfg.prices.models ?? {};
  let best = '';
  for (const k of Object.keys(models)) if (id.startsWith(k) && k.length > best.length) best = k;
  const row = models[best || cfg.prices.unknown] ?? { in: 3, out: 15, cacheRead: 0.3 };
  const k = (cfg.prices.multiplier ?? 1) / 1e6;
  return {
    in: row.in * k, out: row.out * k, cr: (row.cacheRead ?? row.in * 0.1) * k,
    cw5: (row.cacheWrite5m ?? row.in * (cfg.prices.cacheWrite5m ?? 1.25)) * k,
    cw1: (row.cacheWrite1h ?? row.in * (cfg.prices.cacheWrite1h ?? 2)) * k,
    known: !!best,
  };
}

/** One request's money in three parts. */
function turnMoney(usage, p) {
  const u = usage ?? {};
  const input = u.input_tokens ?? 0, out = u.output_tokens ?? 0, cr = u.cache_read_input_tokens ?? 0, cc = u.cache_creation_input_tokens ?? 0;
  let c5 = u.cache_creation?.ephemeral_5m_input_tokens, c1 = u.cache_creation?.ephemeral_1h_input_tokens;
  if (c5 == null && c1 == null) { c5 = cc; c1 = 0; } else { c5 = c5 ?? 0; c1 = c1 ?? 0; if (c5 + c1 < cc) c5 += cc - c5 - c1; }
  const zero = !p;
  return {
    fresh: zero ? 0 : input * p.in + c5 * p.cw5 + c1 * p.cw1,
    carry: zero ? 0 : cr * p.cr,
    out: zero ? 0 : out * p.out,
    tokens: { in: input, out, cacheRead: cr, cacheWrite: cc },
  };
}

/** About how many tokens a tool result is: text by length, a picture as a fixed size. */
function resultSize(content) {
  if (content == null) return 1;
  if (typeof content === 'string') return Math.max(1, Math.round(content.length / 3.5));
  if (Array.isArray(content)) return content.reduce((n, b) => n + (b?.type === 'image' ? 1600 : b?.type === 'text' ? Math.round(String(b.text ?? '').length / 3.5) : Math.round(JSON.stringify(b ?? '').length / 3.5)), 1);
  return Math.max(1, Math.round(JSON.stringify(content).length / 3.5));
}

// A ticket key like BMPCC-22395. "CLM-2024" style years are not tickets.
const TICKET = /\b([A-Z][A-Z0-9]{1,9})-(\d{3,6})\b/g;
const ticketIn = (...texts) => {
  for (const t of texts) for (const m of String(t ?? '').matchAll(TICKET)) if (!(m[2].length === 4 && /^(19|20)\d\d$/.test(m[2]))) return `${m[1]}-${m[2]}`;
  return '';
};

/** Names a Figma script draws (".name = 'X'"): drawing one again in the same command is a redraw. */
function drawnNames(input) {
  const code = String(input?.code ?? input?.script ?? '');
  const out = new Set();
  for (const m of code.matchAll(/\.name\s*=\s*(['"`])([^'"`\n$]{2,80})\1/g)) out.add(m[2].trim());
  return [...out];
}

/**
 * What a Figma command was about, from the names it drew: a name that says screen, page, section, concept,
 * a ticket or a recipe wins; then the costliest clean name. Layer bits ("tmp shot", "icon/") are left out.
 */
const SUBJECT = /screen|overview|concept|page|section|dashboard|recipe|cookbook|\bCC-\d|[A-Z]{2,}-\d{3,}/i;
function subjectOf(subjects) {
  const clean = [...subjects].map(([n, v]) => [String(n).replace(/[\s/·:\-–]+$/g, '').trim(), v]).filter(([n]) => n.length >= 4 && !/^tmp\b|^temp\b|^test\b/i.test(n));
  const strong = clean.filter(([n]) => SUBJECT.test(n)).sort((a, b) => b[1] - a[1]);
  return (strong[0] ?? clean.sort((a, b) => b[1] - a[1])[0])?.[0] ?? '';
}

class Tally {
  /**
   * @param cfg loadConfig()
   * @param opts.describe (name, input) => words for a step
   * @param opts.resumed the command continues a conversation, so its first turn re-sends history
   * @param opts.promptTokens about how long the designer's message is
   */
  constructor(cfg, opts = {}) {
    this.cfg = cfg;
    this.describe = opts.describe ?? ((name) => name);
    this.resumed = !!opts.resumed;
    this.promptTokens = opts.promptTokens ?? 0;
    this.turns = new Map(); // id -> { model, usage, tools: [toolUseId], side, before: [{id,size}], compacted, first }
    this.steps = new Map(); // toolUseId -> { name, input, cat, label }
    this.pending = []; // main-chain results since the last main turn
    this.compactNext = false;
    this.firstSeen = false;
    this.lastAt = 0;
  }

  catOf(name, input) {
    let flat = null;
    for (const r of this.cfg.rules) {
      if (!r.tool.test(name)) continue;
      if (r.input) { flat ??= JSON.stringify(input ?? {}).slice(0, 4000); if (!r.input.test(flat)) continue; }
      return r.cat;
    }
    return 'other';
  }

  /** An assistant message (streamed pieces of one request share its id; usage is kept at its largest). */
  assistant(message, side = false) {
    const id = message?.id;
    if (!id) return;
    let t = this.turns.get(id);
    if (!t) {
      t = { model: message.model, usage: {}, tools: [], side, before: side ? [] : this.pending, compacted: !side && this.compactNext, first: !side && !this.firstSeen };
      if (!side) { this.pending = []; this.compactNext = false; this.firstSeen = true; }
      this.turns.set(id, t);
    }
    if (message.model && message.model !== '<synthetic>') t.model = message.model;
    const u = message.usage ?? {};
    for (const [k, v] of Object.entries(u)) {
      if (typeof v === 'number') t.usage[k] = Math.max(t.usage[k] ?? 0, v);
      else if (k === 'cache_creation' && v) t.usage.cache_creation = { ephemeral_5m_input_tokens: Math.max(t.usage.cache_creation?.ephemeral_5m_input_tokens ?? 0, v.ephemeral_5m_input_tokens ?? 0), ephemeral_1h_input_tokens: Math.max(t.usage.cache_creation?.ephemeral_1h_input_tokens ?? 0, v.ephemeral_1h_input_tokens ?? 0) };
    }
    for (const b of message.content ?? []) {
      if (b?.type !== 'tool_use' || this.steps.has(b.id)) continue;
      const cat = this.catOf(b.name, b.input);
      this.steps.set(b.id, { name: b.name, input: b.input, cat, label: String(this.describe(b.name, b.input) ?? b.name).slice(0, 140), side });
      t.tools.push(b.id);
    }
  }

  /** Tool results coming back (a user message's tool_result blocks). */
  results(blocks, side = false) {
    if (side) return;
    for (const b of blocks ?? []) if (b?.type === 'tool_result') this.pending.push({ id: b.tool_use_id, size: resultSize(b.content) });
  }

  compacted() { this.compactNext = true; }

  get size() { return this.turns.size; }

  /** The split, in dollars, by the price table. */
  compute() {
    const by = {}, stepUsd = new Map(), models = {};
    const tokens = { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 };
    const add = (cat, usd) => { if (usd) by[cat] = (by[cat] ?? 0) + usd; };
    const addStep = (id, usd) => { if (usd) stepUsd.set(id, (stepUsd.get(id) ?? 0) + usd); };
    let turns = 0;
    for (const t of this.turns.values()) {
      const p = priceOf(this.cfg, t.model);
      const c = turnMoney(t.usage, p);
      for (const k of Object.keys(tokens)) tokens[k] += c.tokens[k];
      const all = c.fresh + c.carry + c.out;
      if (t.model && t.model !== '<synthetic>') models[t.model] = (models[t.model] ?? 0) + all;
      if (t.side) { add('helpers', all); continue; }
      turns += 1;
      add('context', c.carry);
      if (t.compacted) add('context', c.fresh);
      else if (!t.before.length) {
        if (t.first && this.resumed) {
          // A continued conversation: past the message itself, the first turn re-sends history.
          const own = Math.min(c.fresh, this.promptTokens * (p?.in ?? 0) * 1.25);
          add('prompt', own); add('context', c.fresh - own);
        } else add('prompt', c.fresh);
      } else {
        const sum = t.before.reduce((n, r) => n + r.size, 0) || 1;
        for (const r of t.before) {
          const share = c.fresh * (r.size / sum);
          add(this.steps.get(r.id)?.cat ?? 'other', share);
          addStep(r.id, share);
        }
      }
      if (!t.tools.length) add('answer', c.out);
      else for (const id of t.tools) { const share = c.out / t.tools.length; add(this.steps.get(id)?.cat ?? 'other', share); addStep(id, share); }
    }
    const usd = Object.values(by).reduce((a, b) => a + b, 0);
    return { usd, by, stepUsd, models, tokens, turns };
  }

  /**
   * The finished picture. `total` is the SDK's own figure when there is one; the split is made to add up to it.
   */
  summary(total) {
    const c = this.compute();
    let by = { ...c.by };
    let usd = c.usd, scaled = 1;
    const truth = typeof total === 'number' && total > 0 ? total : null;
    if (truth != null) {
      if (usd > truth * 1.01) { scaled = truth / usd; for (const k of Object.keys(by)) by[k] *= scaled; usd = truth; }
      else if (usd < truth * 0.99) { by.unallocated = truth - usd; usd = truth; }
      else usd = truth;
    }
    const stepUsd = new Map([...c.stepUsd].map(([k, v]) => [k, v * scaled]));
    const steps = [...stepUsd].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, v]) => {
      const s = this.steps.get(id);
      return { label: s?.label ?? 'A step', cat: s?.cat ?? 'other', tool: s?.name ?? '', usd: round(v) };
    });

    // Redraws: a Figma name drawn again, or the same picture taken a third time and more.
    const drawnBy = new Map(), shots = new Map();
    let redrawN = 0, redrawUsd = 0, shotUsd = 0;
    const subjects = new Map();
    for (const [id, s] of this.steps) {
      if (s.cat === 'figma-write') {
        const names = drawnNames(s.input);
        const again = names.some((n) => drawnBy.has(n));
        for (const n of names) { drawnBy.set(n, (drawnBy.get(n) ?? 0) + 1); subjects.set(n, (subjects.get(n) ?? 0) + (stepUsd.get(id) ?? 0)); }
        if (again) { redrawN += 1; redrawUsd += stepUsd.get(id) ?? 0; }
      } else if (s.cat === 'figma-read' && this.cfg.shot.test(s.name)) {
        shotUsd += stepUsd.get(id) ?? 0;
        const key = `${s.input?.fileKey ?? ''}:${s.input?.nodeId ?? s.input?.node_id ?? ''}`;
        const n = (shots.get(key) ?? 0) + 1;
        shots.set(key, n);
        if (n > 2) { redrawN += 1; redrawUsd += stepUsd.get(id) ?? 0; }
      }
    }
    const figmaUsd = (by['figma-write'] ?? 0) + (by['figma-read'] ?? 0);
    const subject = subjectOf(subjects);
    const figmaFiles = [...new Set([...this.steps.values()].filter((s) => s.cat.startsWith('figma')).map((s) => s.input?.fileKey).filter(Boolean))];
    const tools = {};
    for (const s of this.steps.values()) tools[s.cat] = (tools[s.cat] ?? 0) + 1;
    const topModel = Object.entries(c.models).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
    // How big the context was each main turn (docs/cheap-runs.md §8): the first turn of a fresh session
    // is the base every turn pays again; median and max show whether a command kept it small.
    const sizes = [...this.turns.values()].filter((t) => !t.side).map((t) => (t.usage.input_tokens ?? 0) + (t.usage.cache_read_input_tokens ?? 0) + (t.usage.cache_creation_input_tokens ?? 0)).filter((n) => n > 0);
    const sorted = [...sizes].sort((a, b) => a - b);
    const context = sizes.length ? { first: sizes[0], median: sorted[Math.floor(sorted.length / 2)], max: sorted.at(-1), fresh: !this.resumed } : undefined;
    return {
      usd: round(usd),
      by: Object.fromEntries(Object.entries(by).filter(([, v]) => v > 0.000001).map(([k, v]) => [k, round(v)])),
      computedUsd: round(c.usd), scaled: scaled === 1 ? undefined : Number(scaled.toFixed(3)),
      tokens: c.tokens, turns: c.turns, steps, tools, model: topModel,
      models: Object.fromEntries(Object.entries(c.models).map(([k, v]) => [k, round(v * scaled)])),
      redraws: { count: redrawN, usd: round(redrawUsd) },
      figma: figmaUsd > 0 ? { usd: round(figmaUsd), subject, shotsUsd: round(shotUsd), files: figmaFiles } : undefined,
      context,
      writes: [...this.steps.values()].filter((s) => s.cat === 'code').map((s) => String(s.input?.file_path ?? '')).filter(Boolean).length,
    };
  }
}

const round = (v) => Math.round((v ?? 0) * 1e6) / 1e6;

/** What a command was, from what it really did. */
function kindOf(sum, hint) {
  if (hint === 'review' || hint === 'adjust' || hint === 'flow') return hint;
  if ((sum.by['figma-write'] ?? 0) > 0) return 'figma-build';
  if ((sum.by['figma-read'] ?? 0) > 0) return 'figma-check';
  if (sum.writes > 0 || (sum.tools.code ?? 0) > 0) return 'prototype-code';
  // There is no Ask or Build switch any more (e07774d): a command that changed nothing was a question.
  return 'ask';
}

/** Kind guessed before anything ran, for the price range on the Go card. */
function kindBefore({ figma, change }) { return figma ? 'figma-build' : change ? 'prototype-code' : 'ask'; }

/** The ledger: one line per command in Loom's data folder (loom-cost.jsonl). */
class CostBook {
  constructor(userDir) {
    this.dir = userDir;
    this.file = path.join(userDir, 'loom-cost.jsonl');
    this.cfg = loadConfig(userDir);
    this.rows = [];
    try {
      this.rows = fs.readFileSync(this.file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
    } catch { /* first run */ }
  }
  reload() { this.cfg = loadConfig(this.dir); }
  async append(row) {
    this.rows.push(row);
    await fsp.mkdir(this.dir, { recursive: true });
    await fsp.appendFile(this.file, JSON.stringify(row) + '\n');
  }
  /** What the SDK said this session had cost so far, to take the difference on a resumed command. */
  baseline(sessionId) {
    if (!sessionId) return null;
    for (let i = this.rows.length - 1; i >= 0; i--) if (this.rows[i].sessionId === sessionId && typeof this.rows[i].sessionTotal === 'number') return this.rows[i].sessionTotal;
    return null;
  }
  /** Median and 90th percentile of past commands of a kind. Fewer than 3: no range. */
  estimate(kind) {
    const xs = this.rows.filter((r) => r.kind === kind && r.outcome !== 'error' && r.usd > 0).map((r) => r.usd).sort((a, b) => a - b);
    if (xs.length < 3) return { kind, n: xs.length };
    const q = (p) => xs[Math.min(xs.length - 1, Math.floor(p * (xs.length - 1) + 0.5))];
    return { kind, n: xs.length, median: q(0.5), p90: q(0.9) };
  }
}

module.exports = { loadConfig, priceOf, turnMoney, resultSize, Tally, CostBook, kindOf, kindBefore, ticketIn, drawnNames, round };
