#!/usr/bin/env node
// Loom check: the whole repo, not only what a commit touches. At most 5 things, each with a line to hand
// to Claude; report in .scan/latest.md (git-ignored). Reads only. Usage: node scripts/loom/scan.mjs
import { execSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';

const sh = (c) => { try { return execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };
const items = [];
const notes = [];
const before = sh('git status --porcelain');
const pkg = existsSync('package.json') ? JSON.parse(readFileSync('package.json', 'utf8')) : {};
for (const name of ['lint', 'typecheck', 'test'].filter((k) => pkg.scripts?.[k])) {
  const r = spawnSync('npm', ['run', '--silent', name, ...(name === 'test' ? ['--', '--watch=false'] : [])], { encoding: 'utf8', timeout: 300_000, env: { ...process.env, CI: '1', LOOM_READONLY: '1' } });
  if (r.status !== 0) items.push({ w: 80, t: `npm run ${name} fails`, d: ((r.stdout || '') + (r.stderr || '')).trim().split('\n').slice(-3).join(' / ').slice(0, 300), a: `Run npm run ${name} and fix what it reports.` });
  else notes.push(`npm run ${name}: passes.`);
}
const hat = spawnSync('node', ['scripts/loom/escape-hatches.mjs'], { encoding: 'utf8', env: { ...process.env, LOOM_READONLY: '1' } });
if (hat.status === 1) items.push({ w: 70, t: 'An exit past a check was added', d: hat.stdout.trim().split('\n')[0], a: 'Run node scripts/loom/escape-hatches.mjs and remove the new exit or record why.' });
const stale = before.split('\n').filter(Boolean).map((l) => l.slice(3)).filter((f) => existsSync(f) && Date.now() - statSync(f).mtimeMs > 86_400_000);
if (stale.length) items.push({ w: 60, t: `${stale.length} file${stale.length === 1 ? '' : 's'} left uncommitted for more than a day`, d: stale.slice(0, 6).join(', '), a: 'Commit each uncommitted file with its change, or delete it if it is scaffolding.' });
const big = sh('git ls-files').split('\n').filter((f) => /\.(ts|tsx|js|jsx|vue|svelte)$/.test(f) && !/\.spec\.|\.test\.|node_modules|dist\//.test(f) && existsSync(f))
  .map((f) => [f, readFileSync(f, 'utf8').split('\n').length]).filter(([, n]) => n > 400).sort((a, b) => b[1] - a[1]);
if (big.length) items.push({ w: 30, t: `${big.length} code file${big.length === 1 ? '' : 's'} over 400 lines`, d: big.slice(0, 5).map(([f, n]) => `${f} ${n}`).join(', '), a: 'Split the largest file before the next change lands in it.' });
const a = spawnSync('npm', ['audit', '--omit=dev', '--json'], { encoding: 'utf8', timeout: 90_000 });
try { const v = JSON.parse(a.stdout || '{}').metadata?.vulnerabilities; if (v) { notes.push(`npm audit: ${v.critical ?? 0} critical, ${v.high ?? 0} high.`); const n = (v.critical ?? 0) + (v.high ?? 0); if (n) items.push({ w: 75, t: `${n} high or critical vulnerabilities in shipped packages`, d: 'npm audit --omit=dev', a: 'Update what can be updated without a breaking change; list the rest.' }); } } catch { notes.push('npm audit: no answer.'); }
if (sh('git status --porcelain') !== before) items.push({ w: 100, t: 'A check changed files while the scan ran', d: 'git status differs', a: 'Run git diff: make that check read-only.' });
items.sort((x, y) => y.w - x.w);
const md = [`# Repo scan ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`, '', items.length ? `${items.length} thing${items.length === 1 ? '' : 's'} to look at:` : 'Nothing to look at.', '',
  ...items.slice(0, 5).flatMap((x, i) => [`${i + 1}. **${x.t}**`, `   ${x.d}`, `   Ask Claude: "${x.a}"`, '']), '## Notes', ...notes.map((n) => `- ${n}`), ''].join('\n');
mkdirSync('.scan', { recursive: true });
writeFileSync('.scan/latest.md', md);
writeFileSync('.scan/latest.json', JSON.stringify({ at: new Date().toISOString(), items: items.slice(0, 5), total: items.length, notes }, null, 2));
console.log(md);
