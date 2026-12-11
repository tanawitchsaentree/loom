# Loom

A desktop console for designers working on a prototype with Claude Code.

## Install (once)

1. Install **Node.js**: go to [nodejs.org](https://nodejs.org), download the **LTS** version and run the installer.
2. Get Loom: on this GitHub page press **Code > Download ZIP**, then unzip it in Downloads.
3. Open the Loom folder, **right-click Install Loom.command > Open** (the first time macOS asks; press Open again).

That's it. The installer adds Git and Claude Code if they are missing, builds **Loom.app** into your Applications folder (`~/Applications`) and opens it. The first time, Loom asks you to sign in to Claude Code and to pick your prototype folder.

Next time: open Loom from the Dock, Launchpad or Spotlight like any app (right-click its Dock icon, **Options > Keep in Dock**). **Loom.command** works too, and rebuilds the app first when Loom's code has changed.

To update: download the ZIP again (or `git pull` if you cloned) and run **Install Loom.command** once more.

## Add a project from GitHub

1. Click the project name at the top left, then **Clone from GitHub**.
2. Paste the repository address (page address, clone address, or `owner/repo`). Loom shows its name, main branch and whether it is public.
3. If that GitHub is not connected yet, do the one step Loom shows (GitHub.com: `gh auth login`; Company GitHub: a token in `~/.github_enterprise_pat`, then `chmod 600` on it), then **Check again**.
4. Check the folder and press **Clone**. Loom opens the project; Sync shows its first steps (install, start) to run in the terminal.

## What is in Loom

- **Today, Tickets, Screens, Preview, Compare:** the prototype's tickets, screens and cases, read from the project.
- **User flow:** in a ticket, Analyse the flow places it on the project's map of the work (`docs/ux/flows/`): the steps it changes, its own flows, before and after, gaps with the question to ask. The Tickets overview shows every analysed ticket on the same map.
- **Claude:** one room per task. Ask anything or say what to change; the first change shows one Go card, and anything that leaves the machine always asks.
- **Figma:** the project's Kit. "Match the prototype" measures the running prototype and updates the Kit without Claude turns.
- **Cost:** what every command cost and what it was spent on.
- **Sync:** branch, local changes, every remote with what waits to push and pull; **Push to...** picks the destination and blocks Jira data and names going public.
- **Terminal:** Control+` opens a real shell at the bottom of the window.

## For whoever works on Loom

The app lives in `console/`: Electron 45 + Angular 22 (standalone, zoneless, signals), spartan/ui on Tailwind v4, lucide icons.

| Command (in `console/`) | Does |
|---|---|
| `npm run app` | build, then open the app |
| `npm run app:dev` | open the app on `ng serve` (port 4300), changes show at once |
| `npm run build` | build only, to `dist/console/browser` |
| `npm run pack` | build Loom.app and put it in `~/Applications` (`docs/shell.md`) |

Checks (from the Loom folder, after a build):

| Command | Checks |
|---|---|
| `node tools/walk-clicks.mjs` | every menu item and in-app link, clicked like a person |
| `node tools/walk-terminal.mjs` | the terminal with real keys, no shell left behind |
| `node tools/walk-git.mjs` | clone, push, pull and the public guard against throwaway repos in /tmp |
| `node tools/walk-cost.mjs`, `node tools/test-cost.mjs` | the cost ledger (walk-cost spends a few cents) |
| `node tools/walk-cheap.mjs` | Figma "Match the prototype" and small rooms |
| `node tools/walk-pack.mjs` | Loom.app opened like a Dock click: name, icon, PATH, terminal, window back after closing |
| `node tools/rhythm.mjs` | spacing, text and radius stay on the scale |
| `node tools/test-flow-v2.mjs` | User flow checks and states, no Claude |
| `node tools/walk-flow-v2.mjs` | User flow for real: the map and 3 analyses (about $0.60) |
| `node tools/walk-outward.mjs` | Paste feedback, Deploy and Publish for real, on a throwaway clone whose origin is a folder (about $2) |
| `node tools/walk-detect.mjs` | Loom works out a repo with no Loom file by itself (a Next.js repo it makes in /tmp), and claim-management keeps what it has |
| `node tools/walk-new-figma.mjs` | a new project from a Figma link: folder, Kit, the switch and the build room (in /tmp, room closed at once) |
| `node tools/walk-header.mjs`, `node tools/test-proto-port.mjs` | the ticket header, and My machine on any port |

A new prototype starts from `templates/prototype/` (its `SETUP.md`), with knowledge packs from `knowledge/`. The Commercial Claims pack is Allianz-internal and is not in the GitHub copy.

Where things are:

- `console/electron/main.cjs`: the window, and the one place Node work runs (Claude Agent SDK, git, checks, terminal).
- `console/electron/preload.cjs`: the only bridge between the window and Node (`window.loom`), one named command at a time.
- `console/electron/agent.cjs`: Claude rooms, the Go card and what always asks.
- `console/electron/git.cjs`, `terminal.cjs`, `cost.cjs`, `figma-*.cjs`: sync and push, shells, the cost ledger, Figma jobs.
- `console/src/app/`: screens (`screens/`), state (`store.ts`), hash routes (`route.ts`), all on-screen words (`content.ts`).
- `console/libs/ui/`: spartan components generated by its CLI (ours to edit).

Security: `contextIsolation` and `sandbox` on, `nodeIntegration` off, a CSP, external links open in the normal browser. Tokens stay in the files and logins each tool already uses; Loom never shows or stores them.

Design notes are in `docs/` (shell, terminal, cost, cheap runs, git, principles).
