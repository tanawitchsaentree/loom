// Cost engine and its wiring, without spending anything: node tools/test-cost.mjs
//  A. The split on a real (word-free) transcript: one request counted once however many lines carry it,
//     parallel tool calls split, the turn after compaction goes to carried context, the split adds up.
//  B. Prices: the table times the measured gateway factor gives what the SDK reported on this machine.
//  C. agent.cjs with a stand-in SDK: a ledger line per command, the cost before the result, the limit
//     passed as maxBudgetUsd, a budget stop is a stop and not an error, a resumed command counts only
//     its own part, and a Bash write to /tmp after Go raises no card while a repo write before Go does.
import { register } from 'node:module';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(new URL(import.meta.url).pathname);
const E = path.join(here, '..', 'console', 'electron');
const { loadConfig, Tally, turnMoney, priceOf } = require(path.join(E, 'cost.cjs'));

let fails = 0;
const ok = (cond, what) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) fails += 1; };
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= Math.abs(b) * tol + 1e-9;

// A. The split
const cfg = loadConfig(null);
const lines = fs.readFileSync(path.join(here, 'fixtures', 'cost-transcript.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const t = new Tally(cfg, { describe: (n) => n });
for (const o of lines) {
  if (o.type === 'assistant') t.assistant(o.message, false);
  else if (o.type === 'user' && Array.isArray(o.message.content)) t.results(o.message.content, false);
  else if (o.subtype === 'compact_boundary') t.compacted();
}
const ids = new Set(lines.filter((o) => o.type === 'assistant').map((o) => o.message.id));
const assistantLines = lines.filter((o) => o.type === 'assistant').length;
ok(assistantLines > ids.size && t.size === ids.size, `one request counted once (${assistantLines} lines, ${ids.size} requests, ${t.size} counted)`);
const parallel = [...t.turns.values()].filter((x) => x.tools.length > 1);
ok(parallel.length > 0, `parallel tool calls kept together (${parallel.length} requests with 2 or more calls)`);
ok([...t.turns.values()].some((x) => x.compacted), 'the request after compaction is marked');
const c = t.compute();
const sumBy = (by) => Object.values(by).reduce((a, b) => a + b, 0);
ok(near(sumBy(c.by), c.usd, 1e-9), `the split adds up to the price total ($${c.usd.toFixed(4)})`);
// By hand: every request priced on its own, summed
const byHand = [...t.turns.values()].reduce((a, x) => { const m = turnMoney(x.usage, priceOf(cfg, x.model)); return a + m.fresh + m.carry + m.out; }, 0);
ok(near(c.usd, byHand, 1e-9), 'the split total equals pricing each request by hand');
const under = t.summary(c.usd * 1.1);
ok(near(sumBy(under.by), under.usd) && under.by.unallocated > 0, `an SDK total above the split shows the gap as Unallocated ($${under.by.unallocated?.toFixed(4)})`);
const over = t.summary(c.usd * 0.9);
ok(near(sumBy(over.by), over.usd) && over.scaled < 1, `an SDK total below the split scales it down to within 1% (x${over.scaled})`);
const exact = t.summary(c.usd);
ok(!exact.by.unallocated && !exact.scaled, 'an SDK total equal to the split leaves it as it is');
ok(exact.steps.length > 0 && exact.steps[0].usd >= (exact.steps[1]?.usd ?? 0), `costliest steps listed, biggest first (${exact.steps.map((s) => s.tool).join(', ')})`);

// Redraws on a made-up command: the same section drawn three times, one picture taken four times
const r = new Tally(cfg);
let n = 0;
const draw = (code) => { const id = `m${++n}`; r.assistant({ id, model: 'claude-opus-5-5', usage: { input_tokens: 10, output_tokens: 100 }, content: [{ type: 'tool_use', id: `t${n}`, name: 'mcp__figma__use_figma', input: { fileKey: 'K', code } }] }); r.results([{ type: 'tool_result', tool_use_id: `t${n}`, content: 'done' }]); };
const shot = () => { const id = `m${++n}`; r.assistant({ id, model: 'claude-opus-5-5', usage: { input_tokens: 10, output_tokens: 20 }, content: [{ type: 'tool_use', id: `t${n}`, name: 'mcp__figma__get_screenshot', input: { fileKey: 'K', nodeId: '1:2' } }] }); r.results([{ type: 'tool_result', tool_use_id: `t${n}`, content: [{ type: 'image' }] }]); };
draw("s.name = 'Claim overview'"); draw("s.name = 'Claim overview'"); draw("x.name = 'Other'"); draw("s.name = 'Claim overview'");
shot(); shot(); shot(); shot();
r.assistant({ id: 'end', model: 'claude-opus-5-5', usage: { input_tokens: 10, output_tokens: 5 }, content: [{ type: 'text' }] });
const rs = r.summary();
ok(rs.redraws.count === 4, `redraws: 2 drawn again + 2 pictures past the second (${rs.redraws.count})`);
ok(rs.figma?.subject === 'Claim overview', `Figma work named after what it drew most (${rs.figma?.subject})`);
ok(rs.figma.shotsUsd > 0 && rs.by['figma-write'] > 0 && rs.by['figma-read'] > 0, 'drawing and looking are split');

// B. Prices against what the SDK reported on this machine (2026-12-09, Haiku 5.5 through the gateway)
const probe = turnMoney({ input_tokens: 1001, output_tokens: 385, cache_read_input_tokens: 15124, cache_creation_input_tokens: 15232, cache_creation: { ephemeral_5m_input_tokens: 15232, ephemeral_1h_input_tokens: 0 } }, priceOf(cfg, 'eu.anthropic.claude-haiku-5-5'));
ok(near(probe.fresh + probe.carry + probe.out, 0.0028938301920000005, 0.001), `price table x gateway factor matches the SDK ($${(probe.fresh + probe.carry + probe.out).toFixed(7)} vs $0.0028938)`);
ok(priceOf(cfg, 'eu.anthropic.claude-opus-5-5').in < priceOf(cfg, 'claude-opus-5').in, 'opus-5-5 is not priced as opus-5');

// C. agent.cjs with a stand-in SDK
const fake = path.join(os.tmpdir(), `loom-fake-sdk-${process.pid}.mjs`);
fs.writeFileSync(fake, `export function query({ prompt, options }) { return globalThis.__loomScript({ prompt, options }); }`);
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, next) { if (s === '@anthropic-ai/claude-agent-sdk') return { url: ${JSON.stringify(pathToFileURL(fake).href)}, shortCircuit: true }; return next(s, c); }`)}`);
const { AgentManager } = require(path.join(E, 'agent.cjs'));
const { CostBook } = require(path.join(E, 'cost.cjs'));
const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loom-cost-test-'));
const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'loom-cost-repo-'));
const book = new CostBook(userDir);
const events = [];
const mgr = new AgentManager(repo, (roomId, ev) => events.push({ roomId, ...ev }), book, (kind) => ({ kind, n: 0 }));
if (!require(path.join(E, 'agent.cjs')).claudePath()) { console.log('skip C: Claude Code is not installed here'); process.exit(fails ? 1 : 0); }

const usage = (i, o) => ({ input_tokens: i, output_tokens: o, cache_read_input_tokens: 1000, cache_creation_input_tokens: 2000 });
function script(steps) {
  return ({ options }) => {
    globalThis.__lastOptions = options;
    async function* gen() { for (const s of steps) { const m = typeof s === 'function' ? await s(options) : s; if (m) yield m; } }
    const g = gen();
    g.interrupt = async () => {};
    return g;
  };
}
const result = (total, extra = {}) => ({ type: 'result', subtype: 'success', is_error: false, result: 'done', total_cost_usd: total, duration_ms: 1234, num_turns: 2, session_id: 'S1', usage: {}, modelUsage: {}, errors: [], ...extra });

// 1. A plain command
globalThis.__loomScript = script([
  { type: 'system', subtype: 'init', session_id: 'S1', model: 'claude-opus-5-5' },
  { type: 'assistant', parent_tool_use_id: null, message: { id: 'a1', model: 'claude-opus-5-5', usage: usage(10, 50), content: [{ type: 'tool_use', id: 'u1', name: 'Read', input: { file_path: `${repo}/x.ts` } }, { type: 'tool_use', id: 'u2', name: 'Grep', input: { pattern: 'x' } }] } },
  { type: 'user', parent_tool_use_id: null, message: { content: [{ type: 'tool_result', tool_use_id: 'u1', content: 'x'.repeat(3000) }, { type: 'tool_result', tool_use_id: 'u2', content: 'y' }] } },
  { type: 'assistant', parent_tool_use_id: null, message: { id: 'a2', model: 'claude-opus-5-5', usage: usage(4000, 80), content: [{ type: 'text', text: 'ok' }] } },
  result(0.05),
]);
events.length = 0;
await mgr.start('room1', { text: 'Look at x', mode: 'ask', context: 'Ticket: BMPCC-22395', cap: 3, title: 'Room one', roomKey: 'ticket:BMPCC-22395' });
const row1 = book.rows.at(-1);
ok(!!row1 && near(row1.usd, 0.05, 1e-6), `a ledger line with the SDK total ($${row1?.usd})`);
ok(near(Object.values(row1.by).reduce((a, b) => a + b, 0), row1.usd), 'its split adds up to the SDK total within 1%');
ok(row1.ticket === 'BMPCC-22395' && row1.kind === 'ask' && row1.roomId === 'room1', `ticket, kind and room are on it (${row1.ticket}, ${row1.kind})`);
ok(globalThis.__lastOptions.maxBudgetUsd === 3, 'the room limit goes to the SDK as maxBudgetUsd');
const iCost = events.findIndex((e) => e.t === 'cost'), iResult = events.findIndex((e) => e.t === 'result');
ok(iCost >= 0 && iResult > iCost, 'the cost reaches the window before the result card');
ok(events.some((e) => e.t === 'cost-live'), 'the live meter was told while it ran');
ok(fs.readFileSync(path.join(userDir, 'loom-cost.jsonl'), 'utf8').trim().split('\n').length === 1, 'written to loom-cost.jsonl');

// 2. Resumed: only this command's part of the session total counts
globalThis.__loomScript = script([
  { type: 'assistant', parent_tool_use_id: null, message: { id: 'b1', model: 'claude-opus-5-5', usage: usage(10, 10), content: [{ type: 'text' }] } },
  result(0.08),
]);
await mgr.start('room1', { text: 'And now', mode: 'ask', sessionId: 'S1', cap: 3, title: 'Room one' });
ok(near(book.rows.at(-1).usd, 0.03, 1e-6), `a resumed command costs the difference ($${book.rows.at(-1).usd} of the session's $0.08)`);

// 3. The cost limit: a stop, not an error
globalThis.__loomScript = script([
  { type: 'assistant', parent_tool_use_id: null, message: { id: 'c1', model: 'claude-opus-5-5', usage: usage(10, 10), content: [{ type: 'text' }] } },
  result(0.011, { subtype: 'error_max_budget_usd', is_error: true, session_id: 'S2' }),
]);
events.length = 0;
await mgr.start('room2', { text: 'Big job', mode: 'build', cap: 0.01, title: 'Room two' });
ok(events.some((e) => e.t === 'budget-stop' && e.cap === 0.01), 'the limit sends a budget stop');
ok(!events.some((e) => e.t === 'error') && !events.some((e) => e.t === 'result'), 'and no error or problem card');
ok(book.rows.at(-1).outcome === 'budget-stop', 'the ledger line says budget-stop');
globalThis.__loomScript = script([result(0)]);
await mgr.start('room3', { text: 'No limit', mode: 'ask', cap: null });
ok(!('maxBudgetUsd' in globalThis.__lastOptions), 'no limit means no maxBudgetUsd');

// 4. Permissions: after Go a Bash log in /tmp asks nothing; a repo file before Go asks
let decided = null;
globalThis.__loomScript = script([
  async (o) => { decided = await o.canUseTool('Bash', { command: 'echo hi > /tmp/loom-test.log', description: 'Write a log' }, {}); return null; },
  result(0),
]);
events.length = 0;
await mgr.start('room4', { text: 'go', mode: 'build', go: true });
ok(decided?.behavior === 'allow' && !events.some((e) => e.t === 'permission'), 'after Go, a Bash write to /tmp raises no card');
globalThis.__loomScript = script([
  async (o) => { const p = o.canUseTool('Edit', { file_path: path.join(repo, 'src.ts'), old_string: 'a', new_string: 'b' }, {}); await new Promise((r) => setTimeout(r, 30)); const card = events.find((e) => e.t === 'permission'); if (card) mgr.answer(card.reqId, { allow: false }); decided = await p; return null; },
  result(0),
]);
events.length = 0;
await mgr.start('room5', { text: 'change it', mode: 'build' });
ok(events.some((e) => e.t === 'permission' && e.go), 'before Go, a repo change shows the Go card');
ok(events.find((e) => e.t === 'permission')?.estimate?.kind === 'prototype-code', 'the Go card carries the price range for its kind');

fs.rmSync(fake, { force: true });
console.log(fails ? `\n${fails} failed` : '\nall passed');
process.exit(fails ? 1 : 0);
