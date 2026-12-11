#!/usr/bin/env node
// No project or person in Loom's code (docs/architecture/loom-v2.md, phase 3): everything project specific
// lives in the project's loom.project.json / loom.project.local.json. Fails on a project name, ticket prefix,
// shared link, company host, Figma file key or home folder in console/electron or console/src/app.
// Comments are allowed (they explain where a rule came from); generated component-map.ts is data from the repo.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('../console/', import.meta.url).pathname;
const DIRS = ['electron', 'src/app'];
const SKIP = [/component-map\.ts$/, /\.spec\.ts$/];
const RULES = [
  [/tanawitchsaentree/, 'a person\'s GitHub name'],
  [/claim-management/, 'the project name'],
  [/\bBMPCC-/, 'the project\'s ticket prefix'],
  [/\.commercial\.allianz|foundation\.dev\./, 'a company host'],
  [/\b(?=[A-Za-z0-9]*\d)(?=[A-Za-z0-9]*[A-Z])(?!lucide)[A-Za-z0-9]{22}\b/, 'a Figma file key'],
  [/\/Users\/[a-z]/, 'a home folder'],
  [/usr-(mara|klaus|tobias)|Mara Mustermann|Tobias Grau|Klaus Schmidt/, 'a persona of one project'],
  // 2026-12-11: "Claims Kit" sat in 25 prompts and labels and one write guard compared the Kit's name with it,
  // so another project's Kit was refused. Words of one project's domain, not only its name.
  [/Claims Kit|Commercial Claims|Claims Explore|\bCLM-20\d\d|\bCHAMP\b|STATE_VERSION|Claims handler/, 'a word from one project\'s domain'],
];

const files = [];
const walk = (d) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(ts|cjs|mjs|html)$/.test(p) && !SKIP.some((r) => r.test(p))) files.push(p);
  }
};
for (const d of DIRS) walk(ROOT + d);

const hits = [];
for (const f of files) {
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    const code = line.replace(/\/\*.*?\*\//g, '').replace(/^\s*\/?\*.*$/, '').replace(/\/\/.*$/, '').replace(/<!--.*?-->/g, '');
    for (const [re, what] of RULES) if (re.test(code)) hits.push(`${relative(ROOT, f)}:${i + 1} ${what}: ${line.trim().slice(0, 110)}`);
  });
}
if (hits.length) {
  console.log(`${hits.length} project-specific values in Loom's code (move them to the project's loom.project.json):`);
  for (const h of hits) console.log(`  ${h}`);
  process.exit(1);
}
console.log(`ok   no project-specific values in ${files.length} files`);
