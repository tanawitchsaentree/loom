#!/usr/bin/env node
/**
 * audit-state-version.mjs - mock data changed, so the cached state must be thrown away.
 *
 * The prototype keeps mock state in sessionStorage and only re-seeds when STATE_VERSION in
 * src/app/core/mock/state/mock-state.service.ts changes. A seed change without a bump shows the
 * old data to everyone who opened the app before ("No sections found", 936a260b). The 2026-11-29
 * history read found STATE_VERSION bumped 17 times across about 100 commits that changed mock data.
 *
 * Looks at what is staged (in the git hook) or, when nothing is staged, at the working tree.
 */
import { execSync } from 'node:child_process';

const sh = (c) => execSync(c, { encoding: 'utf8' });
const DATA = 'src/app/core/mock/data/';
const STATE = 'src/app/core/mock/state/mock-state.service.ts';

// A repo with no commit yet has no cached state anywhere to invalidate.
let hasHead = true;
try { sh('git rev-parse --verify HEAD'); } catch { hasHead = false; }
if (!hasHead) { console.log('audit:state-version pass (no commit yet)'); process.exit(0); }
const staged = sh('git diff --cached --name-only').split('\n').filter(Boolean);
const base = staged.length ? '--cached' : 'HEAD';
const changed = staged.length ? staged : sh('git diff HEAD --name-only').split('\n').filter(Boolean);
const data = changed.filter((f) => f.startsWith(DATA) && f.endsWith('.json'));

if (!data.length) { console.log('audit:state-version pass (no mock data changed)'); process.exit(0); }
const diff = changed.includes(STATE) ? sh(`git diff ${base} -- "${STATE}"`) : '';
if (/^\+\s*const STATE_VERSION\s*=/m.test(diff)) {
  console.log(`audit:state-version pass (${data.length} data file(s) changed, STATE_VERSION bumped)`);
  process.exit(0);
}
console.log(`MOCK DATA CHANGED WITHOUT A STATE_VERSION BUMP: ${data.join(', ')}`);
console.log(`Bump STATE_VERSION in ${STATE} (and say why in the comment above it), or the cached state hides the change.`);
process.exit(1);
