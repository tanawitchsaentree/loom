// Screen annotation generator for the Kit (runs inside use_figma).
// node scripts/figma-doc.mjs screen "<name>" fills in the specs line below. Notes and their target layers
// live in figma-doc/specs.json (screens[]); positions and leader lines are computed here, never by hand.
//
// Layout (all in the section's coordinate space; section children are relative to the section):
//   screen frame at its place, note column 240 to the right of the screen, one row per note
//   (Doc/Marker + Doc/Note). Notes are numbered top to bottom by where their target is, and each row
//   sits level with its target (pushed down only when the row above needs the room).
// Leaders: from the row marker, left to an elbow lane in the 240 gutter, then to the target's right edge.
//   The height on the target edge is the first one whose run to the screen edge crosses no blocker
//   (blockers: spec'd layers and the children of spec'd containers; parts that contain the target or
//   sit inside it do not count). Lanes are outer-first so elbows nest and never cross. If the marker's
//   own height lands on the target with a clear run, the line goes straight.
const SCREENS = __SCREENS__; // [{ name, page, section, frame, blockers[], expand[], notes: [{ target, type, title, body }] }]
for (const s of ['Regular', 'Bold', 'SemiBold']) await figma.loadFontAsync({ family: 'Allianz Neo', style: s });
const docKit = figma.root.children.find((p) => p.name === '🛠 Doc kit'); await docKit.loadAsync();
const kitPart = (name) => docKit.findOne((n) => (n.type === 'COMPONENT' || n.type === 'COMPONENT_SET') && n.name === name);
const MARKER = kitPart('Doc/Marker'), NOTE = kitPart('Doc/Note');
const lineStyle = (await figma.importStyleByKeyAsync('d3b9cfaaab0bea4963f6649115b51879908129be')).id; // Primary/Action/600
const clean = (s) => String(s).replace(/👔/g, '(Expert)').replace(/🛍️?/g, '(Retail)').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s{2,}/g, ' ').trim();
const pkey = (node, short) => Object.keys(node.componentProperties).find((k) => k.split('#')[0] === short);
const results = [];

for (const S of SCREENS) {
  const page = figma.root.children.find((p) => p.name === S.page); await page.loadAsync(); await figma.setCurrentPageAsync(page);
  const section = page.findOne((n) => n.type === 'SECTION' && n.name === S.section);
  if (!section) throw new Error('section not found: ' + S.section);
  const screen = section.children.find((n) => n.name === S.frame);
  if (!screen) throw new Error('screen frame not found: ' + S.frame);
  for (const n of section.children.filter((c) => c.name === 'Annotations / ' + S.name || c.name === 'Leader lines / ' + S.name)) n.remove();

  const sec = section.absoluteBoundingBox;
  const box = (n) => { const b = n.absoluteBoundingBox; return { x: b.x - sec.x, y: b.y - sec.y, w: b.width, h: b.height }; };
  const sb = box(screen), SR = sb.x + sb.w;
  // breadth-first, so 'Content' is the screen's own column and not a same-named layer inside the shell
  const find = (name) => { const q = [...screen.children]; while (q.length) { const n = q.shift(); if (n.name === name) return n; if ('children' in n) q.push(...n.children); } return null; };
  const blockers = [];
  for (const name of S.blockers || []) { const n = find(name); if (n) blockers.push({ name, r: box(n) }); }
  for (const name of S.expand || []) { const n = find(name); if (n && 'children' in n) for (const c of n.children) if (c.visible) blockers.push({ name: name + ' › ' + c.name, r: box(c) }); }
  const nests = (a, b) => a.x <= b.x + 0.5 && a.y <= b.y + 0.5 && a.x + a.w >= b.x + b.w - 0.5 && a.y + a.h >= b.y + b.h - 0.5;
  const hit = (r, y, xa, xb) => blockers.some((o) => !nests(o.r, r) && !nests(r, o.r) && o.r.y < y && o.r.y + o.r.h > y && o.r.x < Math.max(xa, xb) && o.r.x + o.r.w > Math.min(xa, xb));

  // route every note: first clear height on the target's right edge (preferred: middle, or 40 down when tall)
  const missing = [];
  const items = [];
  for (const note of S.notes) {
    const t = find(note.target); if (!t) { missing.push(note.target); continue; }
    const r = box(t), tx = r.x + r.w;
    const ys = [r.y + Math.min(r.h / 2, 40)]; for (let y = r.y + 8; y < r.y + r.h - 4; y += 8) ys.push(y);
    const ty = ys.find((y) => !hit(r, y, tx, SR));
    items.push({ note, r, tx, ty: ty === undefined ? ys[0] : ty, blocked: ty === undefined });
  }
  if (missing.length) throw new Error(S.name + ': target layers not found: ' + missing.join(', '));
  items.sort((a, b) => a.ty - b.ty);

  // note column: rows level with their targets
  const colX = SR + 240;
  const col = figma.createFrame(); section.appendChild(col); col.name = 'Annotations / ' + S.name; col.fills = []; col.clipsContent = false;
  col.x = colX; col.y = sb.y; col.resize(440, sb.h);
  let bottom = -Infinity;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const row = figma.createAutoLayout('HORIZONTAL', { name: `${i + 1} ${clean(it.note.title)}`, itemSpacing: 16 }); row.fills = []; col.appendChild(row);
    const m = MARKER.createInstance(); row.appendChild(m); m.setProperties({ [pkey(m, 'Number')]: String(i + 1) });
    const n = NOTE.children.find((v) => v.name === 'Type=' + (it.note.type || 'Note')).createInstance(); row.appendChild(n);
    n.setProperties({ [pkey(n, 'Title')]: clean(it.note.title), [pkey(n, 'Body')]: clean(it.note.body) });
    const yRel = Math.max(it.ty - 12 - sb.y, bottom + 16);
    row.x = 0; row.y = Math.round(yRel); bottom = row.y + row.height;
    it.my = sb.y + row.y + 12;
  }
  if (bottom > col.height) col.resize(440, bottom);

  // leaders, outer lane first so the elbows nest
  const parts = [];
  items.forEach((it, k) => {
    let ye = it.ty;
    if (it.my >= it.r.y + 4 && it.my <= it.r.y + it.r.h - 4 && !hit(it.r, it.my, it.tx, SR)) ye = it.my;
    it.ye = ye;
    const x1 = colX, xm = SR + 40 + 12 * (items.length - 1 - k);
    const pts = Math.abs(it.my - ye) < 0.5 ? [[x1, it.my], [it.tx, ye]] : [[x1, it.my], [xm, it.my], [xm, ye], [it.tx, ye]];
    const minX = Math.min(...pts.map((p) => p[0])), minY = Math.min(...pts.map((p) => p[1]));
    const v = figma.createVector(); section.appendChild(v); v.name = 'Leader ' + (k + 1);
    v.vectorPaths = [{ windingRule: 'NONE', data: pts.map((p, j) => (j ? 'L ' : 'M ') + (p[0] - minX) + ' ' + (p[1] - minY)).join(' ') }];
    v.x = minX; v.y = minY; v.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }]; v.strokeStyleId = lineStyle; v.strokeWeight = 1;
    const dot = figma.createEllipse(); section.appendChild(dot); dot.name = 'Dot ' + (k + 1); dot.resize(6, 6); dot.x = it.tx - 3; dot.y = ye - 3; dot.fillStyleId = lineStyle;
    parts.push(v, dot);
  });
  const g = figma.group(parts, section); g.name = 'Leader lines / ' + S.name;
  section.resizeWithoutConstraints(Math.max(section.width, colX + 440 + 80), Math.max(sb.y + sb.h, sb.y + col.height) + 80);
  results.push({ screen: S.name, notes: items.length, blocked: items.filter((i) => i.blocked).map((i) => i.note.target), straight: items.filter((i) => Math.abs(i.my - i.ye) < 0.5).length });
}
return results;
