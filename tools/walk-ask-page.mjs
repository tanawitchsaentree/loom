// "Where does this ticket show up?" in a ticket room, with real clicks and one real Claude run (~$0.10).
// A question that only reads gets no Go card; the answer starts with a page link that opens in Preview.
import { createRequire } from 'node:module';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
const REPO = process.env.LOOM_PROTOTYPE_REPO || '/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management';
const KEY = process.env.LOOM_TEST_TICKET || 'BMPCC-22635';
const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const app = await _electron.launch({
  executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`,
  args: [`--user-data-dir=/tmp/loom-askpage-ud-${Date.now()}`, dir],
  env: { HOME: process.env.HOME, PATH: '/usr/bin:/bin:/usr/sbin:/sbin', USER: process.env.USER, LOGNAME: process.env.LOGNAME, LOOM_PROTOTYPE_REPO: REPO },
});
const p = await app.firstWindow();
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
await p.waitForTimeout(2000);
await p.evaluate((k) => { location.hash = `#/tickets/${k}`; }, KEY);
await p.waitForTimeout(1500);
await p.click('[data-more-header]');
await p.waitForTimeout(300);
await p.click('[data-ask-header]');
const box = p.locator('loom-chat-panel textarea');
await box.waitFor({ timeout: 10000 });
await p.locator('loom-chat-panel').screenshot({ path: `${shots}A0-composer.png` });
await box.fill(process.env.Q || 'ticket นี้จะไปโผล่ในหน้าไหน ขอลิงก์');
await box.press('Enter');
let cards = 0;
for (let i = 0; i < 120; i++) {
  await p.waitForTimeout(2000);
  if (await p.locator('loom-chat-panel button', { hasText: /^(Go|Allow)$/ }).count()) { cards++; await p.screenshot({ path: `${shots}A1-card.png` }); break; }
  const busy = /Working|Starting/i.test(await p.locator('loom-chat-panel header').innerText());
  if (!busy && i > 3) { await p.waitForTimeout(4000); if (!/Working|Starting/i.test(await p.locator('loom-chat-panel header').innerText())) break; } // a "finish it" round may follow
}
ok(cards === 0, 'a question that only reads gets no Go card');
const links = p.locator('loom-chat-panel a[href^="#/open/"], loom-chat-panel a[href^="#/preview/"]');
const said = await p.locator('loom-chat-panel').innerText();
ok(!/ยังไม่ได้(เปิด|เช็ก|เช็ค|ตรวจ|ดู)|ถ้า(อยาก|ต้องการ)[^\n]{0,60}บอก|บอก(ผม|ฉัน)(ได้|นะ)|let me know|if you want/i.test(said.split('finish the job').pop()), 'the last answer does not stop halfway');
ok(await links.count() > 0, `the answer links a page (${await links.count()})`);
await p.locator('loom-chat-panel').screenshot({ path: `${shots}A2-answer.png` });
if (await links.count()) {
  const href = await links.first().getAttribute('href');
  const want = href.startsWith('#/preview/') ? '' : decodeURIComponent(href.replace('#/open/', ''));
  console.log(`     first link: ${href}`);
  await links.first().click();
  await p.waitForTimeout(6000);
  ok((await p.evaluate(() => location.hash)).startsWith('#/preview'), 'clicking it opens Preview');
  const src = await p.evaluate(() => document.querySelector('webview')?.getAttribute('src') ?? '');
  ok(want ? src.includes(want.split('?')[0]) : /[?&]pt=.*&ac=/.test(src), `Preview shows it (${src.slice(0, 140)})`);
  await p.screenshot({ path: `${shots}A3-preview.png` });
}
await app.close();
console.log(problems.length ? `${problems.length} problems:\n${problems.join('\n')}` : 'no problems');
process.exit(problems.length ? 1 : 0);
