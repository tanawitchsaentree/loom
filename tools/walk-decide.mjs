// Let Claude decide and build, with real clicks, on a throwaway clone (LOOM_PROTOTYPE_REPO, default
// /tmp/cm-copy with no remote). Copy questions; one real Claude run capped at $1 (LOOM_DEFAULT_CAP)
// with its Go card; the notes get provisional choices with commits; Paste feedback readies the box.
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
const REPO = process.env.LOOM_PROTOTYPE_REPO || '/tmp/cm-copy';
const KEY = process.env.LOOM_TEST_TICKET || 'BMPCC-22395';
const CAP = process.env.LOOM_DEFAULT_CAP || '1';
const UD = `/tmp/loom-decide-ud-${Date.now()}`;
if (!existsSync(`${REPO}/.git`) || execSync('git remote', { cwd: REPO }).toString().trim()) { console.log(`${REPO} must be a throwaway clone with no remote.`); process.exit(2); }
const notes = () => JSON.parse(readFileSync(`${REPO}/public/tickets/${KEY.toLowerCase()}.json`, 'utf8')).designNotes ?? [];
const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const head0 = execSync('git rev-parse --short HEAD', { cwd: REPO }).toString().trim();
const waiting0 = notes().filter((n) => n.status === 'waiting' && !n.provisional).length;

const app = await _electron.launch({ executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`, args: [`--user-data-dir=${UD}`, dir], env: { ...process.env, LOOM_PROTOTYPE_REPO: REPO, LOOM_DEFAULT_CAP: CAP } });
const p = await app.firstWindow();
await p.setViewportSize?.({ width: 1440, height: 900 });
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
await p.waitForTimeout(1500);
await p.evaluate((k) => { location.hash = `#/tickets/${k}`; }, KEY);
await p.locator('.loom-tab', { hasText: 'Decisions' }).click();
await p.waitForSelector('[data-decide-actions]');
ok((await p.locator('[data-decide-all]').innerText()).includes(String(waiting0)), `the button counts the ${waiting0} undecided notes`);
await p.click('[data-more-header]'); await p.waitForTimeout(300);
ok(await p.locator('[data-decide-header]').count() === 1, 'the ticket header More menu has Let Claude decide');
await p.keyboard.press('Escape');
await p.screenshot({ path: `${shots}DC1-decisions.png` });

// Copy questions for the BA.
await p.locator('[data-copy-questions]').click();
const qs = await app.evaluate(({ clipboard }) => clipboard.readText());
ok(/^BMPCC-\d+ .*design question/.test(qs) && /\n1\. /.test(qs), 'Copy questions gives a numbered list');
console.log(`     ${qs.split('\n').slice(0, 3).join(' / ').slice(0, 160)}`);

// One real run, capped.
const t0 = Date.now();
await p.locator('[data-decide-all]').click();
await p.waitForSelector('loom-chat-panel', { timeout: 10000 });
const go = p.locator('loom-chat-panel button', { hasText: /^Go$/ });
await go.first().waitFor({ timeout: 300000 }).catch(() => undefined);
ok(await go.count() >= 1, 'one Go card before the first change');
await p.screenshot({ path: `${shots}DC2-go-card.png` });
if (await go.count()) await go.first().click();
// Until the room is done (or stopped at the cap): the room's state line leaves Working.
const done = () => p.evaluate(() => {
  const t = document.querySelector('loom-chat-panel header')?.textContent ?? '';
  return !/Working|Starting|Waiting/i.test(t);
});
for (let i = 0; i < 900 && !(await done()); i++) await p.waitForTimeout(2000);
await p.waitForTimeout(3000);
const secs = Math.round((Date.now() - t0) / 1000);
const ledger = existsSync(`${UD}/loom-cost.jsonl`) ? readFileSync(`${UD}/loom-cost.jsonl`, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((r) => r.kind !== 'brief') : [];
const usd = ledger.reduce((s, r) => s + (r.usd ?? 0), 0);
const decided = notes().filter((n) => n.provisional);
const stillWaiting = decided.every((n) => n.status === 'waiting');
const commits = execSync(`git log --oneline ${head0}..HEAD`, { cwd: REPO }).toString().trim().split('\n').filter(Boolean);
console.log(`     run: ${secs} s, $${usd.toFixed(3)}, ${decided.length} notes with Claude's call, ${commits.length} commits, outcome ${ledger.map((r) => r.outcome).join(',')}`);
for (const c of commits) console.log(`       ${c.slice(0, 150)}`);
ok(usd <= Number(CAP) * 1.05, `it stayed under the cap ($${usd.toFixed(3)} of $${CAP})`);
ok(decided.length > 0, 'notes got a provisional choice');
ok(stillWaiting, 'every decided note is still waiting (Final stays blocked)');
await p.screenshot({ path: `${shots}DC3-room.png` });

// The tab shows Claude's calls after a refresh of this ticket.
await p.locator('header button', { hasText: 'Claude' }).click().catch(() => undefined);
await p.evaluate((k) => { location.hash = `#/tickets/${k}`; }, KEY);
await p.locator(`[data-refresh="${KEY}"]`).click();
await p.waitForTimeout(6000);
await p.locator('.loom-tab', { hasText: 'Decisions' }).click();
await p.waitForTimeout(800);
const shown = await p.locator('[data-provisional]').count();
ok(shown === decided.length, `the cards show Claude's call (${shown} of ${decided.length})`);
if (decided.length) ok(/decided by Claude, waiting for the BA/.test(await p.locator('[data-decide-actions]').innerText()), 'and the count line');
await p.screenshot({ path: `${shots}DC4-claudes-calls.png` });

// Paste feedback readies the box (not sent: that would be a second paid run).
await p.locator('[data-paste-feedback]').click();
await p.waitForSelector('[data-task-waiting]', { timeout: 10000 }).catch(() => undefined);
ok(await p.locator('[data-task-waiting]').count() === 1, 'Paste feedback waits for the feedback in the Claude box');
await p.screenshot({ path: `${shots}DC5-paste-feedback.png` });
await app.close();
if (problems.length) { console.log(`\n${problems.length} problems`); for (const x of problems) console.log(' - ' + x); process.exit(1); }
console.log('\nno problems');
