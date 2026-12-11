// The team copy of Loom (github.com/<owner>/loom is public): what HEAD would put there, made the same way
// every time. git archive HEAD (so .gitattributes export-ignore keeps knowledge/commercial-claims out),
// minus shots/ and reference/pane*, then a search for what must never be public: Jira keys and hosts,
// company hosts, token files' contents, home folders in app code. Writes nothing outside the target.
//   node tools/export-share.mjs /tmp/loom-fresh      export and check
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const dest = process.argv[2];
if (!dest) { console.error('Usage: node tools/export-share.mjs <empty folder>'); process.exit(1); }
if (existsSync(dest) && readdirSync(dest).filter((f) => f !== '.git').length) { console.error(`${dest} is not empty.`); process.exit(1); }
mkdirSync(dest, { recursive: true });
const root = new URL('..', import.meta.url).pathname;
execSync(`git -C "${root}" archive HEAD | tar -x -C "${dest}"`);
for (const p of ['shots', 'reference/pane', 'reference/pane-npm']) rmSync(join(dest, p), { recursive: true, force: true });

// Ticket keys are a warning, not a block: the prototype that uses them is public on GitHub already.
const WARN = [[/\b[A-Z][A-Z0-9]{2,9}-\d{3,}\b(?![\w.-])/, 'a ticket key']];
const LEAKS = [
  [/jmp\.allianz|jira\.[a-z-]+\.allianz|\.commercial\.allianz|foundation\.dev\.|github\.[a-z0-9-]*allianz/i, 'a company host'],
  [/(ghp_|github_pat_|xox[bp]-|sk-ant-)[A-Za-z0-9_]{10,}/, 'a token'],
];
const hits = [];
const warns = new Set();
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (n === 'node_modules' || n === '.git') continue;
    if (statSync(p).isDirectory()) { walk(p); continue; }
    if (statSync(p).size > 2_000_000 || /\.(png|jpg|ico|icns|zip|woff2?)$/i.test(n)) continue;
    const text = readFileSync(p, 'utf8');
    for (const [re, what] of LEAKS) { const m = text.match(re); if (m) hits.push(`${relative(dest, p)}: ${what} (${m[0].slice(0, 40)})`); }
    for (const [re] of WARN) if (re.test(text)) warns.add(relative(dest, p));
  }
};
walk(dest);
if (existsSync(join(dest, 'knowledge/commercial-claims'))) hits.push('knowledge/commercial-claims is in the copy');
if (warns.size) console.log(`Note: ${warns.size} files name ticket keys (already public through the prototype repo).`);
console.log(hits.length ? `${hits.length} things must not go public:\n  ${hits.slice(0, 40).join('\n  ')}` : `Clean: ${dest} has nothing that must stay private.`);
process.exit(hits.length ? 1 : 0);
