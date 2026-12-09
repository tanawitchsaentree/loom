// Walks Point with real clicks in Electron: open Preview from the rail, turn Point on, click a
// heading and a button in the prototype, read the panel, then Tell Claude (opens the room, sends
// nothing). Needs the network (Main link). Test only: it unlocks the prototype password screen by
// setting its localStorage key. Fresh user data each run.
import { createRequire } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const out = new URL('../shots/', import.meta.url).pathname;
const data = mkdtempSync(path.join(tmpdir(), 'loom-point-'));
const app = await _electron.launch({ executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`, args: [dir, `--user-data-dir=${data}`] });
const p = await app.firstWindow();
const problems = [];
const fail = [];
const check = (ok, what) => { console.log(ok ? 'PASS' : 'FAIL', what); if (!ok) fail.push(what); };
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(`${m.type()}: ${m.text().slice(0, 300)}`); });
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 300)}`));
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1600, 1000));
const shot = async (n, wait = 1200) => { await p.waitForTimeout(wait); await p.screenshot({ path: out + n + '.png' }); console.log('shot', n); };
// The prototype's webview, never the real DEV app beside it (that one has its own login).
const guest = (code) => app.evaluate(({ webContents, session }, c) => { const s = session.fromPartition('persist:prototype'); const g = webContents.getAllWebContents().find((w) => w.getType() === 'webview' && w.session === s); return g ? g.executeJavaScript(c) : 'no webview'; }, code);

await p.waitForTimeout(1500);
// Setup screen on a fresh profile? Then the repo is already known from the machine file; skip on.
await p.getByRole('link', { name: /Preview/ }).first().click();
await p.waitForTimeout(3000);
// Always the prototype view (a saved choice may be the real app or both).
await p.getByRole('tab', { name: /Prototype/ }).first().click();
await p.waitForTimeout(10000);
if (await guest(`!!document.querySelector('app-access-gate')`)) {
  await guest(`localStorage.setItem('app:access-granted','1'); location.reload(); true`);
  await p.waitForTimeout(12000);
}
console.log('url', await guest('location.href'));

// Where things are inside the prototype, in host-window pixels.
const wvBox = await p.locator('webview[partition="persist:prototype"]').boundingBox();
const at = async (sel) => {
  const r = await guest(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({block:'center'}); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, text: (e.innerText||'').trim().slice(0,40) }; })()`);
  return r && { x: wvBox.x + r.x, y: wvBox.y + r.y, text: r.text };
};

const pointBtn = p.getByRole('button', { name: 'Point', exact: true });
await pointBtn.click();
await shot('PT1-point-on', 600);
console.log('pressed', await pointBtn.getAttribute('aria-pressed'));
check(await p.getByText('Click anything in the prototype.').isVisible(), 'hint shows when Point is on');

const urlBefore = await guest('location.href');
const btn = await at('main button, main .nx-button');
check(!!btn, 'found a button in the prototype');
if (btn) {
  await p.mouse.move(btn.x, btn.y);
  await p.waitForTimeout(400);
  await shot('PT2-hover', 300);
  await p.mouse.click(btn.x, btn.y);
  await shot('PT3-picked-button', 800);
  check((await guest('location.href')) === urlBefore, 'clicking a button in Point mode did not navigate');
  const panel = p.getByRole('complementary', { name: 'What you pointed at' });
  check(await panel.isVisible(), 'panel opens on click');
  const text = await panel.innerText();
  console.log('--- panel ---\n' + text + '\n---');
  check(/Drawn by|No prototype component/.test(text), 'panel says what draws it');
  check(/L\d|\?/.test(text), 'panel shows an owner layer');
  check(/src\/app\//.test(text), 'panel names a source file');
}
const head = await at('main h1, main h2, main h3');
if (head) {
  await p.mouse.click(head.x, head.y);
  await shot('PT4-picked-heading', 800);
  console.log('--- heading panel ---\n' + (await p.getByRole('complementary', { name: 'What you pointed at' }).innerText()) + '\n---');
}
await p.getByRole('button', { name: 'Tell Claude about this' }).click();
await shot('PT5-tell', 1500);
check(!(await p.getByRole('button', { name: 'Point', pressed: true }).count()), 'Point turns off after Tell Claude');
await p.keyboard.press('Escape');

// Esc inside the prototype stops Point.
await p.getByRole('button', { name: 'Point' }).click();
await p.waitForTimeout(300);
if (btn) await p.mouse.click(wvBox.x + 20, wvBox.y + 200);
await p.keyboard.press('Escape');
await p.waitForTimeout(500);
check(!(await p.getByRole('button', { name: 'Point', pressed: true }).count()), 'Esc stops Point');
// Point off: the prototype reacts to clicks again.
check(await guest(`(() => { let hit = false; const f = () => { hit = true; }; window.addEventListener('click', f); document.body.click(); window.removeEventListener('click', f); return hit; })()`), 'prototype gets clicks again after Point is off');

await app.close();
console.log(problems.length ? problems.join('\n') : 'no console errors or warnings');
console.log(fail.length ? `FAILED ${fail.length}` : 'ALL PASS');
