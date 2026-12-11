#!/usr/bin/env node
// The UI rules as an algorithm (docs/ui-rules.md). Every template in console/src/app (.html and inline
// `template:` in .ts) is checked for:
//   layout     spacing and layout written by hand (flex, grid, gap-*, space-*, p-*, m-*, justify-*, items-*):
//              only the layout parts may set them (loom-stack, loom-row, loom-grid, loom-pad, loom-page)
//   inline     padding, margin or gap in a style attribute or [style.*] binding
//   proximity  a layout part inside another must be a tighter level (page > section > group > item > inline)
//   motion     motion switched off or timed by hand (transition-none, duration-123, animate-none, [style.transition])
// It is a ratchet: tools/ui-baseline.json freezes each file's count on the day the rules came; a count may
// only go down, a new file must be at zero.
//   node tools/audit-ui.mjs            check (exit 1 when a count went up)
//   node tools/audit-ui.mjs --lower    after a file got better: write the lower counts (never raises one)
//   node tools/audit-ui.mjs --list F   every finding in one file, to fix it
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('../console/src/app/', import.meta.url).pathname;
const BASE = new URL('./ui-baseline.json', import.meta.url).pathname;
const LEVELS = ['inline', 'item', 'group', 'section', 'page'];

const LAYOUT = /(?<![\w:-])(?:(?:sm|md|lg|xl|hover|focus|group-hover|first|last):)?(-?(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-x|space-y)-(?:[\d.]+|\[[^\]]+\]|auto|px)|flex|inline-flex|grid|inline-grid|grid-cols-\S+|justify-(?:start|end|center|between|around|evenly)|items-(?:start|end|center|baseline|stretch)|self-(?:start|end|center|stretch)|flex-(?:col|row|wrap|1|none))(?![\w-])/g;
const MOTION = /(?<![\w-])(transition-none|animate-none|duration-\d+|delay-\d+)(?![\w-])/g;
const INLINE = /(?:style="[^"]*\b(?:padding|margin|gap)\b[^"]*"|\[style\.(?:padding|margin|gap|transition)[\w-]*\])/g;

function templates() {
  const out = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.html')) out.push({ file: relative(ROOT, p), text: readFileSync(p, 'utf8') });
      else if (p.endsWith('.ts') && !p.endsWith('.spec.ts')) {
        const t = readFileSync(p, 'utf8');
        const m = /template:\s*`([\s\S]*?)`/.exec(t);
        if (m) out.push({ file: relative(ROOT, p), text: m[1] });
      }
    }
  };
  walk(ROOT);
  return out;
}

/** Class lists of a template: class="..." and [class]="'...'" / [class]="x ? '...' : '...'" literals. */
function classLists(t) {
  const lists = [];
  for (const m of t.matchAll(/\bclass="([^"]*)"/g)) lists.push(m[1]);
  for (const m of t.matchAll(/\[class\]="([^"]*)"/g)) for (const q of m[1].matchAll(/'([^']*)'/g)) lists.push(q[1]);
  for (const m of t.matchAll(/\[class\.([\w-]+)\]=/g)) lists.push(m[1]);
  return lists;
}

/** Proximity: walk the tags, keep the stack of open layout parts, a child level must be below its parent. */
function proximity(t) {
  const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
  const stack = []; // { tag, level | null }
  const bad = [];
  for (const m of t.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
    const [, close, tag, attrs, self] = m;
    if (close) { const i = stack.map((x) => x.tag).lastIndexOf(tag); if (i >= 0) stack.splice(i); continue; }
    const lv = /\bloom-(?:stack|row|grid)="(\w+)"/.exec(attrs)?.[1] ?? (/\bloom-grid="\w+"/.test(attrs) ? (/\bgap="(\w+)"/.exec(attrs)?.[1] ?? 'group') : null);
    const level = lv && LEVELS.includes(lv) ? LEVELS.indexOf(lv) : null;
    if (level !== null) {
      const parent = [...stack].reverse().find((x) => x.level !== null);
      if (parent && level >= parent.level && !/\bloom-row=/.test(attrs)) bad.push(`${LEVELS[level]} inside ${LEVELS[parent.level]}`);
    }
    if (!self && !VOID.has(tag.toLowerCase())) stack.push({ tag, level });
  }
  return bad;
}

function audit() {
  const res = {};
  for (const { file, text } of templates()) {
    const lists = classLists(text);
    const layout = lists.flatMap((c) => [...c.matchAll(LAYOUT)].map((m) => m[1]));
    const motion = lists.flatMap((c) => [...c.matchAll(MOTION)].map((m) => m[1]));
    const inline = [...text.matchAll(INLINE)].map((m) => m[0]);
    const prox = proximity(text);
    res[file] = { layout: layout.length, inline: inline.length, proximity: prox.length, motion: motion.length, _detail: { layout, inline, prox, motion } };
  }
  return res;
}

const now = audit();
const base = existsSync(BASE) ? JSON.parse(readFileSync(BASE, 'utf8')) : null;
const args = process.argv.slice(2);
const KINDS = ['layout', 'inline', 'proximity', 'motion'];

if (args[0] === '--list') {
  const f = Object.keys(now).find((k) => k.endsWith(args[1] ?? ''));
  if (!f) { console.log('No such template.'); process.exit(2); }
  const d = now[f]._detail;
  console.log(`${f}:\n  layout (${d.layout.length}): ${[...new Set(d.layout)].join(' ')}\n  inline: ${d.inline.join(' ')}\n  proximity: ${d.prox.join('; ')}\n  motion: ${d.motion.join(' ')}`);
  process.exit(0);
}
if (!base || args[0] === '--init') {
  const out = Object.fromEntries(Object.entries(now).filter(([, v]) => KINDS.some((k) => v[k])).map(([f, v]) => [f, Object.fromEntries(KINDS.map((k) => [k, v[k]]))]));
  writeFileSync(BASE, `${JSON.stringify(out, null, 1)}\n`);
  console.log(`baseline written: ${Object.keys(out).length} files with findings frozen`);
  process.exit(0);
}
if (args[0] === '--lower') {
  let lowered = 0;
  for (const [f, v] of Object.entries(now)) {
    if (!base[f]) continue;
    for (const k of KINDS) if (v[k] < base[f][k]) { base[f][k] = v[k]; lowered++; }
    if (KINDS.every((k) => !base[f][k])) delete base[f];
  }
  writeFileSync(BASE, `${JSON.stringify(base, null, 1)}\n`);
  console.log(`baseline lowered in ${lowered} places`);
  process.exit(0);
}
const worse = [];
let total = 0, clean = 0;
for (const [f, v] of Object.entries(now)) {
  const b = base[f] ?? { layout: 0, inline: 0, proximity: 0, motion: 0 };
  for (const k of KINDS) { total += v[k]; if (v[k] > b[k]) worse.push(`${f}: ${k} ${b[k]} -> ${v[k]}${k === 'proximity' ? ` (${v._detail.prox.slice(0, 2).join('; ')})` : ''}`); }
  if (KINDS.every((k) => !v[k])) clean++;
}
if (worse.length) {
  console.log(`UI rules broken (docs/ui-rules.md). Use the layout parts and motion tokens; see node tools/audit-ui.mjs --list <file>:\n  ${worse.join('\n  ')}`);
  process.exit(1);
}
console.log(`ok   UI rules: ${clean} of ${Object.keys(now).length} templates clean, ${total} findings left (frozen, only going down)`);
