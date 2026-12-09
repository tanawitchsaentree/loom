#!/usr/bin/env node
/**
 * audit-token-traps.mjs - white tokens used as a visible colour.
 *
 * --text-02 and --negative are WHITE (inverse text). Used as color/background/border on a light
 * surface they make text vanish (the Persona strip on 11-23, 9d885fba; --negative in f923273a).
 * audit:theme cannot see this: the token exists, it is just the wrong one.
 *
 * Ratchet like audit:file-size: the uses that exist on 2026-11-29 (some sit on dark surfaces on
 * purpose) are frozen per file in scripts/token-traps-baseline.json. A file may not gain one; a new
 * file may have none. On a dark surface, put `/* inverse: <why> *\/` inside the same declaration instead.
 * Reads one declaration at a time (a value split over lines is still seen), colour-carrying properties
 * including outline, box-shadow and caret-color, var() with a fallback, and inline style="" in templates.
 * A per-file count can hide a swap (one fixed, another added); that gap is accepted for now.
 *
 *   node scripts/audit-token-traps.mjs           # check
 *   node scripts/audit-token-traps.mjs --rebase  # rewrite the baseline (after fixing some)
 */
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const BASELINE = 'scripts/token-traps-baseline.json';
// One CSS declaration at a time (split on ;), so a value broken over lines is still seen.
// Colour-carrying properties, and var(--x) with or without a fallback: var(--negative, #fff).
const DECL = /(^|[{;\s])(color|background(-color)?|border(-[a-z]+)?(-color)?|outline(-color)?|box-shadow|caret-color|text-decoration(-color)?|fill|stroke)\s*:[^;{}]*var\(\s*--(text-02|negative)\s*[,)]/;
const declarations = (css) => css.replace(/;[ \t]*(\/\*\s*inverse:[\s\S]*?\*\/)/g, ' $1;').replace(/\/\*[\s\S]*?\*\//g, (c) => (/inverse:/.test(c) ? ' INVERSE ' : ' ')).split(/[;{}]/);
const counts = {};
(function walk(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    let css = '';
    if (p.endsWith('.scss')) css = readFileSync(p, 'utf8');
    // Inline styles in templates too: style="..." in .html, and in .ts component templates.
    else if (p.endsWith('.html') || p.endsWith('.ts')) css = [...readFileSync(p, 'utf8').matchAll(/style="([^"]*)"/g)].map((m) => m[1]).join(';');
    if (!css) continue;
    const hits = declarations(css).filter((d) => DECL.test(';' + d) && !d.includes('INVERSE')).length;
    if (hits) counts[p] = hits;
  }
})('src');

if (process.argv.includes('--rebase')) {
  writeFileSync(BASELINE, JSON.stringify(counts, null, 2) + '\n');
  console.log(`Baseline written: ${Object.keys(counts).length} files.`);
  process.exit(0);
}
const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : {};
const problems = Object.entries(counts).filter(([p, n]) => n > (baseline[p] ?? 0))
  .map(([p, n]) => `WHITE TOKEN AS A COLOUR ${p}: ${n} (was ${baseline[p] ?? 0}). --text-02 and --negative are white; use --text-01 or --text-muted, or mark /* inverse: why */ on a dark surface.`);
if (problems.length) { problems.forEach((l) => console.log(l)); process.exit(1); }
console.log(`audit:token-traps pass (${Object.values(counts).reduce((a, b) => a + b, 0)} frozen uses in ${Object.keys(counts).length} files, none new)`);
