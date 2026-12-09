// Makes tools/fixtures/cost-transcript.jsonl from a real Claude Code transcript: the structure only
// (message ids, usage, tool names and ids, result sizes, compaction), with every word replaced.
// node tools/make-cost-fixture.mjs <transcript.jsonl>
import fs from 'node:fs';
const src = process.argv[2];
const lines = fs.readFileSync(src, 'utf8').split('\n').filter(Boolean);
const keep = [];
const compactAt = lines.findIndex((l) => l.includes('"compact_boundary"'));
// 120 lines before the first compaction and 60 after, so both sides are in.
const from = Math.max(0, compactAt - 400), to = Math.min(lines.length, compactAt + 200);
for (const l of lines.slice(from, to)) {
  if (l.startsWith('{"type":"')) continue;
  let o; try { o = JSON.parse(l); } catch { continue; }
  if (o.isSidechain) continue;
  if (o.type === 'system' && o.subtype === 'compact_boundary') { keep.push({ type: 'system', subtype: 'compact_boundary', timestamp: o.timestamp }); continue; }
  if (o.type === 'assistant') {
    keep.push({ type: 'assistant', timestamp: o.timestamp, message: { id: o.message.id, model: o.message.model, usage: o.message.usage,
      content: (o.message.content ?? []).map((b) => (b.type === 'tool_use' ? { type: 'tool_use', id: b.id, name: b.name, input: b.name === 'mcp__figma__use_figma' ? { fileKey: 'K', code: (String(b.input?.code ?? '').match(/\.name\s*=\s*(['"`])[^'"`\n]{2,80}\1/g) ?? []).map((x, i) => `n${i}${x.slice(x.indexOf('='))}`).join(';') } : {} } : { type: b.type })) } });
  } else if (o.type === 'user') {
    const c = o.message?.content;
    if (Array.isArray(c) && c.some((b) => b?.type === 'tool_result')) {
      keep.push({ type: 'user', timestamp: o.timestamp, message: { content: c.filter((b) => b?.type === 'tool_result').map((b) => ({ type: 'tool_result', tool_use_id: b.tool_use_id, content: 'x'.repeat(Math.min(3000, JSON.stringify(b.content ?? '').length)) })) } });
    } else if (!o.isMeta) keep.push({ type: 'user', timestamp: o.timestamp, message: { content: 'a message' } });
  }
}
fs.writeFileSync(new URL('./fixtures/cost-transcript.jsonl', import.meta.url), keep.map((x) => JSON.stringify(x)).join('\n') + '\n');
console.log('kept', keep.length, 'lines');
