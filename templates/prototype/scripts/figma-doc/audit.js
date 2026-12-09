// Drift audit for the Kit (runs inside use_figma, read-only). 'CO/' below is replaced with the
// project's Kit prefix when figma-doc.mjs prints it.
// node scripts/figma-doc.mjs audit fills in the specs line below. Returns { ok, issues[] }.
// Checks: every spec'd master has a current doc page (variant and property counts match), every CO/
// master has a description and sits in its page's Masters section, no raw colours and no unstyled text
// in masters, screens are built only from CO/ instances, annotated screens match their notes spec, no emoji
// in text (the brand font has none).
const SPECS = __SPECS__;
const EXCEPTIONS = __EXCEPTIONS__; // [{ frame or framePrefix, namePrefix, reason, owner, until }]: a screen part allowed to be no kit instance, with a stated end date
const SCREENS = __SCREENS__; // [{ name, page, section, frame, targets[] }]
const issues = [];
const excepted = [];
const today = new Date().toISOString().slice(0, 10);
// a listed exception hides the 'not a kit instance' line only until its date; after that the line comes back with a note
const excuse = (frameName, nodeName) => { const e = EXCEPTIONS.find((x) => (x.frame === frameName || (x.framePrefix && frameName.startsWith(x.framePrefix))) && nodeName.startsWith(x.namePrefix)); if (!e) return false; if (e.until < today) { issues.push(`exception for ${e.namePrefix} on ${frameName} expired ${e.until}: ${e.reason}`); return false; } excepted.push(nodeName); return true; };
const isMaster = (n) => n.type === 'COMPONENT_SET' || (n.type === 'COMPONENT' && n.parent.type !== 'COMPONENT_SET');
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const masters = {};
for (const p of figma.root.children) { await p.loadAsync(); for (const n of p.findAll((x) => isMaster(x) && x.name.startsWith('CO/'))) masters[n.name] = { node: n, page: p }; }

for (const s of SPECS) {
  const m = masters[s.target];
  if (!m) { issues.push(`missing master ${s.target}`); continue; }
  if (m.page.name !== s.page) issues.push(`${s.target} is on ${m.page.name}, spec says ${s.page}`);
  const page = figma.root.children.find((p) => p.name === s.page);
  const doc = page && page.children.find((n) => n.name === 'Doc / ' + s.target);
  if (!doc) { issues.push(`no doc page for ${s.target}`); continue; }
  const defs = m.node.componentPropertyDefinitions || {};
  const nVar = m.node.type === 'COMPONENT_SET' ? m.node.children.length : 1, nProp = Object.keys(defs).length;
  const cap = doc.findAllWithCriteria({ types: ['TEXT'] }).find((t) => t.characters.includes('generated '));
  const want = `${nVar} variant${nVar === 1 ? '' : 's'} · ${nProp} propert${nProp === 1 ? 'y' : 'ies'}`;
  if (!cap || !cap.characters.includes(want)) issues.push(`doc of ${s.target} is stale (master now: ${want}); regenerate its page`);
  const rows = doc.findOne((n) => n.name === 'Properties table');
  if (rows && nProp && rows.children.length - 1 !== nProp) issues.push(`doc of ${s.target} lists ${rows.children.length - 1} properties, master has ${nProp}`);
}
for (const [name, { node, page }] of Object.entries(masters)) {
  if (!(node.description || '').trim()) issues.push(`${name} has no description`);
  if (!SPECS.some((s) => s.target === name) && name !== 'CO/Slot') issues.push(`${name} has no doc spec in figma-doc/specs.json`);
  let p = node.parent; while (p && p.type !== 'SECTION' && p.type !== 'PAGE') p = p.parent;
  if (!p || p.type !== 'SECTION' || !p.name.startsWith('Masters')) issues.push(`${name} is not in a Masters section on ${page.name}`);
  const own = []; const walk = (n) => { for (const c of n.children || []) { own.push(c); if (c.type !== 'INSTANCE') walk(c); } }; walk(node);
  for (const n of [node, ...own]) {
    if (n.type === 'INSTANCE' || n.type === 'COMPONENT_SET') continue;
    const solid = (arr) => Array.isArray(arr) && arr.some((x) => x.type === 'SOLID' && x.visible !== false);
    if ('fills' in n && solid(n.fills) && !(typeof n.fillStyleId === 'string' && n.fillStyleId) && !(n.boundVariables && n.boundVariables.fills)) issues.push(`${name} › ${n.name}: raw fill`);
    if ('strokes' in n && solid(n.strokes) && !(typeof n.strokeStyleId === 'string' && n.strokeStyleId)) issues.push(`${name} › ${n.name}: raw stroke`);
    if (n.type === 'TEXT' && !(typeof n.textStyleId === 'string' && n.textStyleId)) issues.push(`${name} › ${n.name}: text without a text style`);
  }
}
const screens = figma.root.children.find((p) => p.name === '📄 Screens');
if (screens) {
  // a screen = a frame whose shell is a CO/App Shell instance (annotation columns are not screens)
  const isShell = (c) => c.type === 'INSTANCE' && c.mainComponent && c.mainComponent.name === 'CO/App Shell';
  for (const f of screens.findAll((n) => n.type === 'FRAME' && n.children && n.children.some(isShell))) {
    for (const c of f.children) {
      if (c.type === 'INSTANCE') { const mc = c.mainComponent; const nm = mc.parent && mc.parent.type === 'COMPONENT_SET' ? mc.parent.name : mc.name; if (!nm.startsWith('CO/') && !excuse(f.name, c.name)) issues.push(`screen ${f.name}: ${c.name} is not a kit instance`); }
      else if (c.type === 'FRAME') { for (const g of c.children) { const mc = g.type === 'INSTANCE' && g.mainComponent; const nm = mc && (mc.parent && mc.parent.type === 'COMPONENT_SET' ? mc.parent.name : mc.name); if ((!nm || !nm.startsWith('CO/')) && !excuse(f.name, g.name)) issues.push(`screen ${f.name} › ${c.name}: ${g.name} is not a kit instance`); } }
    }
  }
}
// annotated screens: every note target still exists, and the note column matches the spec (regenerate with
// figma-doc.mjs screen after changing the screen or the notes)
for (const S of SCREENS) {
  const page = figma.root.children.find((p) => p.name === S.page);
  const sec = page && page.findOne((n) => n.type === 'SECTION' && n.name === S.section);
  const frame = sec && sec.children.find((n) => n.name === S.frame);
  if (!frame) { issues.push(`screen ${S.name}: frame ${S.frame} not found in section ${S.section}`); continue; }
  for (const t of S.targets) if (!frame.findOne((n) => n.name === t)) issues.push(`screen ${S.name}: note target "${t}" no longer exists`);
  const col = sec.children.find((n) => n.name === 'Annotations / ' + S.name);
  if (!col) issues.push(`screen ${S.name}: no annotation column; run figma-doc.mjs screen`);
  else if (col.children.length !== S.targets.length) issues.push(`screen ${S.name}: ${col.children.length} notes on canvas, spec has ${S.targets.length}; regenerate`);
}
for (const p of figma.root.children) for (const t of p.findAllWithCriteria({ types: ['TEXT'] })) if (EMOJI.test(t.characters)) issues.push(`emoji in text on ${p.name}: "${t.characters.slice(0, 40)}"`);
return { ok: issues.length === 0, excepted: excepted.length ? { count: excepted.length, names: [...new Set(excepted)] } : undefined, checked: { masters: Object.keys(masters).length, specs: SPECS.length }, issues: issues.slice(0, 60) };
