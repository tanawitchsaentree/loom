#!/usr/bin/env node
/**
 * verify-live.mjs - checks the build the TEAM opens, not the local dev server.
 *
 * Why: the deployed build differs from `npm start` (production environment). A team
 * once lost the only way to switch user for days because every local check passed
 * while the deployed link had no switcher. Run this after every deploy.
 *
 *   npm run verify:live                          # project.config.json prototype.deployedUrl
 *   BASE_URL=http://localhost:4300 npm run verify:live   # a local production build
 *
 * Checks: each page in project.config.json prototype.pages opens without a crash,
 * stuck "Loading", "undefined"/"NaN" text or console errors, and the build still has a
 * way to switch persona (the DEV banner's "View as"). Exit 1 if anything fails.
 * Needs playwright (dev dep).
 */
import { chromium } from 'playwright';
import { project } from './lib/project.mjs';

const cfg = project();
const BASE = (process.env.BASE_URL ?? cfg.deployedUrl).replace(/\/$/, '');
if (!BASE) {
  console.log('No deployed link yet: set prototype.deployedUrl with npm run setup, or pass BASE_URL.');
  process.exit(1);
}
const PAGES = cfg.pages;
const IGNORE = /ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|supabase/i;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
await page.addInitScript(() => localStorage.setItem('app:access-granted', '1'));
const problems = [];
let errors = [];
page.on('pageerror', e => errors.push(String(e)));
// GitHub Pages answers every deep link with 404.html (status 404) and the app
// takes over from there, so the page's own 404 is normal. Any other failed file is not.
page.on('console', m => m.type() === 'error' && !IGNORE.test(m.text()) && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
page.on('response', r => {
  if (r.status() >= 400 && !r.request().isNavigationRequest() && !IGNORE.test(r.url())) errors.push(`${r.status()} ${r.url()}`);
});

for (const path of PAGES) {
  errors = [];
  await page.goto(`${BASE}/${path}`, { waitUntil: 'networkidle', timeout: 45000 }).catch(e => errors.push(String(e)));
  await page.waitForTimeout(800);
  const text = await page.locator('body').innerText().catch(() => '');
  const flags = [];
  if (/Loading…|Loading\.\.\./.test(text)) flags.push('still loading');
  if (/\bundefined\b|\bNaN\b/.test(text)) flags.push('"undefined"/"NaN" on screen');
  if (/Failed to load|Something went wrong/i.test(text)) flags.push('error message on screen');
  if (errors.length) flags.push(`console: ${errors[0].slice(0, 120)}`);
  console.log(`${flags.length ? 'FAIL' : 'ok  '} /${path}${flags.length ? '  ' + flags.join('; ') : ''}`);
  if (flags.length) problems.push(path);
}

// Persona switching: the team must be able to "View as" on the link they open.
await page.goto(`${BASE}/${PAGES[0]}`, { waitUntil: 'networkidle' });
const banner = page.locator('app-dev-banner');
if (!(await banner.count())) {
  console.log('FAIL no DEV banner in this build: the team cannot switch persona or apply ACs');
  problems.push('persona');
} else {
  console.log('ok   DEV banner present (View as, tickets, theme)');
}

await browser.close();
console.log(problems.length ? `\n${problems.length} problem(s) on ${BASE}` : `\nAll good on ${BASE}`);
process.exit(problems.length ? 1 : 0);
