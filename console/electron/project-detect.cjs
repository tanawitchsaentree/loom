// Loom works a project out by itself (2026-12-11, the designer: "Loom has to be smart on its own, from
// any GitHub repo"). Before this, a repo without a hand-written loom.project.json got generic defaults
// and a menu of empty pages. Now every value Loom can find in the repo is found here, with the evidence
// in plain words, and loom.project.json only overrides what the detection got wrong.
//
// Deterministic only (files, package.json, git), no Claude turn, so it is free and runs in well under a
// second; it is cached by project-config.cjs until one of the files it reads changes.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const json = (f) => { try { return JSON.parse(read(f)); } catch { return null; } };
const git = (repo, args) => { try { return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', timeout: 4000, maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };

/** The files whose change means the detection must run again. */
const WATCH = ['package.json', 'angular.json', 'vite.config.ts', 'vite.config.js', 'next.config.js', 'next.config.mjs', 'README.md', '.git/HEAD'];

/** Framework and the port its dev server uses unless told otherwise. */
function framework(repo, pkg) {
  const deps = { ...(pkg?.dependencies ?? {}), ...(pkg?.devDependencies ?? {}) };
  if (fs.existsSync(path.join(repo, 'angular.json')) || deps['@angular/core']) return { name: 'Angular', port: 4200 };
  if (deps.next) return { name: 'Next.js', port: 3000 };
  if (deps.nuxt) return { name: 'Nuxt', port: 3000 };
  if (deps['@sveltejs/kit']) return { name: 'SvelteKit', port: 5173 };
  if (deps.vite) return { name: deps.vue ? 'Vue (Vite)' : deps.react ? 'React (Vite)' : 'Vite', port: 5173 };
  if (deps['react-scripts']) return { name: 'React (Create React App)', port: 3000 };
  if (deps.astro) return { name: 'Astro', port: 4321 };
  if (fs.existsSync(path.join(repo, 'index.html'))) return { name: 'Static site', port: 0 };
  return null;
}

/** The design system, first match wins: what the screens are built from. */
function designSystem(pkg) {
  const deps = { ...(pkg?.dependencies ?? {}), ...(pkg?.devDependencies ?? {}) };
  const known = [
    ['@allianz/ng-aquila', 'Allianz NDBX (ng-aquila)'], ['@allianz/ngx-brand-kit', 'Allianz brand kit'],
    ['@spartan-ng/brain', 'spartan/ui'], ['@angular/material', 'Angular Material'], ['primeng', 'PrimeNG'],
    ['@mui/material', 'MUI'], ['@chakra-ui/react', 'Chakra UI'], ['antd', 'Ant Design'], ['@mantine/core', 'Mantine'],
    ['@radix-ui/react-slot', 'shadcn/ui (Radix)'], ['vuetify', 'Vuetify'], ['bootstrap', 'Bootstrap'], ['tailwindcss', 'Tailwind CSS'],
  ];
  const hit = known.filter(([d]) => deps[d]).map(([, n]) => n);
  return hit;
}

/** The command that starts the dev server, and the port in it if the script names one. */
function startCommand(pkg, fw) {
  const s = pkg?.scripts ?? {};
  const name = ['start', 'dev', 'serve'].find((k) => s[k]);
  if (!name) return null;
  const port = Number((s[name].match(/--port[ =](\d+)|-p (\d+)/) ?? []).slice(1).find(Boolean)) || fw?.port || 0;
  return { cmd: ['npm', name === 'start' ? 'start' : 'run', ...(name === 'start' ? [] : [name])].filter(Boolean), script: name, port };
}

/** Screens: routes found in the router files of the framework in use. Paths only, no parsing of code. */
function routes(repo, files, fw) {
  const out = new Set();
  const name = fw?.name ?? '';
  if (name === 'Angular') {
    for (const f of files.filter((x) => /\.routes\.ts$|app-routing\.module\.ts$|routes\.ts$/.test(x))) {
      for (const m of (read(path.join(repo, f)) ?? '').matchAll(/path:\s*['"`]([^'"`]*)['"`]/g)) if (!m[1].includes('*')) out.add('/' + m[1]);
    }
  } else if (/Next/.test(name)) {
    for (const f of files) {
      const app = f.match(/^(?:src\/)?app\/(.*?)\/?page\.(?:tsx|jsx|ts|js|mdx)$/);
      const pages = f.match(/^(?:src\/)?pages\/(.*?)\.(?:tsx|jsx|ts|js)$/);
      const r = app ? app[1] : pages && !/^_|^api\//.test(pages[1]) ? pages[1].replace(/(^|\/)index$/, '') : null;
      if (r !== null) out.add('/' + r.replace(/\([^)]*\)\/?/g, ''));
    }
  } else {
    for (const f of files.filter((x) => /\.(tsx|jsx|ts|js|vue|svelte)$/.test(x) && /rout/i.test(x))) {
      for (const m of (read(path.join(repo, f)) ?? '').matchAll(/path[=:]\s*['"`](\/[^'"`]*)['"`]/g)) out.add(m[1]);
    }
    for (const f of files) {
      const sk = f.match(/^src\/routes\/(.*?)\/?\+page\.svelte$/);
      if (sk) out.add('/' + sk[1]);
    }
  }
  return [...new Set([...out].map((r) => r.replace(/\/+/g, '/').replace(/(.)\/$/, '$1')))].sort();
}

/** The ticket key: the prefix used most in commit subjects and branch names (BMPCC-22395 -> BMPCC). */
function ticketKey(repo) {
  const text = git(repo, ['log', '-300', '--format=%s']) + git(repo, ['branch', '-a', '--format=%(refname:short)']);
  const counts = {};
  for (const m of text.matchAll(/\b([A-Z][A-Z0-9]{1,9})-(\d{1,6})\b/g)) if (!['UTF', 'ISO', 'SHA', 'RFC', 'HTTP'].includes(m[1])) counts[m[1]] = (counts[m[1]] ?? 0) + 1;
  const [best, n] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] ?? [];
  return best && n >= 3 ? { prefix: best, seen: n } : null;
}

/** Figma files linked anywhere in the docs: read-only unless the designer says one is the Kit. */
function figmaFiles(repo, files) {
  const found = {};
  for (const f of files.filter((x) => /\.(md|json|txt)$/i.test(x) && !/package-lock|node_modules/.test(x)).slice(0, 400)) {
    for (const m of (read(path.join(repo, f)) ?? '').matchAll(/figma\.com\/(?:design|file|board|proto)\/([A-Za-z0-9]{10,})(?:\/([^?\s)"'#]+))?/g)) {
      if (!found[m[1]]) found[m[1]] = { name: decodeURIComponent((m[2] ?? 'Figma file').replace(/-/g, ' ')).slice(0, 60), write: false, from: f };
    }
  }
  return found;
}

/** The shared link and how it gets there: GitHub Pages from gh-pages, or the homepage field. */
function deployInfo(repo, pkg) {
  const s = pkg?.scripts ?? {};
  const deps = { ...(pkg?.dependencies ?? {}), ...(pkg?.devDependencies ?? {}) };
  const deploy = s.deploy ? 'npm run deploy' : '';
  const verify = s['verify:live'] ? 'npm run verify:live' : '';
  let link = /^https:\/\//.test(pkg?.homepage ?? '') ? pkg.homepage : '';
  if (!link && (deps['gh-pages'] || /gh-pages/.test(s.deploy ?? ''))) {
    const remote = git(repo, ['remote', 'get-url', 'origin']).trim();
    const m = remote.match(/github\.com[:/]([^/]+)\/([^/.]+)/);
    if (m) link = `https://${m[1].toLowerCase()}.github.io/${m[2]}/`;
  }
  const vercel = fs.existsSync(path.join(repo, 'vercel.json')) ? 'Vercel' : fs.existsSync(path.join(repo, 'netlify.toml')) ? 'Netlify' : deps['gh-pages'] || /gh-pages/.test(s.deploy ?? '') ? 'GitHub Pages' : '';
  return { deploy, verify, link, host: vercel };
}

/** The checks the repo already has, so Loom runs those after a change instead of guessing. */
function checks(repo, pkg) {
  const s = pkg?.scripts ?? {};
  const list = ['pre-commit', 'precommit', 'lint', 'typecheck', 'test'].filter((k) => s[k]);
  const hook = fs.existsSync(path.join(repo, '.githooks/pre-commit')) || fs.existsSync(path.join(repo, '.husky/pre-commit'));
  return { scripts: list, hook };
}

/**
 * Everything Loom could work out about a repo. Returns a partial project config (same keys as
 * loom.project.json) plus `detected`: what was found, the evidence in plain words, and what each page has.
 */
function detect(repo) {
  const started = Date.now();
  const pkg = json(path.join(repo, 'package.json'));
  const files = git(repo, ['ls-files']).split('\n').filter(Boolean);
  const fw = framework(repo, pkg);
  const ds = designSystem(pkg);
  const start = startCommand(pkg, fw);
  const rts = routes(repo, files, fw);
  const tk = ticketKey(repo);
  const figma = figmaFiles(repo, files);
  const dep = deployInfo(repo, pkg);
  const chk = checks(repo, pkg);
  const has = {
    routes: rts.length,
    tickets: files.some((f) => /^public\/tickets\/.+\.json$/.test(f)) || !!tk,
    workspace: files.some((f) => f.startsWith('public/workspace/')) || fs.existsSync(path.join(repo, 'public/workspace')),
    flows: files.some((f) => f.startsWith('docs/ux/flows/')),
    figma: Object.keys(figma).length,
    git: files.length > 0,
    loomChecks: fs.existsSync(path.join(repo, 'scripts/loom/escape-hatches.mjs')) || !!pkg?.scripts?.['audit:escape-hatches'],
  };

  const evidence = [];
  if (fw) evidence.push(`Built with ${fw.name}${pkg?.name ? ` (package ${pkg.name})` : ''}.`);
  else evidence.push('No app framework found: no package.json with a known framework and no index.html.');
  if (ds.length) evidence.push(`Screens use ${ds.join(' and ')}.`);
  if (start) evidence.push(`Starts with "${start.cmd.join(' ')}"${start.port ? ` on port ${start.port}` : ''} (package.json script "${start.script}").`);
  if (rts.length) evidence.push(`${rts.length} page${rts.length === 1 ? '' : 's'} found in the router, for example ${rts.slice(0, 3).join(', ')}.`);
  if (tk) evidence.push(`Ticket keys look like ${tk.prefix}-123 (seen ${tk.seen} times in commits and branches).`);
  if (has.figma) evidence.push(`${has.figma} Figma file${has.figma === 1 ? '' : 's'} linked in the docs, read-only until you pick the Kit.`);
  if (dep.link) evidence.push(`Shared link: ${dep.link}${dep.host ? ` (${dep.host})` : ''}.`);
  else if (dep.host) evidence.push(`Deploys to ${dep.host}, but the address was not found.`);
  if (chk.scripts.length || chk.hook) evidence.push(`Checks: ${[...chk.scripts.map((x) => `npm run ${x}`), chk.hook ? 'a git commit hook' : ''].filter(Boolean).join(', ')}.`);
  else evidence.push('No checks found (no lint, test or commit hook): Loom can add a starter set.');
  if (has.loomChecks) evidence.push('Loom\'s checks are in place: repo scan, escape hatches, where.');

  // Pages shown from what the project has, not from a fixed list.
  const pages = ['today'];
  if (has.tickets) pages.push('tickets');
  if (rts.length || start) pages.push('screens', 'preview');
  if (rts.length || has.workspace) pages.push('compare');
  if (has.workspace) pages.push('workspace');
  pages.push('sync');
  if (has.figma) pages.push('figma');
  pages.push('learn', 'cost', 'doctor');

  const port = start?.port || fw?.port || 0;
  const name = pkg?.name || path.basename(repo);
  const config = {
    name,
    ...(start ? { start: start.cmd } : {}),
    ...(port ? { devPorts: [port, port + 1, port + 2] } : {}),
    ...(dep.link ? { sharedLink: dep.link } : {}),
    ...(dep.deploy ? { deploy: dep.deploy } : {}),
    ...(dep.verify ? { verify: dep.verify } : {}),
    ...(tk ? { ticketKey: `${tk.prefix}-\\d+` } : {}),
    ...(has.figma ? { figma: { kit: '', files: figma } } : {}),
    ui: { pages, previewSources: dep.link ? ['main', 'local', 'ideas'] : ['local', 'ideas'] },
  };
  return {
    config,
    detected: {
      framework: fw?.name ?? '', designSystem: ds, routes: rts.slice(0, 200), checks: chk.scripts, hook: chk.hook,
      deployHost: dep.host, has, evidence, ms: Date.now() - started, loomChecks: has.loomChecks,
    },
  };
}

module.exports = { detect, WATCH };
