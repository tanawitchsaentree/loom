// Doc page generator for the Kit (runs inside use_figma).
// scripts/figma-doc.mjs fills in the params line below and prints the script. Everything on the page is read
// LIVE from the component (description, properties, variants, layers), so a regenerated page always
// matches the master. Layout grid: frame 1440 wide, 80 margin, 1280 content, 8pt spacing.
// Parts come from the Doc kit page (Doc/Marker, Doc/Tag, Doc/Note, Doc/Section Label, Doc/Prop Row).
const SPECS = __SPECS__; // [{ target, page, level, status, wraps, usage: [{ type, title, body }], x, y }]
for (const s of ['Regular', 'Bold', 'SemiBold']) await figma.loadFontAsync({ family: 'Allianz Neo', style: s });
const docKit = figma.root.children.find((p) => p.name === '🛠 Doc kit'); await docKit.loadAsync();
const kitPart = (name) => docKit.findOne((n) => (n.type === 'COMPONENT' || n.type === 'COMPONENT_SET') && n.name === name);
const MARKER = kitPart('Doc/Marker'), TAG = kitPart('Doc/Tag'), NOTE = kitPart('Doc/Note'), SECTION = kitPart('Doc/Section Label'), PROP = kitPart('Doc/Prop Row');
const SK = { white: '721338e17e2099ccc4bc543a63e0636368dd606f', g025: '29ec02d5ef8b480988098b226899390a6ec62507', g200: '8acaf42937cea1756062cae691cd58eb32cca67c', g350: '625784790a9a97a576c7dcd5fc2875e1f912ba1d', g500: '49b96d2f6324e1ab1d780715046fa847b32a61c4', a600: 'd3b9cfaaab0bea4963f6649115b51879908129be' };
const SC = {}; const st = async (k) => (SC[k] ||= await figma.importStyleByKeyAsync(SK[k])).id;
const TS = Object.fromEntries((await figma.getLocalTextStylesAsync()).map((s) => [s.name, s]));
// Allianz Neo has no emoji glyphs: 👔/🛍 become (Expert)/(Retail), other emoji are dropped (audit checks this)
const clean = (s) => String(s).replace(/👔/g, '(Expert)').replace(/🛍️?/g, '(Retail)').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s{2,}/g, ' ').trim();
async function T(chars, style, paint = 'g500') { const t = figma.createText(); t.textStyleId = TS[style].id; t.characters = clean(chars); t.fillStyleId = await st(paint); return t; }
const props = (inst, values) => inst.setProperties(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, clean(v)])));
const box = (dir, props = {}) => { const f = figma.createAutoLayout(dir, props); f.fills = []; return f; };
const pkey = (node, short) => Object.keys(node.componentProperties).find((k) => k.split('#')[0] === short);
const short = (k) => k.split('#')[0].replace(/^↪️ /, '');

async function renderDoc(P) {
  const page = figma.root.children.find((p) => p.name === P.page); await figma.setCurrentPageAsync(page);
  // target: a COMPONENT_SET or COMPONENT anywhere in the file
  let target = null;
  for (const p of figma.root.children) { await p.loadAsync(); target = p.findOne((n) => (n.type === 'COMPONENT_SET' || (n.type === 'COMPONENT' && n.parent.type !== 'COMPONENT_SET')) && n.name === P.target); if (target) break; }
  if (!target) throw new Error('component not found: ' + P.target);
  const defs = target.componentPropertyDefinitions || {};
  const variants = target.type === 'COMPONENT_SET' ? target.children : [target];
  const base = target.type === 'COMPONENT_SET' ? target.defaultVariant : target;

  const old = page.children.find((n) => n.name === 'Doc / ' + P.target); const oldX = old ? old.x : undefined; if (old) old.remove();
  const doc = box('VERTICAL', { name: 'Doc / ' + P.target, itemSpacing: 56 });
  doc.fillStyleId = await st('white'); doc.paddingLeft = doc.paddingRight = 80; doc.paddingTop = doc.paddingBottom = 80;
  doc.resize(1440, 10); doc.primaryAxisSizingMode = 'AUTO'; doc.counterAxisSizingMode = 'FIXED'; doc.cornerRadius = 8;
  // placement: P.x/P.y if given, else to the right of everything already on the page, on the doc row (y 640)
  if (P.x !== undefined) { doc.x = P.x; doc.y = P.y || 640; } else if (oldX !== undefined) { doc.x = oldX; doc.y = 640; }
  else { const others = page.children.filter((n) => n.id !== doc.id && n.name !== 'Page header'); doc.x = others.length ? Math.max(...others.map((n) => n.x + n.width)) + 160 : 0; doc.y = 640; }
  const W = 1280;
  const add = (n, fill = true) => { doc.appendChild(n); if (fill && 'layoutSizingHorizontal' in n) n.layoutSizingHorizontal = 'FILL'; return n; };
  const sectionLabel = (label) => { const s = SECTION.createInstance(); props(s, { [pkey(s, 'Label')]: label }); return add(s); };
  const tag = (tone, label) => { const t = TAG.children.find((v) => v.name === 'Tone=' + tone).createInstance(); props(t, { [pkey(t, 'Label')]: label }); return t; };

  // 1. Header
  const head = box('VERTICAL', { name: 'Header', itemSpacing: 16 }); add(head);
  const tags = box('HORIZONTAL', { name: 'Tags', itemSpacing: 8 }); head.appendChild(tags);
  tags.appendChild(tag('Accent', P.level)); tags.appendChild(tag(P.status === 'Stable' ? 'Success' : 'Warning', P.status));
  if (P.wraps) tags.appendChild(tag('Neutral', 'Wraps ' + P.wraps));
  head.appendChild(await T(P.target, 'Doc/Title'));
  const descr = (target.description || '').trim();
  const lead = await T(descr || 'No description on the master yet.', 'Doc/Lead'); head.appendChild(lead); lead.resize(880, lead.height); lead.textAutoResize = 'HEIGHT';
  const propCount = Object.keys(defs).length;
  head.appendChild(await T(`${page.name} · ${variants.length} variant${variants.length === 1 ? '' : 's'} · ${propCount} propert${propCount === 1 ? 'y' : 'ies'} · generated ${new Date().toISOString().slice(0, 10)} by scripts/figma-doc.mjs`, 'Doc/Caption', 'g350'));

  // 2. Anatomy: one instance with every boolean on, numbered markers, elbow leader lines
  sectionLabel('Anatomy');
  const area = figma.createFrame(); area.name = 'Anatomy'; area.fillStyleId = await st('g025'); area.cornerRadius = 8; area.clipsContent = false; add(area);
  const ana = base.createInstance(); area.appendChild(ana);
  const boolOn = {}; for (const [k, d] of Object.entries(ana.componentProperties)) if (d.type === 'BOOLEAN') boolOn[k] = true;
  if (Object.keys(boolOn).length) ana.setProperties(boolOn);
  // drawing centred with a 200px gutter each side for markers; markers sit on the side nearest the part
  const GUT = 200, maxW = W - 2 * GUT;
  if (ana.width > maxW) ana.rescale(maxW / ana.width);
  ana.x = Math.round((W - ana.width) / 2); ana.y = 64;
  area.resize(W, Math.max(ana.height + 128, 160));
  // parts: walk down wrappers that hold a single visible child (a master that only wraps one library
  // instance gets its real parts annotated, not one marker on the whole thing)
  let holder = ana;
  while ('children' in holder) { const vis = holder.children.filter((n) => n.visible); if (vis.length === 1 && 'children' in vis[0]) holder = vis[0]; else break; }
  const parts = holder.children.filter((n) => n.visible);
  const via = holder === ana ? '' : holder.name + ' › ';
  const ab = area.absoluteBoundingBox;
  const rel = (n) => { const b = n.absoluteBoundingBox; return { x: b.x - ab.x, y: b.y - ab.y, w: b.width, h: b.height }; };
  // Leader routing. Each part tries, in order: a straight run from its side at its own height, a run at
  // another height along its edge, a marker above the drawing with a vertical drop, a marker below.
  // A route is taken only if no segment inside the drawing crosses another part (parts that contain or
  // are contained by the target, like a stretched surface, do not count).
  const midX = ana.x + ana.width / 2, aL = ana.x, aR = ana.x + ana.width, aT = ana.y, aB = ana.y + ana.height;
  const all = parts.map((n) => ({ node: n, r: rel(n) }));
  const nests = (a, b) => (a.x <= b.x + 0.5 && a.y <= b.y + 0.5 && a.x + a.w >= b.x + b.w - 0.5 && a.y + a.h >= b.y + b.h - 0.5);
  const blockers = (it) => all.filter((o) => o !== it && !nests(o.r, it.r) && !nests(it.r, o.r));
  const hitH = (bl, y, xa, xb) => bl.some((o) => o.r.y < y && o.r.y + o.r.h > y && o.r.x < Math.max(xa, xb) && o.r.x + o.r.w > Math.min(xa, xb));
  const hitV = (bl, x, ya, yb) => bl.some((o) => o.r.x < x && o.r.x + o.r.w > x && o.r.y < Math.max(ya, yb) && o.r.y + o.r.h > Math.min(ya, yb));
  for (const it of all) {
    const r = it.r, bl = blockers(it), cx = Math.round(r.x + r.w / 2);
    const pref = r.x + r.w / 2 > midX && r.x > aL + 8 ? 'right' : 'left';
    const ys = [r.y + Math.min(r.h / 2, 40)]; for (let y = r.y + 8; y < r.y + r.h - 4; y += 8) ys.push(y);
    const sideTry = (side) => { const ex = side === 'left' ? r.x : r.x + r.w; const from = side === 'left' ? aL : aR; for (const y of ys) if (!hitH(bl, y, from, ex)) return { mode: side, ty: y, tx: ex }; return null; };
    it.route = sideTry(pref)
      || (!hitV(bl, cx, aT, r.y) && { mode: 'top', tx: cx, ty: r.y })
      || (!hitV(bl, cx, r.y + r.h, aB) && { mode: 'bottom', tx: cx, ty: r.y + r.h })
      || sideTry(pref === 'left' ? 'right' : 'left')
      || { mode: pref, ty: ys[0], tx: pref === 'left' ? r.x : r.x + r.w };
  }
  // markers: sides spaced 32 apart top to bottom (earlier = outer elbow, so elbows nest without crossing);
  // top/bottom markers sit in the band above/below the drawing, spaced 32 apart left to right
  const items = [];
  for (const side of ['left', 'top', 'right', 'bottom']) {
    const list = all.filter((p) => p.route.mode === side);
    if (side === 'left' || side === 'right') {
      list.sort((a, b) => a.route.ty - b.route.ty || a.r.x - b.r.x);
      let last = -Infinity; list.forEach((it, k) => { it.my = Math.max(it.route.ty, last + 32); last = it.my; it.off = 16 + 8 * Math.min(list.length - 1 - k, 10); });
    } else {
      list.sort((a, b) => a.route.tx - b.route.tx);
      let last = -Infinity; list.forEach((it) => { it.mx = Math.max(it.route.tx, last + 32); last = it.mx; });
    }
    items.push(...list);
  }
  if (items.some((i) => i.route.mode === 'bottom')) area.resize(W, Math.max(area.height, aB + 96));
  const lowest = Math.max(0, ...items.filter((i) => i.my !== undefined).map((i) => i.my)); if (lowest + 32 > area.height) area.resize(W, lowest + 48);
  const lineStyle = await st('a600');
  const legendRows = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i], mode = it.route.mode, xe = it.route.tx; let ye = it.route.ty;
    // no small elbows: if the marker's own height lands on the part's edge with a clear run, go straight
    if ((mode === 'left' || mode === 'right') && it.my >= it.r.y + 4 && it.my <= it.r.y + it.r.h - 4 && !hitH(blockers(it), it.my, mode === 'left' ? aL : aR, xe)) ye = it.my;
    const m = MARKER.createInstance(); area.appendChild(m); m.setProperties({ [pkey(m, 'Number')]: String(i + 1) });
    let pts;
    if (mode === 'left' || mode === 'right') {
      const left = mode === 'left', x1 = left ? 88 : W - 88, y1 = it.my;
      m.x = left ? 64 : W - 88; m.y = y1 - 12;
      const xm = left ? Math.min(aL - it.off, xe - 8) : Math.max(aR + it.off, xe + 8);
      pts = Math.abs(y1 - ye) < 0.5 ? [[x1, y1], [xe, ye]] : [[x1, y1], [xm, y1], [xm, ye], [xe, ye]];
    } else {
      const top = mode === 'top', my = top ? aT - 40 : aB + 40;
      m.x = it.mx - 12; m.y = my - 12;
      const y1 = top ? my + 12 : my - 12, ym = top ? aT - 16 : aB + 16;
      pts = Math.abs(it.mx - xe) < 0.5 ? [[xe, y1], [xe, ye]] : [[it.mx, y1], [it.mx, ym], [xe, ym], [xe, ye]];
    }
    const minX = Math.min(...pts.map((p) => p[0])), minY = Math.min(...pts.map((p) => p[1]));
    const v = figma.createVector(); area.appendChild(v); v.name = 'Leader ' + (i + 1);
    v.vectorPaths = [{ windingRule: 'NONE', data: pts.map((p, j) => (j ? 'L ' : 'M ') + (p[0] - minX) + ' ' + (p[1] - minY)).join(' ') }];
    v.x = minX; v.y = minY; v.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }]; v.strokeStyleId = lineStyle; v.strokeWeight = 1;
    const dot = figma.createEllipse(); area.appendChild(dot); dot.name = 'Dot ' + (i + 1); dot.resize(6, 6); dot.x = xe - 3; dot.y = ye - 3; dot.fillStyleId = lineStyle;
    const n = it.node; let kind;
    if (n.type === 'INSTANCE') { const mc = n.mainComponent; const set = mc.parent && mc.parent.type === 'COMPONENT_SET' ? mc.parent.name : mc.name; kind = (mc.remote ? 'Library · ' : 'Kit · ') + set + (n.isExposedInstance ? ' · exposed' : ''); }
    else if (n.type === 'TEXT') kind = 'Text' + (n.componentPropertyReferences && n.componentPropertyReferences.characters ? ' · property ' + short(n.componentPropertyReferences.characters) : '') + (n.textStyleId && typeof n.textStyleId === 'string' ? ' · ' + ((await figma.getStyleByIdAsync(n.textStyleId)) || {}).name : '');
    else kind = n.type === 'FRAME' ? 'Layout frame' : n.type.toLowerCase();
    const vis = n.componentPropertyReferences && n.componentPropertyReferences.visible ? ' · shown by ' + short(n.componentPropertyReferences.visible) : '';
    const swp = n.componentPropertyReferences && n.componentPropertyReferences.mainComponent ? ' · swap ' + short(n.componentPropertyReferences.mainComponent) : '';
    if (n.type === 'FRAME' && n.children && n.children.length === 1) { const c = n.children[0]; kind = c.type === 'TEXT' ? 'Text' + (c.textStyleId && typeof c.textStyleId === 'string' ? ' · ' + ((await figma.getStyleByIdAsync(c.textStyleId)) || {}).name : '') : c.type === 'INSTANCE' ? 'Slot · ' + c.name : kind; }
    legendRows.push([String(i + 1), via + n.name, kind + vis + swp]);
  }
  const legend = box('VERTICAL', { name: 'Anatomy legend', itemSpacing: 8 }); add(legend);
  for (const [num, name, kind] of legendRows) {
    const r = box('HORIZONTAL', { name: 'Part ' + num, itemSpacing: 16, counterAxisAlignItems: 'CENTER' }); legend.appendChild(r);
    const m = MARKER.createInstance(); m.setProperties({ [pkey(m, 'Number')]: num }); r.appendChild(m);
    const a = await T(name, 'Doc/Body strong'); a.resize(360, a.height); a.textAutoResize = 'HEIGHT'; r.appendChild(a);
    r.appendChild(await T(kind, 'Doc/Body'));
  }

  // 3. Properties
  sectionLabel('Properties');
  const table = box('VERTICAL', { name: 'Properties table', itemSpacing: 0 }); add(table);
  const hdr = PROP.children.find((v) => v.name === 'Header=True').createInstance(); table.appendChild(hdr); hdr.layoutSizingHorizontal = 'FILL';
  hdr.setProperties({ [pkey(hdr, 'Name')]: 'Property', [pkey(hdr, 'Type')]: 'Type', [pkey(hdr, 'Values')]: 'Values', [pkey(hdr, 'Default')]: 'Default' });
  const TYPE = { VARIANT: 'Variant', TEXT: 'Text', BOOLEAN: 'Boolean', INSTANCE_SWAP: 'Swap' };
  const nodeName = async (id) => { const n = await figma.getNodeByIdAsync(id); return n ? (n.parent && n.parent.type === 'COMPONENT_SET' ? n.parent.name + ' / ' + n.name : n.name) : id; };
  if (!propCount) { const r = PROP.children.find((v) => v.name === 'Header=False').createInstance(); table.appendChild(r); r.layoutSizingHorizontal = 'FILL'; r.setProperties({ [pkey(r, 'Name')]: 'None', [pkey(r, 'Type')]: '-', [pkey(r, 'Values')]: 'Fixed component: no properties', [pkey(r, 'Default')]: '-' }); }
  for (const [k, d] of Object.entries(defs)) {
    let values = '', def = String(d.defaultValue);
    if (d.type === 'VARIANT') values = d.variantOptions.join(' · ');
    else if (d.type === 'BOOLEAN') values = 'true · false';
    else if (d.type === 'TEXT') values = 'any text';
    else if (d.type === 'INSTANCE_SWAP') { values = d.preferredValues && d.preferredValues.length ? d.preferredValues.length + ' preferred components' : 'any component'; def = await nodeName(d.defaultValue); }
    const r = PROP.children.find((v) => v.name === 'Header=False').createInstance(); table.appendChild(r); r.layoutSizingHorizontal = 'FILL';
    props(r, { [pkey(r, 'Name')]: short(k), [pkey(r, 'Type')]: TYPE[d.type] || d.type, [pkey(r, 'Values')]: values, [pkey(r, 'Default')]: def });
  }

  // 4. Variants
  if (variants.length > 1) {
    sectionLabel('Variants');
    const grid = box('HORIZONTAL', { name: 'Variants', itemSpacing: 24, layoutWrap: 'WRAP', counterAxisSpacing: 24 }); add(grid);
    for (const v of variants) {
      const cell = box('VERTICAL', { name: v.name, itemSpacing: 12 }); grid.appendChild(cell);
      const frameV = box('VERTICAL', { name: 'Stage', primaryAxisAlignItems: 'CENTER', counterAxisAlignItems: 'CENTER' }); frameV.fillStyleId = await st('g025'); frameV.cornerRadius = 8;
      frameV.paddingLeft = frameV.paddingRight = frameV.paddingTop = frameV.paddingBottom = 24; cell.appendChild(frameV);
      const inst = v.createInstance(); frameV.appendChild(inst);
      const cap = await T(v.name.replace(/, /g, ' · '), 'Doc/Caption', 'g350'); cell.appendChild(cap);
      if (inst.width > W - 48) { inst.rescale((W - 48) / inst.width); }
    }
  }

  // 5. Usage
  if (P.usage && P.usage.length) {
    sectionLabel('Usage');
    const notes = box('HORIZONTAL', { name: 'Usage', itemSpacing: 24, layoutWrap: 'WRAP', counterAxisSpacing: 24 }); add(notes);
    for (const u of P.usage) { const n = NOTE.children.find((v) => v.name === 'Type=' + u.type).createInstance(); props(n, { [pkey(n, 'Title')]: u.title, [pkey(n, 'Body')]: u.body }); notes.appendChild(n); }
  }
  return { target: P.target, doc: doc.id, parts: legendRows.length, routes: items.map((i) => i.route.mode[0]).join(''), props: propCount, variants: variants.length };
}
const results = [];
for (const P of SPECS) results.push(await renderDoc(P));
return results;
