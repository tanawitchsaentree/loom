// Runs inside use_figma (Kit file). Printed by: node scripts/figma-pipeline/cli.mjs master "<KIT/name>".
// Applies the edits[] of one specs.json docs[] entry to its master, idempotently: running it twice
// changes nothing the second time. Edits:
//   { op: 'add-variant', set: { Axis: 'Value' }, base: { Axis: 'Value' } | null, instance: { '<layer>': { Prop: 'Value' } }, text: '<label>' | { '<layer>': '<text>' } }
//     clones the base variant (default variant when base is null), names it from set, applies instance
//     props and text. If the variant exists, only instance props and text are re-applied.
//   { op: 'add-property', name: 'Action', type: 'BOOLEAN' | 'TEXT', default: false | '', bind: { layer: '<layer>', field: 'visible' | 'characters' } }
//     adds the component property once and binds the named layer in every variant.
const SPEC = __SPEC__;
const page = figma.root.children.find((p) => p.name === SPEC.page); await page.loadAsync();
const isSet = (n) => n.type === 'COMPONENT_SET' && n.name === SPEC.target;
const set = page.children.find(isSet) || page.findOne(isSet);
if (!set) throw new Error('master not found: ' + SPEC.target + ' on ' + SPEC.page);
const log = [];
const parse = (name) => Object.fromEntries(name.split(',').map((s) => s.trim().split('=')));
const nameOf = (o) => Object.entries(o).map(([k, v]) => k + '=' + v).join(', ');
// findOne does not reach text inside nested instances (an NDBX Badge holds 🧬 Badge holds Label), so walk.
const walk = (n, f) => { if (f(n)) return n; if ('children' in n) for (const c of n.children) { const r = walk(c, f); if (r) return r; } return null; };
const findLayer = (root, name) => walk(root, (n) => n.name === name);
async function setText(node, value) {
  for (const s of node.getStyledTextSegments(['fontName'])) await figma.loadFontAsync(s.fontName);
  node.characters = value;
}
for (const e of SPEC.edits || []) {
  if (e.op === 'add-variant') {
    const defs = set.componentPropertyDefinitions;
    const defaults = Object.fromEntries(Object.entries(defs).filter(([, d]) => d.type === 'VARIANT').map(([k, d]) => [k, d.defaultValue]));
    const want = { ...defaults, ...(e.base || {}), ...e.set };
    const base = set.children.find((c) => { const p = parse(c.name); return Object.entries({ ...defaults, ...(e.base || {}) }).every(([k, v]) => p[k] === v); });
    let v = set.children.find((c) => { const p = parse(c.name); return Object.entries(want).every(([k, val]) => p[k] === val); });
    if (!v) { if (!base) throw new Error('base variant not found for ' + JSON.stringify(e.base)); v = base.clone(); set.appendChild(v); v.name = nameOf(want); log.push('created ' + v.name); }
    else log.push('exists ' + v.name);
    for (const [layer, props] of Object.entries(e.instance || {})) { const n = findLayer(v, layer); if (n && n.type === 'INSTANCE') n.setProperties(props); else log.push('no instance ' + layer); }
    const texts = typeof e.text === 'string' ? [[null, e.text]] : Object.entries(e.text || {});
    for (const [layer, value] of texts) {
      const t = layer ? findLayer(v, layer) : walk(v, (n) => n.type === 'TEXT');
      if (!t || t.type !== 'TEXT') { log.push('no text ' + (layer || 'in ' + v.name)); continue; }
      if (t.characters !== value) await setText(t, value);
      if (t.characters !== value) log.push('text not applied on ' + v.name + ': run again');
    }
  } else if (e.op === 'add-property') {
    let key = Object.keys(set.componentPropertyDefinitions).find((k) => k.split('#')[0] === e.name);
    if (!key) { key = set.addComponentProperty(e.name, e.type, e.default); log.push('added property ' + key); } else log.push('property exists ' + key);
    if (e.bind) for (const v of set.children) { const n = findLayer(v, e.bind.layer); if (!n) { log.push('no layer ' + e.bind.layer + ' in ' + v.name); continue; } if ((n.componentPropertyReferences || {})[e.bind.field] !== key) n.componentPropertyReferences = { ...(n.componentPropertyReferences || {}), [e.bind.field]: key }; }
  } else log.push('unknown op ' + e.op);
}
return { target: SPEC.target, variants: set.children.length, log };
