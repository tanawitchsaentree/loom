#!/usr/bin/env node
// audit:prototype-links - every route a reviewer can be sent to must exist, and every ticket file
// must be able to explain itself when they get there.
//
// Why: an AC's howToTest.route is hand-typed and the compiler never checks it. A wrong route sends
// a reviewer to the wrong screen with no explanation. Concrete ids only: '/records/rec-001', never
// '/records/:recordId'.
//
// Route files: app.routes.ts, plus any feature routes file listed in ROUTE_FILES with its prefix.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TICKET_DIR = join(ROOT, 'public', 'tickets');

// [file, prefix]. Add a line when a feature gets its own <name>.routes.ts.
const ROUTE_FILES = [['src/app/app.routes.ts', '']];

const patterns = new Set();
for (const [file, prefix] of ROUTE_FILES) {
  const src = readFileSync(join(ROOT, file), 'utf8');
  for (const m of src.matchAll(/path:\s*'([^']*)'/g)) {
    const p = [prefix, m[1]].filter(Boolean).join('/');
    if (p && p !== '**') patterns.add('/' + p);
  }
}

function routeExists(route) {
  // The router matches the path only; '?view=x' selects a view on the page.
  const want = route.split(/[?#]/)[0].replace(/^\//, '').split('/');
  for (const pattern of patterns) {
    const have = pattern.replace(/^\//, '').split('/');
    if (have.length !== want.length) continue;
    if (have.every((seg, i) => seg.startsWith(':') || seg === want[i])) return true;
  }
  return false;
}

const violations = [];
let ticketCount = 0;
const files = existsSync(TICKET_DIR) ? readdirSync(TICKET_DIR) : [];
for (const file of files) {
  if (!file.endsWith('.json') || file === 'index.json') continue;
  ticketCount++;
  const ticket = JSON.parse(readFileSync(join(TICKET_DIR, file), 'utf8'));
  const acs = ticket.acceptanceCriteria || [];
  for (const ac of acs) {
    const route = ac.howToTest?.route;
    if (!route) {
      violations.push(`${file} :: ${ac.id}: howToTest.route is missing, Apply has nowhere to go`);
      continue;
    }
    if (/\/:[a-zA-Z]/.test(route)) {
      violations.push(`${file} :: ${ac.id}: route '${route}' still has a route param; write the concrete id (e.g. ${ticket.targetRecord ?? 'rec-001'})`);
    }
    if (!routeExists(route)) {
      violations.push(`${file} :: ${ac.id}: route '${route}' matches no path in ${ROUTE_FILES.map(r => r[0]).join(', ')}`);
    }
  }
  const authored = (ticket.walkthroughSteps || []).length;
  const runnable = acs.filter(ac => ac.buildStatus !== 'todo').length;
  if (authored === 0 && runnable === 0) {
    violations.push(`${file}: no walkthroughSteps and no built AC, nothing to show a reviewer who lands here`);
  }
}

if (violations.length) {
  console.error('audit:prototype-links found broken links:');
  for (const v of violations) console.error('  FAIL ' + v);
  process.exit(1);
}
console.log(`audit:prototype-links pass (${ticketCount} ticket file(s), ${patterns.size} route pattern(s))`);
