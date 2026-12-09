// Recipe board generator (runs inside use_figma). One recipe = one Section on its chapter page,
// four rows that each answer one question (docs/cookbook/RECIPE_STRUCTURE.md):
//   1 Why       title, rule, user jobs, when / not
//   2 Shape     the example with tinted zones (A-D, dashed outline, letter badge) and, beside it,
//               each zone's rules: a rule lives under the part it is about
//   3 Behaviour storyboard of states, dashed arrows labelled with what the user does, the changed
//               part tinted in each state, the step's rules under it
//   4 Hand-off  wording | for developers | today, sources, change log, side by side
// Text comes from recipes.json via cli.mjs board <id>. Colours are NDBX paint styles only.
const R = __RECIPE__;
const CH = __CHAPTER__;
for (const s of ['Regular', 'Bold', 'SemiBold']) await figma.loadFontAsync({ family: 'Allianz Neo', style: s });
const docKit = figma.root.children.find((p) => p.name === '🛠 Doc kit'); await docKit.loadAsync();
const kitPart = (name) => docKit.findOne((n) => (n.type === 'COMPONENT' || n.type === 'COMPONENT_SET') && n.name === name);
const TAG = kitPart('Doc/Tag'), NOTE = kitPart('Doc/Note'), SECTION = kitPart('Doc/Section Label'), ROW = kitPart('Doc/Prop Row');
const KEYS = { white: '721338e17e2099ccc4bc543a63e0636368dd606f', g025: '29ec02d5ef8b480988098b226899390a6ec62507', g200: '8acaf42937cea1756062cae691cd58eb32cca67c', g350: '625784790a9a97a576c7dcd5fc2875e1f912ba1d', g500: '49b96d2f6324e1ab1d780715046fa847b32a61c4',
  critical050: '6f27faf7e2e1b46344360f9ef9dcc1bb459888d7', critical500: 'dd0c425d8e053c609403ddb71c747810ad5d513c', warning050: '67c807fbcdfd4890cfc44b543b075efe25f18a84', warning500: 'cd8fd6c30f8ad37edf1ff505725f58768b9caa12',
  success050: '9dff75d720afc0a1839882bdc132a3fb4ac0226e', success500: 'ebe271ea14842f0954fc38b96202e1a45d2a3dd4', info050: 'd923422217b1739afd6a0929285f4cc67184821d', info500: '533615124634a92ba1a42b95aa5b56239a981b40' };
const SC = {}; const st = async (k) => (SC[k] ||= await figma.importStyleByKeyAsync(KEYS[k])).id;
const TONES = ['critical', 'warning', 'success', 'info']; // A pink, B yellow, C green, D blue, every recipe
const TS = Object.fromEntries((await figma.getLocalTextStylesAsync()).map((s) => [s.name, s]));
const clean = (s) => String(s ?? '').replace(/👔/g, '(Expert)').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/—/g, ',').replace(/\s{2,}/g, ' ').trim();
async function T(chars, style, paint = 'g500', width) { const t = figma.createText(); t.textStyleId = TS[style].id; t.characters = clean(chars) || ' '; t.fillStyleId = await st(paint); if (width) { t.resize(width, t.height); t.textAutoResize = 'HEIGHT'; } return t; }
const box = (dir, p = {}) => { const f = figma.createAutoLayout(dir, p); f.fills = []; return f; };
const pkey = (node, short) => Object.keys(node.componentProperties).find((k) => k.split('#')[0] === short);
const setP = (inst, values) => inst.setProperties(Object.fromEntries(Object.entries(values).map(([k, v]) => [pkey(inst, k), v === '' ? ' ' : clean(v) || '-'])));
const tag = (tone, l) => { const t = TAG.children.find((v) => v.name === 'Tone=' + tone).createInstance(); setP(t, { Label: l }); return t; };
const label = (l) => { const s = SECTION.createInstance(); setP(s, { Label: l }); return s; };
const ruleByTitle = Object.fromEntries(R.rules.map((r) => [r.title, r]));
const board = async (name, w) => { const f = box('VERTICAL', { name, itemSpacing: 40, paddingLeft: 80, paddingRight: 80, paddingTop: 64, paddingBottom: 80 }); f.fillStyleId = await st('white'); f.cornerRadius = 8; if (w) { f.resize(w, 10); f.primaryAxisSizingMode = 'AUTO'; f.counterAxisSizingMode = 'FIXED'; } return f; };
const findFrame = async (name) => { for (const p of figma.root.children) { await p.loadAsync(); const n = p.findOne((x) => x.type === 'FRAME' && x.name === name && !(x.parent && ['Canvas', 'Step stage', 'Example', 'Stage'].includes(x.parent.name))); if (n) return n; } return null; };

// a frame copy on a canvas, with tinted zones over the named layers (union box when several names)
async function zoned(frameName, zones, scale) {
  const src = await findFrame(frameName); if (!src) return await T('Frame not built yet: ' + frameName, 'Doc/Body', 'g350');
  const canvas = figma.createFrame(); canvas.name = 'Canvas'; canvas.fills = []; canvas.clipsContent = false;
  const c = src.clone(); canvas.appendChild(c); c.x = 0; c.y = 0;
  const origin = c.absoluteBoundingBox;
  for (const z of zones) {
    const names = [].concat(z.target); const nodes = names.map((n) => c.findOne((x) => x.name === n)).filter(Boolean); if (!nodes.length) continue;
    const bb = nodes.map((n) => n.absoluteBoundingBox).reduce((a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), r: Math.max(a.r, b.x + b.width), b: Math.max(a.b, b.y + b.height) }), { x: Infinity, y: Infinity, r: -Infinity, b: -Infinity });
    const pad = 8, x = bb.x - origin.x - pad, y = bb.y - origin.y - pad, w = bb.r - bb.x + 2 * pad, h = bb.b - bb.y + 2 * pad;
    const r = figma.createRectangle(); canvas.appendChild(r); r.name = 'Zone ' + z.key; r.x = x; r.y = y; r.resize(w, h); r.cornerRadius = 6;
    r.fillStyleId = await st(z.tone + '050'); r.opacity = 1; r.blendMode = 'MULTIPLY';
    r.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }]; r.strokeStyleId = await st(z.tone + '500'); r.strokeWeight = 1.5; r.dashPattern = [6, 4];
    if (!z.key) continue;
    const badge = figma.createEllipse(); canvas.appendChild(badge); badge.name = 'Badge ' + z.key; badge.resize(28, 28); badge.x = x - 14; badge.y = y - 14; badge.fillStyleId = await st(z.tone + '500');
    const bt = await T(z.key, 'Doc/Label', 'white'); canvas.appendChild(bt); bt.textAlignHorizontal = 'CENTER'; bt.resize(28, bt.height); bt.x = x - 14; bt.y = y - 14 + (28 - bt.height) / 2;
  }
  canvas.resize(c.width, c.height);
  if (scale && scale !== 1) canvas.rescale(scale);
  return canvas;
}
const legendKey = async (z) => { const k = figma.createFrame(); k.name = 'Key ' + z.key; k.resize(28, 28); k.cornerRadius = 14; k.fillStyleId = await st(z.tone + '500'); const t = await T(z.key, 'Doc/Label', 'white'); k.appendChild(t); t.textAlignHorizontal = 'CENTER'; t.resize(28, t.height); t.y = (28 - t.height) / 2; return k; };
const ruleLine = async (title, width) => { const r = ruleByTitle[title]; if (!r) return await T('Missing rule: ' + title, 'Doc/Caption', 'critical500'); const f = box('VERTICAL', { name: 'Rule ' + title, itemSpacing: 4 }); f.appendChild(await T(r.title + (r.type === "Don't" ? " (Don't)" : r.type === 'Decision' ? ' (Decision)' : ''), 'Doc/Body strong', r.type === "Don't" ? 'critical500' : 'g500', width)); f.appendChild(await T(r.body, 'Doc/Body', 'g500', width)); return f; };

const page = figma.root.children.find((p) => p.name === __PAGE__) || figma.root.children.find((p) => p.name === CH.page); // its own page (cli.mjs pages makes it); the chapter page only before the move
await figma.setCurrentPageAsync(page);
const secName = `Recipe · ${R.id} ${R.title}`;
const old = page.children.find((n) => n.type === 'SECTION' && n.name.startsWith(`Recipe · ${R.id} `)); const oldPos = old ? { x: old.x, y: old.y } : null; if (old) old.remove();
const oldFrame = page.children.find((n) => n.type === 'FRAME' && n.name.startsWith(`Recipe / ${R.id} `)); if (oldFrame) oldFrame.remove(); // the long-column version
const sec = figma.createSection(); sec.name = secName; page.appendChild(sec);
const tone = (i) => TONES[i % TONES.length];
const zones = (R.zones || []).map((z, i) => ({ ...z, tone: tone(i) }));
const GAP = 120; let y = 120;

// 1 Why
const why = await board('1 · Why');
const head = box('VERTICAL', { name: 'Header', itemSpacing: 16 }); why.appendChild(head);
const tags = box('HORIZONTAL', { name: 'Tags', itemSpacing: 8 }); head.appendChild(tags);
tags.appendChild(tag('Accent', `${R.id} · ${CH.title}`)); tags.appendChild(tag({ Draft: 'Warning', Presented: 'Accent', Final: 'Success' }[R.status] || 'Neutral', R.status));
head.appendChild(await T(R.title, 'Doc/Title')); head.appendChild(await T(R.rule, 'Doc/Lead', 'g500', 1120));
head.appendChild(await T(`Owner ${R.owner} · updated ${R.updated} · affects ${(R.affects || []).join(', ')} · generated ${new Date().toISOString().slice(0, 10)} by scripts/cookbook/cli.mjs`, 'Doc/Caption', 'g350', 1120));
const whyRow = box('HORIZONTAL', { name: 'Jobs and when', itemSpacing: 64 }); why.appendChild(whyRow);
if (R.jobs && R.jobs.length) {
  const jobs = box('VERTICAL', { name: 'User jobs', itemSpacing: 16 }); whyRow.appendChild(jobs); jobs.appendChild(label("User jobs")); jobs.children[0].resize(1120, jobs.children[0].height);
  for (const j of R.jobs) { const r = box('HORIZONTAL', { name: 'Job', itemSpacing: 24 }); jobs.appendChild(r);
    r.appendChild(await T(j.job, 'Doc/Body strong', 'g500', 360)); r.appendChild(await T(j.often, 'Doc/Body', 'g500', 160)); r.appendChild(await T(j.list, 'Doc/Body', 'g500', 320)); r.appendChild(await T(j.where, 'Doc/Caption', 'g350', 232)); }
}
const when = box('VERTICAL', { name: 'When', itemSpacing: 16 }); whyRow.appendChild(when);
for (const [ty, ti, list] of [['Do', 'Use it when', R.when.use], ["Don't", 'Not for', R.when.not]]) { const n = NOTE.children.find((v) => v.name === 'Type=' + ty).createInstance(); setP(n, { Title: ti, Body: list.join(' ') }); when.appendChild(n); }
sec.appendChild(why); why.x = 120; why.y = y; y += why.height + GAP;

// 2 Shape
if (R.shape) {
  const shape = await board('2 · Shape'); const shapeRow = box('HORIZONTAL', { name: 'Shape', itemSpacing: 80 }); shape.appendChild(label('Shape: the parts and their rules')); shape.appendChild(shapeRow);
  const stage = box('VERTICAL', { name: 'Stage', paddingLeft: 48, paddingRight: 48, paddingTop: 48, paddingBottom: 48 }); stage.fillStyleId = await st('g025'); stage.cornerRadius = 8; shapeRow.appendChild(stage);
  stage.appendChild(await zoned(R.shape.frame, zones, 1));
  const legend = box('VERTICAL', { name: 'Parts', itemSpacing: 40 }); shapeRow.appendChild(legend);
  for (const z of zones) {
    const part = box('VERTICAL', { name: 'Part ' + z.key, itemSpacing: 12 }); legend.appendChild(part);
    const hr = box('HORIZONTAL', { name: 'Part head', itemSpacing: 12, counterAxisAlignItems: 'CENTER' }); part.appendChild(hr); hr.appendChild(await legendKey(z)); hr.appendChild(await T(z.name, 'Doc/Heading'));
    for (const t of z.rules) part.appendChild(await ruleLine(t, 640));
  }
  if (R.shape.caption) shape.appendChild(await T(R.shape.caption, 'Doc/Caption', 'g350', 1600));
  sec.appendChild(shape); shape.x = 120; shape.y = y; y += shape.height + GAP;
}

// 3 Behaviour
if (R.story && R.story.length) {
  const beh = await board('3 · Behaviour'); beh.appendChild(label('Behaviour: what happens when the user acts'));
  const row = box('HORIZONTAL', { name: 'Storyboard', itemSpacing: 0, counterAxisAlignItems: 'MIN' }); beh.appendChild(row);
  const SW = 520;
  for (let i = 0; i < R.story.length; i++) {
    const s = R.story[i];
    if (i > 0) {
      const arrow = box('VERTICAL', { name: 'Arrow', itemSpacing: 8, paddingTop: 120, counterAxisAlignItems: 'CENTER' }); arrow.resize(160, 10); arrow.primaryAxisSizingMode = 'AUTO'; arrow.counterAxisSizingMode = 'FIXED'; row.appendChild(arrow);
      const at = await T(s.action || '', 'Doc/Caption', 'g500', 140); at.textAlignHorizontal = 'CENTER'; arrow.appendChild(at);
      const line = figma.createVector(); line.name = 'Line'; line.vectorPaths = [{ windingRule: 'NONE', data: 'M 0 6 L 120 6 M 110 0 L 120 6 L 110 12' }]; line.strokes = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }]; line.strokeStyleId = await st('g350'); line.strokeWeight = 1.5; line.dashPattern = [5, 4]; arrow.appendChild(line);
    }
    const step = box('VERTICAL', { name: 'Step ' + (i + 1), itemSpacing: 16 }); step.resize(SW, 10); step.primaryAxisSizingMode = 'AUTO'; step.counterAxisSizingMode = 'FIXED'; row.appendChild(step);
    step.appendChild(await T(`${i + 1}  ${s.title}`, 'Doc/Heading', 'g500', SW));
    const st2 = box('VERTICAL', { name: 'Step stage', paddingLeft: 16, paddingRight: 16, paddingTop: 16, paddingBottom: 16 }); st2.fillStyleId = await st('g025'); st2.cornerRadius = 8; step.appendChild(st2);
    // a highlight with a key reuses that part's colour and letter; without a key (a dialog, a whole column) it is a plain blue dashed box
    const hz = (s.highlight || []).map((h) => ({ key: h.key || '', target: h.target, tone: h.key ? zones.find((z) => z.key === h.key).tone : 'info' }));
    const cv = await zoned(s.frame, hz, 1); st2.appendChild(cv); if (cv.width > SW - 32) cv.rescale((SW - 32) / cv.width);
    step.appendChild(await T(s.caption, 'Doc/Body', 'g500', SW));
    for (const t of s.rules || []) step.appendChild(await ruleLine(t, SW));
  }
  sec.appendChild(beh); beh.x = 120; beh.y = y; y += beh.height + GAP;
}

// 4 Hand-off: three columns
const hand = await board('4 · Hand-off'); hand.appendChild(label('Hand-off: words, build, today'));
const cols = box('HORIZONTAL', { name: 'Columns', itemSpacing: 80 }); hand.appendChild(cols);
const col = (n) => { const c = box('VERTICAL', { name: n, itemSpacing: 16 }); cols.appendChild(c); return c; };
const CW = 560;
const cw = col('Wording'); cw.appendChild(await T('Wording', 'Doc/Heading', 'g500', CW));
for (const c of R.copy || []) { const r = box('VERTICAL', { name: 'Line', itemSpacing: 2 }); cw.appendChild(r); r.appendChild(await T(c.situation + ' · ' + c.title, 'Doc/Caption', 'g350', CW)); r.appendChild(await T(c.message, 'Doc/Body strong', 'g500', CW)); if (c.buttons) r.appendChild(await T(c.buttons, 'Doc/Caption', 'g350', CW)); }
const cd = col('For developers'); cd.appendChild(await T('For developers', 'Doc/Heading', 'g500', CW));
for (const l of R.dev || []) cd.appendChild(await T(l, 'Doc/Body', 'g500', CW));
const ct = col('Today and sources'); ct.appendChild(await T('Today in the app', 'Doc/Heading', 'g500', CW));
for (const m of R.meter || []) { const r = box('VERTICAL', { name: 'Meter', itemSpacing: 2 }); ct.appendChild(r); r.appendChild(await T(m.measure, 'Doc/Body strong', 'g500', CW)); r.appendChild(await T(`Real app: ${m.real} · Prototype: ${m.proto} · Target: ${m.target}`, 'Doc/Body', 'g500', CW)); }
ct.appendChild(await T('Sources', 'Doc/Heading', 'g500', CW));
for (const s of R.sources || []) ct.appendChild(await T(`${s.source} (${s.relation}): ${s.says}. ${s.why}.`, 'Doc/Body', 'g500', CW));
ct.appendChild(await T('Change log', 'Doc/Heading', 'g500', CW));
for (const l of R.log || []) ct.appendChild(await T(`${l.date} · ${l.by} · ${l.change}`, 'Doc/Caption', 'g350', CW));
sec.appendChild(hand); hand.x = 120; hand.y = y; y += hand.height + GAP;

const W = Math.max(...sec.children.map((n) => n.x + n.width)) + 120;
sec.resizeWithoutConstraints(W, y);
if (oldPos) { sec.x = oldPos.x; sec.y = oldPos.y; } else { const others = page.children.filter((n) => n.id !== sec.id && n.name !== 'Page header'); sec.x = 0; sec.y = others.length ? Math.max(...others.map((n) => n.y + n.height)) + 400 : 640; }
return { id: R.id, section: sec.id, w: Math.round(sec.width), h: Math.round(sec.height), boards: sec.children.map((b) => [b.name, Math.round(b.width), Math.round(b.height)]) };
