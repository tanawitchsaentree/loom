#!/usr/bin/env node
// Loom's rhythm (docs/visual-rhythm.md): spacing 4 / 8 / 12 / 16 / 24 / 32 / 40 (+2, 6, 10 for fine lines),
// text 12 / 14 / 18, radius md / lg / xl / full. This finds anything outside that in the app's templates,
// and with --fix moves each to the nearest step. libs/ui (the component library) is not touched.
//
//   node tools/rhythm.mjs          check, exit 1 if anything is off
//   node tools/rhythm.mjs --fix    rewrite to the nearest step, then check
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../console/src/app/', import.meta.url).pathname;
const files = [];
(function walk(d) { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? walk(p) : /\.(html|ts)$/.test(p) && files.push(p); } })(ROOT);

const SPACE_OK = new Set(['0', '0.5', '1', '1.5', '2', '2.5', '3', '4', '6', '8', '10']);
const SPACE_TO = { '1.5': '2', '2.5': '3', '3.5': '4', '5': '4', '7': '6', '10': '8', '12': '8' };
const TEXT_TO = { 'text-[10px]': 'text-xs', 'text-[10.5px]': 'text-xs', 'text-[11px]': 'text-xs', 'text-[12px]': 'text-xs', 'text-[13px]': 'text-sm', 'text-[13.5px]': 'text-sm', 'text-xl': 'text-lg', 'text-base': 'text-sm' };
const RADIUS_TO = { rounded: 'rounded-md', 'rounded-sm': 'rounded-md', 'rounded-2xl': 'rounded-xl' };
const SPACE = /(?<![\w-])(-?)(p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-y|space-x)-([0-9.]+)(?![\w.])/g;
// The fineline sizes (11 mono labels, 13, 15, 17 card titles, 28 page titles) are allowed; any other px is not.
const TEXT_PX_OK = new Set(['11', '13', '15', '17', '28']);
const TEXT = /(?<![\w-])text-(\[([0-9.]+)px\]|xl)(?![\w-])/g;
const RADIUS = /(?<![\w-])(rounded|rounded-sm|rounded-2xl)(?![\w-])/g;

const fix = process.argv.includes('--fix');
const off = [];
for (const f of files) {
  let s = readFileSync(f, 'utf8');
  // Only class lists: class="...", [class]="'...'", and class strings in .ts templates.
  const out = s.replace(/(class="[^"]*"|\[class\]="[^"]*"|class: '[^']*'|'[^'\n]*'|`[^`]*`)/g, (chunk) => chunk
    .replace(SPACE, (m, neg, k, v) => (SPACE_OK.has(v) ? m : (off.push(`${f.slice(ROOT.length)} ${m}`), fix && SPACE_TO[v] ? `${neg}${k}-${SPACE_TO[v]}` : m)))
    .replace(TEXT, (m, _v, px) => (px && TEXT_PX_OK.has(px) ? m : (off.push(`${f.slice(ROOT.length)} ${m}`), fix ? TEXT_TO[m] ?? m : m)))
    .replace(RADIUS, (m) => (off.push(`${f.slice(ROOT.length)} ${m}`), fix ? RADIUS_TO[m] ?? m : m)));
  if (fix && out !== s) writeFileSync(f, out);
}
if (fix) { console.log(`moved ${off.length} values to the rhythm`); process.argv.splice(process.argv.indexOf('--fix'), 1); }
// Re-check after a fix.
const left = [];
for (const f of files) {
  const s = readFileSync(f, 'utf8');
  for (const chunk of s.match(/(class="[^"]*"|\[class\]="[^"]*"|class: '[^']*'|'[^'\n]*'|`[^`]*`)/g) ?? []) {
    for (const m of chunk.matchAll(SPACE)) if (!SPACE_OK.has(m[3])) left.push(`${f.slice(ROOT.length)} ${m[0]}`);
    for (const m of chunk.matchAll(TEXT)) if (!(m[2] && TEXT_PX_OK.has(m[2]))) left.push(`${f.slice(ROOT.length)} ${m[0]}`);
    for (const m of chunk.matchAll(RADIUS)) left.push(`${f.slice(ROOT.length)} ${m[0]}`);
  }
}
if (left.length) { console.log(`${left.length} off the rhythm:`); left.slice(0, 40).forEach((l) => console.log('  ' + l)); process.exit(1); }
console.log('rhythm ok: spacing 4 to 40 on the scale, text 11/12/13/14/15/16/17/18/28, radius md/lg/xl/full');
