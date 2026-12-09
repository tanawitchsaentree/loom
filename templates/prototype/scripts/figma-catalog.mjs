#!/usr/bin/env node
// Builds docs/figma-library/catalog.json: which Figma library component, style and variable
// to use for each NDBX piece of the prototype, so a Figma build places real library instances
// instead of drawing boxes. See docs/figma-library/README.md for the full refresh loop.
//
//   node scripts/figma-catalog.mjs build          merge raw/*.json into catalog.json
//   node scripts/figma-catalog.mjs probe [n] [a1] print a use_figma script that reads variant
//                                                 props of mapped components (batch n, 15 per batch)
//   node scripts/figma-catalog.mjs coverage       list nx tags in src/app that have no mapping
//   node scripts/figma-catalog.mjs prelude [--a1] <tag..> print helper JS to paste at the top of a use_figma
//                                                 build: only the keys those tags need (stays small)
//
// Raw inputs (saved MCP results, never hand-edited):
//   raw/search-*.json   search_design_system results  {results:[{query, components|styles|variables}]}
//   raw/probe-*.json    use_figma probe results       {components:[{key, props, texts, ...}]}
//   raw/ndbx-web-library-file.json  read-only scan of the NDBX Web library file: pages, page
//                       convention, documented rules, Expert blueprints (ready-made compositions)
//   raw/a1-variables-index.json  teamLibrary index    {collections:[{lib, col, colKey, count, families}]}
//   (A1 variables are resolved by NAME at build time, so no per-variable key goes stale.)
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';

const DIR = new URL('../docs/figma-library/', import.meta.url);
const RAW = new URL('raw/', DIR);

import { MAP, NO_VISUAL, MAP_A1 } from './figma-catalog-maps.mjs';

const readJson = (f) => JSON.parse(readFileSync(new URL(f, RAW), 'utf8'));
const rawFiles = (prefix) => (existsSync(RAW) ? readdirSync(RAW).filter((f) => f.startsWith(prefix)) : []);

function build() {
  const comps = new Map(), styles = new Map();
  for (const f of rawFiles('search-')) {
    for (const r of readJson(f).results) {
      for (const c of r.components || []) {
        const key = c.componentSetKey || c.componentKey;
        comps.set(c.libraryName + '|' + c.name, { name: c.name, library: c.libraryName, type: c.assetType, key, description: (c.description || '').slice(0, 160) });
      }
      for (const s of r.styles || []) styles.set(s.key, { name: s.name, library: s.libraryName, type: s.styleType, key: s.key });
    }
  }
  const probes = new Map();
  for (const f of rawFiles('probe-')) for (const p of readJson(f).components) probes.set(p.key, p);

  const mapping = {}, missing = [];
  for (const [tag, names] of Object.entries(MAP)) {
    mapping[tag] = names.map((n) => {
      const c = comps.get('NDBX 🌎 Web|' + n);
      if (!c) { missing.push(tag + ' -> ' + n); return { name: n, key: null }; }
      const p = probes.get(c.key);
      return { ...c, props: p?.props ?? null, texts: p?.texts ?? null, fillStyles: p?.fillStyles ?? null };
    });
  }
  const variables = [];
  for (const f of rawFiles('a1-variables-')) for (const col of readJson(f).collections) variables.push(col);
  const unprobed = Object.values(mapping).flat().filter((m) => m.key && !m.props).map((m) => m.name);

  const libFile = existsSync(new URL('ndbx-web-library-file.json', RAW)) ? readJson('ndbx-web-library-file.json') : null;
  const a1File = readJson('a1-components-file.json');
  const mappingA1 = {};
  for (const [tag, names] of Object.entries(MAP_A1)) {
    mappingA1[tag] = names.map((n) => {
      const hit = a1File.components[n];
      if (!hit) { missing.push('A1 ' + tag + ' -> ' + n); return { name: n, key: null }; }
      const p = probes.get(hit[1]);
      return { name: n, library: 'A1 Components 5.4.0-beta', type: hit[0], key: hit[1], variants: hit[2], props: p?.props ?? null, texts: p?.texts ?? null };
    });
  }
  const iconMap = JSON.parse(readFileSync(new URL('icon-map.json', DIR), 'utf8'));
  const icons = {};
  for (const [group, size] of [['functional', 24], ['illustrative', 40]]) {
    for (const [proto, name] of Object.entries(iconMap[group])) icons[proto] = name ? { name, key: iconMap.keys[name], size } : null;
  }
  const catalog = {
    generated: new Date().toISOString().slice(0, 10),
    rules: [
      'Pick 👔 Expert components, never 🛍 Retail (prototype runs NxExpertModule).',
      'Scope every search_design_system call with includeLibraryKeys; unscoped results mix in other teams.',
      'NDBX colours are paint STYLES (e.g. Primary/Action/500): apply with fillStyleId. A1 tokens are VARIABLES.',
      'Button has no TEXT property: set the label on the nested text node (load its font first).',
      'Icons: instance from NDBX 🌎 Icons by name; never redraw.',
      'Icons: place the NDBX 🌎 Icons instance from catalog.icons (prototype name -> library icon); 24px functional, 40px illustrative.',
      'A1: use componentsA1. ⚛️ partials only inside their parent, 📦 patterns may be detached, never 🚧 WIP / 🔭 PREVIEW / ⛔️ DEPRECATED.',
      'Prefer a 📘 Blueprint (blueprints below) over assembling by hand; never use 🛑 vN frames (deprecated).',
      ...(libFile ? libFile.docRules : []),
    ],
    libraryFile: libFile ? { fileKey: libFile.fileKey, pageConvention: libFile.pageConvention, pages: libFile.pages } : null,
    blueprints: libFile ? libFile.blueprintsExpert : {},
    libraries: JSON.parse(readFileSync(new URL('libraries.json', DIR), 'utf8')),
    components: mapping,
    componentsA1: mappingA1,
    a1File: { fileKey: a1File.fileKey, legend: a1File.legend, readme: a1File.readme, pages: a1File.pages },
    icons,
    iconsFile: iconMap.iconsLibraryFileKey,
    styles: [...styles.values()].sort((a, b) => a.name.localeCompare(b.name)),
    variableCollections: variables,
    missing,
    unprobed,
  };
  writeFileSync(new URL('catalog.json', DIR), JSON.stringify(catalog, null, 1));
  const mapped = Object.values(mapping).flat();
  console.log(`catalog.json: ${Object.keys(mapping).length} tags, ${mapped.filter((m) => m.key).length}/${mapped.length} names resolved, ` +
    `${mapped.filter((m) => m.props).length} probed, ${catalog.styles.length} styles, ` +
    `${Object.values(mappingA1).flat().filter((m) => m.key).length} A1 names (${Object.values(mappingA1).flat().filter((m) => m.props).length} probed), ` +
    `${Object.values(icons).filter(Boolean).length} icons, ${variables.length} variable collections (${variables.reduce((n, c) => n + c.count, 0)} variables)`);
  if (missing.length) console.log('unresolved:\n  ' + missing.join('\n  '));
}

function probe(batch = 0, theme = 'ndbx') {
  const cat = JSON.parse(readFileSync(new URL('catalog.json', DIR), 'utf8'));
  const seen = new Map();
  for (const list of Object.values(theme === 'a1' ? cat.componentsA1 : cat.components)) for (const m of list) if (m.key && !seen.has(m.key)) seen.set(m.key, m.type);
  const items = [...seen].slice(batch * 15, batch * 15 + 15);
  if (!items.length) { console.error('no items in batch ' + batch); process.exit(1); }
  // Imports each component, reads its property definitions and the text layers a build must
  // override, then removes the temp instance. Read-only for the file.
  console.log(`const ITEMS = ${JSON.stringify(items)};
const out = [];
for (const [key, type] of ITEMS) {
  try {
    const node = type === 'component_set' ? await figma.importComponentSetByKeyAsync(key) : await figma.importComponentByKeyAsync(key);
    const owner = node.type === 'COMPONENT_SET' || !(node.parent && node.parent.type === 'COMPONENT_SET') ? node : node.parent;
    const defs = owner.componentPropertyDefinitions;
    const props = {};
    for (const [k, d] of Object.entries(defs)) props[k] = d.type === 'VARIANT' ? d.variantOptions : d.type + (d.defaultValue !== undefined ? '=' + String(d.defaultValue).slice(0, 30) : '');
    const sample = node.type === 'COMPONENT_SET' ? node.defaultVariant : node;
    const inst = sample.createInstance();
    const texts = inst.findAllWithCriteria({ types: ['TEXT'] }).slice(0, 8).map((t) => t.name + ': ' + t.characters.slice(0, 30));
    const fillStyles = new Set();
    for (const n of [inst, ...inst.findAll(() => true)]) {
      if ('fillStyleId' in n && typeof n.fillStyleId === 'string' && n.fillStyleId) { const s = await figma.getStyleByIdAsync(n.fillStyleId); if (s) fillStyles.add(s.name); }
    }
    inst.remove();
    out.push({ key, props, texts, fillStyles: [...fillStyles], variants: node.type === 'COMPONENT_SET' ? node.children.length : 1 });
  } catch (e) { out.push({ key, error: String(e).slice(0, 120) }); }
}
return { components: out };`);
}

function coverage() {
  const tags = execSync(String.raw`find src/app -name "*.html" -print0 | xargs -0 grep -ohE "<nx-[a-z-]+|\bnx[A-Z][A-Za-z]+" | sed 's/^<//' | sort -u`, { encoding: 'utf8' }).trim().split('\n');
  const gaps = tags.filter((t) => !MAP[t] && !NO_VISUAL.has(t));
  console.log(gaps.length ? 'nx tags with no NDBX mapping:\n  ' + gaps.join('\n  ') : 'NDBX: every nx tag is mapped or marked layout-only');
  const gapsA1 = tags.filter((t) => MAP[t] && !MAP_A1[t]);
  console.log(gapsA1.length ? 'NDBX-mapped tags with no A1 mapping:\n  ' + gapsA1.join('\n  ') : 'A1: every NDBX-mapped tag has an A1 mapping');
  const iconMap = JSON.parse(readFileSync(new URL('icon-map.json', DIR), 'utf8'));
  const known = new Set([...Object.keys(iconMap.functional), ...Object.keys(iconMap.illustrative)]);
  const used = execSync(String.raw`find src/app -name "*.html" -print0 | xargs -0 grep -ohE "<nx-icon[^>]*\bname=\"[a-z0-9-]+\"" | grep -oE 'name="[a-z0-9-]+"' | sed 's/name="//;s/"//' | sort -u`, { encoding: 'utf8' }).trim().split('\n');
  const iconGaps = used.filter((n) => n && !known.has(n));
  console.log(iconGaps.length ? 'icons with no library pairing (add to icon-map.json):\n  ' + iconGaps.join('\n  ') : 'icons: every nx-icon name is paired');
}

// Helper code for a use_figma build. Paste the output first, then write the build with:
//   const btn = await ndbx('nxButton', { Type: 'Primary', Size: 'Small Medium 👔' });
//   await setText(btn, 'Label', 'Close record');
//   frame.fillStyleId = await style('Greyscale/White');
//   frame.setBoundVariable('itemSpacing', await a1var('semantic/gap/all/static/400'));
function prelude(args) {
  const a1 = args[0] === '--a1';
  const tags = a1 ? args.slice(1) : args;
  const cat = JSON.parse(readFileSync(new URL('catalog.json', DIR), 'utf8'));
  const comps = {};
  for (const t of tags) {
    const list = (a1 ? cat.componentsA1 : cat.components)[t];
    if (!list) { console.error('unknown tag ' + t + ' (see catalog.json components)'); process.exit(1); }
    comps[t] = list.filter((m) => m.key).map((m) => ({ name: m.name, key: m.key, type: m.type }));
  }
  const styles = Object.fromEntries(cat.styles.map((s) => [s.name, s.key]));
  const cols = Object.fromEntries(cat.variableCollections.map((c) => [c.col, c.colKey]));
  console.log(`// --- figma-catalog prelude (${cat.generated}) ---
const __C = ${JSON.stringify(comps)};
const __S = ${JSON.stringify(styles)};
const __V = ${JSON.stringify(cols)};
const __I = ${JSON.stringify(Object.fromEntries(Object.entries(cat.icons).filter(([, v]) => v).map(([k, v]) => [k, v.key])))};
const __cache = {};
// Instance of the first (or named) library component for a prototype tag, variant picked by props.
async function ndbx(tag, variant = {}, which = 0) {
  const list = __C[tag]; if (!list) throw new Error('no catalog entry for ' + tag);
  const m = typeof which === 'string' ? list.find((x) => x.name === which) : list[which];
  const node = __cache[m.key] ||= m.type === 'component_set' ? await figma.importComponentSetByKeyAsync(m.key) : await figma.importComponentByKeyAsync(m.key);
  if (node.type !== 'COMPONENT_SET') return node.createInstance();
  const want = Object.entries(variant);
  const hit = node.children.find((c) => want.every(([k, v]) => (c.variantProperties || {})[k] === v));
  if (!hit && want.length) throw new Error(tag + ': no variant ' + JSON.stringify(variant));
  return (hit || node.defaultVariant).createInstance();
}
// Set text on a named text layer inside an instance (the NDBX way: few TEXT properties exist).
async function setText(inst, layerName, text, nth = 0) {
  const t = inst.findAllWithCriteria({ types: ['TEXT'] }).filter((n) => n.name === layerName)[nth];
  if (!t) throw new Error('no text layer ' + layerName + ' in ' + inst.name);
  for (const f of t.getRangeAllFontNames(0, t.characters.length)) await figma.loadFontAsync(f);
  t.characters = text; return t;
}
// NDBX paint/effect style id by name, e.g. 'Greyscale/White', 'Shadows/Bottom/400'.
async function style(name) {
  if (!__S[name]) throw new Error('style not in catalog: ' + name);
  return (__cache['s:' + name] ||= await figma.importStyleByKeyAsync(__S[name])).id;
}
// A1 variable by full name, resolved through its collection at run time.
async function a1var(name) {
  if (__cache['v:' + name]) return __cache['v:' + name];
  for (const colKey of Object.values(__V)) {
    const vars = __cache['c:' + colKey] ||= await figma.teamLibrary.getVariablesInLibraryCollectionAsync(colKey);
    const v = vars.find((x) => x.name === name);
    if (v) return (__cache['v:' + name] = await figma.variables.importVariableByKeyAsync(v.key));
  }
  throw new Error('A1 variable not found: ' + name);
}
// Auto-layout container with NO fill. figma.createAutoLayout() gives a white fill by default, which
// is a raw colour off every style (found in the 2026-11-25 test: 4 of 8 fills were unstyled).
function box(dir, props = {}) { const f = figma.createAutoLayout(dir, props); f.fills = []; return f; }
// Give a library instance a fixed width and let its text layers wrap (Data Display, Badge, etc.
// otherwise keep WIDTH_AND_HEIGHT text and get clipped).
async function fitWidth(inst, width) {
  inst.resize(width, inst.height);
  for (const t of inst.findAllWithCriteria({ types: ['TEXT'] })) {
    for (const f of t.getRangeAllFontNames(0, t.characters.length)) await figma.loadFontAsync(f);
    if (t.parent && 'layoutMode' in t.parent && t.parent.layoutMode !== 'NONE') t.layoutSizingHorizontal = 'FILL';
    t.textAutoResize = 'HEIGHT';
  }
  return inst;
}
// NDBX Card the documented way: build the body as a local component, swap it into the Card's
// 'Content' slot. Never detach the card.
// The Card's placeholder has layers named 'Title' and 'Text'; swapComponent keeps overrides by layer
// name, so body layers with those names show 'Place your content by replacing me'. Renamed here.
async function cardWith(bodyComponent, width) {
  for (const t of bodyComponent.findAll((n) => n.type === 'TEXT' && (n.name === 'Text' || n.name === 'Title'))) t.name = 'Card ' + t.name.toLowerCase();
  const set = await figma.importComponentSetByKeyAsync('203473c8e0d559d99c39a39ef8dc223a19667379');
  const v = set.children.find((c) => { const p = c.variantProperties || {}; return p.State === 'Default' && p.Error === 'False' && p.Highlight === 'False'; }) || set.defaultVariant;
  const card = v.createInstance();
  card.findOne((n) => n.type === 'INSTANCE' && n.name === 'Content').swapComponent(bodyComponent);
  if (width) card.resize(width, card.height);
  return card;
}
// NDBX icon instance by the PROTOTYPE name (nx-icon name="edit" -> 'edit'). Optional size.
async function icon(protoName, size) {
  if (!__I[protoName]) throw new Error('icon not paired in icon-map.json: ' + protoName);
  const c = __cache['i:' + protoName] ||= await figma.importComponentByKeyAsync(__I[protoName]);
  const inst = c.createInstance(); if (size) inst.resize(size, size); return inst;
}
// Swap the icon inside an NDBX instance (Link, Button, Menu item) to the prototype's icon. NDBX nests
// Icon (wrapper) > Color (carries the colour style) > '🔗 Icon' (the glyph): swap the GLYPH, or the
// colour style is lost and the icon turns black (found 2026-11-25).
async function swapIcon(inst, protoName, layerName = '🔗 Icon') {
  const target = inst.findOne((n) => n.type === 'INSTANCE' && n.name === layerName);
  if (!target) throw new Error('no icon slot in ' + inst.name);
  const c = __cache['i:' + protoName] ||= await figma.importComponentByKeyAsync(__I[protoName]);
  target.swapComponent(c); return target;
}
// A1 way: set component properties by their short name ('Label', 'Text', 'Icon'), the '#id' suffix
// is matched automatically. TEXT, BOOLEAN and INSTANCE_SWAP (pass a component id) all work.
// Loads the instance fonts first: A1 text layers throw 'unloaded font' on append otherwise.
async function prop(inst, values) {
  for (const t of inst.findAllWithCriteria({ types: ['TEXT'] })) for (const f of t.getRangeAllFontNames(0, Math.max(1, t.characters.length))) await figma.loadFontAsync(f);
  const defs = inst.componentProperties, out = {};
  for (const [short, v] of Object.entries(values)) {
    const k = Object.keys(defs).find((d) => d.replace(/^↪️ /, '').split('#')[0] === short);
    if (!k) throw new Error('no property ' + short + ' on ' + inst.name + ' (has ' + Object.keys(defs).join(', ') + ')');
    out[k] = v;
  }
  inst.setProperties(out); return inst;
}
// --- end prelude ---`);
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'build') build();
else if (cmd === 'probe') probe(Number(arg || 0), process.argv[4]);
else if (cmd === 'coverage') coverage();
else if (cmd === 'prelude') prelude(process.argv.slice(3));
else { console.error('usage: figma-catalog.mjs build | probe [batch] | coverage | prelude <tag...>'); process.exit(1); }
