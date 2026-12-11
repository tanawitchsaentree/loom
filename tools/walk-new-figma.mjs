// A new project from a Figma link, with real clicks: the project menu takes the link, Loom makes the
// folder (git, README with the link, loom.project.json with the file as the Kit), opens it, and the
// build room starts with the brief. The folder goes to /tmp (LOOM_NEW_PARENT), never ~/Downloads.
// The room is closed at once, so this costs at most a cent.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const parent = '/tmp/loom-new-figma'; rmSync(parent, { recursive: true, force: true }); mkdirSync(parent, { recursive: true });
const ud = `/tmp/loom-newfig-ud-${Date.now()}`; mkdirSync(ud, { recursive: true });
writeFileSync(`${ud}/loom-machine.json`, JSON.stringify({ repo: '/tmp/loom-fx-next' }));
const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const app = await _electron.launch({ executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`, args: [`--user-data-dir=${ud}`, dir], env: { HOME: process.env.HOME, PATH: process.env.PATH, USER: process.env.USER, LOGNAME: process.env.LOGNAME, LOOM_NEW_PARENT: parent } });
const p = await app.firstWindow(); p.on('pageerror', (e) => problems.push(`pageerror: ${e}`));
await p.waitForTimeout(2500);
await p.locator('header button', { hasText: 'loom-fx-next' }).first().click().catch(() => p.locator('[aria-haspopup], button').filter({ hasText: 'loom-fx-next' }).first().click());
await p.waitForTimeout(500);
await p.locator('[data-new-figma]').fill('https://www.figma.com/design/ZyXwVuTsRqPo12/Travel-App?node-id=3-4');
await p.screenshot({ path: '/tmp/loom-new-figma-menu.png' });
await p.getByRole('button', { name: 'Create' }).click();
await p.waitForTimeout(3000);
const dest = `${parent}/travel-app`;
ok(existsSync(`${dest}/.git`), 'the folder is a git repo');
const cfg = existsSync(`${dest}/loom.project.json`) ? JSON.parse(readFileSync(`${dest}/loom.project.json`, 'utf8')) : {};
ok(cfg.figma?.kit === 'ZyXwVuTsRqPo12' && cfg.figma?.kitName === 'Travel App', 'the Figma file is the Kit');
ok(/figma\.com\/design\/ZyXwVuTsRqPo12/.test(readFileSync(`${dest}/README.md`, 'utf8')), 'README links the file');
const head = (await p.locator('header').allInnerTexts()).join(' ');
ok(/travel-app/.test(head), `Loom switched to the new project (${head.replace(/\s+/g, ' ').slice(0, 80)})`);
const chat = await p.locator('body').innerText();
ok(/Build Travel App from Figma/.test(chat), 'the build room opened');
await p.screenshot({ path: '/tmp/loom-new-figma-room.png' });
await app.close();
console.log(problems.length ? `${problems.length} problems:\n${problems.join('\n')}` : 'no problems');
process.exit(problems.length ? 1 : 0);
