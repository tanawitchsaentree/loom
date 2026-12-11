#!/usr/bin/env node
// Loom check: every page a word could mean (routes and headings), so a change lands on the page that
// was meant. One hit: go. Several: confirm which. Usage: node scripts/loom/where.mjs <word>
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const word = process.argv.slice(2).join(' ').trim();
if (!word) { console.error('Usage: node scripts/loom/where.mjs <word>'); process.exit(1); }
const re = new RegExp(word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
const files = execSync('git ls-files', { encoding: 'utf8' }).split('\n').filter((f) => f && existsSync(f) && !/node_modules|dist\//.test(f));
const hits = [];
for (const f of files) {
  const next = f.match(/^(?:src\/)?app\/(.*?)\/?page\.(?:tsx|jsx|ts|js|mdx)$/) ?? f.match(/^src\/routes\/(.*?)\/?\+page\.svelte$/);
  if (next && re.test(next[1])) hits.push(`route /${next[1]}  ->  ${f}`);
  if (!/\.(ts|tsx|jsx|js|vue|svelte|html)$/.test(f)) continue;
  const t = readFileSync(f, 'utf8');
  for (const m of t.matchAll(/path[=:]\s*['"`]([^'"`]*)['"`]/g)) if (re.test(m[1])) hits.push(`route /${m[1].replace(/^\//, '')}  ->  ${f}`);
  const heads = [...t.matchAll(/<h[1-3][^>]*>\s*([^<{]+?)\s*</g)].map((m) => m[1]).filter((h) => re.test(h));
  if (heads.length) hits.push(`"${[...new Set(heads)].slice(0, 3).join('", "')}"  ->  ${f}`);
}
const uniq = [...new Set(hits)];
if (!uniq.length) { console.log(`No page matches "${word}". Ask which page is meant.`); process.exit(0); }
console.log(`"${word}" could mean ${uniq.length} place${uniq.length === 1 ? '' : 's'}:`);
for (const h of uniq.slice(0, 20)) console.log('  ' + h);
console.log(uniq.length === 1 ? 'One match: go.' : 'More than one: confirm which before changing it.');
