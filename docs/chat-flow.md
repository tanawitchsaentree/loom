# A chat that does not stall: UX plan (2026-12-01)

User: "สั่งงานในแชทแล้วมันหยุดถามบ่อย สะดุดฉิบหาย" [when I give it work in the chat it keeps stopping to ask, it's damn jerky]

## Measure first (loom-events.jsonl on this machine)

- 8 messages sent, 20 decision cards shown, 2.5 cards per message on average
- 19 cards Allowed, 1 not allowed (a plan card). A plain "permission" card was never refused = it protects nothing, it only blocks
- What blocks most: Bash 9 cards, Figma use_figma 6 cards (every script), Edit/Write/Read one card each (even Read still asks)

## Root causes in the code (electron/agent.cjs)

1. `canUseTool` asks for everything that is not Read in Build: every Edit, every Bash (including `git status`, `npm run audit`), with no split between reading and changing
2. Figma asks once per script, and one build task has many scripts
3. `AskUserQuestion` and `ExitPlanMode` are cards that always stop the work, and the system prompt does not forbid asking about things that can be guessed
4. Permission requests ask before acting, even though undoing after is cheaper than asking (principle 7: show first, back out later)

## Principle: ask once per task, not once per command

### 1. One Go card
Build room: Claude states a short plan (the old rule, 2 to 3 lines), then shows one card "Go with this" with the scope: which files it will change, what it will run, which Figma Kit pages it will touch. Press Go once and the whole task runs to the end, with no cards along the way. A short message "เออ / go / เอาเลย" [yeah / go / go ahead] can be used instead of pressing (already exists).

### 2. Three tiers of what Claude does
- **Do it, do not ask:** read everything, Edit/Write files in the prototype code, run the repo's commands (`npm run audit:*`, `pre-commit`, build, test), `git status/diff/log/add/commit` locally, Figma reads, Figma writes in the Kit after Go
- **Ask once when it happens (red card):** leaving the machine (push, deploy, sending to Jira/Confluence/PR), always the same even after Go; deleting many files (`rm -r`, `git reset --hard`, `git clean`, `checkout --`); `npm install`; changing protected files (`.git*`, `.githooks`, `package*.json`, the `scripts/audit-*` checks, secret files)
- **Refuse, do not ask:** writing to the team Figma file and libraries (already so)

### 3. Claude does not ask about what it can guess
Add to the system prompt: do not use AskUserQuestion if there is a defensible choice. Pick it and write it at the end of the answer as "Assumed: ...". Asking is allowed only when (a) it is not known who owns the "?" and that changes what will be changed, (b) a product decision that is hard to undo. The remaining question cards have the recommended option preselected, so Enter passes them.
Ask mode: no plan card for ordinary questions. Keep the plan card only for when Claude is about to switch to changing things.

### 4. Undo instead of asking permission
Before the first Edit/Write of a file in that task, the main process keeps a copy of the original file (outside the repo). At the end the result card says "Changed 3 files" with an Undo button that restores the whole set at once, and Technical details still opens the diff (principle 1).

### 5. Waiting should not feel stuck
If there is a real red card, work that does not depend on it cannot go on (the SDK waits for the answer), so the card stands out at the end of the room, there is a count badge on the Claude button (already exists), and a "same" answer is remembered within the same task (Allow the same kind of command once).

## Assumptions (ASSUMPTION)

- A1: the do-it scope uses a fixed list of protected files first, not yet tied to the L1 to L4 owner map in owners.ts (can be tied later)
- A2: in Figma, one Go per task covers every script in the Kit for that task. This differs from the earlier agreement with a4 to press for every script. If disliked, it can be reverted with one value
- A3: Undo restores only files Claude changed through Edit/Write and commands that `writesTo` detects. It does not restore what complex shell commands do, so a `git stash`-style snapshot of the files changed per `git status` before and after the task is kept as well
- A4: work given in Ask mode does not change (still cannot change files)

## Build order

1. Split read/change in `canUseTool` and the three tiers (agent.cjs) + system prompt point 3
2. One Go card and a "task approved" state per round (agent.ts, chat-panel)
3. Snapshot + Undo on the result card
4. Figma Go per task
5. Measure again from loom-events: target cards per message ≤ 1 and non-outward red cards ≈ 0

## Test

By real clicks (walk-clicks) and a clean env: a Build task that changes 3 files + runs audit must give 1 card, `git push` must show a red card even after Go, Undo restores the original md5 in full

## Status 2026-12-01

Built: Go card once per task (self-check rounds reuse it), three tiers in `canUseTool` (agent.cjs), protected-path and danger-command cards with a reason line, Figma Kit scripts free after Go (other Figma files still a red card, team file and libraries refused), "Assumed:" rule in the system prompt, snapshot + Undo all on the result card.

Tested live with a bare repo: a 4-step task (create file, edit file, git status, git push) gave 2 cards (Go, then the red push card); before, the same task gave 4 or more. Undo restored both files and removed the created one. walk-clicks passes (32 links).

Not tested yet: the Go card and Undo button on screen by real click, the Figma Go path, the numbers from loom-events after a few days of use. Undo only covers files changed through Edit/Write and simple shell writes (A3); it is lost if Loom restarts. Step 5 (remember an identical allowed command) was dropped: after Go it is not needed.
