// Recipe page generator for the Commercial Claims cookbook (runs inside use_figma).
// scripts/cookbook/cli.mjs fills in the RECIPES line and prints the script. Text comes from
// scripts/cookbook/recipes.json (reviewed); look comes from the Kit's own Doc kit parts, so a
// recipe page reads like the component doc pages next to it. Frame 1440, 80 margin, 1280 content.
const RECIPES = __RECIPES__;
const CHAPTERS = __CHAPTERS__;
for (const s of ['Regular', 'Bold', 'SemiBold']) await figma.loadFontAsync({ family: 'Allianz Neo', style: s });
const docKit = figma.root.children.find((p) => p.name === '🛠 Doc kit'); await docKit.loadAsync();
const kitPart = (name) => docKit.findOne((n) => (n.type === 'COMPONENT' || n.type === 'COMPONENT_SET') && n.name === name);
const TAG = kitPart('Doc/Tag'), NOTE = kitPart('Doc/Note'), SECTION = kitPart('Doc/Section Label'), ROW = kitPart('Doc/Prop Row');
const SK = { white: '721338e17e2099ccc4bc543a63e0636368dd606f', g025: '29ec02d5ef8b480988098b226899390a6ec62507', g350: '625784790a9a97a576c7dcd5fc2875e1f912ba1d', g500: '49b96d2f6324e1ab1d780715046fa847b32a61c4' };
const SC = {}; const st = async (k) => (SC[k] ||= await figma.importStyleByKeyAsync(SK[k])).id;
const TS = Object.fromEntries((await figma.getLocalTextStylesAsync()).map((s) => [s.name, s]));
const clean = (s) => String(s ?? '').replace(/👔/g, '(Expert)').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/—/g, ',').replace(/\s{2,}/g, ' ').trim();
async function T(chars, style, paint = 'g500', width) { const t = figma.createText(); t.textStyleId = TS[style].id; t.characters = clean(chars) || ' '; t.fillStyleId = await st(paint); if (width) { t.resize(width, t.height); t.textAutoResize = 'HEIGHT'; } return t; }
const box = (dir, p = {}) => { const f = figma.createAutoLayout(dir, p); f.fills = []; return f; };
const pkey = (node, short) => Object.keys(node.componentProperties).find((k) => k.split('#')[0] === short);
const setP = (inst, values) => inst.setProperties(Object.fromEntries(Object.entries(values).map(([k, v]) => [pkey(inst, k), v === '' ? ' ' : clean(v) || '-'])));
const STATUS_TONE = { Draft: 'Warning', Presented: 'Accent', Final: 'Success', Superseded: 'Neutral' };
const W = 1280;

async function renderRecipe(R) {
  const chapter = CHAPTERS.find((c) => c.id === R.chapter);
  const page = figma.root.children.find((p) => p.name === R.page) || figma.root.children.find((p) => p.name === chapter.page);
  if (!page) throw new Error('missing page ' + chapter.page + ' (run cli.mjs pages first)');
  await figma.setCurrentPageAsync(page);
  const name = `Recipe / ${R.id} ${R.title}`;
  const old = page.children.find((n) => n.name.startsWith(`Recipe / ${R.id} `)); const oldX = old ? old.x : undefined; if (old) old.remove();
  const doc = box('VERTICAL', { name, itemSpacing: 56 });
  doc.fillStyleId = await st('white'); doc.paddingLeft = doc.paddingRight = doc.paddingTop = doc.paddingBottom = 80;
  doc.resize(1440, 10); doc.primaryAxisSizingMode = 'AUTO'; doc.counterAxisSizingMode = 'FIXED'; doc.cornerRadius = 8;
  const order = chapter.recipes.indexOf(R.id);
  doc.x = oldX !== undefined ? oldX : 1600 * Math.max(order, 0); doc.y = 640;
  const add = (n, fill = true) => { doc.appendChild(n); if (fill && 'layoutSizingHorizontal' in n) n.layoutSizingHorizontal = 'FILL'; return n; };
  const label = (l) => { const s = SECTION.createInstance(); setP(s, { Label: l }); return add(s); };
  const tag = (tone, l) => { const t = TAG.children.find((v) => v.name === 'Tone=' + tone).createInstance(); setP(t, { Label: l }); return t; };
  const notes = (list, nm) => { const row = box('HORIZONTAL', { name: nm, itemSpacing: 24, layoutWrap: 'WRAP', counterAxisSpacing: 24 }); add(row);
    for (const u of list) { const n = NOTE.children.find((v) => v.name === 'Type=' + u.type).createInstance(); setP(n, { Title: u.title, Body: u.body }); row.appendChild(n); } };
  const table = (head, rows, nm) => { const t = box('VERTICAL', { name: nm, itemSpacing: 0 }); add(t);
    const mk = (h, vals) => { const r = ROW.children.find((v) => v.name === 'Header=' + (h ? 'True' : 'False')).createInstance(); t.appendChild(r); r.layoutSizingHorizontal = 'FILL';
      setP(r, { Name: vals[0], Type: vals[1], Values: vals[2], Default: vals[3] }); };
    mk(true, head); for (const r of rows) mk(false, r); };

  // 1. Header: chapter, status, reach; title; the rule in one sentence; who and when
  const head = box('VERTICAL', { name: 'Header', itemSpacing: 16 }); add(head);
  const tags = box('HORIZONTAL', { name: 'Tags', itemSpacing: 8 }); head.appendChild(tags);
  tags.appendChild(tag('Accent', `${R.id} · ${chapter.title}`));
  tags.appendChild(tag(STATUS_TONE[R.status] || 'Warning', R.status));
  if (R.affects && R.affects.length) tags.appendChild(tag('Neutral', 'Affects ' + R.affects.join(', ')));
  head.appendChild(await T(R.title, 'Doc/Title'));
  head.appendChild(await T(R.rule, 'Doc/Lead', 'g500', 880));
  head.appendChild(await T(`Owner ${R.owner} · updated ${R.updated} · generated ${new Date().toISOString().slice(0, 10)} by scripts/cookbook/cli.mjs`, 'Doc/Caption', 'g350'));

  // 2. When to use
  label('When');
  notes([{ type: 'Do', title: 'Use it when', body: R.when.use.join(' ') }, { type: "Don't", title: 'Not for', body: R.when.not.join(' ') }], 'When');

  // 2b. Jobs: what the user is trying to get done wherever the recipe applies (optional)
  if (R.jobs && R.jobs.length) { label('User jobs'); table(['Job', 'How often', 'The list holds', 'Where today'], R.jobs.map((j) => [j.job, j.often, j.list, j.where]), 'Jobs'); }

  // 3. Examples: frames built on Kit pages, copied here on a grey stage (never redrawn by hand).
  // R.example = one frame; R.examples = [{ frame, kind: 'Do' | "Don't" | 'Note', caption }], one stage each.
  const exList = R.examples || (R.example ? [R.example] : []);
  if (exList.length) label(exList.length > 1 ? 'Examples' : 'Example');
  for (const EX of exList) {
    const stage = box('VERTICAL', { name: 'Example', itemSpacing: 16, paddingLeft: 40, paddingRight: 40, paddingTop: 40, paddingBottom: 40, counterAxisAlignItems: 'CENTER' });
    stage.fillStyleId = await st('g025'); stage.cornerRadius = 8; add(stage);
    if (EX.kind) { const bar = box('HORIZONTAL', { name: 'Kind' }); stage.appendChild(bar); bar.layoutSizingHorizontal = 'FILL'; bar.appendChild(tag(EX.kind === 'Do' ? 'Success' : EX.kind === "Don't" ? 'Critical' : 'Neutral', EX.kind)); }
    let src = null;
    for (const p of figma.root.children) { await p.loadAsync(); src = p.findOne((n) => ['FRAME', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE'].includes(n.type) && n.name === EX.frame && !(n.type === 'COMPONENT' && n.parent.type === 'COMPONENT_SET') && !n.name.startsWith('Recipe /') && !(n.parent && n.parent.name === 'Example')); if (src) break; }
    if (src && src.type === 'COMPONENT_SET') {
      // every variant side by side, each with its variant name under it
      // one row, scaled down together if the variants are wider than the stage
      const GAP = 32, inner = W - 80, insts = src.children.map((v) => v.createInstance());
      const sum = insts.reduce((a, i) => a + i.width, 0) + GAP * (insts.length - 1);
      const k = sum > inner ? inner / sum : 1;
      const row = box('HORIZONTAL', { name: 'Variants', itemSpacing: Math.floor(GAP * k) }); stage.appendChild(row);
      for (let i = 0; i < insts.length; i++) { const cell = box('VERTICAL', { name: src.children[i].name, itemSpacing: 12 }); row.appendChild(cell); cell.appendChild(insts[i]); if (k < 1) insts[i].rescale(k); cell.appendChild(await T(src.children[i].name.replace(/, /g, ' · '), 'Doc/Caption', 'g350')); }
    } else if (src) { const c = src.type === 'COMPONENT' ? src.createInstance() : src.clone(); stage.appendChild(c); if (c.width > W - 80) c.rescale((W - 80) / c.width); }
    else stage.appendChild(await T('Example frame not built yet: ' + EX.frame, 'Doc/Body', 'g350'));
    if (EX.caption) stage.appendChild(await T(EX.caption, 'Doc/Caption', 'g350', W - 80));
  }

  // 4. Rules, 5. Wording, 6. For developers
  // rules read as a list, one line each (cards in a grid flooded the page)
  label('Rules'); table(['Rule', 'Kind', 'What it says', ''], R.rules.map((u) => [u.title, u.type, u.body, '']), 'Rules');
  if (R.copy && R.copy.length) { label('Wording'); table(R.copyHead || ['Situation', 'Title', 'Message', 'Buttons'], R.copy.map((c) => [c.situation, c.title, c.message, c.buttons]), 'Wording'); }
  if (R.dev && R.dev.length) {
    label('For developers');
    const dv = box('VERTICAL', { name: 'For developers', itemSpacing: 8, paddingLeft: 24, paddingRight: 24, paddingTop: 24, paddingBottom: 24 }); dv.fillStyleId = await st('g025'); dv.cornerRadius = 8; add(dv);
    for (const line of R.dev) dv.appendChild(await T(line, 'Doc/Body', 'g500', W - 48));
  }

  // 7. Today: the meter, 8. Sources, 9. Change log
  if (R.meter && R.meter.length) { label('Today in the app'); table(['Measure', 'Real app', 'Prototype', 'Target'], R.meter.map((m) => [m.measure, m.real, m.proto, m.target]), 'Meter'); }
  if (R.sources && R.sources.length) { label('Sources'); table(['Source', 'Same or different', 'Says', 'Why'], R.sources.map((s) => [s.source, s.relation, s.says, s.why]), 'Sources'); }
  label('Change log'); table(['Date', 'By', 'Change', ''], R.log.map((l) => [l.date, l.by, l.change, '']), 'Change log');
  return { id: R.id, frame: doc.id, page: page.name, h: Math.round(doc.height) };
}
const out = [];
for (const R of RECIPES) out.push(await renderRecipe(R));
return out;
