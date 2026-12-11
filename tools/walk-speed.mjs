// The speed budget (docs/architecture/loom-v2.md), measured like a person feels it, with real runs
// (~$0.05): time from Enter to the first word and to Done for a first and a follow-up message, how long
// the window is blocked by saving, and how many saves one answer causes. SPEED_JSON=1 prints JSON.
import { createRequire } from 'node:module';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const REPO = process.env.LOOM_PROTOTYPE_REPO || '/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management';
const BUDGET = { firstWordMs: Number(process.env.BUDGET_FIRST ?? 2000) };
const app = await _electron.launch({
  executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`,
  args: [`--user-data-dir=/tmp/loom-speed-ud-${Date.now()}`, dir],
  env: { HOME: process.env.HOME, PATH: process.env.PATH, USER: process.env.USER, LOGNAME: process.env.LOGNAME, LOOM_PROTOTYPE_REPO: REPO },
});
const p = await app.firstWindow();
await p.waitForTimeout(2500);
// Count saves and the time they block the window.
await p.evaluate(() => {
  const w = window;
  w.__saves = { n: 0, ms: 0, bytes: 0 };
  const orig = Storage.prototype.setItem;
  Storage.prototype.setItem = function (k, v) { const t = performance.now(); orig.call(this, k, v); if (String(k).startsWith('loom:rooms')) { w.__saves.n++; w.__saves.ms += performance.now() - t; w.__saves.bytes = String(v).length; } };
  w.__longTasks = 0;
  new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__longTasks += e.duration; }).observe({ type: 'longtask', buffered: false });
});
await p.evaluate(() => { location.hash = '#/tickets/BMPCC-22395'; });
await p.waitForTimeout(1500);
await p.click('[data-more-header]'); await p.waitForTimeout(300); await p.click('[data-ask-header]');
const box = p.locator('loom-chat-panel textarea');
await box.waitFor();
const ask = async (q) => {
  // Wait until the room is idle (Done), so this message is not queued behind the last one.
  for (let i = 0; i < 600 && /Working|Starting|Waiting/i.test(await p.locator('loom-chat-panel header').innerText()); i++) await p.waitForTimeout(100);
  const answers0 = await p.locator('loom-chat-panel loom-chat-answer').count();
  await box.pressSequentially(q.slice(0, 3), { delay: 120 }); // typing starts the session (prewarm)
  await box.fill(q);
  await p.waitForTimeout(Number(process.env.THINK_MS ?? 1500)); // a person reading what they typed
  const costs0 = await p.locator('loom-chat-panel [data-cost-strip]').count();
  const t0 = Date.now();
  await box.press('Enter');
  let first = 0;
  for (let i = 0; i < 1200; i++) {
    await p.waitForTimeout(50);
    if (!first && (await p.locator('loom-chat-panel loom-chat-answer').count()) > answers0) first = Date.now() - t0;
    if (first && (await p.locator('loom-chat-panel [data-cost-strip]').count()) > costs0) break;
  }
  return { firstWordMs: first, doneMs: Date.now() - t0 };
};
const cold = await ask('ตอบคำเดียว: OK');
const warm = await ask('ตอบคำเดียวอีกครั้ง: OK');
const saves = await p.evaluate(() => ({ ...window.__saves, longTaskMs: Math.round(window.__longTasks) }));
await p.screenshot({ path: '/tmp/speed.png' }).catch(() => undefined);
await app.close();
const out = { cold, warm, saves: { count: saves.n, blockedMs: Math.round(saves.ms), lastBytes: saves.bytes }, longTaskMs: saves.longTaskMs };
if (process.env.SPEED_JSON) console.log(JSON.stringify(out));
else {
  console.log(`first message:  first word ${cold.firstWordMs} ms, done ${cold.doneMs} ms`);
  console.log(`second message: first word ${warm.firstWordMs} ms, done ${warm.doneMs} ms`);
  console.log(`saves: ${out.saves.count} writes, ${out.saves.blockedMs} ms blocked, ${out.saves.lastBytes} bytes each; long tasks ${out.longTaskMs} ms`);
}
const slow = warm.firstWordMs > BUDGET.firstWordMs;
console.log(slow ? `FAIL second message first word over ${BUDGET.firstWordMs} ms` : 'ok   within the first-word budget');
process.exit(slow ? 1 : 0);
