// Refresh with real clicks: the quiet auto refresh on start (a real Jira and Confluence read, timed),
// "Refresh this ticket" (one ticket, timed), the status pill menu, a ticket's Docs (real Confluence
// metadata, opening one is caught before the browser), and the failure bar with no token on the Mac.
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
const REPO = process.env.LOOM_PROTOTYPE_REPO || '/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management';
const KEY = process.env.LOOM_TEST_TICKET || 'BMPCC-22395';
const jira = () => { try { return JSON.parse(readFileSync(`${REPO}/public/workspace/jira.json`, 'utf8')); } catch { return {}; } };
const problems = [];
const ok = (cond, what) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) problems.push(what); };
const launch = (env = {}) => _electron.launch({
  executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`,
  args: ['--user-data-dir=/tmp/loom-refresh-ud', dir],
  env: { ...process.env, LOOM_PROTOTYPE_REPO: REPO, ...env },
});
const chip = (p, k = 'all') => p.locator(`[data-refresh-updated="${k}"]`).first().innerText().catch(() => '');

// 1. On start, tickets older than six hours refresh by themselves.
let app = await launch();
let p = await app.firstWindow();
await p.setViewportSize?.({ width: 1440, height: 900 });
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
// Opening a doc goes to the browser; catch it here instead.
await app.evaluate(({ shell }) => { shell.openExternal = async (u) => { globalThis.__opened = u; }; });
const before = jira().takenAt;
const old = !before || Date.now() - Date.parse(before) > 6 * 3600 * 1000;
await p.locator('nav.loom-side a', { hasText: 'Tickets' }).first().click();
await p.waitForSelector('[data-refresh="all"]');
console.log(`     before: ${await chip(p)} (jira.json ${before})`);
let t0 = Date.now();
if (old) {
  await p.waitForFunction(() => /Getting the latest/.test(document.querySelector('[data-refresh-updated="all"]')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => undefined);
  ok(/Getting the latest/.test(await chip(p)), 'an old snapshot refreshes by itself on start');
  t0 = Date.now() - 4000; // it starts about 4 s after launch
} else {
  await p.locator('[data-refresh="all"]').click();
}
await p.screenshot({ path: `${shots}RF1-refreshing.png` });
await p.waitForFunction(() => !/Getting the latest/.test(document.querySelector('[data-refresh-updated="all"]')?.textContent ?? ''), null, { timeout: 240000 });
const full = Math.round((Date.now() - t0) / 1000);
const after = jira().takenAt;
ok(after && after !== before, `the full refresh wrote a new snapshot (${after})`);
ok(/Updated (just now|\d+ min)/.test(await chip(p)), `the list says when (${await chip(p)})`);
ok(await p.locator('[data-refresh-failed]').count() === 0, 'no failure bar after a good refresh');
console.log(`     full refresh: about ${full} s`);
await p.screenshot({ path: `${shots}RF2-updated.png` });

// 2. One ticket.
await p.evaluate((k) => { location.hash = `#/tickets/${k}`; }, KEY);
await p.waitForSelector(`[data-refresh="${KEY}"]`);
t0 = Date.now();
await p.locator(`[data-refresh="${KEY}"]`).click();
await p.waitForFunction((k) => !/Getting the latest/.test(document.querySelector(`[data-refresh-updated="${k}"]`)?.textContent ?? 'Getting the latest'), KEY, { timeout: 60000 });
const one = ((Date.now() - t0) / 1000).toFixed(1);
ok(!!jira().refreshed?.[KEY], `the ticket was refreshed on its own (${one} s)`);
ok(jira().takenAt === after, 'the rest of the snapshot kept its time');

// 3. Docs.
await p.locator('.loom-tab', { hasText: 'Docs' }).click();
await p.waitForSelector('[data-ticket-docs]');
await p.waitForFunction(() => !/Looking in Jira and Confluence/.test(document.querySelector('[data-ticket-docs]')?.textContent ?? ''), null, { timeout: 90000 });
const docs = await p.locator('[data-doc]').count();
const docText = await p.locator('[data-ticket-docs]').innerText();
ok(docs > 0 || /No Confluence page is linked/.test(docText), `the Docs tab lists the linked pages (${docs})`);
if (docs) {
  console.log(`     first doc: ${(await p.locator('[data-doc]').first().innerText()).split('\n').slice(0, 2).join(' | ')}`);
  const wasNew = await p.locator('[data-doc]').first().locator('.loom-chip').count();
  await p.locator('[data-doc]').first().click();
  await p.waitForTimeout(800);
  const opened = await app.evaluate(() => globalThis.__opened ?? '');
  ok(/cmp\.allianz\.net/.test(opened), `opening a doc goes to Confluence in the browser (${opened.slice(0, 60)})`);
  if (wasNew) ok(await p.locator('[data-doc]').first().locator('.loom-chip').count() === 0, 'after opening, it is no longer "Not opened yet"');
}
ok(!/@allianz\.com/.test(docText), 'no people in the Docs list');
await p.screenshot({ path: `${shots}RF3-docs.png` });

// 4. Refresh stays one press away without the old status pill (removed 2026-12-09): the Tickets list head.
await p.evaluate(() => { location.hash = '#/tickets'; }); // the list itself, not the ticket left open above
await p.locator('loom-refresh-chip').first().waitFor({ timeout: 8000 }).catch(() => {});
ok(await p.locator('main button', { hasText: /^Refresh$/ }).count() >= 1, 'the Tickets list has Refresh');
await p.screenshot({ path: `${shots}RF4-tickets-refresh.png` });
await app.close();

// 5. No token on this Mac: the bar says so with the one step.
mkdirSync('/tmp/loom-no-tokens', { recursive: true });
app = await launch({ LOOM_TOKEN_DIR: '/tmp/loom-no-tokens' });
p = await app.firstWindow();
await p.locator('nav.loom-side a', { hasText: 'Tickets' }).first().click();
await p.locator('[data-refresh="all"]').click();
await p.waitForSelector('[data-refresh-failed]', { timeout: 15000 }).catch(() => undefined);
const bar = await p.locator('[data-refresh-failed]').innerText().catch(() => '');
ok(/no Jira token/i.test(bar) && /jira_pat/.test(bar), 'with no token, the bar says so and shows the fix');
await p.screenshot({ path: `${shots}RF5-no-token.png` });
await app.close();

if (problems.length) { console.log(`\n${problems.length} problems`); for (const x of problems) console.log(' - ' + x); process.exit(1); }
console.log('\nno problems');
