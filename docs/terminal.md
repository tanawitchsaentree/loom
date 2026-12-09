# Terminal in Loom

Written 2026-12-08. A real terminal at the bottom of the window: a real shell on a real PTY, not a command box. Open with Control + ` (or the Terminal button, or the terminal icon in the Claude header).

## What it is

- **Backend:** `console/electron/terminal.cjs`. One PTY per tab (`node-pty`, prebuilt N-API binary, no compile needed on Apple silicon or Intel). Runs the person's own `$SHELL -l`, so PATH, nvm and aliases are the same as in Terminal.app. Starts in the prototype folder chosen in Loom.
- **Window side:** `src/app/terminal.ts` (tabs, keys, flow control) and `src/app/screens/terminal-dock.*` (the dock). xterm.js 6 with the WebGL renderer, fit, search, links, unicode 11. All of it is one lazy chunk (`terminal-libs`, 540 kB, 97 kB over the wire) that loads the first time a terminal is needed.
- **Bridge:** `window.loom.term` in `preload.cjs`: create, write, resize, ack, kill, list, and three events. Nothing else. Context isolation, sandbox and CSP are unchanged.
- **Test:** `node tools/walk-terminal.mjs` (real keys and mouse, 50 checks, also checks no shell is left running).

## What it does

Interactive shell, vim, top, `claude` itself; 256 colours and true colour; scrollback 10 000 lines; mouse selection, double click a word, Cmd+C / Cmd+V (bracketed paste); links open in the normal browser; search (Cmd+F); tabs (Cmd+T, Cmd+W, Cmd+1..9, Shift+Cmd+[ and ]); font size (Cmd + and -, Cmd+0); Cmd+K clears; Option+arrows move by word, Cmd+arrows go to line start or end; Shift+Enter sends a new line without running (as Claude Code expects). Drag the top edge to resize, the height is remembered. The fill button gives the terminal the whole content area. Hiding keeps every shell running.
Typing `exit` closes the tab; the last tab closes the dock. A shell that crashes keeps its tab with a line and starts again on Enter.
Cmd+W belongs to the terminal tab, so Close window is Shift+Cmd+W (menu in `main.cjs`).

## Why it is smooth

- Output is joined into one message per 8 ms (first bytes go out at once), and the window says how much it has drawn. Above 400 000 unacknowledged characters the PTY is paused, so `yes` or a huge build log slows the program, never the window.
- Keystrokes use one-way IPC (`send`), no reply to wait for.
- A shell is started ahead of time 2.5 s after Loom opens (see numbers), so the first Control+` is instant. A new one is prepared each time a tab takes it. Off: `localStorage['loom.term.warm'] = '0'`.
- Keys typed while a shell is still starting are kept and sent when it is up.

## Clean exit

Closing a tab sends SIGHUP, then SIGKILL to the whole process group after 1 s. Reloading or closing the window kills that window's shells. Quitting Loom kills everything at once. The walk test starts `sleep` jobs in tabs, quits, and checks none survive.

## Measured (M-series Mac, 2026-12-08, `tools/walk-terminal.mjs`)

| What | Number |
| --- | --- |
| Key to painted, median / p95 / max | 3.4 ms / 9 ms / 11 ms (54 keys, includes IPC to the shell and back) |
| First Control+` with no warm shell | 1.2 to 1.4 s to a prompt (the shell's own startup is 1.1 s: this machine's .zshrc loads nvm; `zsh -lic exit` alone takes 1.14 s) |
| First Control+` after 4 s idle | 80 to 100 ms to a prompt (about 45 ms from key to first paint) |
| New tab with a warm shell | 23 ms to first paint |
| xterm code load | 16 to 27 ms |
| Loom window ready after launch | 620 to 970 ms (unchanged by the terminal) |
| 300 000 lines (`seq`) to the screen | 1.5 s, next frame 0 ms |
| Cost when idle | one idle shell (a few MB) |

## ASSUMPTIONs

- ASSUMPTION T1: light theme. Loom is light-only, so the terminal is white with a palette tuned for dark text (`minimumContrastRatio` 4 keeps any program's colours readable, e.g. white-on-white).
- ASSUMPTION T2: tabs yes, splits no. Splits need layout work (a tree of panes) and tabs cover the use; add later if asked.
- ASSUMPTION T3: no reattach. Reloading the window kills its shells (the screen state lives in the page and cannot be restored honestly).
- ASSUMPTION T4: exit code 0 and 130 close the tab. 130 is what `exit` returns right after Control+C; anything else is shown as a crash.
- ASSUMPTION T5: the dock sits under the page and beside nothing: Claude can stay open next to it. The "one auxiliary panel at a time" rule in space-rules.md is about right-hand panels; a bottom dock is on the other axis. Fill mode hides the page, not Claude's state.
- ASSUMPTION T6: no OSC 52 clipboard add-on. A program could otherwise read the clipboard. Paste is Cmd+V.
- ASSUMPTION T7: working folder is the prototype repo (or home if none). The "terminal" button in the Claude header opens the dock; it does not yet start in the folder of the open ticket.
- ASSUMPTION T8: the terminal font is the one monospace use in Loom (`SF Mono`, Menlo fallback). Everything else stays on the system font.

## Still weak

- Cmd+W, Cmd+T accelerators were driven by the test through the page, not through the macOS menu. The menu no longer binds Cmd+W, so there is nothing to collide, but a human hand has not tried it yet.
- No splits, no drag to reorder tabs, no rename, no profiles, no per-ticket start folder.
- Prompt colouring and fonts depend on the person's shell; no ligatures or font picker.
- Windows and Linux paths are written for (node-pty ships binaries) but untested.
- Bundle: initial JS is a little over the 1 MB warning budget (it was close before); the terminal added about 10 kB of it.
