// Workspace in Loom, with real clicks (docs/workspace-contract.md, "Workspace in Loom").
// The page is Loom's own board drawn from the prototype's workspace data: it needs no dev server.
// One card per design ticket with its chain; counts filter; a ticket's Workspace button marks its card;
// no people's names; the prototype's own page opens in Preview, past the access screen.
import { createRequire } from 'node:module';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
const REPO = process.env.LOOM_PROTOTYPE_REPO || '/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management';
const problems = [];
const ok = (cond, what) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`); if (!cond) problems.push(what); };
const up = async (base) => fetch(`${base}/workspace/versions.json`, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok, () => false);
const runningBefore = await up('http://localhost:4200');

const app = await _electron.launch({
  executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`,
  args: [`--user-data-dir=/tmp/loom-ws-ud-${Date.now()}`, dir],
  env: { ...process.env, LOOM_PROTOTYPE_REPO: REPO },
});
const p = await app.firstWindow();
const win = await app.browserWindow(p);
await win.evaluate((bw) => bw.setSize(1440, 900));
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
await p.waitForTimeout(1500);

// 1. The board, from data, with no dev server started by it.
await p.locator('nav.loom-side a', { hasText: 'Workspace' }).first().click();
await p.waitForSelector('[data-ws-native] [data-ws-row]', { timeout: 15000 });
ok((await p.evaluate(() => location.hash)) === '#/workspace', 'the menu item opens #/workspace');
const cards = await p.locator('[data-ws-row]').count();
ok(cards > 10, `one card per design ticket (${cards})`);
ok(await p.locator('[data-ws-row] .ws-track').count() === cards, 'every card shows its chain');
ok(await p.locator('[data-ws-native] webview').count() === 0, 'no embedded page');
await p.waitForTimeout(1500);
ok(runningBefore || !(await up('http://localhost:4200')), 'the page started no dev server');
const text = await p.locator('[data-ws-native]').innerText();
ok(!/Saentree|Tanawitch|@allianz\.com/.test(text), 'no people in the page');
ok(!/[A-Z]{4,} [A-Z]{4,}/.test(await p.locator('.ws-legend').innerText()), 'the legend is in sentence case');
ok(await p.locator('[data-ws-plan] li').count() > 0, 'the PI plan priority card lists design tickets');
await p.screenshot({ path: `${shots}WS-after-1440.png` });
await win.evaluate((bw) => bw.setSize(1100, 900));
await p.waitForTimeout(800);
await p.screenshot({ path: `${shots}WS-after-1100.png` });
const clipped = await p.evaluate(() => { const s = document.querySelector('main.loom-surface').getBoundingClientRect(); return [...document.querySelectorAll('[data-ws-native] *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > s.right + 0.5; }).length; });
ok(clipped === 0, `nothing sticks out at 1100 (${clipped})`);
await win.evaluate((bw) => bw.setSize(1440, 900));

// 2. Counts filter.
const breaks = Number((await p.locator('[data-ws-slice="breaks"]').innerText()).replace(/\D/g, ''));
await p.locator('[data-ws-slice="breaks"]').click();
await p.waitForTimeout(300);
ok(await p.locator('[data-ws-row]').count() === breaks, `Breaks shows the ${breaks} broken chains`);
ok(breaks === 0 || await p.locator('[data-ws-row] [data-ws-break]').count() >= breaks, 'each says where it breaks');
await p.locator('[data-ws-slice="all"]').click();

// 3. A ticket's Workspace button marks its card; the card opens the ticket.
await p.locator('nav.loom-side a', { hasText: 'Tickets' }).first().click();
await p.waitForTimeout(800);
await p.locator('[data-ws-open]').first().click();
await p.waitForTimeout(800);
const key = decodeURIComponent((await p.evaluate(() => location.hash)).replace('#/workspace/', ''));
ok(/^[A-Z]+-\d+$/.test(key), `a ticket card button opens #/workspace/<key> (${key})`);
ok(await p.locator(`[data-ws-row="${key}"].is-marked`).count() === 1, 'and marks that card');
await p.locator(`[data-ws-row="${key}"]`).click();
await p.waitForTimeout(500);
ok((await p.evaluate(() => location.hash)) === `#/tickets/${key}`, 'clicking the card opens the ticket');

// 4. The prototype's own page, in Preview, past the access screen (a fresh user-data folder).
await p.locator('nav.loom-side a', { hasText: 'Workspace' }).first().click();
await p.locator('[data-ws-prototype-page]').click();
const urlOf = () => p.evaluate(() => { const w = document.querySelector('loom-preview webview:not([partition="persist:real"])'); try { return w?.getURL() ?? ''; } catch { return ''; } });
for (let i = 0; i < 120 && !/\/workspace/.test(await urlOf()); i++) await p.waitForTimeout(1500);
ok(/\/workspace/.test(await urlOf()), `Preview opens the prototype's workspace page (${(await urlOf()).slice(0, 50)})`);
await p.waitForTimeout(6000);
const inside = await p.evaluate(() => document.querySelector('loom-preview webview:not([partition="persist:real"])').executeJavaScript('document.body.innerText'));
ok(!/Access Required|Enter the password/i.test(inside) && inside.length > 200, 'no password screen');
await p.screenshot({ path: `${shots}WS-prototype-page.png` });
await app.close();
if (problems.length) { console.log(`\n${problems.length} problems`); for (const x of problems) console.log(' - ' + x); process.exit(1); }
console.log('\nno problems');
