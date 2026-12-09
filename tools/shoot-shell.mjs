// Screenshots every page at two widths, and lists anything that sticks out of its panel or the window.
// node tools/shoot-shell.mjs [prefix]   ->  shots/<prefix>-<page>-<width>.png
import { createRequire } from 'node:module';
import { cpSync, existsSync, mkdirSync } from 'node:fs';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots', import.meta.url).pathname;
const prefix = process.argv[2] ?? 'SH';
const ud = '/tmp/loom-shell-ud';
// Real rooms and settings, copied, so pages show what the designer sees.
const real = `${process.env.HOME}/Library/Application Support/Loom`;
if (!existsSync(ud)) { mkdirSync(ud, { recursive: true }); try { cpSync(`${real}/Local Storage`, `${ud}/Local Storage`, { recursive: true }); } catch {} for (const f of ['loom-machine.json', 'loom-events.jsonl', 'loom-cost.jsonl']) try { cpSync(`${real}/${f}`, `${ud}/${f}`); } catch {} }
const app = await _electron.launch({ executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`, args: [`--user-data-dir=${ud}`, dir] });
const p = await app.firstWindow();
const errors = [];
p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
await p.waitForTimeout(2500);
const pages = (process.argv[3] ?? 'today,tickets,screens,preview,compare,figma,learn,cost,doctor').split(',');
const clipped = [];
for (const w of [1440, 1100]) {
  await app.evaluate(({ BrowserWindow }, w) => { const win = BrowserWindow.getAllWindows()[0]; win.setContentSize(w, 900); }, w);
  await p.waitForTimeout(500);
  for (const page of pages) {
    await p.evaluate((h) => { location.hash = '#/' + h; }, page);
    await p.waitForTimeout(page === 'preview' ? 2500 : 900);
    await p.screenshot({ path: `${shots}/${prefix}-${page}-${w}.png` });
    const out = await p.evaluate(() => {
      const bad = [];
      const W = window.innerWidth;
      for (const el of document.querySelectorAll('header *, nav *, main button, main a, aside *')) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (r.right > W + 0.5) bad.push(`${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}" right ${Math.round(r.right)} > ${W}`);
      }
      return bad.slice(0, 5);
    });
    for (const b of out) clipped.push(`${page}@${w}: ${b}`);
  }
}
console.log(clipped.length ? clipped.join('\n') : 'nothing sticks out of the window');
console.log(errors.length ? errors.join('\n') : 'no page errors');
await app.close();
