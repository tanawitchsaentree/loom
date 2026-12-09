// Cookbook pages + Start here index (runs inside use_figma). Printed by scripts/cookbook/cli.mjs.
// mode 'pages': create any missing cookbook page (after the Screens group, before the Doc kit
// divider) with the same Page header the Kit level pages use. mode 'index': also rebuild the
// Start here frame from recipes.json, so the table of contents can never go stale.
const BOOK = __BOOK__;
for (const s of ['Regular', 'Bold', 'SemiBold']) await figma.loadFontAsync({ family: 'Allianz Neo', style: s });
const docKit = figma.root.children.find((p) => p.name === '🛠 Doc kit'); await docKit.loadAsync();
const kitPart = (name) => docKit.findOne((n) => (n.type === 'COMPONENT' || n.type === 'COMPONENT_SET') && n.name === name);
const TAG = kitPart('Doc/Tag'), SECTION = kitPart('Doc/Section Label'), ROW = kitPart('Doc/Prop Row'), NOTE = kitPart('Doc/Note');
const SK = { white: '721338e17e2099ccc4bc543a63e0636368dd606f', g350: '625784790a9a97a576c7dcd5fc2875e1f912ba1d', g500: '49b96d2f6324e1ab1d780715046fa847b32a61c4' };
const SC = {}; const st = async (k) => (SC[k] ||= await figma.importStyleByKeyAsync(SK[k])).id;
const TS = Object.fromEntries((await figma.getLocalTextStylesAsync()).map((s) => [s.name, s]));
const clean = (s) => String(s ?? '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/—/g, ',').replace(/\s{2,}/g, ' ').trim();
async function T(chars, style, paint = 'g500', width) { const t = figma.createText(); t.textStyleId = TS[style].id; t.characters = clean(chars) || ' '; t.fillStyleId = await st(paint); if (width) { t.resize(width, t.height); t.textAutoResize = 'HEIGHT'; } return t; }
const box = (dir, p = {}) => { const f = figma.createAutoLayout(dir, p); f.fills = []; return f; };
const pkey = (node, short) => Object.keys(node.componentProperties).find((k) => k.split('#')[0] === short);
const setP = (inst, values) => inst.setProperties(Object.fromEntries(Object.entries(values).map(([k, v]) => [pkey(inst, k), v === '' ? ' ' : clean(v) || '-'])));

// 1. pages, in book order, inserted before the divider that precedes the Doc kit
const wanted = [BOOK.start.page, ...BOOK.chapters.map((c) => c.page)];
const created = [];
let anchor = figma.root.children.indexOf(docKit) - 1; // the '---' divider above Doc kit
if (!figma.root.children.some((p) => p.name === BOOK.start.divider)) { const d = figma.createPage(); d.name = BOOK.start.divider; figma.root.insertChild(anchor, d); anchor++; }
for (const name of wanted) {
  let p = figma.root.children.find((x) => x.name === name);
  if (!p) { p = figma.createPage(); p.name = name; figma.root.insertChild(figma.root.children.indexOf(docKit) - 1, p); created.push(name); }
}
// one page per written recipe, right under its chapter page; the screen map under Start here.
// Anything of a recipe still on its chapter page (board, long column, its Examples section) moves to it,
// so the move keeps node ids and the figma-pipeline stamps.
const after = (ref, name) => { let p = figma.root.children.find((x) => x.name === name); if (!p) { p = figma.createPage(); p.name = name; created.push(name); } figma.root.insertChild(figma.root.children.indexOf(ref) + 1, p); return p; };
const moved = [];
const moveTo = async (from, to, test) => { await from.loadAsync(); await to.loadAsync(); for (const n of from.children.filter(test)) { const x = n.x, y = n.y; to.appendChild(n); n.x = x; n.y = y; moved.push(`${n.name} -> ${to.name}`); } };
const startPage = figma.root.children.find((x) => x.name === BOOK.start.page);
const mapPage = after(startPage, BOOK.screenMapPage);
await moveTo(startPage, mapPage, (n) => n.name.startsWith('Screen map'));
for (const c of BOOK.chapters) {
  let ref = figma.root.children.find((x) => x.name === c.page);
  for (const id of c.recipes) {
    const r = BOOK.recipes.find((x) => x.id === id); if (!r) continue;
    const rp = after(ref, r.page); ref = rp;
    const chap = figma.root.children.find((x) => x.name === c.page);
    const mine = (n) => n.name.startsWith(`Recipe · ${id} `) || n.name.startsWith(`Recipe / ${id} `) || (n.name.startsWith('Examples · ') && (n.name.match(/CC-\d+/) || [])[0] === id);
    const before = moved.length; await moveTo(chap, rp, mine);
    if (moved.length > before) { // lay out a freshly moved page: recipe at the left under the header, its examples to the right
      const rec = rp.children.find((n) => n.name.startsWith('Recipe'));
      if (rec) { rec.x = 0; rec.y = 640; let x = rec.width + 160; for (const e of rp.children.filter((n) => n.name.startsWith('Examples · '))) { e.x = x; e.y = 640; x += e.width + 160; } }
    }
  }
}
const recipeHeaders = BOOK.recipes.map((r) => ({ page: r.page, title: `${r.id} · ${r.title}`, lead: r.rule }));

// page headers (same as the Kit level pages: Display, Lead, Caption)
const headers = [{ page: BOOK.start.page, title: BOOK.start.title, lead: BOOK.start.lead }, { page: BOOK.screenMapPage, title: 'Screen map', lead: 'Who owns each part of a Commercial Claims page, and what we do with it.' }, ...BOOK.chapters.map((c) => ({ page: c.page, title: c.title, lead: c.lead })), ...recipeHeaders];
for (const h of headers) {
  const p = figma.root.children.find((x) => x.name === h.page); await p.loadAsync();
  if (p.children.some((n) => n.name === 'Page header')) continue;
  const f = box('VERTICAL', { name: 'Page header', itemSpacing: 16 }); p.appendChild(f); f.x = 0; f.y = 0;
  f.appendChild(await T(h.title, 'Doc/Display'));
  f.appendChild(await T(h.lead, 'Doc/Lead', 'g500', 1040));
  f.appendChild(await T(BOOK.start.title + ' · generated by scripts/cookbook/cli.mjs, edit recipes.json not the canvas', 'Doc/Caption', 'g350'));
}

// 2. Start here index
let indexId = null;
if (BOOK.mode === 'index') {
  const page = figma.root.children.find((x) => x.name === BOOK.start.page); await figma.setCurrentPageAsync(page);
  const old = page.children.find((n) => n.name === 'Start here'); if (old) old.remove();
  const doc = box('VERTICAL', { name: 'Start here', itemSpacing: 56 }); page.appendChild(doc);
  doc.fillStyleId = await st('white'); doc.paddingLeft = doc.paddingRight = doc.paddingTop = doc.paddingBottom = 80;
  doc.resize(1440, 10); doc.primaryAxisSizingMode = 'AUTO'; doc.counterAxisSizingMode = 'FIXED'; doc.cornerRadius = 8; doc.x = 0; doc.y = 640;
  const add = (n) => { doc.appendChild(n); if ('layoutSizingHorizontal' in n) n.layoutSizingHorizontal = 'FILL'; return n; };
  const label = (l) => { const s = SECTION.createInstance(); setP(s, { Label: l }); return add(s); };
  label('How to use it');
  const how = box('HORIZONTAL', { name: 'How', itemSpacing: 24, layoutWrap: 'WRAP', counterAxisSpacing: 24 }); add(how);
  for (const u of BOOK.start.how) { const n = NOTE.children.find((v) => v.name === 'Type=' + u.type).createInstance(); setP(n, { Title: u.title, Body: u.body }); how.appendChild(n); }
  const byId = Object.fromEntries(BOOK.recipes.map((r) => [r.id, r]));
  for (const c of BOOK.chapters) {
    label(c.title);
    const t = box('VERTICAL', { name: c.title, itemSpacing: 0 }); add(t);
    const row = (h, v) => { const r = ROW.children.find((x) => x.name === 'Header=' + (h ? 'True' : 'False')).createInstance(); t.appendChild(r); r.layoutSizingHorizontal = 'FILL'; setP(r, { Name: v[0], Type: v[1], Values: v[2], Default: v[3] }); };
    row(true, ['Recipe', 'Status', 'The rule', 'Updated']);
    for (const id of c.recipes) { const r = byId[id]; row(false, r ? [`${id} ${r.title}`, r.status, r.rule, r.updated] : [`${id} ${(c.planned || {})[id] || ''}`, 'Planned', 'Not written yet', '-']); }
  }
  indexId = doc.id;
}
// each chapter page lists its recipes (written ones have a page right below it)
if (BOOK.mode === 'index') {
  const byId = Object.fromEntries(BOOK.recipes.map((r) => [r.id, r]));
  for (const c of BOOK.chapters) {
    const p = figma.root.children.find((x) => x.name === c.page); await p.loadAsync();
    const old = p.children.find((n) => n.name === 'Chapter recipes'); if (old) old.remove();
    const t = box('VERTICAL', { name: 'Chapter recipes', itemSpacing: 0 }); p.appendChild(t); t.x = 0; t.y = 320; t.resize(1280, 10); t.primaryAxisSizingMode = 'AUTO'; t.counterAxisSizingMode = 'FIXED';
    const row = (h, v) => { const r = ROW.children.find((x) => x.name === 'Header=' + (h ? 'True' : 'False')).createInstance(); t.appendChild(r); r.layoutSizingHorizontal = 'FILL'; setP(r, { Name: v[0], Type: v[1], Values: v[2], Default: v[3] }); };
    row(true, ['Recipe', 'Status', 'The rule', 'Page']);
    for (const id of c.recipes) { const r = byId[id]; row(false, r ? [`${id} ${r.title}`, r.status, r.rule, 'Below this page'] : [`${id} ${(c.planned || {})[id] || ''}`, 'Planned', 'Not written yet', '-']); }
  }
}
return { created, moved, index: indexId, pages: figma.root.children.map((p) => p.name) };
