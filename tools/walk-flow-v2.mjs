// User flow v2 with real clicks and real Claude runs (a few cents each) on the prototype repo
// (LOOM_PROTOTYPE_REPO). Builds the map of the work if there is none, then analyses the tickets given
// (default: a dashboard with roles, one with a flow map, a document), checks each file and screen.
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const req = createRequire(import.meta.url);
const { checkDomain, checkTicket } = req('../console/electron/flow-schema.cjs');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
const REPO = process.env.LOOM_PROTOTYPE_REPO || '/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management';
const KEYS = (process.env.KEYS || 'BMPCC-22395,BMPCC-22666,BMPCC-22635').split(',');
const FLOWS = `${REPO}/docs/ux/flows`;
const EM = String.fromCharCode(0x2014);
const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const app = await _electron.launch({
  executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`,
  args: ['--user-data-dir=/tmp/loom-flow-ud', dir],
  env: { HOME: process.env.HOME, PATH: process.env.PATH, LOOM_PROTOTYPE_REPO: REPO },
});
const p = await app.firstWindow();
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
await p.waitForTimeout(1500);
const state = () => p.locator('[data-flow-v2]').getAttribute('data-state');
const until = async (fn, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await p.waitForTimeout(1000); } return false; };
const openFlowTab = async (key) => {
  await p.locator('nav.loom-side a', { hasText: 'Tickets' }).first().click();
  await p.waitForTimeout(500);
  await p.evaluate((k) => { location.hash = `#/tickets/${k}`; }, key);
  await p.locator('.loom-tab', { hasText: 'User flow' }).click();
  await p.waitForSelector('[data-flow-v2]', { timeout: 15000 });
  await until(async () => (await state()) !== null, 10000);
};

await openFlowTab(KEYS[0]);
if ((await state()) === 'needs-domain') {
  await p.screenshot({ path: `${shots}F0-needs-domain.png` });
  await p.click('[data-flow-build-domain]');
  ok(await until(async () => (await state()) === 'analysing', 10000), 'Build the map shows its steps while it runs');
  await p.waitForTimeout(3000);
  await p.screenshot({ path: `${shots}F1-building.png` });
  ok(await until(async () => !['analysing', 'needs-domain'].includes(await state()), 600000), 'the map is built');
  if ((await state()) === 'failed') console.log(`     failed: ${await p.locator('[data-flow-failed]').innerText()}`);
}
ok(existsSync(`${FLOWS}/domain.json`) && checkDomain(JSON.parse(readFileSync(`${FLOWS}/domain.json`, 'utf8'))).length === 0, 'domain.json is there and passes the checks');
if (!existsSync(`${FLOWS}/domain.json`)) { await app.close(); process.exit(1); }
const domain = JSON.parse(readFileSync(`${FLOWS}/domain.json`, 'utf8'));
console.log(`     map: ${domain.stages.length} stages, ${domain.stages.reduce((n, s) => n + s.steps.length, 0)} steps, $${domain.costUsd}`);

for (const [i, key] of KEYS.entries()) {
  await openFlowTab(key);
  const s0 = await state();
  if (s0 === 'not-analysed' || s0 === 'stale' || process.env.AGAIN) {
    await p.screenshot({ path: `${shots}F${i + 2}a-${key}-before.png` });
    await p.click(s0 === 'stale' ? '[data-flow-update]' : s0 === 'not-analysed' ? '[data-flow-analyse]' : '[data-flow-reanalyse]');
    ok(await until(async () => (await state()) === 'analysing', 10000), `${key}: Analyse shows its steps`);
    ok(await until(async () => (await state()) !== 'analysing', 400000), `${key}: the analysis finished`);
  }
  const s1 = await state();
  const fail = s1 === 'failed' ? await p.locator('[data-flow-failed]').innerText() : '';
  ok(['analysed', 'no-flow', 'needs-answers'].includes(s1), `${key}: state is ${s1}${fail ? `: ${fail}` : ''}`);
  const f = `${FLOWS}/${key}.json`;
  if (existsSync(f)) {
    const a = JSON.parse(readFileSync(f, 'utf8'));
    ok(checkTicket(a, domain).length === 0, `${key}: the file passes the checks (kind ${a.kind}, ${a.anchors.length} anchors, ${a.flows.length} flows, ${a.gaps?.length ?? 0} gaps, $${a.costUsd})`);
    ok(await p.locator('[data-flow-map] [data-lit]').count() === new Set(a.anchors.map((x) => x.step)).size, `${key}: the map lights the anchored steps`);
    if (a.flows.length) ok(await p.locator('loom-flow-canvas [data-node]').count() > 0, `${key}: its flow is drawn`);
    ok(!JSON.stringify(a).includes(EM), `${key}: no em dash`);
  }
  await p.screenshot({ path: `${shots}F${i + 2}b-${key}.png`, fullPage: true });
}

// The designer's change is kept apart from Claude's answer.
await openFlowTab(KEYS[0]);
if (existsSync(`${FLOWS}/${KEYS[0]}.json`)) {
  await p.click('[data-flow-edit]');
  const kindSel = p.locator('[data-flow-editor] select').first();
  await kindSel.selectOption('visual');
  await p.waitForTimeout(1200);
  const o = JSON.parse(readFileSync(`${FLOWS}/${KEYS[0]}.json`, 'utf8')).overrides;
  ok(o?.kind === 'visual', 'changing the kind is saved as an override');
  ok((await p.locator('[data-flow-kind]').innerText()).includes('Visual'), 'the screen shows the designer kind');
  await p.screenshot({ path: `${shots}F9-edit.png` });
  await p.getByText("Back to Claude's answer").click();
  await p.waitForTimeout(1200);
  ok(!JSON.parse(readFileSync(`${FLOWS}/${KEYS[0]}.json`, 'utf8')).overrides?.kind, 'back to Claude answer clears it');
}
await app.close();
console.log(problems.length ? `${problems.length} problems:\n${problems.join('\n')}` : 'no problems');
process.exit(problems.length ? 1 : 0);
