#!/usr/bin/env node
/**
 * setup.mjs - turn the blank template into your project. Safe to run again.
 *
 *   npm run setup                                 # asks, with your current answers as defaults
 *   npm run setup -- --answers setup.json         # no questions (Loom "New project" uses this)
 *   npm run setup -- --check                      # what is connected, as JSON (machine readable)
 *   npm run setup -- --answers a.json --knowledge-dir <folder with packs>
 *
 * Writes: project.config.json, src/app/core/config/project.config.ts, loom.project.json,
 * scripts/figma-pipeline/manifest.json (Figma file keys), CLAUDE.md (name), src/index.html (title),
 * angular.json (production base href from the deployed URL), knowledge/<pack>/ for every pack you
 * enable, and turns off the template-only audit. Never writes or reads a secret: token files are
 * only checked for being there.
 *
 * Answers file (every field optional; see setup.example.json):
 *   { "name", "productName", "productArea", "jira": { "baseUrl", "projectKey" },
 *     "confluence": { "baseUrl", "spaceKey", "pages": [] }, "prototype": { "deployedUrl", "pages": [] },
 *     "figma": { "kit", "team", "libraries": [], "prefix" }, "knowledge": ["commercial-claims"],
 *     "cookbook": "<pack name | path to a pack folder | path to recipes.json>" }
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { ROOT } from './lib/project.mjs';
import { recipePage } from './cookbook/pages.mjs';

const args = process.argv.slice(2);
const flag = (f) => (args.includes(f) ? args[args.indexOf(f) + 1] : null);
const CHECK = args.includes('--check');
const answersFile = flag('--answers');
const CFG = join(ROOT, 'project.config.json');
const readJson = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : d);
const writeJson = (p, v) => writeFileSync(p, JSON.stringify(v, null, 2) + '\n');
const cfg = readJson(CFG, {});

/** Knowledge packs: knowledge/ in this project, then the folder given, then Loom's knowledge/ (two levels up). */
function packDirs() {
  const dirs = [flag('--knowledge-dir'), join(ROOT, 'knowledge'), join(ROOT, '..', '..', 'knowledge')].filter(Boolean).map((d) => resolve(d));
  const packs = new Map();
  for (const d of dirs) {
    if (!existsSync(d)) continue;
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (!n.startsWith('_') && statSync(p).isDirectory() && existsSync(join(p, 'pack.json')) && !packs.has(n)) packs.set(n, { dir: p, meta: readJson(join(p, 'pack.json'), {}) });
    }
  }
  return packs;
}

/** "https://www.figma.com/design/<key>/Name?node-id=..." -> "<key>"; a bare key stays a key. */
function figmaKey(v) {
  if (!v) return '';
  const m = String(v).match(/figma\.com\/(?:design|file|board|proto)\/([A-Za-z0-9]{10,40})/);
  return m ? m[1] : /^[A-Za-z0-9]{10,40}$/.test(String(v).trim()) ? String(v).trim() : '';
}

// ── --check: what is connected. Prints JSON, exits 0 when nothing required is missing. ──────
function check() {
  const out = [];
  const add = (id, label, status, detail, fix = '') => out.push({ id, label, status, detail, fix });
  const home = homedir();
  const tokenFile = (id, file, what) => {
    const p = join(home, file);
    if (!existsSync(p)) return add(id, what, 'missing', `~/${file} not found`, `Create a personal access token, save it as ~/${file}, then: chmod 600 ~/${file}`);
    const mode = statSync(p).mode & 0o777;
    add(id, what, mode & 0o077 ? 'warn' : 'ok', mode & 0o077 ? `~/${file} is readable by others` : `~/${file} found`, mode & 0o077 ? `chmod 600 ~/${file}` : '');
  };
  const run = (cmd, a) => { try { return { ok: true, out: execFileSync(cmd, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000 }) }; } catch (e) { return { ok: false, out: String(e.stdout ?? '') + String(e.stderr ?? '') }; } };

  const major = Number(process.versions.node.split('.')[0]);
  add('node', 'Node.js', major >= 20 ? 'ok' : 'missing', `v${process.versions.node}`, major >= 20 ? '' : 'Install Node.js 20 or newer');
  add('npmrc', 'Company npm registry (.npmrc)', existsSync(join(ROOT, '.npmrc')) || existsSync(join(home, '.npmrc')) ? 'ok' : 'missing', existsSync(join(ROOT, '.npmrc')) ? '.npmrc in the project' : existsSync(join(home, '.npmrc')) ? '~/.npmrc' : 'no .npmrc', 'cp .npmrc.example .npmrc and fill in the Nexus host (CONTRIBUTING.md)');
  add('deps', 'Packages installed', existsSync(join(ROOT, 'node_modules', '@allianz', 'ng-aquila')) ? 'ok' : 'missing', existsSync(join(ROOT, 'node_modules')) ? 'node_modules present' : 'no node_modules', 'npm install');
  const gh = run('gh', ['auth', 'status']);
  add('github', 'GitHub (gh)', gh.ok ? 'ok' : 'warn', gh.ok ? (gh.out.match(/Logged in to ([^\s]+)/g) ?? ['logged in']).join(', ') : 'gh not logged in or not installed', 'gh auth login');
  tokenFile('ghe', '.github_enterprise_pat', 'Company GitHub token');
  tokenFile('jira', '.jira_pat', 'Jira token');
  tokenFile('confluence', '.confluence_pat', 'Confluence token');
  const mcp = run('claude', ['mcp', 'list']);
  const hasFigma = mcp.ok && /figma/i.test(mcp.out);
  add('figma-mcp', 'Figma MCP in Claude Code', hasFigma ? 'ok' : mcp.ok ? 'missing' : 'warn', hasFigma ? 'a figma server is configured' : mcp.ok ? 'no figma server in claude mcp list' : 'claude CLI not found', 'claude mcp add --transport http figma https://mcp.figma.com/mcp (then log in from Claude Code)');
  const c = readJson(CFG, {});
  add('project', 'Project answers', c.template === false ? 'ok' : 'missing', c.template === false ? `${c.productName ?? c.name}` : 'setup not run yet', 'npm run setup');
  add('figma-kit', 'Figma Kit file', c.figma?.kit ? 'ok' : 'warn', c.figma?.kit ? `key ${c.figma.kit}` : 'not set', 'npm run setup and paste the Kit file URL');
  add('deployed', 'Deployed link', c.prototype?.deployedUrl ? 'ok' : 'warn', c.prototype?.deployedUrl || 'not set', 'npm run setup and paste the link the team opens');
  add('knowledge', 'Knowledge packs', (c.knowledge ?? []).length ? 'ok' : 'warn', (c.knowledge ?? []).join(', ') || 'none enabled', 'npm run knowledge -- list');
  const required = new Set(['node', 'npmrc', 'deps', 'project']);
  const ok = out.every((x) => !required.has(x.id) || x.status === 'ok');
  console.log(JSON.stringify({ ok, checks: out }, null, 2));
  process.exit(ok ? 0 : 1);
}
if (CHECK) check();

// ── Answers ──────────────────────────────────────────────────────────────────
async function ask() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const q = async (label, def = '') => (await rl.question(`${label}${def ? ` [${def}]` : ''}: `)).trim() || def;
  const packs = [...packDirs().keys()];
  console.log('\nSet up this prototype. Press Enter to keep the value in brackets.\n');
  const a = {
    name: await q('Project id (folder-friendly)', cfg.template ? basename(ROOT) : cfg.name),
    productName: await q('Product name shown in the header', cfg.productName),
    productArea: await q('Product area (e.g. Commercial Claims)', cfg.productArea),
    jira: { baseUrl: await q('Jira base URL', cfg.jira?.baseUrl), projectKey: await q('Jira project key', cfg.jira?.projectKey) },
    confluence: { baseUrl: await q('Confluence base URL', cfg.confluence?.baseUrl), spaceKey: await q('Confluence space key', cfg.confluence?.spaceKey), pages: (await q('Confluence page URLs to keep at hand (comma separated)', (cfg.confluence?.pages ?? []).join(', '))).split(',').map((s) => s.trim()).filter(Boolean) },
    prototype: { deployedUrl: await q('Deployed prototype URL (the link the team opens)', cfg.prototype?.deployedUrl) },
    figma: {
      kit: await q('Figma Kit file URL (Claude may write here)', cfg.figma?.kit),
      team: await q('Team Figma file URL (read only)', cfg.figma?.team),
      libraries: (await q('Figma library file URLs (comma separated, read only)', (cfg.figma?.libraries ?? []).join(', '))).split(',').map((s) => s.trim()).filter(Boolean),
      prefix: await q('Kit component prefix', cfg.figma?.prefix ?? 'KIT/')
    },
    knowledge: (await q(`Knowledge packs to enable (${packs.join(', ') || 'none found'})`, (cfg.knowledge ?? []).join(', '))).split(',').map((s) => s.trim()).filter(Boolean),
    cookbook: await q('Cookbook to use (a pack name, a pack folder or a recipes.json path; empty = start your own)', cfg.cookbook?.from ?? '')
  };
  rl.close();
  return a;
}

const a = answersFile ? readJson(resolve(answersFile), null) : await ask();
if (!a) { console.error(`No answers file at ${answersFile}`); process.exit(1); }

// ── Knowledge packs and cookbook ───────────────────────────────────────────────
const packs = packDirs();
const enabled = [];
for (const name of a.knowledge ?? []) {
  const p = packs.get(name);
  if (!p) { console.log(`  knowledge pack "${name}" not found (looked in knowledge/ and --knowledge-dir), skipped`); continue; }
  const target = join(ROOT, 'knowledge', name);
  if (resolve(p.dir) !== resolve(target)) { mkdirSync(join(ROOT, 'knowledge'), { recursive: true }); cpSync(p.dir, target, { recursive: true }); }
  enabled.push(name);
}
let cookbook = { recipes: null, from: a.cookbook || '' };
if (a.cookbook) {
  const asPack = packs.get(a.cookbook);
  const dir = asPack ? join(ROOT, 'knowledge', a.cookbook) : existsSync(a.cookbook) && statSync(a.cookbook).isDirectory() ? resolve(a.cookbook) : null;
  if (dir && !asPack) {
    const name = basename(dir);
    cpSync(dir, join(ROOT, 'knowledge', name), { recursive: true });
    if (!enabled.includes(name)) enabled.push(name);
    cookbook.recipes = `knowledge/${name}/cookbook/recipes.json`;
  } else if (dir) {
    if (!enabled.includes(a.cookbook)) { cpSync(asPack.dir, join(ROOT, 'knowledge', a.cookbook), { recursive: true }); enabled.push(a.cookbook); }
    cookbook.recipes = `knowledge/${a.cookbook}/cookbook/recipes.json`;
  } else if (existsSync(a.cookbook) && a.cookbook.endsWith('.json')) {
    cpSync(resolve(a.cookbook), join(ROOT, 'scripts', 'cookbook', 'recipes.json'));
    cookbook.recipes = null;
  } else {
    console.log(`  cookbook "${a.cookbook}" is not a pack, a folder or a recipes.json here; recorded only`);
  }
  if (cookbook.recipes && !existsSync(join(ROOT, cookbook.recipes))) { console.log(`  ${cookbook.recipes} not found, the cookbook stays the project's own`); cookbook.recipes = null; }
}

// ── project.config.json ──────────────────────────────────────────────────────
const next = {
  template: false,
  name: a.name || cfg.name || 'prototype',
  productName: a.productName || cfg.productName || 'New prototype',
  productArea: a.productArea || cfg.productArea || '',
  prototype: { deployedUrl: a.prototype?.deployedUrl ?? cfg.prototype?.deployedUrl ?? '', localUrl: cfg.prototype?.localUrl ?? 'http://localhost:4200', pages: a.prototype?.pages ?? cfg.prototype?.pages ?? ['home', 'records', 'records/rec-001'] },
  jira: { baseUrl: a.jira?.baseUrl ?? '', projectKey: a.jira?.projectKey ?? '' },
  confluence: { baseUrl: a.confluence?.baseUrl ?? '', spaceKey: a.confluence?.spaceKey ?? '', pages: a.confluence?.pages ?? [] },
  figma: { prefix: a.figma?.prefix || 'KIT/', kit: figmaKey(a.figma?.kit), team: figmaKey(a.figma?.team), libraries: (a.figma?.libraries ?? []).map(figmaKey).filter(Boolean) },
  knowledge: enabled,
  cookbook
};
writeJson(CFG, next);

// ── Files that carry a project fact ──────────────────────────────────────────
const tsEsc = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
writeFileSync(join(ROOT, 'src/app/core/config/project.config.ts'), `// Written by \`npm run setup\` (scripts/setup.mjs) from your answers. Edit the answers file and run
// setup again rather than editing this by hand. Holds only what the app shows; URLs and Figma
// keys for tools live in project.config.json and loom.project.json.
export const PROJECT = {
  productName: '${tsEsc(next.productName)}',
  productArea: '${tsEsc(next.productArea || 'Not set yet')}'
} as const;
`);
const man = readJson(join(ROOT, 'scripts/figma-pipeline/manifest.json'), { files: {}, artifacts: [] });
man.files.kit = { ...(man.files.kit ?? {}), fileKey: next.figma.kit };
man.files.team = { ...(man.files.team ?? {}), fileKey: next.figma.team };
// Every recipe of the chosen cookbook gets its manifest entry (figma-pipeline check expects one), so
// the cookbook pages can be built and stamped in the Kit without hand edits.
const book = readJson(join(ROOT, cookbook.recipes ?? 'scripts/cookbook/recipes.json'), { recipes: [] });
man.artifacts = (man.artifacts ?? []).filter((x) => x.kind !== 'recipe' || (book.recipes ?? []).some((r) => `recipe:${r.id}` === x.spec));
for (const r of book.recipes ?? []) {
  if (man.artifacts.some((x) => x.spec === `recipe:${r.id}`)) continue;
  man.artifacts.push({ id: r.id.toLowerCase(), kind: 'recipe', spec: `recipe:${r.id}`, figma: { file: 'kit', page: recipePage(r), name: `Recipe · ${r.id}` }, code: [], uses: [] });
}
writeJson(join(ROOT, 'scripts/figma-pipeline/manifest.json'), man);
for (const [file, from, to] of [['CLAUDE.md', /^# .*?: project rules$/m, `# ${next.productName}: project rules`], ['src/index.html', /<title>.*<\/title>/, `<title>${next.productName}</title>`]]) {
  const p = join(ROOT, file);
  writeFileSync(p, readFileSync(p, 'utf8').replace(from, to));
}
let base = '/';
try { if (next.prototype.deployedUrl) { const p = new URL(next.prototype.deployedUrl).pathname; base = p.endsWith('/') ? p : `${p}/`; } } catch { /* not a URL: keep / */ }
const ng = readJson(join(ROOT, 'angular.json'), null);
if (ng) { const prj = Object.values(ng.projects)[0]; prj.architect.build.configurations.production.baseHref = base; writeJson(join(ROOT, 'angular.json'), ng); }

// loom.project.json: what Loom reads (shape: Loom docs/onboarding-team.md). Team and assign stay
// empty here; people are added from Loom, by git email, never from Jira data.
const loomFile = join(ROOT, 'loom.project.json');
const loom = readJson(loomFile, {});
writeJson(loomFile, {
  name: next.productName,
  prototype: { shared: next.prototype.deployedUrl, local: 4200, workspace: 'public/workspace' },
  figma: { kit: next.figma.kit, readOnly: [next.figma.team, ...next.figma.libraries].filter(Boolean), pipeline: 'scripts/figma-pipeline', prefix: next.figma.prefix },
  jira: next.jira,
  confluence: { baseUrl: next.confluence.baseUrl, spaceKey: next.confluence.spaceKey },
  knowledge: enabled.map((n) => `knowledge/${n}`),
  owners: loom.owners ?? null,
  streams: loom.streams ?? [],
  team: loom.team ?? [],
  assign: loom.assign ?? {},
  ideas: loom.ideas ?? { prefix: 'idea/', serve: ['npx', 'ng', 'serve', '--port', '{port}', '--host', '127.0.0.1'] }
});

console.log(`\nDone. ${next.productName} is set up.`);
console.log(`  Knowledge packs: ${enabled.join(', ') || 'none'}${cookbook.recipes ? `; cookbook from ${cookbook.recipes}` : ''}`);
console.log(`  Figma Kit: ${next.figma.kit || 'not set'}; team file: ${next.figma.team || 'not set'}; base href: ${base}`);
console.log('\nNext:');
console.log('  1. npm run setup -- --check      (see what is connected; fix anything marked missing)');
console.log('  2. npm start                     (open http://localhost:4200)');
console.log('  3. Read SETUP.md "Your first screen", then ask Claude to build it from the production page');
console.log('  4. git add -A && git commit -m "chore: project set up"   (the commit gate runs)');
