// Sync, Clone and Push with real clicks, against throwaway repos in /tmp only (never a real remote).
//   1. Clone a folder remote from the Clone sheet (pasted address), Loom opens it.
//   2. A commit here shows "1 to push"; Push to the same branch through the sheet and its confirm.
//   3. Someone else pushes; "Check now" shows "1 to pull"; Pull moves this branch forward.
//   4. A remote treated as public blocks Jira data and a name, and the Push button stays off.
//   5. The project menu: roomy rows, nothing closer than 8px.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
const T = '/tmp/loom-walk-git';
const sh = (cmd, cwd = T) => execSync(cmd, { cwd, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } }).toString();

fs.rmSync(T, { recursive: true, force: true });
fs.mkdirSync(`${T}/ud`, { recursive: true });
sh('git init -q --bare -b main remote.git && git init -q --bare -b main pub.git');
sh(`git clone -q ${T}/remote.git seed`);
sh('git commit -q --allow-empty -m "feat: first" && git push -q origin main', `${T}/seed`);
fs.mkdirSync(`${T}/seed/public/workspace`, { recursive: true });
fs.writeFileSync(`${T}/seed/public/workspace/versions.json`, JSON.stringify({ versions: [], proposals: [] }));
sh('git add -A && git commit -q -m "chore: workspace" && git push -q origin main', `${T}/seed`);
fs.writeFileSync(`${T}/ud/loom-machine.json`, JSON.stringify({ repo: `${T}/seed` }));

const problems = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) problems.push(what); };
const launch = async () => {
  const app = await _electron.launch({
    executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`,
    args: [`--user-data-dir=${T}/ud`, dir],
    env: { ...process.env, LOOM_PROTOTYPE_REPO: '', LOOM_TEST_PUBLIC_REMOTE: 'pub' },
  });
  const p = await app.firstWindow();
  p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) problems.push(`console: ${m.text().slice(0, 200)}`); });
  await p.setViewportSize?.({ width: 1440, height: 900 });
  await p.waitForTimeout(1800);
  return { app, p };
};

let { app, p } = await launch();

// 5. The project menu
await p.locator('header .loom-pill', { hasText: 'seed' }).first().click();
await p.waitForSelector('[data-projects]');
await p.waitForTimeout(300);
const box = await p.locator('[data-projects]').boundingBox();
await p.screenshot({ path: `${shots}GT1-project-menu.png`, clip: { x: box.x - 8, y: box.y - 8, width: box.width + 16, height: box.height + 16 } });
const gaps = await p.evaluate(() => {
  const rows = [...document.querySelectorAll('[data-projects] .loom-project-row, [data-projects] .loom-project-action')];
  const r = rows.map((e) => e.getBoundingClientRect());
  const texts = rows.map((e) => [...e.querySelectorAll('span.block, span.min-w-0')].map((s) => s.getBoundingClientRect()).filter((b) => b.height));
  const out = [];
  for (let i = 1; i < texts.length; i++) {
    const prev = texts[i - 1].reduce((m, b) => Math.max(m, b.bottom), 0);
    const next = texts[i].reduce((m, b) => Math.min(m, b.top), Infinity);
    if (prev && next < Infinity) out.push(Math.round(next - prev));
  }
  return { heights: r.map((b) => Math.round(b.height)), gaps: out, width: Math.round(document.querySelector('[data-projects]').getBoundingClientRect().width) };
});
console.log('menu', JSON.stringify(gaps));
check(gaps.gaps.every((g) => g >= 8), `project menu: text of one row is at least 8px from the next (${gaps.gaps.join(', ')})`);
check(gaps.width >= 320 && gaps.width <= 360, `project menu is ${gaps.width}px wide`);
await p.keyboard.press('Escape');

// 1. Clone from a pasted address
await p.evaluate(() => { location.hash = '#/sync/clone'; });
await p.waitForSelector('[data-clone-sheet]');
await p.fill('[data-clone-address]', `${T}/remote.git`);
await p.waitForSelector('[data-clone-found]', { timeout: 8000 });
await p.fill('[data-clone-parent]', T);
await p.fill('[data-clone-name]', 'mine');
await p.waitForTimeout(400);
await p.screenshot({ path: `${shots}GT2-clone-address.png` });
await p.click('[data-clone-go]');
await p.waitForSelector('[data-clone-result]', { timeout: 30000 });
check(fs.existsSync(`${T}/mine/.git`), 'cloned into /tmp/loom-walk-git/mine');
await p.waitForTimeout(2500); // Loom opens the new project (the window reloads)
await p.waitForSelector('[data-sync-machine]', { timeout: 15000 });
check((await p.locator('header .loom-pill', { hasText: 'mine' }).count()) > 0, 'the cloned project is now the open project');
check((await p.locator('[data-first-run]').count()) > 0, 'first steps of the new project show on Sync');
await p.screenshot({ path: `${shots}GT3-sync-after-clone.png` });

// 2. A commit here, then push it through the sheet
fs.writeFileSync(`${T}/mine/note.md`, 'A note from the walk\n');
sh('git add -A && git commit -q -m "docs: a note"', `${T}/mine`);
await p.click('[data-sync-fetch]');
await p.waitForSelector('[data-remote="origin"] [data-ahead]', { timeout: 15000 });
check((await p.locator('[data-remote="origin"] [data-ahead]').innerText()).includes('1 to push'), 'origin shows 1 to push');
await p.click('[data-remote="origin"] [data-push-here]');
await p.waitForSelector('[data-push-sheet] [data-push-count]', { timeout: 10000 });
check((await p.locator('[data-push-count]').innerText()).includes('1 commit'), 'push sheet lists 1 commit');
await p.screenshot({ path: `${shots}GT4-push-sheet.png` });
await p.click('[data-push-go]');
await p.waitForSelector('[data-push-confirm]');
await p.screenshot({ path: `${shots}GT5-push-confirm.png` });
await p.click('[data-push-now]');
await p.waitForSelector('[data-push-result]', { timeout: 30000 });
await p.screenshot({ path: `${shots}GT6-push-done.png` });
const remoteHead = sh(`git --git-dir=${T}/remote.git log -1 --format=%s main`).trim();
check(remoteHead === 'docs: a note', `the folder remote has the pushed commit (${remoteHead})`);
await p.click('[data-push-result] button');

// 3. Someone else pushes; check; pull
sh(`git clone -q ${T}/remote.git other`);
sh('git commit -q --allow-empty -m "feat: from someone else" && git push -q origin main', `${T}/other`);
await p.click('[data-sync-fetch]');
await p.waitForSelector('[data-remote="origin"] [data-behind]', { timeout: 15000 });
check((await p.locator('[data-remote="origin"] [data-behind]').innerText()).includes('1 to pull'), 'origin shows 1 to pull');
await p.screenshot({ path: `${shots}GT7-behind.png` });
await p.click('[data-remote="origin"] [data-pull]');
await p.waitForSelector('[data-sync-note]', { timeout: 20000 });
const head = sh('git log -1 --format=%s', `${T}/mine`).trim();
check(head === 'feat: from someone else', `pull moved this branch forward (${head})`);

// 4. A public destination blocks Jira data and a name
sh(`git remote add pub ${T}/pub.git`, `${T}/mine`);
fs.writeFileSync(`${T}/mine/public/workspace/jira.json`, JSON.stringify({ issues: [{ key: 'X-1', assignee: 'Doe, Jane (Org)' }] }));
fs.writeFileSync(`${T}/mine/notes.md`, 'Asked Jane Doe about it\n');
sh('git add -A && git commit -q -m "docs: notes"', `${T}/mine`);
await p.click('[data-sync-fetch]');
await p.waitForTimeout(1500);
await p.click('[data-sync-push-open]');
await p.waitForSelector('[data-push-sheet]');
await p.click('[data-dest="pub"]');
await p.waitForSelector('[data-push-guard]', { timeout: 10000 });
const guard = await p.locator('[data-push-guard]').innerText();
check(/jira\.json/.test(guard) && /name from Jira/.test(guard), 'public guard lists jira.json and the name');
check(await p.locator('[data-push-go]').isDisabled(), 'Push stays off while something is blocked');
await p.screenshot({ path: `${shots}GT8-public-guard.png` });
check(!sh(`git --git-dir=${T}/pub.git log --all --oneline 2>/dev/null || true`).trim(), 'nothing reached the public remote');

// The connect step shows only when it is needed (a private GitHub.com repo with no sign-in on this machine)
await p.evaluate(() => { location.hash = '#/sync/clone'; });
await p.waitForSelector('[data-clone-sheet]');
await p.fill('[data-clone-address]', 'github.com/loom-walk-test-nobody/not-a-real-repo-4821');
await p.waitForSelector('[data-clone-notfound]', { timeout: 15000 });
const ghSignedIn = await p.evaluate(() => window.loom.git.hosts().then((h) => h.github));
if (!ghSignedIn) {
  await p.waitForSelector('[data-clone-connect]', { timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(800);
  check((await p.locator('[data-clone-connect]').count()) > 0, 'GitHub.com is not signed in here, so the connect step shows, with the command and Run in terminal');
} else console.log('     GitHub.com is signed in here, so no connect step is needed');
await p.screenshot({ path: `${shots}GT9-clone-connect.png` });

// Clipping: nothing in the sheet or the page sticks out of the window
const out = await p.evaluate(() => [...document.querySelectorAll('[data-clone-sheet] *, [data-sync] *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 0.5 || r.left < -0.5); }).length);
check(out === 0, `nothing sticks out of the window (${out})`);

await app.close();
await new Promise((r) => setTimeout(r, 500));
if (problems.length) { console.log(`\n${problems.length} problem(s):\n${problems.join('\n')}`); process.exit(1); }
console.log('\nno problems');
