// Rooms per ticket and long lines, with real clicks and no Claude turn: two finished conversations on one
// ticket are seeded in a fresh data folder. The newest opens with the earlier one listed above it; New
// conversation starts a third on the same ticket; a long link in a message wraps (no sideways scroll).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { _electron } = createRequire('/Users/tanawitch.saentree/Downloads/test figma mcp/claim-management/package.json')('playwright');
const dir = new URL('../console', import.meta.url).pathname.replace(/\/$/, '');
const ud = `/tmp/loom-rooms-${Date.now()}`; mkdirSync(`${ud}/rooms`, { recursive: true });
writeFileSync(`${ud}/loom-machine.json`, JSON.stringify({ repo: '/tmp/loom-fx-next' }));
const long = 'https://www.figma.com/design/SEaqxbB0mm9SixeyOP2G9DxxxxxxxxxxxxxxxxxxxxxxxCommercial-Claims?node-id=7805-67687&t=0WeOR7YzKhk6UFbR-1';
const room = (id, at, text) => ({ id, key: 'ticket:ACME-12', title: 'ACME-12 Start page', context: 'Ticket: ACME-12', mode: 'build', state: 'done', updatedAt: at, items: [{ k: 'you', text }, { k: 'text', text: 'Done. ' + long }] });
writeFileSync(`${ud}/rooms/room-1.json`, JSON.stringify(room('room-1', Date.now() - 3 * 86400e3, 'First try')));
writeFileSync(`${ud}/rooms/room-2.json`, JSON.stringify(room('room-2', Date.now() - 3600e3, `${long}\n\nBuild the review screen from this frame`)));
writeFileSync(`${ud}/loom-last-room.txt`, '');
const problems = [];
const ok = (c, what) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${what}`); if (!c) problems.push(what); };
const app = await _electron.launch({ executablePath: `${dir}/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron`, args: [`--user-data-dir=${ud}`, dir], env: { HOME: process.env.HOME, PATH: process.env.PATH, USER: process.env.USER, LOGNAME: process.env.LOGNAME } });
const p = await app.firstWindow(); p.on('pageerror', (e) => problems.push(`pageerror: ${e}`));
await p.waitForTimeout(2500);
await p.getByRole('button', { name: 'Claude' }).first().click(); await p.waitForTimeout(800);
await p.getByRole('button', { name: /switch|Switch/ }).first().click().catch(() => {});
await p.waitForTimeout(400);
const list = await p.locator('[data-radix-popper-content-wrapper], hlm-popover-content, [role=dialog]').allInnerTexts().catch(() => []);
ok(/conversation 2/.test(list.join(' ')), 'the room list numbers the second conversation on the ticket');
await p.locator('button:visible', { hasText: 'ACME-12 Start page' }).filter({ hasText: /conversation 2/ }).first().click();
await p.waitForTimeout(800);
const strip = await p.locator('[data-room-siblings]').innerText().catch(() => '');
ok(/Earlier conversation on this/.test(strip), `the earlier conversation is listed in the room (${strip.slice(0, 60)})`);
const over = await p.evaluate(() => { const t = document.querySelector('loom-chat-panel [class*="overflow-y-auto"]'); return t ? t.scrollWidth - t.clientWidth : -1; });
ok(over === 0, `no sideways scroll in the chat (${over}px)`);
await p.screenshot({ path: '/tmp/loom-rooms.png' });
await p.getByRole('button', { name: 'New conversation' }).first().click(); await p.waitForTimeout(600);
const strip2 = await p.locator('[data-room-siblings]').innerText().catch(() => '');
ok(/2 earlier conversations/.test(strip2), `New conversation stays on the ticket and lists both earlier ones (${strip2.slice(0, 60)})`);
await app.close();
console.log(problems.length ? `${problems.length} problems:\n${problems.join('\n')}` : 'no problems');
process.exit(problems.length ? 1 : 0);
