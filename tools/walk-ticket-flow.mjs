// Walks the ticket flow with real clicks: every ticket's header shows one next step by where it
// stands and a Try it that names its case; Try it opens Preview at that case; pointing at a thing
// there goes into the ticket's own room (the one Ask Claude opens), with "Claude sees" above the
// input. Sends nothing to Claude. Needs the network (Main link). Fresh user data each run.
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const out = new URL('../shots/', import.meta.url).pathname;
const data = mkdtempSync(path.join(tmpdir(), 'loom-flow-'));
const app = await _electron.launch({ executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`, args: [dir, `--user-data-dir=${data}`] });
const p = await app.firstWindow();
const problems = [];
const fail = [];
const check = (ok, what) => { console.log(ok ? 'PASS' : 'FAIL', what); if (!ok) fail.push(what); };
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 300)}`));
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1600, 1000));
const shot = async (n, wait = 1000) => { await p.waitForTimeout(wait); await p.screenshot({ path: out + n + '.png' }); console.log('shot', n); };
const guest = (code) => app.evaluate(({ webContents, session }, c) => { const s = session.fromPartition('persist:prototype'); const g = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.session === s); return g ? g.executeJavaScript(c) : 'no webview'; }, code);
const header = () => p.locator('header').filter({ has: p.locator('h1') }).first();

await p.waitForTimeout(1500);
await p.getByRole('link', { name: /Tickets/ }).first().click();
await p.waitForTimeout(1500);
// Every ticket: what its header offers.
const keys = await p.evaluate(() => [...new Set([...document.querySelectorAll('a[href^="#/tickets/BMPCC-"]')].map((a) => a.getAttribute('href').split('/').pop()))]);
console.log('tickets', keys.length);
for (const k of keys) {
  await p.evaluate((key) => { location.hash = `#/tickets/${key}`; }, k);
  await p.waitForTimeout(500);
  const labels = (await header().locator('a, button').allInnerTexts()).map((s) => s.trim());
  const tryHref = await header().locator('a[href^="#/preview/"]').getAttribute('href');
  console.log(k, '|', labels.join(' | '), '|', tryHref);
  check(labels.some((l) => l.startsWith('Try it')), `${k}: Try it is there`);
}

// The case Try it names is the case Preview opens.
await p.getByRole('link', { name: /Tickets/ }).first().click();
await p.locator('a[href="#/tickets/BMPCC-22666"]').first().click();
await p.waitForTimeout(800);
await shot('TF1-ticket-header', 300);
await header().getByRole('button', { name: 'Ask Claude' }).click();
await p.waitForTimeout(800);
await shot('TF1b-ask-claude', 300);
await p.keyboard.press('Escape');
const tryLink = header().locator('a[href^="#/preview/"]');
const tryText = (await tryLink.innerText()).trim();
const wantAc = tryText.split('·')[1]?.trim();
await tryLink.click();
await p.waitForTimeout(14000);
if (await guest(`!!document.querySelector('app-access-gate')`)) {
  await guest(`localStorage.setItem('app:access-granted','1'); location.reload(); true`);
  await p.waitForTimeout(12000);
}
const url = await guest('location.href');
console.log('Try it said', tryText, '-> prototype at', url);
check(!!wantAc && url.includes(`ac=${wantAc}`), 'Preview opens the case Try it named');

// Point at the heading: it goes to the ticket's room.
const prototypeTab = p.getByRole('tab', { name: /Prototype/ }).first();
if (await prototypeTab.getAttribute('aria-selected') !== 'true') { await prototypeTab.click(); await p.waitForTimeout(3000); }
await p.getByRole('button', { name: 'Point', exact: true }).click();
const wv = await p.locator('webview[partition="persist:prototype"]').boundingBox();
const h = await guest(`(() => { const e = document.querySelector('main h1, main h2'); const b = e.getBoundingClientRect(); return { x: b.x + 10, y: b.y + b.height / 2 }; })()`);
await p.mouse.click(wv.x + h.x, wv.y + h.y);
await p.waitForTimeout(600);
await p.getByRole('button', { name: 'Tell Claude about this' }).click();
await shot('TF2-point-into-ticket-room', 1200);
const sees = p.getByText(/^Claude sees: /);
check(await sees.isVisible(), '"Claude sees" shows above the input');
console.log('chip:', (await sees.innerText().catch(() => '')).trim());
const panelText = await p.locator('body').innerText();
check(panelText.includes('BMPCC-22666'), 'the room is the ticket room (title has the ticket key)');
const pointRooms = await p.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => k.includes('room')).map((k) => localStorage.getItem(k)?.match(/point:/g)?.length ?? 0)));
console.log('point: rooms in storage', pointRooms);
check(!/[1-9]/.test(pointRooms), 'no separate point: room was made');

await app.close();
console.log(problems.length ? problems.join('\n') : 'no console errors or warnings');
console.log(fail.length ? `FAILED ${fail.length}` : 'ALL PASS');
