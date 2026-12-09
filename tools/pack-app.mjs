#!/usr/bin/env node
// Builds Loom.app (macOS) so the Dock shows Loom with its own icon, and puts it in ~/Applications.
// Run from anywhere: `npm run pack` in console/, or `node tools/pack-app.mjs`. Add --no-install to keep it in console/release only.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONSOLE = path.join(ROOT, 'console');
const OUT = path.join(CONSOLE, 'release');
// @electron/packager lives in console/node_modules (a devDependency there), not next to this script.
const { packager } = await import(createRequire(path.join(CONSOLE, 'package.json')).resolve('@electron/packager'));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', cwd: CONSOLE, ...opts });

if (process.platform !== 'darwin') { console.error('Loom.app is built on a Mac only.'); process.exit(1); }

console.log('1/4 Building the screens');
run('npx', ['ng', 'build']);

console.log('2/4 Packing Loom.app');
rmSync(OUT, { recursive: true, force: true });
const [dir] = await packager({
  dir: CONSOLE,
  name: 'Loom',
  executableName: 'Loom',
  appBundleId: 'dev.loom.console',
  appCategoryType: 'public.app-category.developer-tools',
  icon: path.join(CONSOLE, 'build', 'icon.icns'),
  platform: 'darwin',
  arch: process.arch,
  out: OUT,
  overwrite: true,
  // Plain folders, no asar: node-pty, the Claude Code binary in the Agent SDK and the MCP client are
  // loaded from real files, and the person can still look inside if something goes wrong.
  asar: false,
  prune: true, // devDependencies (Angular CLI, Electron itself, Tailwind) stay out
  ignore: [/^\/src($|\/)/, /^\/\.angular($|\/)/, /^\/release($|\/)/, /^\/libs($|\/)/, /^\/public($|\/)/, /^\/tmp($|\/)/, /^\/\.vscode($|\/)/, /^\/tsconfig.*\.json$/, /^\/components\.json$/, /^\/angular\.json$/],
  extendInfo: { NSHumanReadableCopyright: 'Loom', LSApplicationCategoryType: 'public.app-category.developer-tools' },
});
const app = path.join(dir, 'Loom.app');
// Which Loom this is, so Loom.command can tell an app older than the code (after a git pull) and rebuild it.
let rev = 'unknown';
try { rev = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT }).toString().trim(); } catch { /* a ZIP download has no git */ }
writeFileSync(path.join(app, 'Contents', 'Resources', 'app', 'loom-build.txt'), `${rev}\n`);

console.log('3/4 Signing for this Mac (ad hoc; no Apple account needed)');
run('codesign', ['--force', '--deep', '--sign', '-', app]);

if (process.argv.includes('--no-install')) { console.log(`Done: ${app}`); process.exit(0); }

console.log('4/4 Putting Loom in ~/Applications');
const apps = path.join(homedir(), 'Applications');
mkdirSync(apps, { recursive: true });
const dest = path.join(apps, 'Loom.app');
if (existsSync(dest)) rmSync(dest, { recursive: true, force: true });
run('ditto', [app, dest]);
// Tell Launch Services about the new copy so the Dock and Spotlight show the right icon at once.
try { execFileSync('/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister', ['-f', dest]); } catch { /* the icon shows after the next login */ }
console.log(`Done: ${dest}`);
