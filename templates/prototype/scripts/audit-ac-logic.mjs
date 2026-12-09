#!/usr/bin/env node
/**
 * audit-ac-logic.mjs - every ticket AC's expected outcome, checked against the mock data.
 *
 * For each public/tickets/*.json (index.json skipped), each AC with an `expectedOutcome`:
 *   1. start from src/app/core/mock/data (the same seed the app uses),
 *   2. apply `setup.stateOverrides` exactly like MockStateService.apply() does,
 *   3. assert every key of `expectedOutcome`.
 *
 * Mirror rule (PROJECT.md "Audit mirror"): when ScenarioOverrides gains a field, apply it in
 * simulate() below; when a ticket needs a new kind of assertion, add it to ASSERT below. A field
 * that only changes runtime behaviour (activePersona) is skipped here on purpose.
 *
 * Assertion keys:
 *   recordCount: number                       how many records exist
 *   recordExists: string[]                    these record ids exist
 *   recordStatuses: { [id]: status }          spot-check statuses
 *   recordFields: { [id]: { field: value } }  spot-check any field
 *   openCount: number                         records whose status is not "done"
 *
 * An empty public/tickets folder passes: a new project has no tickets yet.
 * Exit 0 = all pass. Exit 1 = a mismatch or an unknown key (printed).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'src/app/core/mock/data');
const TICKETS = join(ROOT, 'public/tickets');
const seedRecords = JSON.parse(readFileSync(join(DATA, 'records.json'), 'utf8'));

function simulate(o = {}) {
  let records = o.empty ? [] : seedRecords.map(r => ({ ...r }));
  if (o.recordStatuses) records = records.map(r => (o.recordStatuses[r.id] ? { ...r, status: o.recordStatuses[r.id] } : r));
  if (o.recordPatch) records = records.map(r => (r.id === o.recordPatch.id ? { ...r, ...o.recordPatch.patch } : r));
  for (const add of o.recordsAppend ?? []) if (!records.some(r => r.id === add.id)) records.push({ ...add });
  // activePersona: runtime only, skipped.
  return { records };
}

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ASSERT = {
  recordCount: (s, want) => (s.records.length === want ? null : `recordCount ${s.records.length}, expected ${want}`),
  openCount: (s, want) => {
    const n = s.records.filter(r => r.status !== 'done').length;
    return n === want ? null : `openCount ${n}, expected ${want}`;
  },
  recordExists: (s, ids) => {
    const missing = ids.filter(id => !s.records.some(r => r.id === id));
    return missing.length ? `missing records: ${missing.join(', ')}` : null;
  },
  recordStatuses: (s, map) => {
    const bad = Object.entries(map).filter(([id, st]) => s.records.find(r => r.id === id)?.status !== st);
    return bad.length ? `status mismatch: ${bad.map(([id, st]) => `${id} should be ${st}`).join(', ')}` : null;
  },
  recordFields: (s, map) => {
    const bad = [];
    for (const [id, fields] of Object.entries(map)) {
      const r = s.records.find(x => x.id === id);
      for (const [f, v] of Object.entries(fields)) if (!r || !eq(r[f], v)) bad.push(`${id}.${f} = ${JSON.stringify(r?.[f])}, expected ${JSON.stringify(v)}`);
    }
    return bad.length ? bad.join('; ') : null;
  }
};

const files = existsSync(TICKETS) ? readdirSync(TICKETS).filter(f => f.endsWith('.json') && f !== 'index.json') : [];
let checked = 0;
const failures = [];
for (const f of files) {
  const t = JSON.parse(readFileSync(join(TICKETS, f), 'utf8'));
  for (const ac of t.acceptanceCriteria ?? []) {
    if (!ac.expectedOutcome) continue;
    const state = simulate(ac.setup?.stateOverrides);
    for (const [key, want] of Object.entries(ac.expectedOutcome)) {
      checked++;
      const fn = ASSERT[key];
      const err = fn ? fn(state, want) : `unknown assertion key "${key}" (add it to ASSERT in scripts/audit-ac-logic.mjs)`;
      if (err) failures.push(`${f} :: ${ac.id} :: ${err}`);
    }
  }
}

if (failures.length) {
  failures.forEach(x => console.log(`FAIL ${x}`));
  process.exit(1);
}
console.log(`audit:ac-logic pass (${files.length} ticket file(s), ${checked} assertion(s))`);
