#!/usr/bin/env node
/**
 * knowledge.mjs - knowledge packs: domain knowledge a project can switch on (patterns, cookbook,
 * screen map, domain rules). A pack is a folder with a pack.json (see knowledge/README.md).
 *
 *   npm run knowledge -- list                     # packs found, and which are enabled
 *   npm run knowledge -- check <folder>           # is this folder a valid pack (manifest, no project data)
 *   npm run knowledge -- add <folder>             # copy a pack in (e.g. a Harmonize cookbook) and enable it
 *
 * Packs are looked for in knowledge/ of this project, in --knowledge-dir, and in Loom's knowledge/.
 */
import { cpSync, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, join, resolve } from 'node:path';
import { ROOT } from './lib/project.mjs';

const [cmd, arg] = process.argv.slice(2);
const CFG = join(ROOT, 'project.config.json');
const cfg = existsSync(CFG) ? JSON.parse(readFileSync(CFG, 'utf8')) : {};
const REQUIRED = ['name', 'title', 'version', 'covers'];

function validate(dir) {
  const errs = [];
  const f = join(dir, 'pack.json');
  if (!existsSync(f)) return ['no pack.json'];
  const m = JSON.parse(readFileSync(f, 'utf8'));
  for (const k of REQUIRED) if (!m[k]) errs.push(`pack.json has no "${k}"`);
  if (!existsSync(join(dir, 'README.md'))) errs.push('no README.md (say what the pack covers and how to use it)');
  for (const e of m.entry ?? []) if (!existsSync(join(dir, e.path))) errs.push(`entry ${e.path} does not exist`);
  try {
    execFileSync(process.execPath, [join(ROOT, 'scripts/audit-template-clean.mjs'), dir], { stdio: 'pipe' });
  } catch (e) {
    errs.push('project data found (run node scripts/audit-template-clean.mjs ' + dir + '):\n' + String(e.stdout).split('\n').slice(0, 8).join('\n'));
  }
  return errs;
}

function found() {
  const out = new Map();
  for (const d of [join(ROOT, 'knowledge'), join(ROOT, '..', '..', 'knowledge')]) {
    if (!existsSync(d)) continue;
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (!n.startsWith('_') && statSync(p).isDirectory() && existsSync(join(p, 'pack.json')) && !out.has(n)) out.set(n, p);
    }
  }
  return out;
}

if (cmd === 'list') {
  const on = new Set(cfg.knowledge ?? []);
  for (const [n, p] of found()) {
    const m = JSON.parse(readFileSync(join(p, 'pack.json'), 'utf8'));
    console.log(`${on.has(n) ? '[on] ' : '[off]'} ${n.padEnd(22)} ${m.title}  (${p})`);
  }
} else if (cmd === 'check' && arg) {
  const errs = validate(resolve(arg));
  console.log(errs.length ? errs.map((e) => 'FAIL ' + e).join('\n') : `ok: ${arg} is a valid knowledge pack`);
  process.exit(errs.length ? 1 : 0);
} else if (cmd === 'add' && arg) {
  const src = resolve(arg);
  const errs = validate(src);
  if (errs.length) { console.log(errs.map((e) => 'FAIL ' + e).join('\n')); process.exit(1); }
  const name = JSON.parse(readFileSync(join(src, 'pack.json'), 'utf8')).name ?? basename(src);
  cpSync(src, join(ROOT, 'knowledge', name), { recursive: true });
  cfg.knowledge = [...new Set([...(cfg.knowledge ?? []), name])];
  writeFileSync(CFG, JSON.stringify(cfg, null, 2) + '\n');
  console.log(`added knowledge/${name} and enabled it`);
} else {
  console.error('usage: knowledge.mjs list | check <folder> | add <folder>');
  process.exit(1);
}
