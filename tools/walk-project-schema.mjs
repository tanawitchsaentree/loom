// Loom draws what the project has (loom.project.json, electron/project-config.cjs), with real clicks:
// the blank template (no Figma Kit, no shared link) gets no Figma page and no shared link in Preview;
// claim-management gets both, its personas and its work streams. No code differs between the two.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
const TEMPLATE = new URL('../templates/prototype', import.meta.url).pathname;
const CM = process.env.LOOM_PROTOTYPE_REPO || '/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management';
const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };

async function open(repo, tag) {
  const ud = `/tmp/loom-schema-${tag}-${Date.now()}`;
  mkdirSync(ud, { recursive: true });
  writeFileSync(`${ud}/loom-machine.json`, JSON.stringify({ repo }));
  const app = await _electron.launch({ executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`, args: [`--user-data-dir=${ud}`, dir], env: { HOME: process.env.HOME, PATH: process.env.PATH, USER: process.env.USER, LOGNAME: process.env.LOGNAME } });
  const p = await app.firstWindow();
  p.on('pageerror', (e) => problems.push(`${tag} pageerror: ${String(e).slice(0, 160)}`));
  await p.waitForTimeout(2500);
  const menu = await p.locator('nav.loom-side a').allInnerTexts();
  await p.locator('nav.loom-side a', { hasText: 'Preview' }).first().click();
  await p.waitForTimeout(1500);
  await p.locator('button[aria-label="Pick the case"]').first().click().catch(() => undefined);
  await p.waitForTimeout(500);
  const sources = await p.locator('select option').allInnerTexts().catch(() => []);
  ok(sources.length > 0, `${tag}: the case picker opened (${sources.length} options)`);
  await p.screenshot({ path: `${shots}S-${tag}.png` });
  return { app, p, menu: menu.join(' | '), sources: sources.join(' | ') };
}

const t = await open(TEMPLATE, 'template');
ok(!/Figma/.test(t.menu), `template: no Figma page (menu: ${t.menu.replace(/\s+/g, ' ').slice(0, 120)})`);
ok(!/Shared link/.test(t.sources), 'template: no shared link offered in Preview');
await t.app.close();

const c = await open(CM, 'claims');
ok(/Figma/.test(c.menu), 'claim-management: the Figma page is there');
ok(/Shared link/.test(c.sources), 'claim-management: the shared link is offered');
ok(/Tobias Grau/.test(c.sources), 'claim-management: its personas are offered');
await c.p.locator('nav.loom-side a', { hasText: 'Today' }).first().click();
await c.p.waitForTimeout(1500);
ok(/Workspace for BA and design/.test(await c.p.locator('main').innerText()), 'claim-management: Today shows its work streams');
await c.app.close();
console.log(problems.length ? `${problems.length} problems:\n${problems.join('\n')}` : 'no problems');
process.exit(problems.length ? 1 : 0);
