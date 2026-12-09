// Walks the user flow and the light ideas with real clicks: a ticket opens on its User flow, a step
// opens its Sees / Believes / Does / Feels, "Try this flow" opens Preview at that case, the back
// button returns to the ticket, Ideas > Show in Preview puts the idea in place on the one local idea
// server, and switching to another idea and back to main changes what the prototype serves.
// Needs the prototype repo and its node_modules. Fresh user data each run.
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const out = new URL('../shots/', import.meta.url).pathname;
const data = mkdtempSync(path.join(tmpdir(), 'loom-flow-ideas-'));
const app = await _electron.launch({ executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`, args: [dir, `--user-data-dir=${data}`] });
const p = await app.firstWindow();
const problems = [];
const fail = [];
const check = (ok, what) => { console.log(ok ? 'PASS' : 'FAIL', what); if (!ok) fail.push(what); };
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 300)}`));
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1600, 1000));
const shot = async (n, wait = 800) => { await p.waitForTimeout(wait); await p.screenshot({ path: out + n + '.png' }); console.log('shot', n); };
const guest = (code) => app.evaluate(({ webContents, session }, c) => { const s = session.fromPartition('persist:prototype'); const g = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.session === s); return g ? g.executeJavaScript(c) : 'no webview'; }, code);
const unlock = async () => {
  if (await guest(`!!document.querySelector('app-access-gate')`)) {
    await guest(`localStorage.setItem('app:access-granted','1'); location.reload(); true`);
    await p.waitForTimeout(8000);
  }
};

await p.waitForTimeout(1500);
await p.getByRole('link', { name: /Tickets/ }).first().click();
await p.locator('a[href="#/tickets/BMPCC-22666"]').first().click();
await p.waitForTimeout(1200);
check(await p.getByRole('tab', { name: /User flow/ }).getAttribute('aria-selected') === 'true', 'ticket opens on its User flow');
const flowCount = await p.locator('article.loom-card').count();
check(flowCount === 6, `6 flows shown (saw ${flowCount})`);
await shot('FI1-user-flow', 300);
await p.locator('article.loom-card').first().locator('ol button').nth(1).click();
await shot('FI2-step-open', 300);
check(await p.getByText('Believes', { exact: true }).first().isVisible(), 'a step opens Sees / Believes / Does / Feels');

const tryFlow = p.locator('article.loom-card').filter({ hasText: 'Not allowed' }).getByRole('link', { name: /Try this flow/ });
const tryText = (await tryFlow.innerText()).trim();
await tryFlow.click();
await p.waitForTimeout(12000);
await unlock();
const url = await guest('location.href');
console.log(tryText, '->', url);
check(url.includes(`ac=${tryText.split('·')[1]?.trim()}`), 'Try this flow opens its case');
const back = p.getByRole('link', { name: 'Back to BMPCC-22666' });
check(await back.isVisible(), 'Preview shows the way back to the ticket');
await shot('FI3-preview-back', 300);
await back.click();
await p.waitForTimeout(1000);
check((await p.evaluate(() => location.hash)) === '#/tickets/BMPCC-22666', 'back returns to the ticket');

// Ideas: one local server shows each one.
await p.getByRole('tab', { name: /Ideas/ }).click();
await p.waitForTimeout(400);
await p.getByRole('button', { name: 'Show in Preview' }).first().click();
const t0 = Date.now();
await p.waitForFunction(() => /Take claim as a small button/.test(document.body.innerText), null, { timeout: 240000 });
await p.waitForTimeout(9000);
await unlock();
console.log(`first idea shown in ${((Date.now() - t0) / 1000).toFixed(1)}s (includes starting the idea server)`);
const src = await guest('location.origin');
check(src === 'http://localhost:4310', `Preview runs on the idea server (${src})`);
await shot('FI4-idea-1', 300);
const has = () => guest(`fetch('/tickets/bmpcc-22666.json').then(r => r.text()).then(t => t.includes('"AD-5"'))`);
check(await has(), 'idea 1 is in place (its design note is served)');

// Switch to idea 3, then back to main, through the case picker.
await p.getByRole('button', { name: 'Pick the case' }).click();
await p.waitForTimeout(400);
const ideaSel = p.locator('#pv-idea');
check(await ideaSel.isVisible(), 'the case picker has an Idea choice');
const t1 = Date.now();
await ideaSel.selectOption('idea/bmpcc-22666-3');
await p.waitForFunction(() => /Take claim and Reassign both as buttons/.test(document.body.innerText), null, { timeout: 60000 });
console.log(`switched to idea 3 in ${((Date.now() - t1) / 1000).toFixed(1)}s`);
const t2 = Date.now();
await ideaSel.selectOption('');
await p.waitForTimeout(6000);
console.log(`back to main in ${((Date.now() - t2) / 1000).toFixed(1)}s`);
check(!(await has()), 'main today has no idea in place');
await p.keyboard.press('Escape');
await shot('FI5-main', 300);

await app.close();
console.log(problems.length ? problems.join('\n') : 'no console errors or warnings');
console.log(fail.length ? `FAILED ${fail.length}` : 'ALL PASS');
