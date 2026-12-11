// The project adapter (docs/architecture/loom-v2.md, phase 3): everything project specific, declared by the
// project, never coded into Loom. Two files in the prototype repo are merged:
//   loom.project.json        committed: what the whole team shares
//   loom.project.local.json  git-ignored: company-internal hosts and anything that must not reach a public copy
// Loom's screens read this through one IPC call and draw what the project has (UI schema: pages, sources,
// personas, the Figma kit). Unknown or missing values fall back to safe, generic defaults.
//
// 2026-12-11: the layers are defaults < what Loom detected in the repo itself (project-detect.cjs)
// < loom.project.json < loom.project.local.json. A repo with no Loom file at all now opens with its own
// start command, pages, ticket key, Figma links and shared link, and the menu shows only pages that have
// something behind them. The files only correct what detection got wrong.
const fs = require('node:fs');
const { detect, WATCH } = require('./project-detect.cjs');
const path = require('node:path');

const ALL_PAGES = ['today', 'tickets', 'screens', 'preview', 'compare', 'workspace', 'sync', 'figma', 'learn', 'cost', 'doctor'];

const DEFAULTS = {
  version: 1,
  name: '',
  start: ['npm', 'start'],
  devPorts: [4200, 4201, 4202, 4203, 4204, 4205],
  sharedLink: '',
  deploy: '',
  verify: '',
  ticketKey: '[A-Z][A-Z0-9]+-\\d+', // a ticket key in this project's tracker
  defaultTicket: '',
  personas: [],
  realApp: null, // { name, url, hosts: ['.dev.example.com'], loginHosts: [] }
  figma: { kit: '', files: {} }, // files: { key: { name, write } }
  index: {},
  ui: { pages: ALL_PAGES, previewSources: ['main', 'local', 'ideas'] },
};

const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
function merge(a, b) {
  if (!isObj(b)) return b === undefined ? a : b;
  const out = { ...(isObj(a) ? a : {}) };
  for (const [k, v] of Object.entries(b)) out[k] = isObj(v) && isObj(out[k]) ? merge(out[k], v) : v;
  return out;
}

/** Problems with a project file, as plain sentences. Empty = good. */
function check(cfg) {
  const p = [];
  if (cfg.sharedLink && !/^https:\/\//.test(cfg.sharedLink)) p.push('sharedLink must be an https address.');
  if (!Array.isArray(cfg.start) || !cfg.start.length) p.push('start must be the command as a list, e.g. ["npm", "start"].');
  try { new RegExp(cfg.ticketKey); } catch { p.push('ticketKey is not a valid pattern.'); }
  if (!Array.isArray(cfg.ui?.pages) || cfg.ui.pages.some((x) => !ALL_PAGES.includes(x))) p.push(`ui.pages may only list: ${ALL_PAGES.join(', ')}.`);
  if (cfg.realApp && (!/^https:\/\//.test(cfg.realApp.url ?? '') || !Array.isArray(cfg.realApp.hosts))) p.push('realApp needs an https url and a hosts list.');
  for (const [k, v] of Object.entries(cfg.figma?.files ?? {})) if (!isObj(v) || typeof v.name !== 'string') p.push(`figma.files.${k} needs a name.`);
  for (const x of cfg.personas ?? []) if (!x?.id || !x?.name) p.push('every persona needs an id and a name.');
  return p;
}

const cache = new Map(); // repo -> { stamp, cfg }
/** The merged project config for a repo, cached until either file changes. */
function load(repo) {
  if (!repo) return { ...DEFAULTS, problems: [], found: false };
  const a = path.join(repo, 'loom.project.json');
  const b = path.join(repo, 'loom.project.local.json');
  const stamp = [a, b, ...WATCH.map((w) => path.join(repo, w))].map((f) => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } }).join(':');
  const hit = cache.get(repo);
  if (hit && hit.stamp === stamp) return hit.cfg;
  const shared = read(a);
  const local = read(b);
  let found = { config: {}, detected: null };
  try { found = detect(repo); } catch (e) { found.detected = { evidence: [`Loom could not read the repo: ${String(e.message ?? e).slice(0, 120)}`], has: {} }; }
  // ui.pages from a hand-written file replaces the detected list (a list is not merged item by item).
  const cfg = merge(merge(merge(DEFAULTS, found.config), shared ?? {}), local ?? {});
  // The Figma kit is always one of the files, and the only writable one unless the project says more.
  if (cfg.figma?.kit) cfg.figma.files = { [cfg.figma.kit]: { name: cfg.figma.kitName || 'the Kit', write: true }, ...(cfg.figma.files ?? {}) };
  const out = { ...cfg, problems: check(cfg), found: !!shared, local: !!local, detected: found.detected, suggested: found.config };
  cache.set(repo, { stamp, cfg: out });
  return out;
}

/**
 * Write what Loom detected as the repo's loom.project.json, so the team shares it and can correct it.
 * Never overwrites a file that exists: then it returns what would change instead.
 */
function saveDetected(repo) {
  const f = path.join(repo, 'loom.project.json');
  const { config } = detect(repo);
  if (fs.existsSync(f)) return { written: false, reason: 'loom.project.json already exists; edit it instead.' };
  fs.writeFileSync(f, JSON.stringify({ version: 1, ...config }, null, 2) + '\n');
  cache.delete(repo);
  return { written: true, file: f };
}

/**
 * Make one Figma file the Kit (the only file Loom may write). Writes loom.project.json, creating it from
 * what Loom detected when the project has none, and keeps every other key as it was.
 */
function setKit(repo, key, name) {
  if (!/^[A-Za-z0-9]{10,}$/.test(String(key))) return { written: false, reason: 'That is not a Figma file key.' };
  const f = path.join(repo, 'loom.project.json');
  const cur = read(f) ?? { version: 1, ...detect(repo).config };
  cur.figma = { ...(cur.figma ?? {}), kit: key, kitName: String(name || 'the Kit').slice(0, 60) };
  if (cur.figma.files) cur.figma.files = Object.fromEntries(Object.entries(cur.figma.files).filter(([k]) => k !== key));
  if (!(cur.ui?.pages ?? []).includes('figma') && cur.ui?.pages) cur.ui.pages = [...cur.ui.pages.filter((x) => x !== 'learn' && x !== 'cost' && x !== 'doctor'), 'figma', 'learn', 'cost', 'doctor'];
  fs.writeFileSync(f, JSON.stringify(cur, null, 2) + '\n');
  cache.delete(repo);
  return { written: true, file: f };
}

module.exports = { load, check, saveDetected, setKit, DEFAULTS, ALL_PAGES };
