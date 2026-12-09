/**
 * smoke-sweep.mjs - opens the project's pages in a real browser against the running dev server
 * and reports: pages stuck on "Loading", visible error text, "undefined"/"NaN" in the text, and
 * console errors. A sweep like this once found two whole tabs empty for every record.
 *
 *   npm start                            # in one terminal
 *   node scripts/smoke-sweep.mjs         # the pages in project.config.json
 *   node scripts/smoke-sweep.mjs --all   # + every record detail page in the mock data
 *
 * Needs playwright (a dev dependency). Exit 1 if anything is flagged.
 */
import { chromium } from 'playwright';
import { readFileSync } from 'fs';
import { project } from './lib/project.mjs';

const cfg = project();
const BASE = process.env.BASE_URL ?? cfg.localUrl;
const all = process.argv.includes('--all');
// Every record detail page with --all, otherwise the pages in project.config.json.
const records = JSON.parse(readFileSync('src/app/core/mock/data/records.json', 'utf8')).map(r => r.id);
const topPages = cfg.pages;
const detailPages = all ? records.map(id => `records/${id}`) : [];
// Network errors to external services are an environment matter, not a code bug.
const IGNORE = /ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED/;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.addInitScript(() => localStorage.setItem('app:access-granted', '1'));
const errs = [];
page.on('pageerror', e => errs.push(e.message.slice(0, 100)));
page.on('console', m => { if (m.type() === 'error' && !IGNORE.test(m.text())) errs.push(m.text().slice(0, 100)); });

const problems = [];
async function check(url, label) {
  errs.length = 0;
  await page.goto(`${BASE}/${url}`);
  await page.waitForTimeout(2200);
  const t = await page.locator('body').innerText();
  const flags = [];
  if (/Loading…|Loading\.\.\./.test(t)) flags.push('stuck Loading');
  if (/Failed to load|Something went wrong|Could not load/i.test(t)) flags.push('error text');
  if (/undefined|NaN|\[object Object\]/.test(t)) flags.push('undefined/NaN in text');
  if (errs.length) flags.push('console: ' + errs[0]);
  if (flags.length) problems.push(`${label.padEnd(44)} ${flags.join(' + ')}`);
}

for (const p of [...topPages, ...detailPages]) await check(p, p);
await browser.close();

console.log(`checked ${topPages.length + detailPages.length} pages, ${problems.length} problem(s)`);
problems.forEach(p => console.log('  ' + p));
process.exit(problems.length ? 1 : 0);
