#!/usr/bin/env node
// Measure first, verify after. A Figma screen is drawn from what the running prototype really is
// (boxes, text, fonts, colours, icons), and checked against it afterwards, number by number.
//
//   node scripts/figma-verify.mjs measure <screen> [--base URL]
//       Opens the screen's route (specs.json screens[].route) in the prototype at 1440 wide, with the
//       DEV banner and the working-copy stamp hidden and the window as tall as the page, and writes
//       docs/ux/measure/<slug>.json: frame size, every text (content, box, font size, weight, colour,
//       lines), every box with a fill or border, every icon. Facts only, nothing inferred.
//   node scripts/figma-verify.mjs figma-body <screen>
//       Prints the use_figma body that reads the same facts from the Figma frame. Paste it into one
//       use_figma call and save the returned JSON to docs/ux/measure/<slug>.figma.json.
//   node scripts/figma-verify.mjs diff <screen>
//       Compares the two files. Prints every mismatch with both numbers and a count by kind.
//       Exit 1 when there is any. Run it after every draw; "done" means exit 0 or a listed reason.
//   node scripts/figma-verify.mjs check
//       The ratchet in pre-commit: every measured screen must stay within the mismatch count in
//       scripts/figma-doc/verify-baseline.json (it may only go down). Reads the saved files, no browser.
//
// Tolerances (ASSUMPTION FV-1): position and size 4 px, font size 0.5 px, colour 14 per channel.
// Text is matched by its words, not by layer name, so a wrong label or a missing line is found.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIR = path.join(ROOT, 'docs', 'ux', 'measure');
const args = process.argv.slice(2);
const cmd = args[0];
const screenName = args.slice(1).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--base' && all[i - 1] !== '--figma').join(' ');
const flag = (n) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : null; };
const readJson = (p, fb) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return fb; } };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const specs = readJson(path.join(ROOT, 'scripts', 'figma-doc', 'specs.json'), { screens: [] });
const screen = (specs.screens ?? []).find((s) => s.name.toLowerCase() === screenName.toLowerCase());
if (!screen && cmd !== 'check') { console.error(`no screen "${screenName}" in scripts/figma-doc/specs.json (screens: ${(specs.screens ?? []).map((s) => s.name).join(', ')})`); process.exit(2); }
const filesFor = (sc, figmaOverride) => ({ proto: path.join(DIR, `${slug(sc.name)}.json`), figma: figmaOverride ? path.resolve(figmaOverride) : path.join(DIR, `${slug(sc.name)}.figma.json`) });
const files = screen ? filesFor(screen, flag('figma')) : null;

const up = (url) => new Promise((resolve) => { const r = http.get(url, (res) => { res.resume(); resolve(true); }); r.on('error', () => resolve(false)); r.setTimeout(1500, () => { r.destroy(); resolve(false); }); });

/** Runs in the page. Everything is relative to the page's top left (the DEV banner is hidden). */
const READ_PAGE = () => {
  const hex = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return null; const [r, g, b, a = 1] = m[1].split(',').map((v) => parseFloat(v)); return a < 0.05 ? null : '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''); };
  const shown = (el) => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05 || e.classList.contains('cdk-visually-hidden')) return false; } return true; };
  // Collapsed cards keep their body in the DOM, clipped to nothing: that is not on screen, so it is not a fact.
  const clipped = (el, r) => {
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.overflow === 'visible' && cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const c = e.getBoundingClientRect();
      if (r.right <= c.left + 1 || r.left >= c.right - 1 || r.bottom <= c.top + 1 || r.top >= c.bottom - 1) return true;
    }
    return false;
  };
  const rect = (r) => ({ x: +r.left.toFixed(1), y: +(r.top + scrollY).toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) });
  const texts = [], boxes = [], icons = [], groups = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.textContent.replace(/\s+/g, ' ').trim();
    const el = n.parentElement;
    if (!t || !el || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName) || !shown(el)) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    const rs = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    if (!rs.length || clipped(el, rs[0])) continue;
    const top = Math.min(...rs.map((r) => r.top)), left = Math.min(...rs.map((r) => r.left));
    const right = Math.max(...rs.map((r) => r.right)), bottom = Math.max(...rs.map((r) => r.bottom));
    const cs = getComputedStyle(el);
    // Words of one sentence that sit in different inline tags (<strong>, <a>) are one Figma text: group by the nearest block.
    let blk = el; while (blk.parentElement && getComputedStyle(blk).display === 'inline') blk = blk.parentElement;
    const piece = { t, left, top, right, bottom, rs, fs: parseFloat(cs.fontSize), fw: parseInt(cs.fontWeight, 10), color: hex(cs.color), al: cs.textAlign === 'center' ? 'C' : cs.textAlign === 'right' || cs.textAlign === 'end' ? 'R' : 'L' };
    (groups.get(blk) ?? groups.set(blk, []).get(blk)).push(piece);
  }
  for (const ps of groups.values()) {
    const first = ps[0];
    const left = Math.min(...ps.map((x) => x.left)), top = Math.min(...ps.map((x) => x.top)), right = Math.max(...ps.map((x) => x.right)), bottom = Math.max(...ps.map((x) => x.bottom));
    const lines = new Set(ps.flatMap((x) => x.rs.map((r) => Math.round(r.top / 4)))).size;
    texts.push({ t: ps.map((x) => x.t).join(' ').replace(/\s+([.,:;])/g, '$1'), ...rect({ left, top, width: right - left, height: bottom - top }), fs: first.fs, fw: first.fw, color: first.color, lines, al: first.al });
  }
  for (const el of document.querySelectorAll('input[placeholder]')) {
    const b = el.getBoundingClientRect();
    if (!shown(el) || el.value || clipped(el, b)) continue;
    const ics = getComputedStyle(el), pcs = getComputedStyle(el, '::placeholder'), fs = parseFloat(ics.fontSize), lh = Math.round(fs * 1.2);
    const x = b.left + parseFloat(ics.paddingLeft) + parseFloat(ics.borderLeftWidth), y = b.top + (b.height - lh) / 2;
    texts.push({ t: el.placeholder, ...rect({ left: x, top: y, width: b.width, height: lh }), fs, fw: parseInt(ics.fontWeight, 10), color: hex(pcs.color), lines: 1, placeholder: true, al: 'L' });
  }
  for (const el of document.querySelectorAll('body *')) {
    if (!shown(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || clipped(el, r)) continue;
    const cs = getComputedStyle(el);
    if (el.matches('nx-icon, svg') && !el.closest('svg:not(:scope)')) { if (r.width <= 48 && r.height <= 48) icons.push({ name: el.getAttribute('name') ?? el.closest('[aria-label]')?.getAttribute('aria-label') ?? 'svg', ...rect(r) }); continue; }
    if (el.closest('nx-icon, svg')) continue;
    const bg = hex(cs.backgroundColor);
    const bw = ['Top', 'Right', 'Bottom', 'Left'].map((s) => parseFloat(cs[`border${s}Width`]) * (cs[`border${s}Style`] === 'none' ? 0 : 1));
    const bd = bw.some((w) => w > 0) ? hex(cs.borderTopColor) ?? hex(cs.borderBottomColor) ?? hex(cs.borderLeftColor) : null;
    const sides = bw.filter((w) => w > 0).length;
    if (!bg && !bd) continue;
    if (el.matches('input, textarea, select')) continue; // the wrapper carries the border
    if (!bg && sides === 1) continue; // a rule (table row line, divider), not a box
    const host = (el.closest('[class*="app-"], [class*="nx-"]') ?? el).tagName.toLowerCase();
    boxes.push({ name: (el.tagName.toLowerCase() + '.' + [...el.classList].slice(0, 2).join('.')).slice(0, 60), ...rect(r), bg, bd, r: parseFloat(cs.borderTopLeftRadius) || 0, host });
  }
  return { texts, boxes, icons };
};

async function measure() {
  if (!screen.route) { console.error(`screen "${screen.name}" has no "route" in specs.json: name the prototype page it draws first`); process.exit(2); }
  let base = flag('base'), server = null;
  if (!base) {
    base = 'http://127.0.0.1:4321';
    if (!(await up(base))) {
      console.log('starting the prototype on port 4321');
      server = spawn(path.join(ROOT, 'node_modules', '.bin', 'ng'), ['serve', '--port', '4321', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, NG_CLI_ANALYTICS: 'false' } });
      for (let i = 0; i < 240 && !(await up(base)); i++) await new Promise((r) => setTimeout(r, 1000));
    }
  }
  const { chromium } = createRequire(path.join(ROOT, 'package.json'))('playwright');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('app:access-granted', '1'));
  const page = await ctx.newPage();
  await page.addStyleTag({ content: '' }).catch(() => {});
  await page.goto(base + screen.route, { waitUntil: 'networkidle', timeout: 60000 });
  await page.addStyleTag({ content: 'app-dev-banner { display: none !important; }' });
  await page.waitForTimeout(800);
  // Make the window as tall as the page so the content area does not scroll inside itself.
  for (let i = 0; i < 3; i++) {
    const need = await page.evaluate(() => { const m = document.querySelector('main.main-content') ?? document.querySelector('main'); const top = m ? m.getBoundingClientRect().top : 0; return Math.ceil(top + (m ? m.scrollHeight : document.documentElement.scrollHeight)); });
    await page.setViewportSize({ width: 1440, height: Math.max(need, 600) });
    await page.waitForTimeout(500);
  }
  const facts = await page.evaluate(READ_PAGE);
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.screenshot({ path: path.join(DIR, `${slug(screen.name)}.png`), fullPage: true });
  await browser.close(); server?.kill();
  mkdirSync(DIR, { recursive: true });
  const out = { _note: 'Made by scripts/figma-verify.mjs measure from the running prototype. Facts only. Run it again, do not edit.', screen: screen.name, route: screen.route, made: new Date().toISOString(), frame: { w: 1440, h }, ...facts };
  writeFileSync(files.proto, JSON.stringify(out, null, 1) + '\n');
  console.log(`OK ${files.proto.replace(ROOT + '/', '')}: frame 1440 x ${h}, ${facts.texts.length} texts, ${facts.boxes.length} boxes, ${facts.icons.length} icons`);
}

function figmaBody() {
  const js = readFileSync(path.join(ROOT, 'scripts', 'figma-doc', 'measure-frame.js'), 'utf8');
  const frameName = typeof screen.frame === 'string' ? screen.frame : screen.frameName;
  if (!frameName) { console.error(`screen "${screen.name}": specs.json needs "frameName" (the layer name of the screen frame in Figma)`); process.exit(2); }
  console.log(js.replace('__PAGE__', JSON.stringify(screen.page)).replace('__FRAME__', JSON.stringify(frameName)));
}

// ---- diff

const norm = (s) => s.replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/…|\.\.\.$/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const rgb = (h) => (h ? [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) : null);
const colorOff = (a, b) => { const x = rgb(a), y = rgb(b); return x && y ? Math.max(...x.map((v, i) => Math.abs(v - y[i]))) : 0; };
const TOL = { pos: 4, fs: 0.5, color: 14 };
const boldOf = (fw) => (typeof fw === 'number' ? fw >= 600 : /bold|semi|heavy|black/i.test(fw ?? ''));

/** Rows from use_figma come back as arrays to keep the answer small. */
function unpack(F) {
  F.texts = F.texts.map((r) => (Array.isArray(r) ? { t: r[0], x: r[1], y: r[2], w: r[3], h: r[4], fs: r[5], fw: r[6], color: r[7], lines: r[8], al: r[9] ?? 'L' } : r));
  F.boxes = F.boxes.map((r) => (Array.isArray(r) ? { name: r[0], x: r[1], y: r[2], w: r[3], h: r[4], bg: r[5], bd: r[6] } : r));
  F.icons = F.icons.map((r) => (Array.isArray(r) ? { name: r[0], x: r[1], y: r[2], w: r[3], h: r[4] } : r));
  return F;
}

function compare(P, F) {
  const bad = [];
  const add = (kind, what, detail) => bad.push({ kind, what, detail });
  if (Math.abs(P.frame.h - F.frame.h) > TOL.pos) add('frame', 'height', `prototype ${P.frame.h}, Figma ${F.frame.h}`);
  if (Math.abs(P.frame.w - F.frame.w) > TOL.pos) add('frame', 'width', `prototype ${P.frame.w}, Figma ${F.frame.w}`);

  // texts: match by words, nearest first; a DOM text is used once
  const free = F.texts.map((t, i) => ({ ...t, i, n: norm(t.t), used: false }));
  for (const p of P.texts) {
    const pn = norm(p.t);
    const cands = free.filter((f) => !f.used && f.n && (f.n === pn || (f.n.length >= 6 && pn.startsWith(f.n))));
    cands.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    const f = cands[0];
    if (!f) { add('text missing', `"${p.t.slice(0, 50)}"`, `at ${Math.round(p.x)},${Math.round(p.y)} (${p.fs}px)`); continue; }
    f.used = true;
    const where = `"${p.t.slice(0, 40)}"`;
    // a Figma text box is often wider than its words (centred or right aligned): compare the edge it is aligned to
    const edge = (t, al) => (al === 'C' ? t.x + t.w / 2 : al === 'R' ? t.x + t.w : t.x);
    const al = f.al && f.al !== 'L' ? f.al : (p.al ?? 'L');
    if (Math.abs(edge(p, al) - edge(f, al)) > TOL.pos || Math.abs(p.y - f.y) > TOL.pos) add('text position', where, `prototype ${Math.round(edge(p, al))},${Math.round(p.y)}, Figma ${Math.round(edge(f, al))},${Math.round(f.y)} (${al === 'C' ? 'centre' : al === 'R' ? 'right edge' : 'left edge'})`);
    if (f.fs != null && Math.abs(p.fs - f.fs) > TOL.fs) add('text size', where, `prototype ${p.fs}px, Figma ${f.fs}px`);
    if (f.fw != null && boldOf(p.fw) !== boldOf(f.fw)) add('text weight', where, `prototype ${p.fw}, Figma ${f.fw}`);
    if (p.color && f.color && colorOff(p.color, f.color) > TOL.color) add('text colour', where, `prototype ${p.color}, Figma ${f.color}`);
    if (f.lines != null && p.lines !== f.lines && !p.placeholder) add('text wraps', where, `prototype ${p.lines} line(s), Figma ${f.lines}`);
  }
  for (const f of free) if (!f.used && f.n) add('text extra', `"${f.t.slice(0, 50)}"`, `in Figma at ${Math.round(f.x)},${Math.round(f.y)}, not on the page`);

  // boxes with a fill or a border (only the visible, sizeable ones): need a Figma box with the same rectangle
  const used = new Set();
  for (const p of P.boxes) {
    if (p.w < 24 || p.h < 16) continue;
    let best = null, bestD = 1e9;
    [...F.boxes, ...F.icons.filter((i) => i.w >= 24 && i.h >= 24).map((i) => ({ ...i, bg: null }))].forEach((f, i) => { if (used.has(i)) return; const d = Math.abs(f.x - p.x) + Math.abs(f.y - p.y) + Math.abs(f.w - p.w) + Math.abs(f.h - p.h); if (d < bestD) { bestD = d; best = i; } });
    const f = best != null ? [...F.boxes, ...F.icons.filter((i) => i.w >= 24 && i.h >= 24).map((i) => ({ ...i, bg: null }))][best] : null;
    const label = `${p.name} ${Math.round(p.w)}x${Math.round(p.h)} at ${Math.round(p.x)},${Math.round(p.y)}`;
    if (!f || bestD > TOL.pos * 4) { add('box missing', label, f ? `nearest Figma box is ${Math.round(f.w)}x${Math.round(f.h)} at ${Math.round(f.x)},${Math.round(f.y)}` : 'none in Figma'); continue; }
    used.add(best);
    if (p.bg && f.bg && colorOff(p.bg, f.bg) > TOL.color) add('box colour', label, `prototype ${p.bg}, Figma ${f.bg}`);
  }

  // icons: one Figma icon within 8 px of each prototype icon centre
  for (const p of P.icons) {
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    if (!F.icons.some((f) => Math.hypot(f.x + f.w / 2 - cx, f.y + f.h / 2 - cy) <= 8)) add('icon missing', `${p.name} ${Math.round(p.w)}px`, `at ${Math.round(p.x)},${Math.round(p.y)}`);
  }

  return bad;
}

function diff() {
  const P = readJson(files.proto, null), F = readJson(files.figma, null);
  if (!P) { console.error(`no ${files.proto}: run measure first`); process.exit(2); }
  if (!F || F.error) { console.error(F?.error ?? `no ${files.figma}: run figma-body, paste into use_figma, save the JSON there`); process.exit(2); }
  const bad = compare(P, unpack(F));
  const by = {};
  for (const b of bad) by[b.kind] = (by[b.kind] ?? 0) + 1;
  for (const b of bad) console.log(`- ${b.kind}: ${b.what}: ${b.detail}`);
  console.log(`\n${bad.length ? 'FAIL' : 'OK'} ${bad.length} mismatch(es) for "${screen.name}" (${P.texts.length} texts, ${P.boxes.length} boxes, ${P.icons.length} icons measured)`);
  if (bad.length) console.log(Object.entries(by).map(([k, v]) => `  ${k}: ${v}`).join('\n'));
  writeFileSync(path.join(DIR, `${slug(screen.name)}.diff.json`), JSON.stringify({ screen: screen.name, count: bad.length, by, mismatches: bad }, null, 1) + '\n');
  if (bad.length) process.exit(1);
}

// ---- check: a ratchet. A measured screen may get closer to the prototype, never further.
const BASELINE = path.join(ROOT, 'scripts', 'figma-doc', 'verify-baseline.json');
function check() {
  const base = readJson(BASELINE, {});
  const bad = [], notes = [];
  for (const sc of specs.screens ?? []) {
    const f = filesFor(sc);
    const P = readJson(f.proto, null), F = readJson(f.figma, null);
    if (!P || !F || F.error) { notes.push(`${sc.name}: not measured yet`); continue; }
    const n = compare(P, unpack(F)).length;
    if (base[sc.name] == null) { bad.push(`${sc.name}: ${n} mismatches and no baseline (add it to scripts/figma-doc/verify-baseline.json)`); continue; }
    if (n > base[sc.name]) bad.push(`${sc.name}: ${n} mismatches, the baseline allows ${base[sc.name]}. The Figma screen moved away from the prototype (or the prototype changed): re-measure, redraw, verify.`);
    else if (n < base[sc.name]) notes.push(`${sc.name}: ${n} mismatches, baseline says ${base[sc.name]}: lower the baseline`);
  }
  for (const n of notes) console.log('note: ' + n);
  if (bad.length) { console.log(`FAIL ${bad.length} screen(s) drifted from the prototype:\n- ${bad.join('\n- ')}`); process.exit(1); }
  console.log(`OK ${Object.keys(base).length} measured screen(s) within their baseline`);
}

if (cmd === 'measure') await measure();
else if (cmd === 'figma-body') figmaBody();
else if (cmd === 'diff') diff();
else if (cmd === 'check') check();
else { console.log('usage: measure <screen> [--base URL] | figma-body <screen> | diff <screen> [--figma file] | check'); process.exit(2); }
