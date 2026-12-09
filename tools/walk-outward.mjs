// Paste feedback, Deploy the main link and Publish link, run for real with real clicks, on a throwaway
// clone (LOOM_PROTOTYPE_REPO, default /tmp/cm-copy) whose origin is a bare folder on this machine
// (/tmp/cm-origin.git). Every card Loom shows is pressed like a person would; nothing reaches GitHub.
// Real Claude runs: about $1 to $3 in all (LOOM_DEFAULT_CAP per run).
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
const REPO = process.env.LOOM_PROTOTYPE_REPO || '/tmp/cm-copy';
const ORIGIN = process.env.LOOM_TEST_ORIGIN || '/tmp/cm-origin.git';
const KEY = process.env.LOOM_TEST_TICKET || 'BMPCC-22395';
const ONLY = (process.env.ONLY || 'feedback,deploy,publish').split(',');
const sh = (c, cwd = REPO) => execSync(c, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
if (sh('git remote get-url origin') !== ORIGIN) { console.log(`${REPO} must have origin ${ORIGIN} (a bare folder), never GitHub.`); process.exit(2); }
const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const UD = `/tmp/loom-outward-ud-${Date.now()}`;
const app = await _electron.launch({
  executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`,
  args: [`--user-data-dir=${UD}`, dir],
  env: { HOME: process.env.HOME, PATH: process.env.PATH, USER: process.env.USER, LOGNAME: process.env.LOGNAME, LOOM_PROTOTYPE_REPO: REPO, LOOM_DEFAULT_CAP: process.env.LOOM_DEFAULT_CAP || '2' },
});
const p = await app.firstWindow();
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
await p.waitForTimeout(1500);
const note = (id) => (JSON.parse(readFileSync(`${REPO}/public/tickets/${KEY.toLowerCase()}.json`, 'utf8')).designNotes ?? []).find((n) => n.id === id);
const openTab = async (tab) => {
  // The Claude drawer sits over the page: close it first, as a person would.
  if (await p.locator('loom-chat-panel').isVisible().catch(() => false)) { await p.locator('header button', { hasText: 'Claude' }).first().click(); await p.waitForTimeout(400); }
  await p.evaluate((k) => { location.hash = `#/tickets/${k}`; }, KEY);
  await p.waitForTimeout(800);
  await p.locator('.loom-tab', { hasText: tab }).click();
  await p.waitForTimeout(500);
};
/** Press every card the room shows until it is done; returns the card words seen. */
const drive = async (label, maxMin = 20) => {
  const cards = [];
  const t0 = Date.now();
  let quiet = 0;
  while (Date.now() - t0 < maxMin * 60000) {
    const btn = p.locator('loom-chat-panel button', { hasText: /^(Yes, send it|Go|Allow|Go, build it)$/ });
    if (await btn.count()) {
      const card = (await btn.first().locator('xpath=ancestor::*[contains(@class,"loom-card") or contains(@class,"rounded")][1]').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160);
      cards.push(`${await btn.first().innerText()}: ${card}`);
      await p.screenshot({ path: `${shots}O-${label}-card${cards.length}.png` });
      await btn.first().click();
      quiet = 0;
    }
    const busy = await p.evaluate(() => /Working|Starting|Waiting/i.test(document.querySelector('loom-chat-panel header')?.textContent ?? ''));
    quiet = busy ? 0 : quiet + 1;
    if (quiet >= 3) break;
    await p.waitForTimeout(2000);
  }
  console.log(`     ${label}: ${Math.round((Date.now() - t0) / 1000)} s, cards: ${cards.length ? cards.join(' | ') : 'none'}`);
  await p.screenshot({ path: `${shots}O-${label}-done.png` });
  return cards;
};
const sendInBox = async (text) => {
  const box = p.locator('loom-chat-panel textarea');
  await box.click();
  await box.fill(text);
  await box.press('Enter');
};

if (ONLY.includes('feedback')) {
  const head0 = sh('git rev-parse HEAD');
  const target = (JSON.parse(readFileSync(`${REPO}/public/tickets/${KEY.toLowerCase()}.json`, 'utf8')).designNotes ?? []).find((n) => n.status === 'waiting');
  await openTab('Decisions');
  await p.click('[data-paste-feedback]');
  await p.waitForSelector('[data-task-waiting]', { timeout: 10000 });
  await sendInBox(`Feedback from the BA in Teams today: ${target.id} is confirmed as written. The other notes are still open.`);
  await drive('feedback');
  const n = note(target.id);
  ok(n?.status === 'confirmed', `${target.id} is confirmed (status ${n?.status})`);
  ok(/BA/.test(n?.decidedBy ?? '') && !n?.provisional, `decided by the BA, no provisional left (${n?.decidedBy})`);
  const others = (JSON.parse(readFileSync(`${REPO}/public/tickets/${KEY.toLowerCase()}.json`, 'utf8')).designNotes ?? []).filter((x) => x.id !== target.id && x.status !== 'waiting' && x.decidedAt === new Date().toISOString().slice(0, 10));
  ok(others.length === 0, 'no other note was decided');
  ok(sh(`git log --oneline ${head0}..HEAD`).length > 0, 'the change is committed');
}

if (ONLY.includes('deploy')) {
  await openTab('Versions');
  await p.click('[data-deploy]');
  const tip0 = (() => { try { return sh('git rev-parse gh-pages', ORIGIN); } catch { return ''; } })();
  const cards = await drive('deploy', 30);
  const pagesTip = () => { try { return sh('git rev-parse gh-pages', ORIGIN); } catch { return ''; } };
  ok(pagesTip() && pagesTip() !== tip0, 'the deploy had landed when the room said Done');
  ok(cards.some((c) => /push|deploy|leave/i.test(c)), 'the outward card asked before anything left');
  ok(sh('git rev-parse HEAD') === sh('git rev-parse main', ORIGIN), 'main reached origin');
  ok(!sh('git ls-tree -r --name-only gh-pages', ORIGIN).split('\n').includes('workspace/jira.json'), 'jira.json is not in what was deployed');
}

if (ONLY.includes('publish')) {
  await openTab('Versions');
  const reg = () => JSON.parse(readFileSync(`${REPO}/public/workspace/versions.json`, 'utf8'));
  const before = (reg().versions ?? []).filter((v) => v.ticket === KEY).length;
  await p.click('[data-freeze-presented]');
  await p.fill('[data-freeze-summary]', 'Walk test: frozen to try Publish link');
  await p.click('[data-freeze-go]');
  const t0 = Date.now();
  await p.waitForSelector('[data-freeze-form]', { state: 'detached', timeout: 400000 }); // it commits, through the repo's gate
  console.log(`     freeze took ${Math.round((Date.now() - t0) / 1000)} s (commit and the repo gate)`);
  const vs = (reg().versions ?? []).filter((v) => v.ticket === KEY);
  ok(vs.length === before + 1, `a new Presented version is recorded (v${vs.at(-1)?.version})`);
  await p.waitForTimeout(1000);
  const newest = vs.at(-1)?.version;
  const rows = await p.locator('[data-versions] [data-version]').evaluateAll((els) => els.map((e) => `${e.getAttribute('data-version')}:${e.querySelector('[data-publish]') ? 'pub' : '-'}`));
  console.log(`     version rows on screen: ${rows.join(' ')}`);
  ok(rows[0] === `${newest}:pub`, `the list shows v${newest} first, with Publish link`);
  const pub = p.locator(`[data-version="${newest}"] [data-publish]`);
  ok(await pub.count() >= 1, 'Publish link is offered for it');
  if (await pub.count()) {
    await pub.first().click(); // newest first: the version just frozen
    const cards = await drive('publish', 30);
    ok(cards.length > 0, 'the outward card asked first');
    const v = (reg().versions ?? []).filter((x) => x.ticket === KEY).at(-1);
    ok(v?.published === true, `v${v?.version} is marked published`);
    const slug = `v/${KEY.toLowerCase()}-v${v?.version}/`;
    ok(sh('git ls-tree -r --name-only gh-pages', ORIGIN).split('\n').some((f) => f.startsWith(slug)), `${slug} is on the deploy branch`);
  }
}
await app.close();
console.log(problems.length ? `${problems.length} problems:\n${problems.join('\n')}` : 'no problems');
process.exit(problems.length ? 1 : 0);
