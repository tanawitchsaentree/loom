// Runs inside use_figma (Kit file). Printed by cli.mjs stamp / audit; never edit the printed copy.
// stamp: writes sharedPluginData namespace 'loom' (gen, inputsHash, defsHash, at) on each target node.
// audit: reads the stamps and returns { v: 1, kind: 'audit', drift: [...] }:
//   missing     the node is not on its page
//   stale       never stamped, or its spec changed since the stamp (inputsHash differs)
//   hand-edit   the node changed in Figma since the stamp (defsHash differs)
//   code-mismatch  a variant option exists on one side only (side = the side that has it); only for
//               targets with code options from the manifest, every other target is listed in 'unchecked',
//               with the reason in 'uncheckedWhy' (from the manifest codeOptionsWhy). Each item also has
//               value (the bare option) and tag (code domain, 'N call sites', 'figma' or 'axis'): read
//               those, not the proposal sentence, which may change wording.
// defsHash: for a component (set), componentPropertyDefinitions + variant names; for a frame or
// section, the names, types and text of its first 400 descendants. Kept small to stay under the
// use_figma return cap.
const MODE = __MODE__;
const TARGETS = __TARGETS__;
const NS = 'loom';
const djb2 = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(16); };
function defs(node) {
  if (node.type === 'COMPONENT_SET' || node.type === 'COMPONENT') {
    const d = node.type === 'COMPONENT_SET' || !node.parent || node.parent.type !== 'COMPONENT_SET' ? node.componentPropertyDefinitions : {};
    const variants = node.type === 'COMPONENT_SET' ? node.children.map((c) => c.name).sort() : [node.name];
    return djb2(JSON.stringify({ d, variants }));
  }
  const parts = []; const walk = (n) => { if (parts.length > 400) return; parts.push(n.type + ':' + n.name + (n.type === 'TEXT' ? ':' + n.characters : '')); if ('children' in n) for (const c of n.children) walk(c); };
  walk(node); return djb2(parts.join('|'));
}
const pages = {};
const out = [];
const unchecked = [];
const uncheckedWhy = {};
const codeNotes = {};
const norm = (v) => v.toLowerCase().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
for (const t of TARGETS) {
  const page = pages[t.page] || (pages[t.page] = figma.root.children.find((p) => p.name === t.page));
  if (!page) { out.push({ name: t.name, page: t.page, kind: 'missing', proposal: 'page not found: run the generator for ' + t.name }); continue; }
  await page.loadAsync();
  const hit = (n) => n.name === t.name || n.name === t.alt || (t.prefix && (n.name.startsWith(t.name + ' ') || (t.alt && n.name.startsWith(t.alt + ' '))));
  const node = page.children.find(hit) || page.findOne((n) => (n.type === 'COMPONENT_SET' || n.type === 'COMPONENT' || n.type === 'SECTION' || n.type === 'FRAME') && hit(n));
  if (!node) { out.push({ name: t.name, page: t.page, kind: 'missing', proposal: 'run: ' + t.gen }); continue; }
  const now = defs(node);
  if (MODE === 'stamp') {
    node.setSharedPluginData(NS, 'gen', t.gen); node.setSharedPluginData(NS, 'inputsHash', t.inputsHash);
    node.setSharedPluginData(NS, 'defsHash', now); node.setSharedPluginData(NS, 'at', new Date().toISOString());
    out.push({ name: t.name, page: t.page, stamped: now }); continue;
  }
  if (!t.code) { unchecked.push(t.id); uncheckedWhy[t.id] = t.why || ''; }
  else {
    const def = node.type === 'COMPONENT_SET' ? node.componentPropertyDefinitions[t.code.axis] : null;
    if (!def) out.push({ name: t.name, page: t.page, kind: 'code-mismatch', side: 'code', value: t.code.axis, tag: 'axis', proposal: 'Figma has no ' + t.code.axis + ' variant axis; code reads it from ' + t.code.source });
    else {
      const skip = new Set(t.code.excluded.map(norm));
      const fig = def.variantOptions.filter((v) => !skip.has(norm(v)));
      const code = t.code.options.filter((o) => !skip.has(norm(o.label)));
      const flags = t.code.kind === 'flags';
      if (flags && t.code.unresolved) codeNotes[t.id] = `${t.code.unresolved} call sites build their data elsewhere or with a computed flag: not compared`;
      for (const o of code) if (!fig.some((v) => norm(v) === norm(o.label))) out.push({ name: t.name, page: t.page, kind: 'code-mismatch', side: 'code', value: o.label, tag: o.tag || '', proposal: flags
        ? `code opens it as ${o.label} (${o.from}) and no ${t.code.axis} matches: change those call sites to a ${t.code.axis}, or plan add-variant ${t.code.axis}=<name> and add it to the manifest map`
        : `code has ${o.label} (${o.from}), Figma does not: plan add-variant ${t.code.axis}=${o.label}` });
      for (const v of fig) if (!code.some((o) => norm(o.label) === norm(v))) out.push({ name: t.name, page: t.page, kind: 'code-mismatch', side: 'figma', value: v, tag: 'figma', proposal: flags
        ? `Figma has ${t.code.axis}=${v}, no call site in ${t.code.source} uses it: check whether screens that need it use another ${t.code.axis}, or remove the variant`
        : `Figma has ${t.code.axis}=${v}, code does not (${t.code.source}): a code step for the component, or remove the variant` });
    }
  }
  const stamped = node.getSharedPluginData(NS, 'defsHash'), inputs = node.getSharedPluginData(NS, 'inputsHash');
  if (!stamped) out.push({ name: t.name, page: t.page, kind: 'stale', proposal: 'never stamped: run the generator, then cli.mjs stamp ' + t.id });
  else if (stamped !== now) out.push({ name: t.name, page: t.page, kind: 'hand-edit', proposal: 'changed in Figma after ' + node.getSharedPluginData(NS, 'at') + ': review, then either move the change into its spec and regenerate, or regenerate to undo it' });
  else if (inputs !== t.inputsHash) out.push({ name: t.name, page: t.page, kind: 'stale', proposal: 'its spec changed since the last build: run ' + t.gen });
}
return MODE === 'stamp' ? { v: 1, kind: 'stamp', stamped: out } : { v: 1, kind: 'audit', checked: TARGETS.length, drift: out, unchecked, uncheckedWhy, codeNotes };
