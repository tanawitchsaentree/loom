// Cost, the way a person meets it (real clicks and keys). Spends a few cents of real Claude time.
//  1. A small Ask command in a test repo: a ledger line appears, its split adds up to the total within 1%,
//     and the result card gets its one-line cost strip, which opens.
//  2. A very low limit: the command stops at the limit, shown as a stop (amber), not a problem (red).
//  3. The Cost page shows the history read from Claude Code's transcripts (Outside Loom rows), the Figma card,
//     and a row opens into its split. Today shows "This week".
//  4. With the real prototype folder: a ticket's Cost tab.
// Run after `npm run build` in console/:  node tools/walk-cost.mjs
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
const UD = '/tmp/loom-test-cost';
const REPO = '/tmp/loom-cost-walk-repo';
execSync(`rm -rf ${UD} ${REPO} && mkdir -p ${REPO} && cd ${REPO} && git init -q && printf '# Test\\nA tiny repo for walk-cost.\\n' > README.md && git add . && git -c user.email=t@t -c user.name=t commit -qm init`);

const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const launch = (env) => _electron.launch({
  executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`,
  args: [`--user-data-dir=${UD}`, dir], env: { ...process.env, ...env },
});
const watch = (p) => {
  p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) problems.push(`console: ${m.text().slice(0, 200)}`); });
};
const ledger = () => { try { return fs.readFileSync(`${UD}/loom-cost.jsonl`, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
const sum = (by) => Object.values(by ?? {}).reduce((a, b) => a + b, 0);

let app = await launch({ LOOM_PROTOTYPE_REPO: REPO });
let p = await app.firstWindow();
watch(p);
await p.waitForSelector('loom-root main');
await p.setViewportSize({ width: 1600, height: 1000 }).catch(() => {});

// 1. A small Ask command
await p.locator('header button', { hasText: 'Claude' }).click();
await p.waitForSelector('loom-chat-panel');
await p.locator('loom-chat-panel button', { hasText: 'New conversation' }).first().click();
const box = p.locator('loom-chat-panel textarea');
await box.click();
await box.fill('Answer with only the word ok. Do not use any tools.');
await p.keyboard.press('Enter');
const strip = p.locator('[data-cost-strip]').first();
await strip.waitFor({ timeout: 120000 }).catch(() => {});
ok(await strip.isVisible(), 'the result card has a cost strip');
const rows1 = ledger();
ok(rows1.length === 1, `one ledger line (${rows1.length})`);
const r1 = rows1[0];
if (r1) {
  ok(r1.usd > 0 && !r1.estimated, `the line has the SDK total ($${r1.usd.toFixed(4)})`);
  ok(Math.abs(sum(r1.by) - r1.usd) <= r1.usd * 0.01 + 1e-9, `its split adds up within 1% (${sum(r1.by).toFixed(5)} vs ${r1.usd.toFixed(5)})`);
  ok(r1.kind === 'ask' && r1.src === 'loom', `kind ${r1.kind}, from ${r1.src}`);
}
const line = (await strip.innerText()).replace(/\s+/g, ' ');
ok(/\$\d+\.\d\d est\./.test(line) || /under \$0\.01 est\./.test(line), `strip reads "${line.slice(0, 60)}"`);
await strip.locator('button').first().click();
await p.waitForTimeout(400);
ok(await strip.locator('ul li').count() > 0, 'the strip opens into the split');
await p.locator('loom-chat-panel').screenshot({ path: `${shots}CO1-result-strip.png` });
await p.locator('[data-cost-meter]').click();
await p.waitForTimeout(300);
ok(await p.locator('[data-cost-cap]').count() === 6, 'the meter opens with the limit choices');
await p.screenshot({ path: `${shots}CO2-meter.png` });
await p.keyboard.press('Escape');

// 2. A very low limit stops it as a stop, not a problem
await p.evaluate(() => {
  const rooms = JSON.parse(localStorage.getItem('loom:rooms') ?? '[]');
  rooms[0].cap = 0.0001;
  localStorage.setItem('loom:rooms', JSON.stringify(rooms));
  location.reload();
});
await p.waitForSelector('loom-root main');
await p.locator('header button', { hasText: 'Claude' }).click().catch(() => {});
await p.waitForSelector('loom-chat-panel textarea');
await p.locator('loom-chat-panel textarea').fill('Write three short lines about the sea.');
await p.keyboard.press('Enter');
const stop = p.locator('[data-budget-stop]');
await stop.waitFor({ timeout: 120000 }).catch(() => {});
ok(await stop.isVisible(), 'a very low limit shows the budget stop card');
const red = await p.locator('loom-chat-panel .border-red-300').count();
ok(red === 0, `and no red problem card (${red})`);
const rows2 = ledger();
ok(rows2.at(-1)?.outcome === 'budget-stop', `the ledger line says ${rows2.at(-1)?.outcome}`);
await p.locator('loom-chat-panel').screenshot({ path: `${shots}CO3-budget-stop.png` });
await p.locator('header button', { hasText: 'Claude' }).click();

// 3. The Cost page with history
await p.locator('nav.loom-side a', { hasText: 'Cost' }).click();
await p.waitForSelector('loom-cost');
await p.waitForFunction(() => !document.querySelector('loom-cost')?.textContent?.includes('Reading history'), null, { timeout: 120000 }).catch(() => {});
await p.waitForTimeout(800);
await p.locator('[data-cost-tiles] button', { hasText: 'This month' }).click();
await p.waitForTimeout(300);
const tableRows = await p.locator('[data-cost-row]').count();
ok(tableRows > 1, `the table lists commands (${tableRows})`);
ok(await p.locator('[data-cost-table]', { hasText: 'Outside Loom' }).count() > 0, 'history from outside Loom is there');
ok(await p.locator('[data-cost-figma]').isVisible(), 'the Figma card is there');
await p.screenshot({ path: `${shots}CO4-cost-page.png` });
await p.locator('[data-cost-figma]').scrollIntoViewIfNeeded();
await p.screenshot({ path: `${shots}CO5-cost-figma.png` });
// sort by cost: the column header, not a row whose prompt happens to say "cost"
await p.locator('[data-cost-table]').getByRole('button', { name: 'Cost', exact: true }).click();
await p.locator('[data-cost-row]').first().click();
await p.waitForTimeout(400);
ok(await p.locator('[data-cost-table] loom-cost-strip ul li').count() > 0, 'a row opens into its split');
await p.locator('[data-cost-row]').first().scrollIntoViewIfNeeded();
await p.screenshot({ path: `${shots}CO6-cost-row.png` });
await p.locator('nav.loom-side a', { hasText: 'Today' }).click();
await p.waitForTimeout(500);
ok(await p.locator('[data-cost-week]').isVisible(), 'Today says what this week cost');
await app.close();

// 4. The real prototype folder: a ticket's Cost tab
app = await launch({});
p = await app.firstWindow();
watch(p);
await p.waitForSelector('loom-root main');
await p.evaluate(() => { location.hash = '#/tickets/BMPCC-22395'; });
const tab = p.locator('.loom-tab', { hasText: 'Cost' });
await tab.first().waitFor({ timeout: 20000 }).catch(() => {});
if (await tab.count()) {
  await tab.click();
  // History is read a few seconds after start; the tab fills in when it lands.
  await p.locator('[data-ticket-cost] loom-cost-strip').first().waitFor({ timeout: 60000 }).catch(() => {});
  ok(await p.locator('[data-ticket-cost]').isVisible(), 'the ticket has a Cost tab');
  const n = await p.locator('[data-ticket-cost] loom-cost-strip').count();
  ok(n > 0, `it lists what was spent on BMPCC-22395 (${n} commands)`);
  await p.screenshot({ path: `${shots}CO7-ticket-cost.png` });
} else ok(false, 'the ticket Cost tab is there');
await app.close();

console.log(problems.length ? `\n${problems.join('\n')}` : '\nno problems');
process.exit(problems.length ? 1 : 0);
