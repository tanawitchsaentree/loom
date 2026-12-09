#!/usr/bin/env node
// Prints the use_figma script for one Kit documentation page.
//
//   node scripts/figma-doc.mjs doc "KIT/Status Badge"     one doc page (spec from figma-doc/specs.json)
//   node scripts/figma-doc.mjs page "⚛️ Atoms"             every doc page of one Figma page (one use_figma call)
//   node scripts/figma-doc.mjs all                         every doc page in the kit (one use_figma call)
//   node scripts/figma-doc.mjs screen "Record detail"      annotate one screen (notes in specs.json screens[])
//   node scripts/figma-doc.mjs list                        every spec, in page order
//   node scripts/figma-doc.mjs audit                       print the drift audit script
//
// The generator (figma-doc/doc-page.js) reads the master live, so a regenerated page always matches
// the component. Usage notes, level, status and placement live in figma-doc/specs.json (reviewed text).
import { existsSync, readFileSync } from 'node:fs';
// Kit component names start with one prefix (project.config.json figma.prefix, e.g. "KIT/").
// The generators are written with "CO/" as the placeholder and get the real prefix when printed.
const CFG_FILE = new URL('../project.config.json', import.meta.url);
const PREFIX = (existsSync(CFG_FILE) ? JSON.parse(readFileSync(CFG_FILE, 'utf8')).figma?.prefix : null) ?? 'KIT/';

const DIR = new URL('./figma-doc/', import.meta.url);
const specs = JSON.parse(readFileSync(new URL('specs.json', DIR), 'utf8'));
const [cmd, name] = process.argv.slice(2);

if (cmd === 'list') {
  for (const s of specs.docs) console.log(`${s.page.padEnd(16)} ${s.target}`);
  for (const s of specs.screens || []) console.log(`${s.page.padEnd(16)} screen ${s.name} (${s.notes.length} notes)`);
} else if (cmd === 'doc' || cmd === 'page' || cmd === 'all') {
  const list = cmd === 'all' ? specs.docs : cmd === 'doc' ? specs.docs.filter((d) => d.target === name) : specs.docs.filter((d) => d.page === name);
  if (!list.length) { console.error('no spec for ' + name + ' (see figma-doc/specs.json)'); process.exit(1); }
  console.log(readFileSync(new URL('doc-page.js', DIR), 'utf8').replace('const SPECS = __SPECS__;', 'const SPECS = ' + JSON.stringify(list) + ';'));
} else if (cmd === 'screen') {
  const list = (specs.screens || []).filter((s) => !name || s.name === name);
  if (!list.length) { console.error('no screen spec for ' + name + ' (see figma-doc/specs.json screens[])'); process.exit(1); }
  console.log(readFileSync(new URL('annotate-screen.js', DIR), 'utf8').replace('const SCREENS = __SCREENS__;', 'const SCREENS = ' + JSON.stringify(list) + ';'));
} else if (cmd === 'audit') {
  const screens = (specs.screens || []).map((s) => ({ name: s.name, page: s.page, section: s.section, frame: s.frame, targets: s.notes.map((n) => n.target) }));
  console.log(readFileSync(new URL('audit.js', DIR), 'utf8').replace('__SPECS__', JSON.stringify(specs.docs.map((d) => ({ target: d.target, page: d.page })))).replace('__SCREENS__', JSON.stringify(screens)).replace('__EXCEPTIONS__', JSON.stringify(specs.auditExceptions || [])).replaceAll('CO/', PREFIX));
} else {
  console.error('usage: figma-doc.mjs doc "<component>" | page "<page>" | all | screen "<name>" | list | audit');
  process.exit(1);
}
