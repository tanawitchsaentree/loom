// Versions and ideas from Loom, with real clicks, on a throwaway clone (LOOM_PROTOTYPE_REPO, default
// /tmp/cm-copy with no remote): Freeze as Presented (tag and commit), Freeze as Final refused while notes
// wait (naming them), Propose idea (branch), Merge after seeing what it brings, Reject with a reason.
// The real repo's versions.json and tags are checked before and after: they must not change.
import { createRequire } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
const REPO = process.env.LOOM_PROTOTYPE_REPO || '/tmp/cm-copy';
const REAL = '/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management';
const KEY = 'BMPCC-22395';
if (!existsSync(`${REPO}/.git`) || execSync('git remote', { cwd: REPO }).toString().trim()) { console.log(`${REPO} must be a throwaway clone with no remote.`); process.exit(2); }
const sh = (c, cwd = REPO) => execSync(c, { cwd, stdio: 'pipe' }).toString().trim();
const realBefore = { reg: readFileSync(`${REAL}/public/workspace/versions.json`, 'utf8'), tags: sh('git tag -l "proto/*"', REAL) };
const reg = () => JSON.parse(readFileSync(`${REPO}/public/workspace/versions.json`, 'utf8'));
const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const waitResult = async (p, ms = 240000) => { await p.waitForSelector('[data-version-result]', { timeout: ms }); return p.locator('[data-version-result]').innerText(); };

const app = await _electron.launch({ executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`, args: [`--user-data-dir=/tmp/loom-versions-ud-${Date.now()}`, dir], env: { ...process.env, LOOM_PROTOTYPE_REPO: REPO } });
const p = await app.firstWindow();
await p.setViewportSize?.({ width: 1440, height: 900 });
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
await p.waitForTimeout(1500);
await p.evaluate((k) => { location.hash = `#/tickets/${k}`; }, KEY);
await p.locator('.loom-tab', { hasText: 'Versions' }).click();
await p.waitForSelector('[data-versions]');

// Final is refused while notes wait, and says which.
ok(await p.locator('[data-freeze-final]').isDisabled(), 'Freeze as Final is off while notes wait');
ok(/Waiting for the BA: AN-1/.test(await p.locator('[data-final-why]').innerText()), 'and names the notes');
ok(await p.locator('[data-deploy]').count() === 1, 'Deploy the main link is its own button');

// Freeze as Presented.
const n0 = reg().versions.filter((v) => v.ticket === KEY).length;
await p.locator('[data-freeze-presented]').click();
await p.locator('[data-freeze-summary]').fill('Dashboard with Claude calls for the BA review');
await p.screenshot({ path: `${shots}VR1-freeze-form.png` });
await p.locator('[data-freeze-go]').click();
let r = await waitResult(p);
console.log(`     ${r.replace(/\s+/g, ' ')}`);
const v = reg().versions.filter((x) => x.ticket === KEY);
ok(v.length === n0 + 1 && v.at(-1).status === 'Presented', `a new Presented version (v${v.at(-1)?.version})`);
ok(sh(`git tag -l "proto/${KEY}/v${v.at(-1)?.version}"`) !== '', 'its tag exists');
ok(sh('git log -1 --format=%s').startsWith(`chore: ${KEY} freeze as Presented`), 'versions.json is committed');
ok(await p.locator(`[data-version="${v.at(-1)?.version}"]`).count() === 1, 'the tab shows it');
await p.screenshot({ path: `${shots}VR2-frozen.png` });

// Propose an idea, then build one commit on it (as Claude would), then merge after the preview.
await p.locator('.loom-tab', { hasText: 'Ideas' }).click();
await p.locator('[data-propose]').click();
await p.locator('[data-propose-title]').fill('Team queue row on top');
await p.locator('[data-propose-source]').fill('Design review, 09-12');
await p.locator('[data-propose-go]').click();
r = await waitResult(p);
const idea = reg().proposals.filter((x) => x.ticket === KEY).at(-1);
ok(idea?.status === 'open' && sh(`git branch --list ${idea.branch}`) !== '', `the idea has its branch (${idea?.id}, ${idea?.branch})`);
sh(`git checkout -q ${idea.branch} && echo "<!-- idea note -->" >> docs/ux/${KEY.toLowerCase()}.md && git -c core.hooksPath=/dev/null commit -qam "docs: ${idea.id} note" && git checkout -q main`);
await p.waitForTimeout(800);
await p.locator(`[data-idea="${idea.id}"] [data-merge]`).click();
await p.waitForSelector('[data-merge-preview] [data-merge-go], [data-merge-preview] [data-merge-blocked]', { timeout: 30000 });
const pv = await p.locator('[data-merge-preview]').innerText();
ok(/Merging brings 1 commit/.test(pv), 'the merge shows what it brings first');
await p.screenshot({ path: `${shots}VR3-merge-preview.png` });
await p.locator('[data-merge-go]').click();
r = await waitResult(p);
ok(reg().proposals.find((x) => x.id === idea.id)?.status === 'merged', `${idea.id} merged`);
ok(/Merge P-/.test(sh('git log -3 --format=%s')), 'main has the merge commit');

// Reject another idea with a reason.
await p.locator('[data-propose]').click();
await p.locator('[data-propose-title]').fill('Bigger chart on top');
await p.locator('[data-propose-go]').click();
await waitResult(p);
const idea2 = reg().proposals.filter((x) => x.ticket === KEY).at(-1);
await p.locator(`[data-idea="${idea2.id}"] [data-reject]`).click();
await p.locator('[data-reject-reason]').fill('Not in scope for this PI');
await p.locator('[data-reject-go]').click();
await waitResult(p);
ok(reg().proposals.find((x) => x.id === idea2.id)?.status === 'rejected', `${idea2.id} rejected with its reason`);
await p.screenshot({ path: `${shots}VR4-ideas.png` });
await app.close();

const realAfter = { reg: readFileSync(`${REAL}/public/workspace/versions.json`, 'utf8'), tags: sh('git tag -l "proto/*"', REAL) };
ok(realAfter.reg === realBefore.reg && realAfter.tags === realBefore.tags, 'the real repo\'s versions.json and tags did not change');
if (problems.length) { console.log(`\n${problems.length} problems`); for (const x of problems) console.log(' - ' + x); process.exit(1); }
console.log('\nno problems');
