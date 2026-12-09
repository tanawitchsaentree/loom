#!/usr/bin/env node
/**
 * review-shots.mjs - one review page per ticket: every scenario (AC) opened with
 * its own setup, screenshotted, next to what it should show. This is the visual
 * gate: the owner looks at pictures, not at a written report.
 *
 *   npm start                                    # dev server on :4200
 *   npm run shots -- KEY-123                      # this computer only
 *   npm run shots -- KEY-123 --live               # + the deployed team link, side by side
 *   npm run shots -- KEY-123 --ac AC-03           # one scenario
 *
 *   npm run shots -- KEY-123 --from-dir <built dist> --out <dir>
 *                                                # pictures of a frozen build
 *
 * Output: review/<ticket>/index.html (+ PNGs). review/ is git-ignored.
 * Every run also writes shots.json (AC, file, md5, flags) next to the PNGs.
 * Each scenario opens <route>?pt=<ticket>&ac=<AC> (TicketService.applyFromUrl), so
 * the same link works on the dev server and on the deployed build. Overlays that
 * are not part of the product (DEV banner, arrival panel, tour) are hidden in the
 * picture. A scenario is flagged when the page crashed, logged an error, showed
 * "undefined"/"NaN", or the landed route differs from the AC's route.
 */
import { chromium } from 'playwright';
import { existsSync, readFileSync, mkdirSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import { basePath, project } from './lib/project.mjs';

const args = process.argv.slice(2);
const VALUE_FLAGS = ['--ac', '--from-dir', '--out'];
const ticketArg = args.find((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(args[i - 1]));
const flagValue = f => (args.includes(f) ? args[args.indexOf(f) + 1] : null);
// --from-dir: a built prototype folder (a frozen version). It is served from
// disk at a fake origin with its own base path, the way GitHub Pages serves it.
const FROM_DIR = flagValue('--from-dir');
const FROM_BASE = FROM_DIR
  ? (readFileSync(join(FROM_DIR, 'index.html'), 'utf8').match(/<base href="([^"]+)"/)?.[1] ?? '/')
  : null;
const onlyAc = args.includes('--ac') ? args[args.indexOf('--ac') + 1] : null;
const withLive = args.includes('--live');
if (!ticketArg) {
  console.error('Usage: npm run shots -- <TICKET-ID> [--live] [--ac AC-03]');
  process.exit(1);
}

const DEV = FROM_DIR
  ? `https://frozen.local${FROM_BASE}`.replace(/\/$/, '')
  : (process.env.BASE_URL ?? 'http://localhost:4200').replace(/\/$/, '');
const LIVE = project().deployedUrl;
const TICKETS = FROM_DIR ? join(FROM_DIR, 'tickets') : 'public/tickets';
const index = JSON.parse(readFileSync(join(TICKETS, 'index.json'), 'utf8'));
const entry = index.find(t => t.ticketId.toLowerCase() === ticketArg.toLowerCase());
if (!entry) {
  console.error(`No ticket "${ticketArg}" in public/tickets/index.json`);
  process.exit(1);
}
const ticket = JSON.parse(readFileSync(join(TICKETS, entry.file), 'utf8'));
const acs = ticket.acceptanceCriteria.filter(a => (onlyAc ? a.id === onlyAc : a.buildStatus !== 'todo'));
const outDir = flagValue('--out') ?? join('review', ticket.ticketId);
if (!onlyAc) rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const HIDE =
  'app-dev-banner { display: none !important; }';
const IGNORE = /ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|supabase|Failed to load resource/i;
const targets = [{ key: 'dev', label: 'This computer', base: DEV }];
if (withLive) targets.push({ key: 'live', label: 'Team link', base: LIVE });

const describe = step =>
  'click' in step ? `press "${step.click}"${step.nth ? ` #${step.nth + 1}` : ''}`
  : 'choose' in step ? `${step.choose}: ${step.option}`
  : 'waitFor' in step ? `wait for "${step.waitFor}"`
  : `wait ${step.waitMs}ms`;

// One howToTest step (schema v2.7, PROJECT.md). Returns nothing on success.
// Buttons inside an open window (dialog/menu) win over the page behind it.
async function runStep(page, step) {
  if ('waitMs' in step) return void (await page.waitForTimeout(step.waitMs));
  if ('waitFor' in step) return void (await page.getByText(step.waitFor).first().waitFor({ timeout: 30000 }));
  const overlay = page.locator('.cdk-overlay-container');
  if ('choose' in step) {
    const field = overlay.locator('nx-formfield').filter({ has: page.locator('label', { hasText: step.choose }) });
    const scope = (await field.count()) ? field : page.locator('nx-formfield').filter({ has: page.locator('label', { hasText: step.choose }) });
    await scope.first().locator('nx-dropdown').click({ timeout: 8000 });
    await page.locator('nx-dropdown-item', { hasText: step.option }).first().click({ timeout: 8000 });
  } else {
    // Exact name first ("Next" must not hit "Opens: ... next ..."), then a
    // contains-match for buttons whose name also carries an icon label.
    const byRole = (root, exact) => root.getByRole('button', { name: step.click, exact })
      .or(root.getByRole('menuitem', { name: step.click, exact }))
      .or(root.getByRole('link', { name: step.click, exact }));
    // The next screen may still be drawing (the deployed link is slower), so
    // keep looking for up to 10s instead of once.
    let target = null;
    for (let waited = 0; !target && waited <= 10000; waited += 500) {
      for (const [root, exact] of [[overlay, true], [page, true], [overlay, false], [page, false]]) {
        const found = byRole(root, exact);
        if (await found.count()) { target = found; break; }
      }
      if (!target) await page.waitForTimeout(500);
    }
    if (!target) return `no button or link named "${step.click}"`;
    await target.nth(step.nth ?? 0).click({ timeout: 8000 });
  }
  await page.waitForTimeout(700);
}

// Text of the page itself (DEV banner excluded) once it stops changing: some
// scenarios seed a lot of state, and the deployed link loads every ticket file
// before the first screen, so this can take several seconds. Max 20s.
async function settled(page, max = 20000) {
  const read = () =>
    page
      // Visible text only (innerText on the live body skips anything not drawn;
      // the overlays are already hidden by the HIDE style). A detached clone's
      // innerText includes undrawn text and let a blank page pass (2026-11-24).
      .evaluate(() => document.body.innerText ?? '')
      .catch(() => '');
  let last = await read();
  let stableFor = 0;
  for (let waited = 0; waited < max; waited += 500) {
    await page.waitForTimeout(500);
    const now = await read();
    stableFor = now.length === last.length && now.length > 100 ? stableFor + 500 : 0;
    last = now;
    if (stableFor >= 1500) break;
  }
  return last;
}

const browser = await chromium.launch();
const results = [];

for (const ac of acs) {
  const route = ac.howToTest?.route ?? '/dashboard';
  const shots = [];
  for (const t of targets) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    if (FROM_DIR) {
      await page.route('https://frozen.local/**', r => {
        const path = decodeURIComponent(new URL(r.request().url()).pathname).slice(FROM_BASE.length);
        let file = join(FROM_DIR, path);
        if (!path || !existsSync(file) || statSync(file).isDirectory()) file = join(FROM_DIR, 'index.html');
        return r.fulfill({ path: file });
      });
    }
    await page.addInitScript(() => localStorage.setItem('app:access-granted', '1'));
    // One fixed clock for every picture, so two sets taken minutes or days apart
    // can be compared pixel by pixel ("Data from 15:30" vs "15:32" is not a change).
    await page.clock.setFixedTime(new Date(process.env.SHOTS_TIME ?? '2026-01-15T09:00:00'));
    const errors = [];
    page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    page.on('console', m => m.type() === 'error' && !IGNORE.test(m.text()) && errors.push(m.text().slice(0, 200)));
    const url = `${t.base}${route}?pt=${encodeURIComponent(ticket.ticketId)}&ac=${encodeURIComponent(ac.id)}`;
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 }).catch(e => errors.push(String(e).slice(0, 200)));
    await page.addStyleTag({ content: HIDE }).catch(() => {});
    const text = await settled(page);
    const landed = '/' + new URL(page.url()).pathname.replace(FROM_BASE ?? new RegExp('^' + basePath()), '').replace(/^\//, '');
    const flags = [...errors];
    if (text.length < 100) flags.push('blank or almost empty page');
    if (/\bundefined\b|\bNaN\b/.test(text)) flags.push('"undefined" or "NaN" on screen');
    if (landed !== route.split('?')[0]) flags.push(`landed on ${landed}, expected ${route}`);
    const steps = ac.howToTest?.steps ?? [];
    const errorsBefore = errors.length;
    for (const [i, step] of steps.entries()) {
      const failed = await runStep(page, step).catch(e => String(e).split('\n')[0].slice(0, 160));
      if (failed) {
        flags.push(`step ${i + 1} (${describe(step)}) failed: ${failed}`);
        break;
      }
    }
    if (steps.length) {
      await settled(page, 3000);
      flags.push(...errors.slice(errorsBefore));
    }
    const file = `${ac.id}-${t.key}.png`;
    await page.screenshot({ path: join(outDir, file), fullPage: true });
    await page.close();
    shots.push({ ...t, file, flags, url });
  }
  const ok = shots.every(s => !s.flags.length);
  console.log(`${ok ? 'ok  ' : 'FLAG'} ${ac.id} ${route}${ok ? '' : '  ' + shots.flatMap(s => s.flags).join('; ')}`);
  results.push({ ac, route, shots, ok });
}
await browser.close();

// Scenarios whose landing screen is pixel-identical differ only after a click
// (the AC's "How to try it"). Say so, so an identical picture is not mistaken
// for a scenario that was checked.
const firstWithHash = new Map();
for (const r of results) {
  const dev = r.shots[0];
  const hash = createHash('md5').update(readFileSync(join(outDir, dev.file))).digest('hex');
  if (r.ac.howToTest?.steps?.length) continue;
  if (firstWithHash.has(hash)) r.sameAs = firstWithHash.get(hash);
  else firstWithHash.set(hash, r.ac.id);
}
const needsClick = results.filter(r => r.sameAs).length;

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/\n/g, '<br>');
const flagged = results.filter(r => !r.ok).length;
const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(ticket.ticketId)} review</title>
<style>
body{font:15px/1.5 -apple-system,system-ui,sans-serif;margin:0;background:#f5f5f5;color:#222}
header{position:sticky;top:0;background:#fff;border-bottom:1px solid #ddd;padding:16px 32px;z-index:2}
h1{font-size:20px;margin:0}.sub{color:#666;margin-top:4px}
nav a{margin-right:10px;font-size:13px;color:#006192;text-decoration:none}nav a.bad{color:#b00020;font-weight:600}
section{scroll-margin-top:110px;background:#fff;margin:24px 32px;border:1px solid #ddd;border-radius:6px;padding:20px}
section.bad{border-color:#b00020}
h2{font-size:17px;margin:0 0 8px}.route{font:13px monospace;color:#666}
.expect{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:12px 0}
.box{background:#fafafa;border-radius:4px;padding:10px 12px}.box b.t{display:block;font-size:13px;color:#666;margin-bottom:4px}
ul{margin:0;padding-left:18px}.flag{color:#b00020;font-weight:600}
.shots{display:grid;grid-template-columns:repeat(${targets.length},1fr);gap:16px}
.shots figure{margin:0}.shots figcaption{font-size:13px;color:#666;margin-bottom:4px}
.note{background:#fff4e5;border-left:3px solid #c77700;padding:8px 12px;margin:10px 0;border-radius:2px}
.shots img{width:100%;border:1px solid #ccc;border-radius:4px;cursor:zoom-in}
</style></head><body>
<header><h1>${esc(ticket.ticketId)}: ${esc(ticket.title)}</h1>
<div class="sub">${results.length} scenario(s) checked, ${flagged ? `<span class="flag">${flagged} flagged</span>` : 'nothing flagged'}${needsClick ? `, ${needsClick} need a click to see (marked)` : ''}. ${esc(new Date().toLocaleString())}</div>
<nav>${results.map(r => `<a href="#${r.ac.id}" class="${r.ok ? '' : 'bad'}">${esc(r.ac.id)}</a>`).join('')}</nav></header>
${results.map(r => `<section id="${r.ac.id}" class="${r.ok ? '' : 'bad'}">
<h2>${esc(r.ac.id)} ${r.ok ? '' : '<span class="flag">needs a look</span>'}</h2>
<div>${md(r.ac.plainStatement ?? r.ac.statement)}</div>
<div class="route">${esc(r.route)}</div>
${r.sameAs ? `<div class="note">Same starting screen as ${esc(r.sameAs)}. This scenario shows up only after: <b>${esc(r.ac.howToTest?.trigger)}</b>. Open the link and do that step.</div>` : ''}
<div class="route"><a href="${esc(r.shots[0].url)}" target="_blank">Open this scenario</a></div>
<div class="expect">
<div class="box"><b class="t">Should show</b>${esc(r.ac.expectedUI?.description)}${r.ac.expectedUI?.visualCues?.length ? `<ul>${r.ac.expectedUI.visualCues.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}</div>
<div class="box"><b class="t">How to try it</b>${esc(r.ac.howToTest?.trigger)}<br><b class="t" style="margin-top:6px">Expected</b>${esc(r.ac.howToTest?.expectedResult)}</div>
</div>
${r.ac.howToTest?.steps?.length ? `<div class="route">Picture taken after: ${esc(r.ac.howToTest.steps.map(describe).join(', then '))}</div>` : ''}
<div class="shots">${r.shots.map(s => `<figure><figcaption>${esc(s.label)} ${s.flags.map(f => `<div class="flag">${esc(f)}</div>`).join('')}</figcaption><a href="${s.file}" target="_blank"><img src="${s.file}" loading="lazy"></a></figure>`).join('')}</div>
</section>`).join('')}
</body></html>`;
writeFileSync(join(outDir, 'index.html'), html);
writeFileSync(
  join(outDir, 'shots.json'),
  JSON.stringify(
    {
      ticket: ticket.ticketId,
      takenAt: new Date().toISOString(),
      source: FROM_DIR ? `frozen build ${FROM_BASE}` : DEV,
      acs: results.map(r => ({
        ac: r.ac.id,
        file: r.shots[0].file,
        md5: createHash('md5').update(readFileSync(join(outDir, r.shots[0].file))).digest('hex'),
        flags: r.shots[0].flags
      }))
    },
    null,
    1
  ) + '\n'
);
console.log(`\n${results.length} scenario(s), ${flagged} flagged, ${needsClick} same as another until clicked. Review page: ${join(outDir, 'index.html')}`);
if (!process.env.NO_OPEN) {
  try { execSync(`open "${join(outDir, 'index.html')}"`); } catch { /* not macOS */ }
}
process.exit(flagged ? 1 : 0);
