#!/usr/bin/env node
// Prints the use_figma script that repairs a page captured with generate_figma_design.
//
// WHY THIS EXISTS (the first capture of a prototype screen): the capture copies what the
// browser computed, not what Figma can render. Two things always break:
//   1. Font style names. Browser says weight 600 -> capture writes "Semi Bold"; Figma's
//      Allianz Neo calls it "SemiBold". Weight 500 -> "Medium", but Allianz Neo has no Medium
//      (the brand-kit ships 300/400/600/700, the browser falls back to Regular).
//      Result: 59 of 153 text nodes were missing fonts.
//   2. Icons. NDBX icons are glyphs of the icon font "Allianz-Icons" drawn through CSS :before.
//      Capture stores them as one-letter text nodes in a font Figma does not have.
//      Result: 40 blank icons.
// Run this after EVERY capture. Never hand-fix a captured page.
//
// Usage:
//   node scripts/figma-normalize.mjs <frameNodeId> [codepointHex ...]  > normalize.js
//   1. No codepoints: prints a read-only script that returns the icon codepoints in the frame.
//   2. With codepoints (e.g. e900 e91c): prints the repair script with only those glyphs inside.
// Paste the output into use_figma (fileKey of the capture file).
import { readFileSync } from 'node:fs';

const [, , frameId, ...codepoints] = process.argv;
if (!frameId) {
  console.error('usage: figma-normalize.mjs <frameNodeId> [codepointHex ...]');
  process.exit(1);
}

if (codepoints.length === 0) {
  console.log(`const root = await figma.getNodeByIdAsync(${JSON.stringify(frameId)});
const cps = new Set();
for (const t of root.findAllWithCriteria({ types: ['TEXT'] })) {
  if (t.fontName !== figma.mixed && t.fontName.family === 'Allianz-Icons') {
    for (const ch of t.characters) cps.add(ch.codePointAt(0).toString(16));
  }
}
return { codepoints: [...cps] };`);
  process.exit(0);
}

const svgFont = readFileSync(
  new URL(
    '../node_modules/@allianz/ngx-brand-kit/css/fonts/allianz-icons/Allianz-Icons.svg',
    import.meta.url,
  ),
  'utf8',
);
const glyphs = {};
for (const m of svgFont.matchAll(/<glyph\s+glyph-name="([^"]*)"\s+unicode="&#x([0-9A-Fa-f]+);"[^>]*?\sd="([^"]*)"/g)) {
  // 1 decimal is invisible at icon size (1000 units per em) and keeps the pasted script small
  glyphs[m[2].toLowerCase()] = { name: m[1], d: m[3].replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n) * 10) / 10)) };
}
const wanted = {};
for (const cp of codepoints.map((c) => c.toLowerCase())) {
  if (!glyphs[cp]) {
    console.error(`no glyph U+${cp} in Allianz-Icons.svg`);
    process.exit(1);
  }
  wanted[cp] = glyphs[cp];
}

console.log(`const GLYPHS = ${JSON.stringify(wanted)};
const root = await figma.getNodeByIdAsync(${JSON.stringify(frameId)});
const avail = await figma.listAvailableFontsAsync();
const styles = (fam) => avail.filter((f) => f.fontName.family === fam).map((f) => f.fontName.style);
const squash = (s) => s.replace(/\\s+/g, '').toLowerCase();
// Browser weight names the capture wrote -> what the brand-kit really ships.
const FALLBACK = { medium: 'regular', extralight: 'light', semibold: 'semibold', extrabold: 'bold', black: 'bold' };
const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');

const fixed = { fonts: 0, icons: 0 }, unresolved = [], iconIds = [];
for (const t of root.findAllWithCriteria({ types: ['TEXT'] })) {
  const f = t.fontName;
  if (f === figma.mixed) continue;
  if (f.family === 'Allianz-Icons') {
    const cp = t.characters.codePointAt(0).toString(16);
    const g = GLYPHS[cp];
    if (!g) { unresolved.push({ id: t.id, why: 'glyph ' + cp }); continue; }
    const size = t.fontSize, fill = t.fills[0];
    const color = fill && fill.type === 'SOLID' ? hex(fill.color) : '#000000';
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 -1000 1000 1000">' +
      '<path transform="scale(1,-1)" fill="' + color + '" d="' + g.d + '"/></svg>';
    const icon = figma.createNodeFromSvg(svg);
    icon.name = 'icon/' + g.name.replace(/^c-icon--/, '');
    icon.resize(size, size);
    if (fill && fill.opacity !== undefined) icon.opacity = fill.opacity * t.opacity;
    const parent = t.parent, index = parent.children.indexOf(t);
    parent.insertChild(index, icon);
    if (t.layoutPositioning === 'ABSOLUTE' || parent.layoutMode === 'NONE' || !('layoutMode' in parent)) {
      icon.x = t.x + (t.width - size) / 2;
      icon.y = t.y + (t.height - size) / 2;
    }
    t.remove();
    fixed.icons++; iconIds.push(icon.id);
    continue;
  }
  if (!t.hasMissingFont) continue;
  const have = styles(f.family);
  const want = squash(f.style);
  const target = have.find((s) => squash(s) === want) || have.find((s) => squash(s) === FALLBACK[want]);
  if (!target) { unresolved.push({ id: t.id, why: f.family + ' / ' + f.style }); continue; }
  await figma.loadFontAsync({ family: f.family, style: target });
  t.fontName = { family: f.family, style: target };
  fixed.fonts++;
}
const stillMissing = root.findAllWithCriteria({ types: ['TEXT'] }).filter((t) => t.hasMissingFont).length;
return { fixed, stillMissing, unresolved, iconIds };`);
