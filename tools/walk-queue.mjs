// Typing while Claude works, with real clicks and two short real runs (~$0.15): the box is never
// locked, what you send waits as "Next" above it, and goes on its own when the run ends; Send now
// stops the run and sends it at once.
import { createRequire } from 'node:module';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
const REPO = process.env.LOOM_PROTOTYPE_REPO || '/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management';
const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const app = await _electron.launch({
  executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`,
  args: [`--user-data-dir=/tmp/loom-queue-ud-${Date.now()}`, dir],
  env: { HOME: process.env.HOME, PATH: process.env.PATH, USER: process.env.USER, LOGNAME: process.env.LOGNAME, LOOM_PROTOTYPE_REPO: REPO },
});
const p = await app.firstWindow();
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
await p.waitForTimeout(2000);
await p.evaluate(() => { location.hash = '#/tickets/BMPCC-22635'; });
await p.waitForTimeout(1500);
await p.click('[data-more-header]'); await p.waitForTimeout(300); await p.click('[data-ask-header]');
const box = p.locator('loom-chat-panel textarea');
await box.waitFor();
const busy = async () => /Working|Starting/i.test(await p.locator('loom-chat-panel header').innerText());
const you = () => p.locator('loom-chat-panel .ml-8').count();

// 1. Queue while it works, sent on its own.
await box.fill('อ่านไฟล์ ticket นี้แล้วสรุปทุก case ทีละข้อ');
await box.press('Enter');
await p.waitForTimeout(2500);
ok(await busy(), 'Claude is working');
ok(await box.isEnabled(), 'the box stays open while it works');
await box.fill('แล้ว case ไหนอยู่หน้า Claim overview บ้าง ตอบสั้นๆ');
await box.press('Enter');
await p.waitForTimeout(500);
ok(await p.locator('[data-queued]').isVisible(), 'the second message waits as Next above the box');
await p.locator('loom-chat-panel').screenshot({ path: `${shots}Q1-queued.png` });
const before = await you();
for (let i = 0; i < 120 && (await p.locator('[data-queued]').count()); i++) await p.waitForTimeout(2000);
await p.waitForTimeout(1500);
ok(!(await p.locator('[data-queued]').count()) && (await you()) === before + 1, 'it went on its own when the first run ended');
for (let i = 0; i < 90 && (await busy()); i++) await p.waitForTimeout(2000);

// 2. Send now stops the run and sends.
await box.fill('อ่าน docs/ux/bmpcc-22635.md ทั้งไฟล์แล้วสรุปยาวๆ');
await box.press('Enter');
await p.waitForTimeout(3000);
await box.fill('หยุดก่อน ตอบแค่ว่า ticket นี้ชื่ออะไร');
await box.press('Enter');
await p.waitForTimeout(300);
await p.click('[data-send-now]');
for (let i = 0; i < 30 && (await p.locator('[data-queued]').count()); i++) await p.waitForTimeout(1000);
ok(!(await p.locator('[data-queued]').count()), 'Send now stops the run and sends at once');
for (let i = 0; i < 90 && (await busy()); i++) await p.waitForTimeout(2000);
await p.waitForTimeout(1500);
await p.locator('loom-chat-panel').screenshot({ path: `${shots}Q2-sent-now.png` });
await app.close();
console.log(problems.length ? `${problems.length} problems:\n${problems.join('\n')}` : 'no problems');
process.exit(problems.length ? 1 : 0);
