// Cheap runs (docs/cheap-runs.md), the way a person meets them, with real clicks. Spends real money
// (about $0.01 for the Figma part, a few cents for the room).
//  1. Figma page > Claim overview > Match the prototype > Go: Loom runs measure, fit-run, the Kit update,
//     the read-back, diff, stamp and picture by itself. Pass = zero Claude turns (ledger kind figma-build,
//     loomOnly), the card shows the picture, link and count, and claim-management is left as it was.
//  2. A 10-message room in the real repo (Ask mode): every command's largest context stays under 60k,
//     and the first command's base is recorded.
//  3. Fresh start: after a quiet spell longer than the idle limit (shortened to 45 s for the test), the next
//     message starts a fresh session with the brief ("Picked up from the brief" shows), and Claude still
//     knows a word said earlier.
// Run after `npm run build` in console/:  node tools/walk-cheap.mjs [figma|room]
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
const REPO = '/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management';
const { _electron } = createRequire(`${REPO}/package.json`)('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
const UD = '/tmp/loom-test-cheap';
fs.rmSync('/tmp/loom-test-cheap', { recursive: true, force: true });
fs.mkdirSync(UD, { recursive: true });
const IDLE = 45000;
const only = process.argv[2];
const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const ledger = () => { try { return fs.readFileSync(`${UD}/loom-cost.jsonl`, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
const briefs = () => { try { return JSON.parse(fs.readFileSync(`${UD}/loom-briefs.json`, 'utf8')); } catch { return {}; } };
const status = () => execSync('git status --porcelain', { cwd: REPO, encoding: 'utf8' }).trim();
const before = status();
const app = await _electron.launch({ executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`, args: [`--user-data-dir=${UD}`, dir], env: { ...process.env, LOOM_PROTOTYPE_REPO: REPO, LOOM_IDLE_MS: String(IDLE) } });
const p = await app.firstWindow();
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) problems.push(`console: ${m.text().slice(0, 200)}`); });
await p.waitForSelector('loom-root main');
await p.setViewportSize({ width: 1600, height: 1000 }).catch(() => {});
// The panel can stay in the page while it slides away, so ask whether it is on screen, then let it settle.
const panelOpen = async (open) => {
  const is = await p.locator('loom-chat-panel').first().isVisible().catch(() => false);
  if (is !== open) await p.locator('header button', { hasText: 'Claude' }).click();
  await p.waitForTimeout(500);
};

if (only !== 'room') {
  await p.locator('nav.loom-side a', { hasText: 'Figma' }).click();
  await p.waitForSelector('loom-figma');
  await p.locator('loom-figma button', { hasText: 'Claim overview' }).first().click();
  const match = p.locator('[data-match]');
  await match.waitFor({ timeout: 15000 }).catch(() => {});
  ok(await match.isVisible(), 'Claim overview has a "Match the prototype" button');
  await p.screenshot({ path: `${shots}CH1-match-button.png` });
  const t0 = Date.now();
  await match.click();
  const go = p.locator('loom-chat-panel button', { hasText: /^Go$/ }).last();
  await go.waitFor({ timeout: 20000 }).catch(() => {});
  ok(await go.isVisible(), 'one Go card');
  await p.locator('loom-chat-panel').screenshot({ path: `${shots}CH2-go-card.png` });
  await go.click();
  await p.waitForFunction(() => { const c = [...document.querySelectorAll('[data-figma-job]')].at(-1); return c && c.getAttribute('data-state') !== 'running'; }, null, { timeout: 600000 }).catch(() => {});
  const secs = Math.round((Date.now() - t0) / 1000);
  const card = p.locator('[data-figma-job]').last();
  const state = await card.getAttribute('data-state');
  ok(state === 'ok', `the job finished at the baseline (${state}, ${secs} s)`);
  await p.waitForTimeout(1500);
  ok(await card.locator('img').count() === 1, 'the card shows the Figma picture');
  ok(await card.locator('a[href*="figma.com/design/EjNi6o8f17n4Xg9CbKpQ8N"]').count() > 0, 'and a link into the Kit');
  const goCards = await p.locator('loom-chat-panel button', { hasText: /^Go$/ }).count();
  ok(goCards <= 1, `no second card (${goCards})`);
  const row = ledger().find((r) => r.kind === 'figma-build');
  ok(!!row && row.turns === 0 && row.figma?.loomOnly === true, `ledger: figma-build, ${row?.turns} Claude turns, Loom only ${row?.figma?.loomOnly}`);
  ok(!!row && row.usd < 0.05, `it cost $${row?.usd?.toFixed(4)}`);
  ok(status() === before, `claim-management is left as it was (${status() || 'clean'})`);
  await card.scrollIntoViewIfNeeded().catch(() => {});
  await card.screenshot({ path: `${shots}CH3-figma-job.png` });
  console.log(`     Figma job: ${secs} s, $${row?.usd?.toFixed(4)}, via ${row?.figma?.via}`);
  await panelOpen(false);
}

if (only !== 'figma') {
  await p.locator('nav.loom-side a', { hasText: 'Today' }).click();
  await panelOpen(true);
  await p.waitForSelector('loom-chat-panel');
  // The header's new-room button (icon with a label) is there whether a room is open or not.
  await p.locator('loom-chat-panel').getByRole('button', { name: 'New conversation' }).first().click();
  const box = p.locator('loom-chat-panel textarea');
  const commands = () => ledger().filter((r) => r.kind !== 'brief' && r.kind !== 'figma-build');
  const say = async (text) => {
    const n = commands().length;
    await box.click(); await box.fill(text); await p.keyboard.press('Enter');
    for (let i = 0; i < 360 && commands().length <= n; i++) await p.waitForTimeout(500);
    await p.waitForTimeout(800);
    return commands().at(-1);
  };
  const rows = [];
  rows.push(await say('Remember this code word for later: PELICAN. Reply with only: noted. Do not use any tools.'));
  for (let i = 2; i <= 10; i++) rows.push(await say(`Reply with only the number ${i}. Do not use any tools.`));
  const ctx = rows.map((r) => r?.ctx);
  console.log('     context per command (first/median/max, k tokens):', ctx.map((c) => (c ? `${Math.round(c.first / 1000)}/${Math.round(c.median / 1000)}/${Math.round(c.max / 1000)}` : '-')).join('  '));
  console.log('     cost per command:', rows.map((r) => (r ? r.usd.toFixed(4) : '-')).join(' '));
  ok(rows.every((r) => r?.ctx), 'every command recorded its context');
  ok(rows.every((r) => (r?.ctx?.max ?? 1e9) < 60000), `every command stayed under 60k (largest ${Math.max(...ctx.map((c) => c?.max ?? 0))})`);
  ok(rows[0]?.ctx?.fresh === true, `the base of a fresh session is recorded (${rows[0]?.ctx?.first})`);
  // The brief is written after each command; wait for one that came after the last command.
  for (let i = 0; i < 90 && !Object.values(briefs()).some((b) => b.brief && b.briefAt >= (b.lastAt ?? 0)); i++) await p.waitForTimeout(1000);
  const b = Object.values(briefs()).find((x) => x.brief);
  ok(!!b && /PELICAN/i.test(b.brief), 'the brief kept the code word');
  console.log(`     brief: ${b?.brief?.length ?? 0} characters`);
  const quiet = IDLE + 5000 - (Date.now() - (b?.lastAt ?? Date.now()));
  if (quiet > 0) await p.waitForTimeout(quiet);
  const r11 = await say('What was the code word I asked you to remember? Reply with only the word. Do not use any tools.');
  const picked = p.locator('[data-picked]');
  ok(await picked.count() > 0, '"Picked up from the brief" shows');
  ok(r11?.ctx?.fresh === true, `the 11th command started fresh (first turn ${r11?.ctx?.first})`);
  const last = await p.locator('loom-chat-answer').last().innerText();
  ok(/PELICAN/i.test(last), `Claude still knows the word ("${last.trim().slice(0, 40)}")`);
  if (await picked.count()) { await picked.last().locator('button').click(); await p.waitForTimeout(300); }
  await p.locator('loom-chat-panel').screenshot({ path: `${shots}CH4-picked-up.png` });
  const all = ledger();
  console.log(`     room: $${commands().reduce((a, r) => a + r.usd, 0).toFixed(4)} for ${commands().length} commands, briefs $${all.filter((r) => r.kind === 'brief').reduce((a, r) => a + r.usd, 0).toFixed(4)}`);
  await panelOpen(false);
  await p.locator('nav.loom-side a', { hasText: 'Cost' }).click();
  await p.waitForSelector('[data-cost-context]', { timeout: 20000 }).catch(() => {});
  ok(await p.locator('[data-cost-base]').isVisible(), 'the Cost page shows Base context');
  await p.locator('[data-cost-context]').scrollIntoViewIfNeeded().catch(() => {});
  await p.screenshot({ path: `${shots}CH5-cost-context.png` });
}
await app.close();
for (const x of problems) console.log('problem:', x);
console.log(problems.length ? `${problems.length} problem(s)` : 'no problems');
process.exit(problems.length ? 1 : 0);
