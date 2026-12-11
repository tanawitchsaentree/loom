// Loom works a project out by itself (electron/project-detect.cjs), with real clicks: a Next.js repo
// with no loom.project.json gets its own menu, no workspace or shared-link checks, no red refresh bar,
// a "What Loom understood" card and a working Save; claim-management keeps everything it has.
import { execSync } from 'node:child_process';
const FX = '/tmp/loom-fx-next';
execSync(`rm -rf ${FX} && mkdir -p "${FX}/app/about" "${FX}/app/claims/[id]" && cd ${FX} && git init -q`);
execSync(`cd ${FX} && printf '%s' '{"name":"acme-portal","scripts":{"dev":"next dev -p 3100","lint":"next lint"},"dependencies":{"next":"15.0.0","react":"19.0.0","@mui/material":"6.0.0"},"devDependencies":{"tailwindcss":"4.0.0"}}' > package.json && touch app/page.tsx app/about/page.tsx "app/claims/[id]/page.tsx" && printf 'Design: https://www.figma.com/design/AbCdEfGhIjKlMn/Acme-Portal\\n' > README.md && git add -A && for m in "ACME-12 start" "ACME-13 x" "fix ACME-14"; do git -c user.email=a@b -c user.name=t commit -q --allow-empty -m "$m"; done`);
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const problems = [];
async function open(repo, tag) {
  const ud = `/tmp/loom-detect-${tag}-${Date.now()}`; mkdirSync(ud, { recursive: true });
  writeFileSync(`${ud}/loom-machine.json`, JSON.stringify({ repo }));
  const app = await _electron.launch({ executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`, args: [`--user-data-dir=${ud}`, dir], env: { HOME: process.env.HOME, PATH: process.env.PATH, USER: process.env.USER } });
  const p = await app.firstWindow(); p.on('pageerror', e => problems.push(`${tag}: ${e}`));
  await p.waitForTimeout(2500);
  const menu = (await p.locator('nav.loom-side a').allInnerTexts()).map(s => s.split('\n')[0].trim()).filter(Boolean);
  await p.locator('nav.loom-side a', { hasText: 'Machine' }).first().click().catch(() => {});
  await p.waitForTimeout(1500);
  const card = await p.locator('loom-understood').innerText().catch(() => '(no card)');
  await p.waitForTimeout(4000);
  const banner = await p.locator('[data-refresh-failed]').count();
  const checks = await p.locator('main ol li').allInnerTexts();
  const side = await p.locator('nav.loom-side').innerText();
  await p.screenshot({ path: `/tmp/loom-detect-${tag}.png` });
  await p.evaluate(() => document.documentElement.classList.add('dark')); await p.waitForTimeout(600);
  await p.screenshot({ path: `/tmp/loom-detect-${tag}-dark.png` });
  return { app, p, menu, card, banner, checks: checks.map(c => c.split('\n')[0]), side };
}
const n = await open('/tmp/loom-fx-next', 'next');
console.log('NEXT menu:', n.menu.join(' | ')); console.log(n.card);
if (!/Next\.js/.test(n.card)) problems.push('next: card does not say Next.js');
if (n.menu.includes('Workspace')) problems.push('next: Workspace shown with nothing behind it');
console.log('NEXT checks:', n.checks.join(' | '));
if (n.banner) problems.push('next: red refresh bar shown');
if (n.checks.some(c => /Workspace data|Shared link|Company GitHub/.test(c))) problems.push('next: Machine checks things the project does not have');
if (/Shared link/.test(n.side)) problems.push('next: Shared link card with no shared link');
if (!n.menu.includes('Figma')) problems.push('next: no Figma page although a Figma file is linked');
await n.p.locator('nav.loom-side a', { hasText: 'Figma' }).first().click(); await n.p.waitForTimeout(1200);
const pick = await n.p.locator('loom-figma-pick').innerText().catch(() => '');
if (!/Acme Portal/.test(pick)) problems.push(`next: Figma page does not offer the linked file (${pick.slice(0, 80)})`);
await n.p.screenshot({ path: '/tmp/loom-detect-figma-pick.png' });
await n.p.getByRole('button', { name: 'Use as Kit' }).first().click(); await n.p.waitForTimeout(1500);
const saved = existsSync(`${FX}/loom.project.json`) ? JSON.parse((await import('node:fs')).readFileSync(`${FX}/loom.project.json`, 'utf8')) : null;
if (saved?.figma?.kit !== 'AbCdEfGhIjKlMn') problems.push('next: Use as Kit did not save the Kit');
if (await n.p.locator('loom-figma-pick').count()) problems.push('next: Figma page still asks after the Kit was picked');
await n.p.screenshot({ path: '/tmp/loom-detect-figma-after.png' });
rmSync(`${FX}/loom.project.json`, { force: true });
await n.p.reload(); await n.p.waitForTimeout(2500); // the file was removed behind Loom's back
await n.p.locator('nav.loom-side a', { hasText: 'Machine' }).first().click(); await n.p.waitForTimeout(1500);
await n.p.getByRole('button', { name: 'Save as the project file' }).click(); await n.p.waitForTimeout(1200);
if (!existsSync('/tmp/loom-fx-next/loom.project.json')) problems.push('next: save did not write the file');
await n.p.getByRole('button', { name: "Add Loom's checks" }).click(); await n.p.waitForTimeout(2500);
for (const f of ['scripts/loom/scan.mjs', 'scripts/loom/escape-hatches.mjs', 'scripts/loom/where.mjs', '.loom/escape-hatches.json', '.githooks/pre-commit']) if (!existsSync(`${FX}/${f}`)) problems.push(`next: checks install did not write ${f}`);
if (await n.p.getByRole('button', { name: "Add Loom's checks" }).count()) problems.push('next: still offers to add the checks after adding them');
await n.p.screenshot({ path: '/tmp/loom-detect-checks.png' });
await n.app.close();
const c = await open('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management', 'claims');
console.log('CLAIMS menu:', c.menu.join(' | ')); console.log('CLAIMS checks:', c.checks.join(' | '));
if (!c.checks.some(c => /Workspace/.test(c))) problems.push('claims: lost its workspace check');
if (!/Shared link/.test(c.side)) problems.push('claims: lost its Shared link card');
if (/Save as the project file/.test(c.card)) problems.push('claims: offers to save over an existing file');
await c.app.close();
rmSync('/tmp/loom-fx-next/loom.project.json', { force: true });
console.log(problems.length ? problems.join('\n') : 'no problems'); process.exit(problems.length ? 1 : 0);
