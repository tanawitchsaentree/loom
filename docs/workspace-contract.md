# Loom and the prototype's /workspace: the agreement at the seam (2026-11-26)

Confirmed with two prototype sessions (claim-management-c9, who edited /workspace today, and claim-management-a4). References: `scripts/proto-version.mjs` (file header) and `docs/ux/prototype-versions.md` in claim-management.

## Loom only reads

- `public/workspace/data.json` (versions, proposals, design notes per ticket, ACs, commits) is built by `npm run workspace:sync`. It is not committed and not deployed (the 404 on the main link is on purpose). Loom reads it from the local repo through the main process and shows when the file was built.
- `public/workspace/versions.json` can only be written by `proto-version.mjs`.
- `public/workspace/jira.json` is company data and stays on this machine only. Loom uses only key, type, title, status, team, sprint and openPoints. **It shows no people's names**, and it must never go on a public link or a shared image.

## Rules Loom must call, not copy

1. Final needs `--decided-by` (D1: the user presses Final after the BA agrees, and the name is recorded), and there must be no note of type assumed or open that is still waiting (added does not block). `proto-version` enforces this itself.
2. A new Presented or Final makes the old one Superseded. Nothing is deleted.
3. freeze creates the tag `proto/KEY/vN`. Never move a tag or create one twice.
4. A proposal is a branch `idea/<key>-<n>`, decided with `merge` / `reject --decided-by`.
5. `proto:announce` and `workspace:confluence` always preview first. Loom also only previews and never sends anything out by itself.
6. There is no command yet to decide a design note: edit `designNotes[].status` in the ticket file (`public/tickets/*.json`) with `decidedBy`, `decidedAt`, then `workspace:sync`.

## Where feedback comes from (nowhere else)

- design notes in the ticket files (assumed / added / open, waiting / confirmed / rejected)
- proposals in versions.json
- open points from Confluence in jira.json `openPoints`

## If the data shape changes

The prototype session promised to message claim-management-7d (Loom's session) before changing `WsVersion`, `WsProposal`, `WsDesignNote` or openPoints. Loom's data types are in `console/src/app/workspace.ts`.

## Workspace in Loom (2026-12-09)

Menu Work > Workspace (#/workspace) is Loom's own board, drawn from the prototype's workspace data (`public/workspace/data.json`, `jira.json`, `versions.json`, read by `workspace.ts`). It needs no dev server. The ticket card and ticket header Workspace buttons open it scrolled to that ticket (#/workspace/<key>). Code: `console/src/app/screens/workspace-view.*`. Test: `node tools/walk-workspace.mjs`.

- One card per design ticket, its chain left to right: epic, design ticket (Jira status), prototype (latest version and status, or Draft with cases built), decisions (waiting, Claude's calls), dev tickets (x of y done, by team; the list folds under the card).
- Breaks are the loud part, in red: "Dev started, design not agreed" (a dev ticket in progress or done, no Final version, and the design ticket is not done in Jira), "Changed after Final", "No prototype yet". An accepted deviation is not a break. Everything else is quiet.
- Counts that are filters (Needs you, Breaks, On track, All), By sprint or By epic, one team menu, a one-line legend. The PI plan from Confluence is a side card of design tickets and their priority only. No people's names anywhere on the page.
- Data freshness: a quiet line when `data.json` is missing, more than a day old, or older than a ticket file or `versions.json`, with Sync from Jira (the shared Refresh).
- "Open the prototype's workspace page" opens /workspace in Preview on My machine; Preview starts the dev server if needed (`electron/proto-server.cjs`: finds a running one on 4200 to 4205 by `/workspace/versions.json`, else starts the project's start command and reads the port from its output, stops only what it started).
- Every prototype view opens past the access screen: the webview preload sets the prototype's own `app:access-granted` key before the app boots. The password is never typed or kept.

Assumptions:
- W1: "Jira-related change" = a newer ticket file or `versions.json`; Loom does not ask Jira what changed.
- W2: dev tickets of a design ticket = stories and tasks in the same epic in the Jira snapshot; "started" = Jira status category in progress or done.
- W3: a design ticket that is done in Jira counts as agreed even without a Final version (older tickets were agreed before versions existed).
- W4: the team menu lists dev teams only; there is no person filter, because Loom shows no people's names.
