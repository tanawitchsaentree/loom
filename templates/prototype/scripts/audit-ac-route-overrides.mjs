#!/usr/bin/env node
// audit:ac-route-overrides - an AC's route must be reachable with the state its setup creates.
// Some pages redirect away unless the mock state has something in place (a selected item, a step
// already done). List those pages in RULES; every AC that routes there must set what they need.
//
// Example rule for a wizard step that redirects to its first step without a selection:
//   { route: '/wizard/step-2', requires: o => !!o?.wizard?.selectedId,
//     message: 'route /wizard/step-2 needs stateOverrides.wizard.selectedId (else it redirects to step 1)' }
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const TICKET_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'tickets');
const RULES = [];

const violations = [];
const files = existsSync(TICKET_DIR) ? readdirSync(TICKET_DIR) : [];
for (const file of files) {
  if (!file.endsWith('.json') || file === 'index.json') continue;
  const ticket = JSON.parse(readFileSync(join(TICKET_DIR, file), 'utf8'));
  for (const ac of ticket.acceptanceCriteria || []) {
    const route = ac.howToTest?.route;
    const rule = route && RULES.find(r => r.route === route);
    if (rule && !rule.requires(ac.setup?.stateOverrides)) violations.push(`${file} :: ${ac.id} (${route}): ${rule.message}`);
  }
}
if (violations.length) {
  violations.forEach(v => console.error('FAIL ' + v));
  process.exit(1);
}
console.log(`audit:ac-route-overrides pass (${RULES.length} redirecting route rule(s))`);
