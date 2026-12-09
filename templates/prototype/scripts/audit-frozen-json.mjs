#!/usr/bin/env node
/**
 * audit-frozen-json.mjs - screens reading mock JSON straight from the file.
 *
 * Mock data belongs to the mock services and the state service. A component or feature service that
 * imports core/mock/data/*.json reads the frozen file, so edits made in the app never reach it, and
 * it only works for the IDs written in that file (an edit page once worked for 5 of 27 records
 * because of this). Static reference lists in lookups.json are fine.
 *
 * Ratchet: imports that already exist can be frozen in scripts/frozen-json-baseline.json.
 *   node scripts/audit-frozen-json.mjs [--rebase]
 */
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const BASELINE = 'scripts/frozen-json-baseline.json';
const ALLOWED = new Set(['lookups.json']);
const found = [];
(function walk(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) { if (!p.startsWith('src/app/core/mock')) walk(p); }
    else if (p.endsWith('.ts') && !p.endsWith('.spec.ts')) {
      for (const m of readFileSync(p, 'utf8').matchAll(/mock\/data\/([\w-]+\.json)/g)) if (!ALLOWED.has(m[1])) found.push(`${p} -> ${m[1]}`);
    }
  }
})('src/app');

if (process.argv.includes('--rebase')) { writeFileSync(BASELINE, JSON.stringify(found, null, 2) + '\n'); console.log(`Baseline written: ${found.length}.`); process.exit(0); }
const baseline = new Set(existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : []);
const fresh = found.filter((f) => !baseline.has(f));
if (fresh.length) {
  fresh.forEach((f) => console.log(`READS FROZEN MOCK JSON ${f}. Go through the mock service or the state service, so edits and every record id work.`));
  process.exit(1);
}
console.log(`audit:frozen-json pass (${found.length} frozen imports, none new)`);
