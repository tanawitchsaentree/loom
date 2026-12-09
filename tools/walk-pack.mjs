// Checks Loom.app the way a person meets it: opened with the bare environment a Dock or Finder launch gets,
// the window shows the app (not blank, not Electron's own page), the Dock says Loom, closing the window and
// clicking the Dock icon again (a real `open -b`, which fires `activate`) brings a working window back, the
// terminal starts a shell (node-pty inside the packed app) and claude/git/node are found on PATH.
// Run after `npm run pack` in console/:  node tools/walk-pack.mjs [path/to/Loom.app]
import { createRequire } from 'node:module';
import { execFileSync, execSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const APP = process.argv[2] ?? `${homedir()}/Applications/Loom.app`;
const shots = new URL('../shots/pack/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });
const UD = '/tmp/loom-test-pack';
rmSync(UD, { recursive: true, force: true });

const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const plist = (k) => execFileSync('/usr/libexec/PlistBuddy', ['-c', `Print :${k}`, `${APP}/Contents/Info.plist`]).toString().trim();
ok(plist('CFBundleName') === 'Loom' && plist('CFBundleDisplayName') === 'Loom', 'the bundle is named Loom (what the Dock and menu bar show)');
ok(plist('CFBundleIdentifier') === 'dev.loom.console', 'own bundle id, not Electron\'s');
try { execFileSync('codesign', ['-v', APP]); ok(true, 'signature is valid'); } catch { ok(false, 'signature is valid'); }

const app = await _electron.launch({
  executablePath: `${APP}/Contents/MacOS/Loom`,
  args: [`--user-data-dir=${UD}`],
  env: { HOME: homedir(), PATH: '/usr/bin:/bin:/usr/sbin:/sbin' }, // what a Dock launch gets
});
const live = async (p, name) => {
  await p.waitForSelector('loom-root main', { timeout: 15000 }).catch(() => null);
  const shown = await p.evaluate(() => ({ main: !!document.querySelector('loom-root main'), text: document.body.innerText.trim().length, url: location.href }));
  ok(shown.main && shown.text > 40 && shown.url.includes('/Contents/Resources/app/dist/'), `${name}: the window shows Loom from inside the app (${shown.text} characters)`);
  await p.screenshot({ path: `${shots}${name}.png` });
};
let p = await app.firstWindow();
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
await live(p, '1-first-window');

const main = await app.evaluate(({ app }) => ({ name: app.getName(), packaged: app.isPackaged, path: process.env.PATH }));
ok(main.name === 'Loom' && main.packaged, 'running as the packaged app named Loom');
const which = (bin) => main.path.split(':').some((d) => { try { execFileSync('test', ['-x', `${d}/${bin}`]); return true; } catch { return false; } });
for (const bin of ['node', 'npm', 'git', 'claude']) ok(which(bin), `${bin} is on the app's PATH`);

// The terminal: node-pty has to load from the packed app and start the person's shell.
await p.keyboard.press('Control+`');
await p.waitForSelector('section.loom-term', { timeout: 8000 }).catch(() => null);
const end = Date.now() + 10000;
let prompt = '';
while (Date.now() < end && !prompt) { prompt = await p.evaluate(() => window.loomTermStats?.screen?.().text.trim() ?? '').catch(() => ''); if (!prompt) await p.waitForTimeout(100); }
ok(prompt.length > 0, `terminal starts a shell (${JSON.stringify(prompt.slice(-60))})`);
await p.screenshot({ path: `${shots}2-terminal.png` });
await p.keyboard.press('Control+`');

// Close the window (Command+W in the person's hands), then click the Dock icon: `open -b` on the running app.
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.close()));
await p.waitForEvent('close', { timeout: 5000 }).catch(() => null);
ok((await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)) === 0, 'window closed, app still running (Mac way)');
const next = app.waitForEvent('window', { timeout: 15000 });
execSync('open -b dev.loom.console');
p = await next.catch(() => null);
ok(!!p, 'clicking the Dock icon opens a new window');
if (p) await live(p, '3-after-dock-click');

await app.close();
rmSync(UD, { recursive: true, force: true });
console.log(problems.length ? problems.join('\n') : 'no problems');
process.exit(problems.length ? 1 : 0);
