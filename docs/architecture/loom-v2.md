# Loom v2: architecture that is fast and can be handed to other designers (plan, 2026-12-09)

The question: "it feels like an AI app, but I could not give it to anyone." This is why, and the shape that fixes it inside the real limits.

## The limits we design inside

- Claude only through the company gateway, signed in per person through Claude Code. No shared keys, no other AI provider.
- No new outside services without approval. What exists: each Mac, company GitHub (Enterprise), Jira and Confluence with personal tokens, the public github.com copy (must never get Jira data or names).
- Designers are not developers: they never run commands, never see git words.
- Macs only for now. No Apple Developer ID yet (the app is signed for this Mac only).

## Why it is slow today

1. **Every message starts Claude from cold.** Each send spawns Claude Code, loads ~26k tokens of setup, resumes the session, then answers. Seconds before the first word, and the cache is cold after 5 quiet minutes.
2. **Claude explores the repo every time.** It greps and reads the same files in each room (we saw 5 rooms re-read the same 6 files in 40 minutes). Loom has a component map and ticket files but does not hand them over.
3. **The page is not always ready.** The dev server starts on demand (20 s or more), stops when Loom quits, and Preview sometimes looked at the shared link instead.
4. **Work lives in the window.** Rooms, queue and checks run inside the Electron window process: closing or reloading the window loses or stalls them.
5. **Slow jobs block.** Full Jira refresh ~50 s, flow analyses, screenshots: they run one at a time with no queue.

## Why it cannot be handed over today

1. **Hardcoded to one project and one person:** 25 places name claim-management, the shared link, the Figma file keys, the DEV host or this home folder (main.cjs 5, streams.ts 3, prototype.ts 3, agent.cjs 3, others).
2. **Storage that breaks at scale:** rooms and learned rules sit in localStorage (5 to 10 MB, lost on clear, cannot move or share).
3. **No team layer:** nothing says who is working on a ticket (a room overwrote uncommitted work on 2026-12-09); one versions.json for everyone conflicts on merge; costs per machine only.
4. **Install:** 780 MB app (520 MB node_modules), signed for one Mac, needs node, git and Claude Code, no updater. Tokens sit in plain files (~/.jira_pat).
5. **No eyes on failures:** errors only show to whoever is in front of the screen.

## The shape

Three layers. The window becomes a thin face over a local engine; the project tells Loom what it is; the team shares through git.

### 1. Loom engine (one local process per Mac)

A Node process started by the app and kept running while Loom is open (and on its own for long jobs). The window talks to it over one local socket.

- **Rooms are owned by the engine**, stored as one file per room (append-only event log) in the Loom data folder. Restart the window, nothing is lost; a room can be exported and handed to a teammate.
- **Warm Claude sessions.** One Claude Code process per active room stays alive with streaming input (Agent SDK input stream), so a new message goes straight in: no cold start, the prompt cache stays warm, and "Next" messages and steering reach Claude mid-run instead of waiting.
- **Job queue.** Refresh, flow analysis, screenshots, checks, deploy run as queued jobs with progress, cancel and retry, never blocking a room.
- **Always-on page.** The engine keeps the project's dev server up while Loom runs and tells every room and Preview its address. Preview reloads when files change (file watcher), not only when a room ends.
- **Project index.** On open and on every change the engine builds a small index: routes, components and their files (component-map), ticket ids and their ACs and routes, owner layers. Rooms get the slice they need in the Context block, so Claude starts where the work is instead of searching.
- **One store for the machine:** SQLite in the data folder for rooms, costs, rules, events, briefs. Tokens move to the macOS Keychain.

### 2. Project adapter (loom.project.json in each prototype repo)

Everything project specific is declared, nothing is coded into Loom:

- name, start command, shared link, deploy and verify commands, checks to run (pre-commit), screenshot command
- where tickets, UX docs, versions and flows live, and the ticket schema version
- Figma kit file key and which files are read-only, the real app host for Compare
- Jira project keys and JQL, Confluence space, which Jira fields may be shown
- the knowledge pack to switch on (knowledge/)

claim-management gets the first adapter; templates/prototype ships one. A new project is "Clone, pick the adapter, go".

### 3. Team layer (git on company GitHub)

- **Shared truth stays in the repo:** tickets, decisions, UX docs, flows, lessons, versions. Designers never see git: Loom commits and syncs.
- **One file per version and per idea** (public/workspace/versions/BMPCC-22395-v3.json) so two people freezing never conflict.
- **Ticket claims:** a small file per ticket under `.loom/claims/` (who, since when, which room), pushed on claim. A room about to change a claimed ticket shows "Lena is working on this since 14:10" and offers to wait, ask, or work on an idea branch.
- **Team rules:** when the designer teaches Loom, they pick "mine" (local) or "the team's" (docs/lessons.md in the repo, read by every room).
- **Team cost:** each machine writes a daily summary without names to the repo; the Cost page adds them up.
- **Privacy guard stays at the door:** nothing from the Jira snapshot or with people's names goes to a public remote (git.cjs guard), Jira data never enters git.

## Speed budget (what "fast" means, measured by walks)

| Moment | Today | Target |
|---|---|---|
| Send to first word | 4 to 8 s | under 2 s (warm session) |
| A file change to Preview showing it | after the room ends | under 2 s (watcher + hot reload) |
| Open a ticket | ~1 s | under 300 ms (index) |
| Refresh one ticket | 2.6 s | same, in the background |
| A question that only reads | $0.05 to $0.10 | under $0.03 (index in context, no search) |

## Getting it into other hands

1. **Signing:** ask Allianz IT for a Developer ID (or distribution through their Mac software catalogue). Without it every teammate gets the "unidentified developer" wall.
2. **Smaller app:** ship only production node_modules and one Claude Code binary; target under 300 MB.
3. **Setup that a designer finishes alone:** the Machine page already checks git, Claude and tokens; it becomes a one-time guided setup (sign in to Claude, paste the Jira token into Keychain, pick the project).
4. **Updates:** the app checks the company GitHub releases and updates itself.
5. **Failures reach us:** errors and walk results go into a local log; "Send to Loom team" files a short report (no ticket data) to the Loom repo.

## Order (each step leaves Loom better on its own)

1. **Stop losing work:** rooms and rules from localStorage to files (then SQLite), ticket claims. Small, protects every user from day one.
2. **Engine process + warm sessions:** biggest speed win; also makes steering mid-run real.
3. **Project index in the Context:** ends the repeated searching, cuts cost.
4. **Project adapter:** remove the 25 hardcoded places; claim-management becomes the first adapter.
5. **Team files:** versions per file, team rules, team cost.
6. **Release:** signing, smaller app, guided setup, updater.

## Open questions only the designer can answer

- Who on the team gets it first, and on which project?
- Is asking Allianz IT for signing and the software catalogue acceptable, or should Loom stay "clone and run" for a while?
- Should claims block (cannot change) or only warn?

## What we need from outside, and what we write ourselves (2026-12-09)

Almost everything is ours to write on tools already on the Mac. Only four things need someone else, and they should be asked for now, because they take the longest.

### Ask for now (only these need other people)

1. **Claude gateway access for every teammate**, with the same model list we use (Sonnet 5.5, Haiku 5.5, Opus 5.5). Without the right role a room fails with "model ... is not in your role's availableModels allowlist" (seen 2026-12-09). Owner: the GenAI / Developer Platform team.
2. **Apple Developer ID signing, or a place in the company Mac software catalogue.** Without it every teammate meets the "unidentified developer" block and cannot update cleanly. Owner: Allianz IT, Mac management.
3. **A Loom repo on company GitHub (Enterprise)** for releases, error reports and the internal knowledge pack; the public github.com copy stays tool-only. Owner: whoever runs the GitHub organisation.
4. **Confirmation that a desktop app may call the gateway for teammates** (runtime-plan.md already flags this). Owner: the GenAI / Developer Platform team.

Each teammate also makes their own Jira and Confluence tokens; Loom guides it and keeps them in the Keychain.

### Write ourselves (no new service)

| Part | Built on | Size |
|---|---|---|
| Rooms, rules, costs, events in one store | SQLite built into Electron 45 (node:sqlite, checked) | M |
| Engine process outside the window | Electron utilityProcess, one local socket | L |
| Warm Claude sessions, steering mid-run | Agent SDK streaming input (already a dependency) | M |
| Job queue (refresh, analyses, shots, checks, deploy) | in the engine, stored in SQLite | M |
| Always-on dev server, Preview reload on change | proto-server.cjs + fs.watch | S |
| Project index in every room's Context | component-map, ticket files, routes, owners.ts | M |
| Project adapter (loom.project.json) | a schema and a checker, the 25 hardcoded places moved | M |
| Ticket claims, per-file versions, team rules, team cost | plain files in the prototype repo, Loom's own git sync | M |
| Tokens in the Keychain | Electron safeStorage | S |
| Updater | releases on company GitHub, checked by the app | S |
| Error reports | an issue on the company Loom repo through the user's own token, no ticket data | S |
| Smaller app | packager prune, one Claude Code binary | S |

A shared server is not needed. Git on company GitHub carries team state for a team of a few designers. Revisit only if live presence ("who is in this ticket right now") must be instant; that would need an internal host approved by IT.

### Guards so the problems cannot come back

- `tools/audit-hardcode.mjs`: fails if a project or person string appears outside the adapter (claim-management, BMPCC, the shared link, file keys, home paths).
- Storage check: the Machine page warns before any store passes 80 percent, and old Claude transcripts older than 30 days are summarised and removed.
- Claim check: a room cannot change a ticket another room or person holds without saying so first.
- Speed walk: `tools/walk-speed.mjs` measures the speed budget above and fails when a moment gets slower.
- A fresh-Mac walk: install from the release on a clean user account, with only HOME and PATH, before every release.

### Plan

| Phase | What | Done when |
|---|---|---|
| 0 now | Send the four asks; move rooms and rules out of localStorage; ticket claims | a room survives a window reload and a second room sees the claim |
| 1 | Engine process, warm sessions, job queue, always-on page | send to first word under 2 s in the speed walk |
| 2 | Project index in Context | a read-only question under $0.03 and no repeated searching in transcripts |
| 3 | Adapter + hardcode audit; templates/prototype gets its own adapter | a second project opens in Loom with no code change |
| 4 | Team files: versions per file, team rules, team cost | two Macs freeze the same ticket without a conflict |
| 5 | Release: signing, smaller app, guided setup, updater, error reports | a teammate installs and does a first change alone, watched only |
