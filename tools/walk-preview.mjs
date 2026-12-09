// Opens Loom in Electron and walks the Preview: case picker, Show owners, NDBX pieces, persona,
// screen sizes, local source. Needs the network (Main link). Test only: it unlocks the prototype
// password screen by setting its localStorage key; the app itself asks the designer to type it.
import { createRequire } from 'node:module';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const out = new URL('../shots/', import.meta.url).pathname;
const app = await _electron.launch({ executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`, args: [dir] });
const p = await app.firstWindow();
const problems = [];
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 300)}`));
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1600, 1000));
const shot = async (n, wait = 1500) => { await p.waitForTimeout(wait); await p.screenshot({ path: out + n + '.png' }); console.log('shot', n); };
const guest = (code) => app.evaluate(({ webContents }, c) => { const g = webContents.getAllWebContents().find((w) => w.getType() === 'webview'); return g ? g.executeJavaScript(c) : 'no webview'; }, code);
await p.waitForTimeout(800);
await p.evaluate(() => { location.hash = '#/preview'; });
await shot('P1-gate', 15000);
console.log('gate?', await guest(`!!document.querySelector('app-access-gate')`));
await guest(`localStorage.setItem('app:access-granted','1'); location.reload(); true`);
await shot('P2-case', 15000);
console.log('url', await guest('location.href'));
await p.selectOption('#pv-ac', 'AC-03'); await shot('P3-ac03', 15000);
await p.locator('#pv-ac').evaluate(() => 0);
console.log('url', await guest('location.href'));
await p.locator('label', { hasText: 'Show owners' }).locator('button, [role=switch]').first().click(); await shot('P4-owners', 2500);
await p.locator('label', { hasText: 'NDBX pieces too' }).locator('button, [role=switch]').first().click(); await shot('P5-library', 2000);
await p.locator('label', { hasText: 'NDBX pieces too' }).locator('button, [role=switch]').first().click();
await p.locator('aside li').filter({ hasText: 'Header' }).first().hover(); await shot('P6-hover-header', 800);
console.log('persona select disabled on a case:', await p.locator('#pv-persona').isDisabled());
await p.selectOption('#pv-ticket', ''); await shot('P7a-free', 12000);
await p.selectOption('#pv-persona', 'usr-klaus'); await shot('P7-klaus', 18000);
console.log('persona shown', await guest(`(document.querySelector('.app-header__right')?.innerText||'').slice(-6) + ' / ' + localStorage.getItem('dashboard:persona')`));
await p.selectOption('#pv-size', 'phone'); await shot('P8-phone', 4000);
await p.selectOption('#pv-source', 'local'); await shot('P9-local-down', 6000);
await app.close();
console.log(problems.length ? problems.join('\n') : 'no console errors or warnings');
