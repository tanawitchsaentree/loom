// Reads one Figma frame into the same facts scripts/figma-verify.mjs measures on the running prototype
// (texts, boxes, icons, all relative to the frame). Runs inside use_figma, read-only. Rows are arrays to keep
// the answer small: text [t,x,y,w,h,fontSize,fontStyle,colour,lines,align], box [name,x,y,w,h,fill,stroke], icon [name,x,y,w,h].
// node scripts/figma-verify.mjs figma-body "<screen name>" prints this with the placeholders filled in.
const PAGE = __PAGE__, FRAME = __FRAME__;
const page = figma.root.children.find((p) => p.name === PAGE);
await figma.setCurrentPageAsync(page);
const frame = page.findAll((n) => n.type === 'FRAME' && n.name === FRAME)[0];
if (!frame) return { error: `no frame "${FRAME}" on ${PAGE}` };
const o = frame.absoluteBoundingBox;
const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
const solid = (arr) => (Array.isArray(arr) ? arr.find((x) => x.type === 'SOLID' && x.visible !== false && (x.opacity ?? 1) > 0.05) : null);
const visible = (n) => { for (let p = n; p && p !== frame.parent; p = p.parent) if (p.visible === false) return false; return true; };
const rel = (n) => { const b = n.absoluteBoundingBox; return b ? { x: +(b.x - o.x).toFixed(1), y: +(b.y - o.y).toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) } : null; };
const texts = [], boxes = [], icons = [];
for (const n of frame.findAll(() => true)) {
  if (!visible(n)) continue;
  const r = rel(n); if (!r || r.w <= 0 || r.h <= 0) continue;
  if (n.type === 'TEXT') {
    if (!n.characters.trim()) continue;
    const f = solid(n.fills);
    texts.push([n.characters.replace(/\s+/g, ' ').trim().slice(0, 70), r.x, r.y, r.w, r.h, n.fontSize === figma.mixed ? null : n.fontSize, n.fontName === figma.mixed ? null : n.fontName.style, f ? hex(f.color) : null, n.fontSize === figma.mixed || n.lineHeight === figma.mixed || n.lineHeight.unit !== 'PIXELS' ? null : Math.max(1, Math.round(r.h / n.lineHeight.value)), n.textAlignHorizontal === 'CENTER' ? 'C' : n.textAlignHorizontal === 'RIGHT' ? 'R' : 'L']);
  } else if (['FRAME', 'RECTANGLE', 'INSTANCE', 'COMPONENT'].includes(n.type) && n !== frame) {
    const f = solid(n.fills), s = solid(n.strokes);
    const iconish = /icon|glyph/i.test(n.name) || (r.w <= 40 && r.h <= 40 && n.type === 'INSTANCE');
    if (iconish && r.w <= 48 && r.h <= 48) icons.push([n.name.slice(0, 24), r.x, r.y, r.w, r.h]);
    else if ((f || s) && r.w >= 8 && r.h >= 8) boxes.push([n.name.slice(0, 30), r.x, r.y, r.w, r.h, f ? hex(f.color) : null, s ? hex(s.color) : null]);
  } else if (['VECTOR', 'BOOLEAN_OPERATION'].includes(n.type) && r.w <= 48 && r.h <= 48) icons.push([n.name.slice(0, 24), r.x, r.y, r.w, r.h]);
}
const keep = (a) => a.filter((r) => !['Color', 'Shape', '🔗 Icon', 'Path', 'Icon Functional'].includes(r[0])); // nested glyph parts repeat their icon
return { frame: { w: Math.round(frame.width), h: Math.round(frame.height) }, texts, boxes, icons: keep(icons) };
