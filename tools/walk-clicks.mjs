// Clicks every in-app link and every menu item the way a person does (no setting location.hash),
// and checks the app is still there and on the page the link names. Lesson from 2026-11-26:
// tests that only set the hash missed that a plain click on href="#/map" left the app.
import { createRequire } from 'node:module';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const app = await _electron.launch({
  executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`,
  args: ['--user-data-dir=/tmp/loom-test-ud', dir],
});
const p = await app.firstWindow();
const problems = [];
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
p.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 200)}`); });
await p.waitForTimeout(1500);
const home = p.url().split('#')[0];
const alive = async (what, expect) => {
  await p.waitForTimeout(400);
  const ok = await p.evaluate(() => !!document.querySelector('loom-root main'));
  const [url, hash] = [p.url().split('#')[0], await p.evaluate(() => location.hash)];
  const fine = ok && url === home && (!expect || hash === expect);
  console.log(`${fine ? 'ok  ' : 'FAIL'} ${what} -> ${hash || '(none)'}`);
  if (!fine) problems.push(`${what}: app=${ok} url=${url} hash=${hash} expected=${expect}`);
};
let clicks = 0;
for (const page of ['Today', 'Tickets', 'Screens', 'Preview', 'Compare', 'Workspace', 'Sync', 'Figma', 'Learn', 'Cost', 'Machine']) {
  await p.locator('nav.loom-side a', { hasText: page }).first().click();
  await alive(`menu ${page}`);
  if (page === 'Preview') continue; // links there leave to the prototype on purpose
  const hrefs = (await p.locator('main a[href^="#"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute('href')))])).slice(0, 12);
  for (const h of hrefs) {
    await p.locator('nav.loom-side a', { hasText: page }).first().click();
    await p.waitForTimeout(300);
    const link = p.locator(`main a[href="${h}"]`).first();
    if (!(await link.isVisible())) continue;
    await link.click();
    clicks++;
    await alive(`${page}: ${h}`, h);
  }
}
await app.close();
console.log(`${clicks} links clicked`);
console.log(problems.length ? problems.join('\n') : 'no problems');
process.exit(problems.length ? 1 : 0);
