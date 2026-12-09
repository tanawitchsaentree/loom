#!/usr/bin/env node
// Figma pipeline: one plan for every change to the Kit, readable by people and by Loom.
//
//   node scripts/figma-pipeline/cli.mjs check                         manifest pointers resolve (specs, code paths, uses)
//   node scripts/figma-pipeline/cli.mjs plan --kind <k> --name "<n>" [--change <c>] [--value "<v>"] [--request "<words>"]
//                                                                     prints ONE JSON plan (schema v1, see SKILL.md)
//   node scripts/figma-pipeline/cli.mjs master "<KIT/name>"             use_figma script: applies that master's specs.json edits[] (idempotent)
//   node scripts/figma-pipeline/cli.mjs stale <id|name>               everything that uses it, through the manifest graph
//   node scripts/figma-pipeline/cli.mjs stamp <id> [<id> ...]          use_figma script: writes the 'loom' stamp on those nodes
//   node scripts/figma-pipeline/cli.mjs audit                         use_figma script: returns the drift list (same plan shape),
//                                                                     including code-mismatch for artifacts with manifest codeOptions
//   node scripts/figma-pipeline/cli.mjs code-options <id>             the code side read from codeOptions (for checking the pointer)
//
// Kinds: token atom molecule organism template screen recipe doc. Changes: create add-variant add-property
// regenerate idea new-page new-file pack (default: create for a new name, regenerate for a known one).
// Nothing here writes to Figma: plan is data, stamp and audit print scripts for use_figma.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { recipePage } from '../cookbook/pages.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const M = JSON.parse(read('scripts/figma-pipeline/manifest.json'));
const R = JSON.parse(read('scripts/figma-pipeline/router.json'));
const SPECS = JSON.parse(read('scripts/figma-doc/specs.json'));
const CFG = existsSync(new URL('project.config.json', ROOT)) ? JSON.parse(read('project.config.json')) : {};
const BOOK = JSON.parse(read(CFG.cookbook?.recipes ?? 'scripts/cookbook/recipes.json'));
const [cmd, ...rest] = process.argv.slice(2);
const opt = (k) => { const i = rest.indexOf('--' + k); return i >= 0 ? rest[i + 1] : ''; };
const byId = Object.fromEntries(M.artifacts.map((a) => [a.id, a]));
const find = (q) => byId[q] || M.artifacts.find((a) => a.figma.name === q || a.spec.endsWith(':' + q));

// The spec content an artifact is generated from; its hash is the stamp's inputsHash.
function specOf(a) {
  const [type, key] = a.spec.split(/:(.*)/s);
  if (type === 'figma-doc') return SPECS.docs.find((d) => d.target === key);
  if (type === 'figma-doc-screen') return (SPECS.screens || []).find((s) => s.name === key);
  if (type === 'recipe') return BOOK.recipes.find((r) => r.id === key);
  if (type === 'example') { const base = 'scripts/cookbook/examples/' + key; return existsSync(new URL(base + '.js', ROOT)) && existsSync(new URL(base + '.data.json', ROOT)) ? { script: read(base + '.js'), data: JSON.parse(read(base + '.data.json')) } : undefined; }
  if (type === 'recipe-index') return BOOK.recipes.map(({ id, title, status, updated }) => ({ id, title, status, updated }));
  return undefined;
}
const hash = (v) => createHash('sha1').update(typeof v === 'string' ? v : JSON.stringify(v)).digest('hex').slice(0, 12);
const genOf = (a) => {
  const [type, key] = a.spec.split(/:(.*)/s);
  const doc = type === 'figma-doc' && SPECS.docs.find((d) => d.target === key);
  if (doc && (doc.edits || []).length) return `node scripts/figma-pipeline/cli.mjs master "${key}", then node scripts/figma-doc.mjs doc "${key}"`;
  return { 'figma-doc': `node scripts/figma-doc.mjs doc "${key}"`, 'figma-doc-screen': `node scripts/figma-doc.mjs screen "${key}"`,
    recipe: `node scripts/cookbook/cli.mjs board ${key}`, example: `node scripts/cookbook/cli.mjs example ${key}`, 'recipe-index': 'node scripts/cookbook/cli.mjs index' }[type];
};
// Everything that uses id, directly or through others; 'via' is the artifact it uses on the way.
function dependents(id, seen = new Map()) {
  for (const a of M.artifacts) if (a.uses.includes(id) && !seen.has(a.id)) { seen.set(a.id, id); dependents(a.id, seen); }
  return [...seen].map(([x, via]) => ({ ...byId[x], via: byId[via] }));
}
const staleOf = (a) => dependents(a.id).map((d) => ({ name: d.figma.name, page: d.figma.page,
  because: d.via.id === a.id ? `uses ${a.figma.name}` : `uses ${d.via.figma.name}, which uses ${a.figma.name}`, regenerate: genOf(d) }));
const KIT_KINDS = ['token', 'atom', 'molecule', 'organism', 'template', 'recipe', 'doc'];
// Loom owner layers: L1 NDBX/A1 library, L2 our Kit, L3 shell, L4 another team's MFE, L5 our MFE, L6 prototype-only.
const layerOf = (a, kind) => {
  if (a && a.menu) { const t = M.owners.menu[a.menu]; return !t ? '?' : t.includes('(us)') ? 'L5' : 'L4'; }
  return KIT_KINDS.includes(kind) || (a && a.figma.file === 'kit' && KIT_KINDS.includes(a.kind)) ? 'L2' : '?';
};
const ownerOf = (a, kind) => {
  if (a && a.menu) return M.owners.menu[a.menu] || '?';
  return ['token', 'atom', 'molecule', 'organism', 'template', 'recipe', 'doc'].includes(kind) ? M.owners.kit : '?';
};

// --value "Axis=Value" for a variant; --value "Name=BOOLEAN|TEXT" plus --bind "<layer>" for a property.
function proposeEdit(action, value, bind) {
  if (!value) return null;
  const [k, v] = value.split('=').map((x) => x.trim());
  if (action === 'add-variant') return { op: 'add-variant', set: { [k]: v }, base: null, instance: {}, text: v };
  if (action === 'add-property') { const type = (v || 'BOOLEAN').toUpperCase(); return { op: 'add-property', name: k, type, default: type === 'BOOLEAN' ? false : '', ...(bind ? { bind: { layer: bind, field: type === 'BOOLEAN' ? 'visible' : 'characters' } } : {}) }; }
  return null;
}

// Code side of a variant axis, read only from the declared source (manifest codeOptions), never guessed.
// Returns { axis, source, options: [{ label, from }], excluded, why }. Labels: alias, else the key in sentence case.
function codeOptions(a) {
  const c = a.codeOptions; if (c.kind === 'flags') return flagOptions(c);
  const [file, symbol] = c.source.split('#');
  const src = read(file).replace(/\/\/.*$/gm, '');
  const start = src.indexOf(`const ${symbol}`); if (start < 0) throw new Error(`${symbol} not found in ${file}`);
  const body = src.slice(start);
  const options = [];
  for (const d of c.domains) {
    const m = body.match(new RegExp(`(?:^|[\\s,{])'?${d.replace(/[-]/g, '\\-')}'?\\s*:\\s*\\{([^}]*)\\}`));
    if (!m) throw new Error(`domain ${d} not found in ${symbol}`);
    for (const k of m[1].matchAll(/(?:'([^']+)'|([a-zA-Z][\w-]*))\s*:/g)) {
      const key = k[1] || k[2]; const alias = (c.alias || {})[`${d}.${key}`];
      const label = alias || (key.charAt(0).toUpperCase() + key.slice(1)).replace(/-/g, ' ');
      if (!options.some((o) => o.label.toLowerCase() === label.toLowerCase())) options.push({ label, from: `${d}.${key}`, tag: d });
    }
  }
  return { axis: c.axis, source: c.source, options, excluded: (c.excluded || {}).values || [], why: (c.excluded || {}).why || '' };
}

// Flags kind: read every data object a component is opened with, reduce it to its flag combination, and name
// the combination with the manifest map. Unmapped combinations become their own option (code side only).
function flagOptions(c) {
  const [dir, symbol] = c.source.split('#');
  const files = []; const walk = (d) => { for (const e of readdirSync(new URL(d + '/', ROOT), { withFileTypes: true })) { const p = d + '/' + e.name; if (e.isDirectory()) walk(p); else if (p.endsWith('.ts') && !p.endsWith('.spec.ts')) files.push(p); } };
  walk(dir);
  const objAt = (src, i) => { let depth = 0; for (let j = i; j < src.length; j++) { if (src[j] === '{') depth++; else if (src[j] === '}' && --depth === 0) return src.slice(i, j + 1); } return ''; };
  const combos = new Map(); let unresolved = 0;
  for (const f of files) {
    const src = read(f); if (!src.includes(symbol) && !src.includes('ConfirmDialogData')) continue;
    const starts = [];
    for (const m of src.matchAll(new RegExp(`open(?:<[^>]*>)?\\(\\s*${symbol}\\s*,`, 'g'))) starts.push(m.index + m[0].length);
    for (const m of src.matchAll(/:\s*ConfirmDialogData\s*=\s*/g)) starts.push(m.index + m[0].length);
    for (const st of starts) {
      const brace = src.indexOf('{', st); if (brace < 0 || brace - st > 40) { unresolved++; continue; }
      let obj = objAt(src, brace); const inner = obj.match(/data\s*:\s*(\{)/); if (inner) obj = objAt(obj, inner.index + inner[0].length - 1);
      else if (/data\s*:/.test(obj)) { unresolved++; continue; }
      if (!/title\s*:/.test(obj)) { unresolved++; continue; }
      const when = {}; let dynamic = false;
      for (const fl of c.flags) { const m = obj.match(new RegExp(`${fl}\\s*:\\s*([^,}\\n]+)`)); const v = m ? m[1].trim() : 'false'; if (v !== 'true' && v !== 'false') dynamic = true; when[fl] = v === 'true'; }
      if (dynamic) { unresolved++; continue; }
      const line = src.slice(0, st).split('\n').length;
      const hit = c.map.find((x) => Object.entries(x.when).every(([k, v]) => when[k] === v));
      const label = hit ? hit.label : Object.entries(when).filter(([, v]) => v).map(([k]) => k).join(' + ') || 'no flags';
      const e = combos.get(label) || { label, count: 0, at: `${f}:${line}` }; e.count++; combos.set(label, e);
    }
  }
  const options = [...combos.values()].map((e) => ({ label: e.label, from: `${e.count} call site${e.count > 1 ? 's' : ''}, e.g. ${e.at}`, tag: `${e.count} call site${e.count > 1 ? 's' : ''}` }));
  return { kind: 'flags', axis: c.axis, source: c.source, options, excluded: [], why: '', unresolved };
}

if (cmd === 'check') {
  const errs = [];
  for (const a of M.artifacts) {
    if (!specOf(a)) errs.push(`${a.id}: spec ${a.spec} not found`);
    for (const p of a.code) if (!existsSync(new URL(p, ROOT))) errs.push(`${a.id}: code path ${p} missing`);
    for (const u of a.uses) if (!byId[u]) errs.push(`${a.id}: uses unknown ${u}`);
    if (!M.files[a.figma.file] || a.figma.file === 'team') errs.push(`${a.id}: file ${a.figma.file} is not a target`);
  }
  for (const d of SPECS.docs) if (!M.artifacts.some((a) => a.spec === 'figma-doc:' + d.target)) errs.push(`specs.json ${d.target} has no manifest entry`);
  for (const r of BOOK.recipes) if (!M.artifacts.some((a) => a.spec === 'recipe:' + r.id)) errs.push(`recipes.json ${r.id} has no manifest entry`);
  // Lessons turned into checks: a clone() lands on the current page, and findOne does not reach
  // text inside nested instances. Every generator that clones must append the clone on the same line, or say where with a '// placed:' comment.
  const GEN = ['scripts/figma-pipeline/master-edit.js', 'scripts/figma-pipeline/figma-side.js', 'scripts/cookbook/board-page.js', 'scripts/cookbook/recipe-page.js', 'scripts/cookbook/index-page.js',
    ...(existsSync(new URL('scripts/cookbook/examples/', ROOT)) ? readdirSync(new URL('scripts/cookbook/examples/', ROOT)).filter((n) => n.endsWith('.js')).map((n) => `scripts/cookbook/examples/${n}`) : []),
    'scripts/figma-doc/doc-page.js', 'scripts/figma-doc/annotate-screen.js'];
  for (const g of GEN) read(g).split('\n').forEach((l, i) => {
    if (/\.clone\(\)/.test(l) && !/appendChild|insertChild|\/\/ placed:/.test(l)) errs.push(`${g}:${i + 1}: clone() without appendChild or a '// placed:' note on the same line (a clone lands on the current page)`);
  });
  console.log(errs.length ? errs.join('\n') : `ok: ${M.artifacts.length} artifacts`);
  process.exit(errs.length ? 1 : 0);
} else if (cmd === 'plan') {
  const kind = opt('kind'), name = opt('name'), value = opt('value');
  const a = find(name);
  const change = opt('change') || (a ? 'regenerate' : 'create');
  const rule = R.rules.find((r) => (r.change === change || r.change === '*') && (r.kinds.includes(kind) || r.kinds.includes('*')));
  if (!rule) { console.error(`no router rule for change ${change} on kind ${kind}`); process.exit(1); }
  const planned = kind === 'recipe' && BOOK.chapters.find((c) => c.recipes.includes(name));
  const page = a ? a.figma.page : planned ? recipePage({ id: name, title: (BOOK.recipes.find((r) => r.id === name) || {}).title || planned.planned?.[name] || name }) : R.levelPage[kind];
  const steps = [], assumptions = [], blocked = rule.blocked ? [rule.blocked] : [];
  const figmaName = a ? a.figma.name : kind === 'recipe' ? `Recipe · ${name}` : name;
  let n = 0; const step = (run, writes, pg = page) => steps.push({ id: 's' + ++n, run, writes, page: pg || '' });
  const edit = proposeEdit(rule.figmaAction, value, opt('bind'));
  if (edit && a) {
    step(`add to scripts/figma-doc/specs.json docs["${figmaName}"].edits: ${JSON.stringify(edit)}`, 'repo', '');
    step(`node scripts/figma-pipeline/cli.mjs master "${figmaName}"`, 'figma');
    if (edit.op === 'add-variant') assumptions.push(`ASSUMPTION [PIPE-3]: the new variant copies the default variant, so it keeps that variant's NDBX props (e.g. Intent); put the props it needs in the edit's "instance" before Go.`);
    if (edit.op === 'add-property' && !edit.bind) assumptions.push('ASSUMPTION [PIPE-4]: no --bind layer given, so the property is added but drives no layer yet.');
  } else if (rule.specEdit) step(`edit ${rule.specEdit}${value ? ` (${value})` : ''}`, 'repo', '');
  if (!(edit && a) && ['add-variant', 'add-property', 'create'].includes(rule.figmaAction) && kind !== 'recipe') {
    step(`use_figma one-off script: ${rule.figmaAction} ${value || ''} on ${figmaName}, shown in this plan before it runs`.replace(/ +/g, ' '), 'figma');
    assumptions.push(`ASSUMPTION [PIPE-1]: a brand-new master has no generator yet; the create step is a reviewed one-off script, stamped afterwards so the audit can see later hand edits.`);
  }
  const newRecipe = kind === 'recipe' && !BOOK.recipes.some((r) => r.id === name);
  if (newRecipe) {
    steps[0].run = `research ${name} first (scan.mjs meter on the repos, user jobs from the team Figma file, read-only), then write it in scripts/cookbook/recipes.json recipes[] with jobs, shape, zones and story for the board`;
    step(`add { id: "${name.toLowerCase()}", kind: "recipe", spec: "recipe:${name}", figma: { file: "kit", page: "${page}", name: "Recipe · ${name}" }, code: [], uses: [] } to scripts/figma-pipeline/manifest.json`, 'repo', '');
    if (!a && !value) assumptions.push(`ASSUMPTION [PIPE-2]: ${name} is a board recipe (four rows) like CC-17; its examples are specs, not hand-written scripts.`);
  }
  if (rule.regen.includes('doc') && (a || kind !== 'recipe')) step(`node scripts/figma-doc.mjs doc "${figmaName}"`, 'figma');
  if (newRecipe) step('node scripts/cookbook/cli.mjs pages (makes the recipe page under its chapter)', 'figma', page);
  if (rule.regen.includes('board')) step(`node scripts/cookbook/cli.mjs board ${name}`, 'figma');
  if (rule.regen.includes('index')) step('node scripts/cookbook/cli.mjs index', 'figma', '📕 Cookbook · Start here');
  if (rule.regen.includes('screen')) step(`node scripts/figma-doc.mjs screen "${figmaName}"`, 'figma');
  const stale = a ? staleOf(a) : [];
  const ids = [a ? a.id : kind === 'recipe' ? name.toLowerCase() : '<new id>'];
  step(`node scripts/figma-pipeline/cli.mjs stamp ${ids.join(' ')}`, 'figma');
  const checks = ['node scripts/figma-pipeline/cli.mjs check', 'node scripts/figma-pipeline/cli.mjs audit (in use_figma, must return no drift for the touched names)'];
  if (rule.regen.includes('doc')) checks.push('node scripts/figma-doc.mjs audit (in use_figma, must return ok: true)');
  checks.push(...(rule.checks || []));
  const code = (a ? a.code : []).map((p) => ({ path: p, action: 'update', note: 'separate step under the repo pre-build rules (CLAUDE.md RULE 0), not run by this plan' }));
  console.log(JSON.stringify({ v: 1, request: opt('request') || `${change} ${value} ${name}`.replace(/ +/g, ' ').trim(), kind,
    decision: { rule: rule.id, why: rule.why }, owner: { layer: layerOf(a, kind), team: ownerOf(a, kind) },
    figma: [{ file: 'kit', fileKey: M.files.kit.fileKey, page: page || '', section: '', name: figmaName, action: rule.figmaAction }],
    code, steps, stale, checks, blocked, assumptions }, null, 2));
} else if (cmd === 'master') {
  const d = SPECS.docs.find((x) => x.target === rest[0]);
  if (!d) { console.error('no specs.json docs[] entry for ' + rest[0]); process.exit(1); }
  if (!(d.edits || []).length) { console.error(rest[0] + ' has no edits[] in specs.json'); process.exit(1); }
  console.log(readFileSync(new URL('master-edit.js', import.meta.url), 'utf8').replace('__SPEC__', JSON.stringify({ target: d.target, page: d.page, edits: d.edits })));
} else if (cmd === 'stale') {
  const a = find(rest[0]); if (!a) { console.error('unknown ' + rest[0]); process.exit(1); }
  console.log(JSON.stringify(staleOf(a), null, 2));
} else if (cmd === 'code-options') {
  const a = find(rest[0]); if (!a || !a.codeOptions) { console.error('no codeOptions for ' + rest[0]); process.exit(1); }
  console.log(JSON.stringify(codeOptions(a), null, 2));
} else if (cmd === 'stamp' || cmd === 'audit') {
  const list = (cmd === 'stamp' ? rest.map(find) : M.artifacts).filter(Boolean);
  if (cmd === 'stamp' && list.length !== rest.length) { console.error('unknown id in ' + rest.join(' ')); process.exit(1); }
  const targets = list.map((a) => ({ id: a.id, page: a.figma.page, name: a.figma.name, alt: a.figma.alt || '', prefix: a.figma.match === 'prefix', gen: genOf(a), inputsHash: hash(specOf(a) || ''), ...(cmd === 'audit' && a.codeOptions ? { code: codeOptions(a) } : {}), ...(cmd === 'audit' && !a.codeOptions ? { why: a.codeOptionsWhy || 'No pointer yet.' } : {}) }));
  console.log(readFileSync(new URL('figma-side.js', import.meta.url), 'utf8').replace('__MODE__', JSON.stringify(cmd)).replace('__TARGETS__', JSON.stringify(targets)));
} else {
  console.error('usage: cli.mjs check | master "<KIT/name>" | plan --kind <k> --name "<n>" [--change <c>] [--value "<v>"] [--request "<words>"] | stale <id> | stamp <id..> | audit');
  process.exit(1);
}
