// A real small change in a throwaway clone (LOOM_PROTOTYPE_REPO, default /tmp/cm-copy), with real clicks
// (~$1): the room shows Claude's checklist ticking live, then a Done card that says whether it checked
// the page and what is still open. The Go card is pressed like a person would.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
const REPO = process.env.LOOM_PROTOTYPE_REPO || '/tmp/cm-copy';
if (execSync('git remote get-url origin', { cwd: REPO }).toString().trim().startsWith('http')) { console.log('Use a throwaway clone whose origin is a folder.'); process.exit(2); }
const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const app = await _electron.launch({
  executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`,
  args: [`--user-data-dir=/tmp/loom-done-ud-${Date.now()}`, dir],
  env: { HOME: process.env.HOME, PATH: process.env.PATH, USER: process.env.USER, LOGNAME: process.env.LOGNAME, LOOM_PROTOTYPE_REPO: REPO, LOOM_DEFAULT_CAP: '2' },
});
const p = await app.firstWindow();
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
await p.waitForTimeout(2000);
await p.evaluate(() => { location.hash = '#/tickets/BMPCC-22635'; });
await p.waitForTimeout(1500);
await p.click('[data-more-header]'); await p.waitForTimeout(300); await p.click('[data-ask-header]');
const box = p.locator('loom-chat-panel textarea');
await box.waitFor();
await box.fill('เปลี่ยนข้อความใต้หัว FNOL acknowledgement ในแผงให้สั้นลงเหลือประโยคเดียว แล้วเช็กบนหน้าให้ด้วย');
await box.press('Enter');
let sawTodos = false;
let ticked = false;
for (let i = 0; i < 300; i++) {
  await p.waitForTimeout(2000);
  const go = p.locator('loom-chat-panel button', { hasText: /^(Go|Allow)$/ });
  if (await go.count()) await go.first().click();
  if (await p.locator('[data-todos]').count()) {
    if (!sawTodos) await p.locator('loom-chat-panel').screenshot({ path: `${shots}D1-todos.png` });
    sawTodos = true;
    ticked ||= (await p.locator('[data-todos] .line-through').count()) > 0;
  }
  if (await p.locator('[data-done-checked], [data-done-open]').count() && !/Working|Starting|Waiting/i.test(await p.locator('loom-chat-panel header').innerText())) break;
}
await p.waitForTimeout(3000);
ok(sawTodos, 'the room showed a checklist');
ok(ticked, 'its steps were ticked as it went');
const checked = await p.locator('[data-done-checked]').last().innerText().catch(() => '');
ok(!!checked, `the Done card says how it was checked: "${checked.trim()}"`);
await p.locator('loom-chat-panel').screenshot({ path: `${shots}D2-done.png` });
await app.close();
console.log(problems.length ? `${problems.length} problems:\n${problems.join('\n')}` : 'no problems');
process.exit(problems.length ? 1 : 0);
