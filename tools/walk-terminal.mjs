// Drives the built-in terminal the way a person does (real keys and mouse): open it, type, run a full-screen
// program, resize, tabs, interrupt, copy, exit, quit; and checks no shell is left running afterwards.
// Also measures keystroke-to-paint latency and the time from opening to the first prompt.
// Run after `npm run build` in console/:  node tools/walk-terminal.mjs
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const shots = new URL('../shots/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });
execSync('rm -rf /tmp/loom-test-term /tmp/loom-test-term2'); // a fresh profile: saved dock height and settings start from the defaults
const MARK = `loomwalk${process.pid}`; // sleep arguments carry this so leftovers are found by name
const t0 = Date.now();
const app = await _electron.launch({
  executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`,
  args: ['--user-data-dir=/tmp/loom-test-term', dir],
});
const mainPid = app.process().pid;
const p = await app.firstWindow();
const problems = [];
p.on('pageerror', (e) => problems.push(`pageerror: ${String(e).slice(0, 200)}`));
p.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 200)}`); });
await p.waitForSelector('loom-root main');
const startupMs = Date.now() - t0;
await p.evaluate(() => localStorage.setItem('loom.term.warm', '0')); // this walk checks the plain path; the last step checks the warm one
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const screen = () => p.evaluate(() => window.loomTermStats.screen());
const stats = () => p.evaluate(() => ({ ...window.loomTermStats, screen: undefined }));
const until = async (fn, what, ms = 8000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await fn(); if (v) return v; await p.waitForTimeout(40); }
  ok(false, `timeout: ${what}`);
  console.log('   screen was:', JSON.stringify((await screen()).text.trim().slice(-240)));
  return null;
};
const sees = (text, ms) => until(async () => (await screen()).text.includes(text), `screen shows "${text}"`, ms);
const run = async (cmd) => { await p.keyboard.type(cmd, { delay: 4 }); await p.keyboard.press('Enter'); };
const shot = (name) => p.screenshot({ path: `${shots}${name}.png` });
const shells = () => Number(execSync(`ps -axo ppid=,command= | grep -E "^ *${mainPid} .*(zsh|bash|fish)( -l)?$" | grep -v grep | wc -l`).toString().trim());

ok((await p.locator('button[title^="Terminal"]').count()) === 1, 'Terminal button is in the top bar');

// 1. open with Control + backtick
const tOpen = Date.now();
await p.keyboard.press('Control+`');
await p.waitForSelector('section.loom-term');
const first = await until(async () => (await screen()).text.trim().length > 0, 'first prompt', 8000);
ok(!!first, `prompt appears (${Date.now() - tOpen} ms after the key, includes loading the terminal code and starting the shell)`);
await p.waitForTimeout(300);
await shot('TM1-open');
ok(shells() === 1, 'one shell is running');

// 2. type a command, see the output
await run('echo loom-$((6*7))');
await sees('loom-42');
ok((await screen()).text.includes('loom-42'), 'typed command output shows');
await run('echo $TERM $COLORTERM $TERM_PROGRAM; pwd');
await sees('xterm-256color truecolor Loom');
const cwdLine = (await screen()).text.split('\n').filter((l) => l.startsWith('/')).pop();
ok(!!cwdLine && /claim-management$/.test(cwdLine), `starts in the project folder (${cwdLine})`);
await run('echo "$PATH" | tr : "\\n" | head -3; which node claude git');
await p.waitForTimeout(500);
const pathText = (await screen()).text;
ok(/\/(node|claude|git)\b/.test(pathText), 'login PATH finds node, claude and git');

// 3. colours: 256 and true colour sequences are accepted and drawn
await run(`printf '\\033[31mred\\033[32m green\\033[0m \\033[38;2;255;100;0mtruecolor\\033[0m \\033[1mbold\\033[0m \\e[4munder\\e[0m ✓ 日本語 😀\\n'`);
await sees('truecolor');
await shot('TM2-colours');

// 4. full-screen programs
await run('clear; vim -u NONE -N');
await until(async () => (await screen()).alt, 'vim switches to the alternate screen');
await p.keyboard.type('ihello from vim');
await p.keyboard.press('Escape');
await sees('hello from vim');
await shot('TM3-vim');
ok((await screen()).alt, 'vim runs full screen');
await p.keyboard.type(':q!');
await p.keyboard.press('Enter');
await until(async () => !(await screen()).alt, 'vim leaves the alternate screen');
await run('top -l 1 -n 0 | head -3');
await sees('Processes:');

// 5. resize: drag the top edge up, the shell sees the new size
await run('clear; stty size');
await until(async () => /^\d+ \d+$/m.test((await screen()).text), 'stty size line');
const sizeBefore = (await screen()).rows;
const box = await p.locator('section.loom-term [role="separator"]').boundingBox();
await p.mouse.move(box.x + 200, box.y + 4);
await p.mouse.down();
await p.mouse.move(box.x + 200, box.y - 160, { steps: 8 });
await p.mouse.up();
await p.waitForTimeout(300);
await until(async () => (await screen()).rows > sizeBefore, 'rows grow after dragging the edge');
await run('clear; stty size');
await p.waitForTimeout(500);
const after = await screen();
const reported = after.text.split('\n').map((l) => l.trim()).filter((l) => /^\d+ \d+$/.test(l)).pop();
ok(reported === `${after.rows} ${after.cols}`, `the shell reports the real size after resize (${reported} vs ${after.rows}x${after.cols}, was ${sizeBefore} rows)`);
await shot('TM4-resized');

// 6. interrupt: Control+C stops a running command
await run('sleep 300');
await p.waitForTimeout(400);
await p.keyboard.press('Control+c');
await run('echo after-interrupt');
await sees('after-interrupt');
ok(true, 'Control+C interrupts, the prompt comes back');

// 7. tabs
await p.keyboard.press('Meta+t');
await until(async () => (await p.locator('section.loom-term [role="tab"]').count()) === 2, 'second tab');
await until(async () => shells() === 2, 'second shell starts');
await run(`sleep 1${MARK.replace(/\D/g, '').slice(-6)}`); // unique sleep, killed with the tab
const labels = await until(async () => { const l = await p.locator('section.loom-term [role="tab"]').allInnerTexts(); return l.some((x) => /sleep/.test(x)) ? l : null; }, 'a tab label shows the running program', 6000);
ok(!!labels, `tab label follows the running program (${(labels ?? []).join(' | ')})`);
await shot('TM5-tabs');
await p.keyboard.press('Meta+1');
await p.waitForTimeout(200);
ok((await screen()).text.includes('after-interrupt'), 'Cmd+1 goes back to the first tab with its history');
await p.keyboard.press('Meta+2');
await p.keyboard.press('Meta+w');
await until(async () => (await p.locator('section.loom-term [role="tab"]').count()) === 1, 'Cmd+W closes the tab');
await p.waitForTimeout(1500);
ok(shells() === 1, 'closing a tab ends its shell');
ok((await p.locator('loom-root main').count()) === 1, 'Cmd+W did not close the window');

// 8. search
await p.keyboard.press('Meta+1');
await p.keyboard.press('Meta+f');
await p.waitForSelector('input[placeholder="Find in output"]');
await p.keyboard.type('vim');
await p.waitForTimeout(200);
await shot('TM6-search');
await p.keyboard.press('Escape');

// 9. copy: select the word by double click, Cmd+C, read the system clipboard
await run('clear; echo copyable-word');
await sees('copyable-word');
await p.waitForTimeout(200);
const area = await p.locator('section.loom-term .xterm-screen').first().boundingBox();
const sc = await screen();
const rowIx = sc.text.split('\n').slice(sc.top).findIndex((l) => l.trim() === 'copyable-word');
const rowH = area.height / sc.rows;
ok(rowIx >= 0, `the copy line is on screen (row ${rowIx})`);
await p.mouse.dblclick(area.x + 3 * (area.width / sc.cols), area.y + rowH * (rowIx + 0.5));
await p.waitForTimeout(500);
const picked = (await screen()).selection;
await p.keyboard.press('Meta+c');
const clip = await app.evaluate(({ clipboard }) => clipboard.readText());
ok(/copyable/.test(picked), `double click selects a word (${JSON.stringify(picked)})`);
ok(clip === picked && !!clip, `Cmd+C puts it on the clipboard (${JSON.stringify(clip)})`);

// 10. latency: keystroke to painted
await run('clear');
await p.waitForTimeout(300);
await p.evaluate(() => { window.loomTermStats.latencyMs.length = 0; });
for (const ch of 'the quick brown fox jumps over the lazy dog 0123456789') { await p.keyboard.type(ch); await p.waitForTimeout(35); }
await p.waitForTimeout(200);
const lat = (await stats()).latencyMs.slice().sort((a, b) => a - b);
const pct = (q) => lat[Math.min(lat.length - 1, Math.floor(lat.length * q))];
console.log(`latency, key to painted: n=${lat.length} median ${pct(0.5)} ms, p95 ${pct(0.95)} ms, max ${lat[lat.length - 1]} ms`);
ok(lat.length > 30 && pct(0.5) < 40, 'typing latency median under 40 ms');
await p.keyboard.press('Control+u');

// 11. flood: a lot of output does not freeze the window
const tFlood = Date.now();
await run('clear; seq 1 300000; echo done-flood-$((1+1))');
await sees('done-flood-2', 30000);
const respond = await p.evaluate(() => new Promise((r) => { const s = performance.now(); requestAnimationFrame(() => r(performance.now() - s)); }));
console.log(`flood: 300000 lines drawn in ${Date.now() - tFlood} ms, next frame ${respond.toFixed(0)} ms`);
await run('yes | head -c 30000000 | cat > /dev/null; echo flood-done'); // output never reaches the screen; plain throughput of the shell path
await sees('flood-done', 20000);
await run('cat /usr/share/dict/words | head -200000 | tail -1');
await p.waitForTimeout(800);
ok(true, 'heavy output finished and the window still answers');

// 12. claude itself runs inside it
await run('clear; claude --version');
await until(async () => /\d+\.\d+\.\d+/.test((await screen()).text.split('claude --version').pop()), 'claude --version prints', 15000);

// 13. maximize and hide, the shell keeps living
await p.locator('section.loom-term button[aria-label="Fill the window"]').click();
await p.waitForTimeout(300);
await shot('TM7-maximized');
await p.keyboard.press('Control+`');
await p.waitForTimeout(300);
ok((await p.locator('section.loom-term').isHidden()), 'Control+` hides the dock');
ok(shells() >= 1, 'hiding keeps the shell alive');
await p.keyboard.press('Control+`');
await p.waitForTimeout(300);
ok(/\d+\.\d+\.\d+ \(Claude Code\)/.test((await screen()).text), 'showing it again brings back the same session');

// 14. a long-running child must die with the app
await p.locator('section.loom-term button[aria-label="Fill the window"]').click().catch(() => {});
await run(`sleep ${MARK.replace(/\D/g, '')}9`);
await p.waitForTimeout(300);
ok(execSync(`pgrep -f "sleep ${MARK.replace(/\D/g, '')}9" | wc -l`).toString().trim() !== '0', 'a child program runs in the shell');

// 15. exit closes the tab, last tab hides the dock
await p.keyboard.press('Control+c');
await run('exit');
await until(async () => (await p.locator('section.loom-term').count()) === 0, 'typing exit closes the last tab and the dock');
await p.waitForTimeout(500);
ok(shells() === 0, 'no shell after exit');

// 16. the first-open time on a warm start, once more
await p.keyboard.press('Control+`');
const tReopen = Date.now();
await until(async () => (await screen()).text.trim().length > 0, 'prompt again', 8000);
console.log(`second open: prompt after ${Date.now() - tReopen} ms`);
const st = await stats();
console.log(`startup: window ready ${startupMs} ms after launch; xterm code load ${st.libsMs} ms; open to first paint ${JSON.stringify(st.openMs)} ms`);
await run(`sleep ${MARK.replace(/\D/g, '')}1 &`);
await p.keyboard.press('Meta+t');
await run(`sleep ${MARK.replace(/\D/g, '')}2`);
await p.waitForTimeout(500);
ok(shells() === 2, 'two shells before quitting');

// 17. quitting the app takes every shell and its children with it
await app.close();
await new Promise((r) => setTimeout(r, 1500));
const left = Number(execSync(`pgrep -f "sleep ${MARK.replace(/\D/g, '')}" | wc -l`).toString().trim());
ok(left === 0, `after quitting, no program started in a terminal is left (${left})`);

// 18. warm start: a fresh app, left alone for 4 s, shows a prompt at once
const app2 = await _electron.launch({
  executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`,
  args: ['--user-data-dir=/tmp/loom-test-term2', dir],
});
const p2 = await app2.firstWindow();
await p2.waitForSelector('loom-root main');
await p2.waitForTimeout(4500);
const kids2 = Number(execSync(`ps -axo ppid=,command= | grep -E "^ *${app2.process().pid} .*(zsh|bash|fish)( -l)?$" | grep -v grep | wc -l`).toString().trim());
ok(kids2 === 1, 'after 4 s idle one shell is waiting in the background');
await p2.evaluate(() => { window.__w = 1; });
const tw = Date.now();
await p2.keyboard.press('Control+`');
await p2.waitForSelector('section.loom-term');
const warmOk = await (async () => { const end = Date.now() + 5000; while (Date.now() < end) { if ((await p2.evaluate(() => window.loomTermStats.screen())).text.trim().length) return true; await p2.waitForTimeout(10); } return false; })();
console.log(`warm open: prompt ${Date.now() - tw} ms after the key (window ready ${startupMs} ms after launch)`);
ok(warmOk && Date.now() - tw < 600, 'warm open shows a prompt in under 600 ms');
await p2.waitForTimeout(300);
const st2 = await p2.evaluate(() => ({ ...window.loomTermStats, screen: undefined }));
console.log(`warm open to first paint: ${JSON.stringify(st2.openMs)} ms`);
await p2.keyboard.type('echo warm-ok');
await p2.keyboard.press('Enter');
await p2.waitForTimeout(300);
ok((await p2.evaluate(() => window.loomTermStats.screen())).text.includes('warm-ok'), 'the warm shell takes input');
await p2.screenshot({ path: `${shots}TM8-warm.png` });
// the next shell is made ready again after a tab takes the first
await p2.waitForTimeout(1500);
const after2 = Number(execSync(`ps -axo ppid=,command= | grep -E "^ *${app2.process().pid} .*(zsh|bash|fish)( -l)?$" | grep -v grep | wc -l`).toString().trim());
ok(after2 === 2, 'a tab took the waiting shell and the next one is already starting');
const tn = Date.now();
await p2.keyboard.press('Meta+t');
await p2.waitForFunction(() => (window.loomTermStats.openMs.length >= 2), null, { timeout: 5000 }).catch(() => {});
console.log(`second tab with a warm shell: ${Date.now() - tn} ms to first paint`);
await app2.close();
console.log(problems.length ? `\n${problems.length} problem(s):\n${problems.join('\n')}` : '\nno problems');
process.exit(problems.length ? 1 : 0);
