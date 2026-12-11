// The project index (docs/architecture/loom-v2.md, phase 2): what a room needs to start where the work is,
// built by Loom instead of Claude searching the repo every time (rooms re-read the same files: 2026-12-09).
//
//   routes      path -> the component file that draws it (from *.routes.ts, loadComponent / component)
//   components  selector -> class and its .ts / .html / .scss
//   tickets     id -> title, module, cases (AC id, route, one line)
//   patterns    the patterns the project blesses, with the file to copy from (BLESSED.md, NDBX recipes)
//
// Paths come from the project's loom.project.json "index" block when it has one, else these defaults.
// Rebuilt only when a file under the watched folders changed (newest mtime), so a message costs ~1 ms.
const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = { src: 'src/app', tickets: 'public/tickets', patterns: ['.claude/BLESSED.md', 'docs/NDBX_RECIPES.md'] };

function walk(dir, out = [], depth = 0) {
  if (depth > 12) return out;
  let list = [];
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const d of list) {
    if (d.name.startsWith('.') || d.name === 'node_modules') continue;
    const p = path.join(dir, d.name);
    if (d.isDirectory()) walk(p, out, depth + 1); else out.push(p);
  }
  return out;
}
const read = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };

function config(repo) {
  try {
    const c = JSON.parse(read(path.join(repo, 'loom.project.json')) || '{}').index ?? {};
    return { ...DEFAULTS, ...c };
  } catch { return DEFAULTS; }
}

function build(repo) {
  const cfg = config(repo);
  const srcDir = path.join(repo, cfg.src);
  const files = walk(srcDir);
  const relp = (f) => path.relative(repo, f);

  // Components: selector, class, sibling template and style.
  const components = {};
  const byFile = {};
  for (const f of files.filter((x) => x.endsWith('.ts') && !x.endsWith('.spec.ts'))) {
    const t = read(f);
    if (!t.includes('@Component')) continue;
    const sel = /selector:\s*['"]([^'"]+)['"]/.exec(t)?.[1];
    const cls = /export class (\w+)/.exec(t)?.[1] ?? null;
    const tpl = /templateUrl:\s*['"]([^'"]+)['"]/.exec(t)?.[1];
    const sty = /styleUrls?:\s*\[?\s*['"]([^'"]+)['"]/.exec(t)?.[1];
    const entry = { cls, ts: relp(f), html: tpl ? relp(path.resolve(path.dirname(f), tpl)) : null, scss: sty ? relp(path.resolve(path.dirname(f), sty)) : null };
    if (sel) components[sel] = entry;
    if (cls) byFile[relp(f).replace(/\.ts$/, '')] = { sel: sel ?? null, ...entry };
  }

  // Routes: each { path: '...' ... } object with its loadComponent import or component class.
  const routes = [];
  // Child route files sit under the path that loads them: { path: 'fnol', loadChildren: () => import('./features/fnol/fnol.routes') }.
  const prefixOf = {};
  for (const f of files.filter((x) => x.endsWith('.routes.ts'))) {
    for (const m of read(f).matchAll(/path:\s*'([^']*)'[^{}]*?loadChildren:\s*\(\)\s*=>\s*import\(\s*'([^']+)'/g)) {
      prefixOf[relp(path.resolve(path.dirname(f), m[2])).replace(/\.ts$/, '')] = m[1];
    }
  }
  for (const f of files.filter((x) => x.endsWith('.routes.ts'))) {
    const t = read(f);
    const prefix = prefixOf[relp(f).replace(/\.ts$/, '')] ?? '';
    for (const m of t.matchAll(/\{\s*path:\s*'([^']*)'([\s\S]*?)(?=\{\s*path:|\]\s*;?\s*$|\}\s*,\s*\{)/g)) {
      const body = m[2];
      const imp = /import\(\s*'([^']+)'\s*\)(?:\s*\.then\(\s*\(?m\)?\s*=>\s*m\.(\w+))?/.exec(body);
      let file = null;
      if (imp) {
        const target = relp(path.resolve(path.dirname(f), imp[1]));
        file = byFile[target]?.ts ?? `${target}.ts`;
      } else {
        const comp = /component:\s*(\w+)/.exec(body)?.[1];
        if (comp) file = Object.values(byFile).find((c) => c.cls === comp)?.ts ?? null;
      }
      routes.push({ path: `/${prefix}/${m[1]}`.replace(/\/+/g, '/').replace(/(.)\/$/, '$1'), file, from: relp(f) });
    }
  }

  // Tickets: cases with their routes.
  const tickets = {};
  const tdir = path.join(repo, cfg.tickets);
  for (const f of walk(tdir).filter((x) => x.endsWith('.json') && !x.endsWith('index.json'))) {
    try {
      const j = JSON.parse(read(f));
      if (!j.ticketId) continue;
      tickets[String(j.ticketId).toUpperCase()] = {
        title: j.title, module: j.module, file: relp(f),
        acs: (j.acceptanceCriteria ?? []).map((a) => ({ id: a.id, route: a.howToTest?.route ?? null, what: String(a.statement ?? '').replace(/\s+/g, ' ').slice(0, 110) })),
      };
    } catch { /* a broken ticket file is the ticket audit's job */ }
  }

  // Patterns: headings of the blessed files, with the source file each one names.
  const patterns = [];
  for (const pf of cfg.patterns) {
    const t = read(path.join(repo, pf));
    if (!t) continue;
    const lines = t.split('\n');
    lines.forEach((l, i) => {
      const h = /^##\s+(.+)$/.exec(l);
      if (!h) return;
      const near = lines.slice(i + 1, i + 14).join('\n');
      const src = /(?:\*\*Files?:\*\*|VERIFIED IN:\*?\*?|BLESSED:?)\s*`?([\w./-]+\.(?:ts|html|scss))`?/.exec(near)?.[1] ?? null;
      patterns.push({ name: h[1].replace(/[*`]/g, '').trim(), doc: `${pf}:${i + 1}`, file: src });
    });
  }
  return { routes, components, tickets, patterns };
}

class ProjectIndex {
  constructor() { this.repo = ''; this.stamp = 0; this.data = null; }
  /** Newest change under the watched folders; walking ~1k files takes a few ms. */
  stampOf(repo) {
    const cfg = config(repo);
    let newest = 0;
    for (const d of [cfg.src, cfg.tickets, ...cfg.patterns]) {
      const p = path.join(repo, d);
      try {
        const st = fs.statSync(p);
        if (st.isDirectory()) { for (const f of walk(p)) { try { newest = Math.max(newest, fs.statSync(f).mtimeMs); } catch { /* gone */ } } } else newest = Math.max(newest, st.mtimeMs);
      } catch { /* missing */ }
    }
    return newest;
  }
  get(repo) {
    if (!repo) return null;
    const stamp = this.stampOf(repo);
    if (this.data && this.repo === repo && this.stamp === stamp) return this.data;
    this.repo = repo; this.stamp = stamp; this.data = build(repo);
    return this.data;
  }

  /** The slice a room needs: the ticket's cases, the pages they open and the files that draw them, and the patterns to copy. */
  slice(repo, ticketKey) {
    const ix = this.get(repo);
    if (!ix) return '';
    const lines = [];
    const t = ticketKey ? ix.tickets[String(ticketKey).toUpperCase()] : null;
    if (t) {
      lines.push(`Ticket file: ${t.file} (${t.module})`);
      const routeFile = (r) => {
        if (!r) return null;
        const clean = r.split('?')[0].replace(/\/[A-Z]{2,}-[\w-]+/g, '/:id');
        const hit = ix.routes.find((x) => x.path === clean) ?? ix.routes.find((x) => x.path.replace(/:\w+/g, ':id') === clean);
        return hit?.file ?? null;
      };
      for (const a of t.acs.slice(0, 16)) lines.push(`- ${a.id} ${a.route ?? ''} ${routeFile(a.route) ? `-> ${routeFile(a.route)}` : ''} : ${a.what}`.replace(/\s+/g, ' '));
    }
    if (ix.patterns.length) {
      lines.push('Patterns this project blesses (copy from the file named, read the doc line for the rules):');
      for (const p of ix.patterns.filter((x) => x.file).slice(0, 24)) lines.push(`- ${p.name}: ${p.doc}${p.file ? `, ${p.file}` : ''}`);
    }
    lines.push(`Index: ${ix.routes.length} routes, ${Object.keys(ix.components).length} components, ${Object.keys(ix.tickets).length} tickets. Start from these files; do not search for what this already names.`);
    return lines.join('\n');
  }
}

module.exports = { ProjectIndex, build };
