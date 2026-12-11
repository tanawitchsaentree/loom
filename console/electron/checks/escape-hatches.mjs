#!/usr/bin/env node
// Loom check: counts every way past a check (eslint-disable, ts-ignore, ...) so none is added quietly.
// A count may fall on its own; growing fails unless the reason is recorded:
//   node scripts/loom/escape-hatches.mjs --accept "eslint-disable: why"
// Baseline: .loom/escape-hatches.json (commit it; the diff shows what was let through and why).
// LOOM_READONLY=1 never writes. Installed by Loom from templates/checks.
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const BASE = '.loom/escape-hatches.json';
const MARKERS = {
  'eslint-disable': /eslint-disable/g,
  'ts-ignore': /@ts-(?:ignore|expect-error|nocheck)/g,
  'stylelint-disable': /stylelint-disable/g,
  'coverage-ignore': /(?:istanbul|c8|v8) ignore/g,
  'skipped-test': /\b(?:it|test|describe)\.skip\(|\bxit\(|\bxdescribe\(/g,
};
const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n')
  .filter((f) => /\.(ts|tsx|js|jsx|mjs|vue|svelte|html|scss|css)$/.test(f) && !/node_modules|dist\/|\.min\.|^scripts\/loom\//.test(f) && existsSync(f));
const counts = Object.fromEntries(Object.keys(MARKERS).map((k) => [k, 0]));
const where = Object.fromEntries(Object.keys(MARKERS).map((k) => [k, {}]));
for (const f of files) {
  const t = readFileSync(f, 'utf8');
  for (const [k, re] of Object.entries(MARKERS)) { const n = (t.match(re) || []).length; if (n) { counts[k] += n; where[k][f] = n; } }
}
const base = existsSync(BASE) ? JSON.parse(readFileSync(BASE, 'utf8')) : { counts: {}, log: [] };
const save = (note) => { mkdirSync('.loom', { recursive: true }); writeFileSync(BASE, JSON.stringify({ counts, log: [...(base.log ?? []), ...(note ? [`${new Date().toISOString().slice(0, 10)} ${note}`] : [])] }, null, 2) + '\n'); };
const a = process.argv.indexOf('--accept');
if (a >= 0) { const why = process.argv[a + 1] ?? ''; if (why.length < 10) { console.error('--accept needs a reason of at least 10 characters.'); process.exit(1); } save(why); console.log(`escape hatches: baseline updated (${why})`); process.exit(0); }
const grew = Object.keys(counts).filter((k) => counts[k] > (base.counts?.[k] ?? 0));
if (grew.length) {
  for (const k of grew) { console.log(`GREW ${k}: ${base.counts?.[k] ?? 0} -> ${counts[k]}`); for (const [f, n] of Object.entries(where[k]).sort((x, y) => y[1] - x[1]).slice(0, 5)) console.log(`   ${n}  ${f}`); }
  console.log('Remove it and fix the cause, or record why: node scripts/loom/escape-hatches.mjs --accept "<kind>: <why>"');
  process.exit(1);
}
if (Object.keys(counts).some((k) => counts[k] < (base.counts?.[k] ?? 0)) && !process.env.LOOM_READONLY) save(null);
console.log(`escape hatches: none added (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}).`);
