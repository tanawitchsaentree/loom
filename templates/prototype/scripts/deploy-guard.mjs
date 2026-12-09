#!/usr/bin/env node
/**
 * deploy-guard.mjs - do not put uncommitted work on the shared link.
 *
 * The shared link should be a commit everyone can find again. Work sitting uncommitted in the tree
 * would go out with no history (RULE -2; e65c4a4a, 89a373bc). Runs first in `npm run deploy`.
 */
import { execSync } from 'node:child_process';

const dirty = execSync('git status --porcelain', { encoding: 'utf8' }).split('\n').filter(Boolean);
if (dirty.length) {
  console.log('Deploy stopped: these are not committed, so the shared link would not match any commit:');
  dirty.slice(0, 20).forEach((l) => console.log('  ' + l));
  if (dirty.length > 20) console.log(`  ... and ${dirty.length - 20} more`);
  console.log('Commit them (or remove them), then deploy again.');
  process.exit(1);
}
console.log('deploy-guard: tree is clean');
