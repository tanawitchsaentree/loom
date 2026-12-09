#!/usr/bin/env node
// The cookbook in the Kit (Figma). Prints one use_figma script.
//
//   node scripts/cookbook/cli.mjs list                 chapters and recipes, in order, with status
//   node scripts/cookbook/cli.mjs pages                creates missing cookbook pages + page headers
//   node scripts/cookbook/cli.mjs recipe CC-1          one recipe page
//   node scripts/cookbook/cli.mjs chapter change       every recipe of one chapter
//   node scripts/cookbook/cli.mjs index                regenerates the Start here page (index of every recipe)
//   node scripts/cookbook/cli.mjs board CC-17          one recipe as a board section (why, shape, behaviour, hand-off)
//   node scripts/cookbook/cli.mjs example list-detail  one example generator (examples/<name>.js) filled with examples/<name>.data.json
//
// Reviewed text lives in recipes.json. Measured numbers come from scan.mjs (see README in PLAN.md).
import { readFileSync, existsSync } from 'node:fs';
import { recipePage, SCREEN_MAP_PAGE } from './pages.mjs';

const DIR = new URL('./', import.meta.url);
// The book: project.config.json cookbook.recipes (a knowledge pack's recipes.json), else the
// project's own scripts/cookbook/recipes.json.
const CFG = existsSync(new URL('../../project.config.json', DIR)) ? JSON.parse(readFileSync(new URL('../../project.config.json', DIR), 'utf8')) : {};
const BOOK_FILE = CFG.cookbook?.recipes ? new URL('../../' + CFG.cookbook.recipes, DIR) : new URL('recipes.json', DIR);
const book = JSON.parse(readFileSync(BOOK_FILE, 'utf8'));
const [cmd, arg] = process.argv.slice(2);
const byId = Object.fromEntries(book.recipes.map((r) => [r.id, r]));
const fill = (file, map) => Object.entries(map).reduce((s, [k, v]) => s.replace(k, JSON.stringify(v)), readFileSync(new URL(file, DIR), 'utf8'));

if (cmd === 'list') {
  for (const c of book.chapters) {
    console.log(`${c.page}`);
    for (const id of c.recipes) { const r = byId[id]; console.log(`  ${id.padEnd(6)} ${(r ? r.status : 'planned').padEnd(11)} ${r ? r.title : '(not written)'}`); }
  }
} else if (cmd === 'recipe' || cmd === 'chapter') {
  const list = cmd === 'recipe' ? [byId[arg]].filter(Boolean) : book.recipes.filter((r) => r.chapter === arg);
  if (!list.length) { console.error('nothing for ' + arg); process.exit(1); }
  console.log(fill('recipe-page.js', { __RECIPES__: list.map((r) => ({ ...r, page: recipePage(r) })), __CHAPTERS__: book.chapters }));
} else if (cmd === 'board') {
  const r = byId[arg]; if (!r) { console.error('no recipe ' + arg); process.exit(1); }
  console.log(fill('board-page.js', { __RECIPE__: r, __CHAPTER__: book.chapters.find((c) => c.id === r.chapter), __PAGE__: recipePage(r) }));
} else if (cmd === 'example') {
  const js = new URL(`examples/${arg}.js`, DIR), data = new URL(`examples/${arg}.data.json`, DIR);
  if (!existsSync(js) || !existsSync(data)) { console.error(`no example ${arg} (needs examples/${arg}.js and examples/${arg}.data.json)`); process.exit(1); }
  console.log(readFileSync(js, 'utf8').replace('__DATA__', JSON.stringify(JSON.parse(readFileSync(data, 'utf8')))));
} else if (cmd === 'pages' || cmd === 'index') {
  console.log(fill('index-page.js', { __BOOK__: { mode: cmd, start: book.start, chapters: book.chapters, recipes: book.recipes.map(({ id, chapter, title, rule, status, updated }) => ({ id, chapter, title, rule, status, updated, page: recipePage({ id, title }) })), screenMapPage: SCREEN_MAP_PAGE } }));
} else {
  console.error('usage: cli.mjs list | pages | index | recipe <id> | chapter <chapterId> | board <id> | example <name>');
  process.exit(1);
}
