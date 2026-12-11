# The designer's job map: every job, what Loom does, what to build, how we know it works (2026-12-09)

One map of the product designer's real work on the Commercial Claims prototype, and how Loom should answer each job.
Built from the Loom docs (designer-jobs, designer-seat, after-figma, principles, chat-ux-research, user-flow-v2, cost, cheap-runs, git, shell, decisions-and-versions, workspace-contract, real-flow, app-audit and others), the Loom git log of 2026-12-09, the prototype's working rules (CLAUDE.md, PROJECT.md) and the notes kept about how the designer works.

How to read it: section 1 is the mental model every screen must fit. Section 2 is the job map, one block per job. Section 3 is the rules every screen follows. Section 4 is the one ranked backlog. Section 5 is what only the designer can decide.

---

## 1. How the designer thinks

1. **I look at the real running thing, not a drawing.** The prototype is the design. Figma is an export for people who still need it, never the source.
2. **The latest is what I just asked for.** If Preview shows anything older than the last change a room made, the tool is lying to me.
3. **The team sees a frozen version.** My main link is my workbench. The BA and dev only ever refer to a version that does not change (vN), and they must be able to tell which one they are looking at.
4. **Claude is a colleague who finishes the job.** It reads, builds, checks and reports. It asks me only real product calls. "Tell me if you want" is a failure, not politeness.
5. **Every part of the screen has an owner.** Ours I change. The CHAMP shell, other teams' MFEs and the NDBX library I can only propose to, with pictures and a request.
6. **A ticket lives in a chain.** Epic, design ticket, prototype version, decisions, dev tickets. When the chain is fine it is quiet; a break (dev started before design was agreed) must be loud.
7. **I remember by picture.** Proof of a change is before and after screens per case, not a diff or a list of files.
8. **Nothing leaves my machine without my press.** Push, deploy, Jira, Confluence: always a card that shows what goes out. Jira data and people's names never reach a public link.
9. **I say a rule once.** If I said I hate it, it stays fixed. Having to say it again is the worst signal the tool can give.
10. **Trying a way must be cheaper than drawing it.** If three real options cost more time or money than three Figma frames, I go back to Figma.

---

## 2. The job map

Order follows the real work: arrive, take in, understand, decide, build, explore, check, show, get feedback, hand over. Then the jobs that run alongside: Figma, cookbook, cost, teaching Claude, teammates.

### J1. Start the day and see what waits on me

- **In his head:** "What is running, what is stuck, who is waiting for me?"
- **Loom today:** Today (`screens/today.*`): streams with latest changes from git, Claude waiting on you, shared link behind by N commits, Start something. Menu counts: cobalt for what waits on him, red for problems. Rooms list with state dots in the Claude panel.
- **Gap:**
  - Only rooms inside Loom are seen. Claude Code sessions he runs in a terminal or another app are invisible, yet real-flow shows he runs several at once.
  - No "what was decided today" line (app-audit).
  - No notice when a room finishes while Loom is not in front (research Q2).
  - Requests sent to other teams and their answers do not exist yet (designer-jobs A1).
- **Build:** one "Waiting on you" inbox at the top of Today that includes outside sessions (read from `~/.claude/projects` transcripts, read only), a one-line recap per room when he returns, an OS notification when a room finishes or asks.
- **Satisfied when:** he opens Loom and starts on the right thing without opening another window; he never asks "which session was doing that?".

### J2. Take in new work (screenshot, link, ticket)

- **In his head:** "Here is a picture and one line. Work out what it is."
- **Loom today:** paste or drag a screenshot into a room; Tickets with Refresh from Jira and a Docs tab (linked Confluence pages, changed since opened); Find with "/".
- **Gap:**
  - Real-flow: work starts from a screenshot plus one line, a Confluence/Jira/Figma link, or a pain in the real app, almost never from a ticket. Claude does not yet first say "this is page X, ticket Y, layer Z" before acting (scenario W1.1).
  - Screenshots from production vs the prototype are not told apart (he has been burned by this).
  - Big Confluence pages: no proof the whole page was read (W4.1).
- **Build:** a "What is this" first line on every room that starts from a picture or link: page, ticket, layer, which app the screenshot is from, and "read all N sections" for long pages.
- **Satisfied when:** the first reply names the right page and ticket without him correcting it.

### J3. Understand where the ticket sits

- **In his head:** "Which part of the claim lifecycle is this, who does it, which screen, what else touches it, which parts are not ours?"
- **Loom today:** User flow v2 tab (map of the work, Analyse per ticket about $0.15, lit steps, flows on the board, before and after, gaps with questions to copy, overrides kept, portfolio on Tickets); Workspace board (`workspace-view.*`, the chain per ticket, breaks in red); Screens (real routes, owner layer); Preview Show owners and element-level Point.
- **Gap:**
  - Stand-ins (CHAMP shell, other MFEs) do not say "copied from the repo on date, may not match" (designer-jobs rule 3, S22).
  - "Owner unknown" exists in rules but the left menu owner is still open (L-2).
  - Rules in Learn from repeated flow edits not built (U9).
- **Build:** stand-in date and "may not match" labels; one click from a lit flow step to the case in Preview (partly there through AC links).
- **Satisfied when:** he can say in one sentence where the ticket sits and what is not ours, without reading the Jira text again.

### J4. Decide the open questions

- **In his head:** "Don't make me wait for the BA. Pick the defensible answer, build it, and show me what is still a guess."
- **Loom today:** Decisions tab (`decisions-and-versions.md`): Let Claude decide and build (provisional calls, Final stays blocked), Paste feedback (maps BA text to notes, decidedBy as a role), Copy questions for the BA.
- **Gap:**
  - Claude's provisional calls are built on main. Main is what the BA sees after deploy, so a guess can look agreed (this is the exact 24-11 incident in a new form).
  - No single place that shows "built on a guess" on the screen itself.
- **Build:** a quiet "Claude's call, not agreed" marker in Preview on parts built on a provisional note, and the choice of where calls are built (see open questions).
- **Satisfied when:** no BA or dev ever treats a provisional call as agreed; he does not lose a day waiting for an answer.

### J5. Design and build in the prototype with Claude

- **In his head:** "Point, say it, see it change, trust that it is done."
- **Loom today:** Claude rooms (`chat-panel.*`, `electron/agent.cjs`): one Go card per task, read-only commands free, outward red card, finish-the-job rules and halfway guard, page links open Preview, input never locks (queue with Send now and remove), Adjust answer in place with versions, model per room, rolling brief so long rooms stay cheap, Point in Preview sends the element's component, files, tokens and owner.
- **Gap (from chat-ux-research and the notes):**
  - No Done card: asked, done, how it was checked (screenshot, audit result), what is open, "not checked" said plainly.
  - No live plain-words checklist with current step and elapsed time; he cannot tell slow from stuck.
  - No "What changed" as before and after screens per case.
  - Undo covers only files changed through Edit/Write and is lost when Loom restarts; no "Go back to here" on earlier messages.
  - No loop guard: a fix that fails twice keeps spending.
  - Stop does not say it keeps the work.
  - No "This room knows" strip; the brief is hidden behind a thin line.
  - Point v1 is not yet proven to make Claude edit the right file on the first round.
- **Build:** Done card, live checklist, before and after per case, Undo that survives restart plus Go back to here, loop guard, Stop that says what stays, This room knows.
- **Satisfied when:** cards per message stay at 1 or less; zero answers end with an offer; he never re-asks "did you check it?"; he accepts or undoes by eye.

### J6. Explore several ways

- **In his head:** "Show me three real versions and let me choose by eye."
- **Loom today:** Ideas tab (Propose, Merge after preview, Reject with reason); Ideas light (one worktree, one server on 4310, switch in seconds); Compare (workspace pictures per AC, Same or Changed by md5).
- **Gap:**
  - One intent cannot produce several ways at once; every room writes to the same folder (after-figma step 3).
  - A room cannot build inside an idea folder yet.
  - Compare is still pictures, not live screens side by side.
- **Build:** Fork: one sentence, three idea rooms in their own worktrees, then Compare as real screens with the same case.
- **Satisfied when:** three options cost less time than three Figma frames, and he picks one without opening Figma.

### J7. Check it like a handler

- **In his head:** "How will the user know it happened? Could this button read as cancel? Is there a confirm before save? Did every scenario get walked?"
- **Loom today:** Preview cases (ticket, AC, persona, screen size), real 1:1 size, prototype tools toggle; Show owners; the repo's pre-commit gate runs after Build; a read-only reviewer round in Build rooms.
- **Gap:**
  - Preview opens one case at a time; no grid of every state (AC x persona x size x extreme data).
  - The UX doc's scenarios (docs/ux/<key>.md) are not walked and ticked in Loom.
  - His four handler checks (visible signal, ambiguous label, confirm before commit, seamless sheets) are not a named check anywhere.
  - No automatic accessibility check.
- **Build:** a Handler check per ticket: walk each scenario, screenshot each step, mark missing signals, unclear labels and missing confirm modals in plain words; an every-state grid tied to the code it was taken from.
- **Satisfied when:** he finds no handler-seat problem the tool did not find first.

### J8. Freeze and show the team

- **In his head:** "Give the team a link to this exact state and tell me it really works there."
- **Loom today:** Versions tab: Freeze as Presented, Freeze as Final (blocked while notes wait, naming them), Publish link, Deploy the main link (outward card, then verify:live); Today warns the shared link is behind.
- **Gap:**
  - Zero versions saved in real use so far; the shared link was last deployed 1 Dec while work kept moving.
  - "Show the team" is several buttons (freeze, publish, deploy, verify) instead of one flow.
  - Preview sources say This Mac or Shared link, but not "v3 Final" or "Idea 2" with time and who made it (designer-jobs A3).
- **Build:** one "Show the team" flow: pick Presented or Final, one outward card listing link, version, what changed since the last version and the Jira text, then deploy and verify:live run themselves; a source stamp on every Preview.
- **Satisfied when:** he never asks "which version is this?" and no one on the team does either.

### J9. Get feedback and decide

- **In his head:** "Gather what they said, map it to notes and ideas, show me what changes."
- **Loom today:** Paste feedback; Compare with Take this idea / Not this one; Merge and Reject on Ideas.
- **Gap:**
  - Jira comments and Figma comments are not gathered into one list sorted into decisions, questions and ideas (designer-jobs F3, C4).
  - A comment after Final does not become a pending decision by itself (W2.1).
- **Build:** a feedback inbox per ticket from Jira and Figma comments, each becoming a note or an idea, never a change on main.
- **Satisfied when:** no comment is lost, and every change after Final arrives as v2 with v1 marked Superseded.

### J10. Hand to dev

- **In his head:** "Dev gets one link that never changes, and knows what is ours and what waits on another team."
- **Loom today:** Final version with name recorded; Workspace board shows dev tickets and the break "Dev started, design not agreed".
- **Gap:**
  - No list of changes by layer on the version ("3 ours, 1 proposal to the shell waiting") (F4).
  - No request document for a locked layer, no list of requests and their answers (E4).
  - No way to production: L5 changes are not turned into a pull request on the real MFE repo (after-figma step 7, needs company permission).
- **Build:** change-by-layer list on every Final; one-page request for shell, other MFE and library changes; later the PR path.
- **Satisfied when:** dev never builds from the main link, and never builds a change to a part another team owns.

### J11. Keep the Figma Kit in step

- **In his head:** "Other teams still read Figma. Make it match the prototype without me redrawing."
- **Loom today:** Figma page (`figma.*`, `figma-job.*`, `figma-plan.*`): Match the prototype runs measure, build, verify with no Claude turns (Claim overview: 85 s, about $0.01, was $6.8 and 118 turns); fixer on Haiku then Sonnet; plan cards from the figma-pipeline skill; team file and libraries refused.
- **Gap:**
  - The per-screen generator only knows Claim overview; any other screen still goes through slow, costly Claude work (X7).
  - The fixer has never fixed a real failure (X6); the Desktop Bridge is not open (X1).
  - No pairing of a case with its Figma frame and no mismatch list (C1, C2).
  - A Figma screen must start from the same prototype route and its frame (the dashboard drawn inside the claim shell incident); nothing checks this.
- **Build:** a generator for every screen in specs.json; case-to-frame pairing with person confirm; a route-and-shell check before any new Figma screen.
- **Satisfied when:** "is Figma in sync?" has a one-line answer per screen and he never redraws by hand.

### J12. Write and keep the cookbook

- **In his head:** "One book for Commercial Claims that ends the 4 toasts and 6 tables."
- **Loom today:** nothing specific. The cookbook lives in the Kit file, generated from recipes.json in the prototype repo; progress in docs/cookbook/PLAN.md.
- **Gap:** no view of recipes and their status, no link from a recipe to the prototype screens that follow or break it, next recipes (CC-2, CC-3, CC-4, CC-8, CC-9) are tracked only in a doc.
- **Build:** a Cookbook view under Kit: recipes with status, Regenerate pages, and "screens that break this recipe" from the audits.
- **Satisfied when:** a teammate asks "how do we show a toast" and the answer is one link, followed everywhere.

### J13. Know cost and time

- **In his head:** "What did that cost, what was it spent on, and am I paying for Claude's own mistakes?"
- **Loom today:** Cost page (`cost.*`), price strip on each result (`cost-strip.*`), cap per instruction with Raise and go on, history from transcripts, Context kept small section, Figma split out.
- **Gap:**
  - The research says a loud dollar number per turn creates worry; Loom shows one on every result.
  - Turns spent fixing Claude's own bug are not marked.
  - Opus is still the biggest spender and Loom does not suggest a cheaper model for mechanical work.
- **Build:** a calm daily bar per room as the main view, per-turn price behind a tap, a "fixing its own mistake" mark, model suggestions.
- **Satisfied when:** he knows this week's spend without opening the Cost page, and is never surprised.

### J14. Teach Claude once

- **In his head:** "I said it. Keep it."
- **Loom today:** Learn page (`learn.*`): lesson candidates from the reviewer, Share with the team (docs/lessons.md) or Keep for me; LOOM_RULES in agent.cjs; the prototype's docs/design-taste.md.
- **Gap:** likes and hates said in a room are not caught automatically ("why is there no loop that catches 'I said, I like, I hate'", 30-11); no proof a rule reduced repeats (Replay in technique-cards).
- **Build:** catch taste and rule statements in rooms, show them as cards to keep, apply them before every UI change, count repeats per rule.
- **Satisfied when:** he never has to say the same rule twice.

### J15. Bring teammates in

- **In his head:** "Another designer installs this and works the same way, without me."
- **Loom today:** README install, Install Loom.command, Loom.app, Clone from GitHub with the one connect step, Sync and Push with the public guard, Check machine, the shared copy on GitHub, the prototype template and knowledge packs.
- **Gap:**
  - Project values are still partly hard-coded (onboarding-team: repo path, Figma keys, streams, owner map) instead of `loom.project.json`.
  - No fresh-install four-step first screen, no Team page, no claims for shared pieces.
  - The Commercial Claims knowledge pack is internal and left out of the shared copy, so a teammate starts with less than he has.
- **Build:** move every project value into `loom.project.json`; fresh-install screen; Team page and claims when a second designer is real.
- **Satisfied when:** a teammate's first page passes checks within the first hour, with no message to him.

---

## 3. Rules every screen follows

Visual
- Fineline: hairlines, precise spacing on the 4/8/12/16/24 rhythm (`tools/rhythm.mjs`), creative but neat. Grey must look refined, never muddy.
- The shell from the reference: cool grey chrome, one white surface, cards with soft inset rows, faint top light on edges, segmented tabs as a grey track with a white pill.
- One standard system font, sentence case. No mono caps labels.
- No hardcoded colours: tokens only (`--brand`, `--pill-dark` and the rest). Dark buttons use the logo's purple.
- Colour means something: cobalt = waits for you, red = a break or a problem, everything else neutral. Never colour alone: a word goes with it.
- Nothing touches or clips at a panel edge: one shared edge per panel, measured.
- No "slop": default-looking components where everything has the same weight.

Structure
- One primary action per screen; the rest go in More.
- The top of a page answers the question he actually asks, not what the system has.
- Dense list plus detail panel; big pictures only where the job is comparing pictures.
- Show the chain and make breaks loud; everything else quiet.
- Real data only. No mock, no sample conversations, no invented names.
- Show the data, do not embed a whole web page.
- Real complexity is folded, never removed (Technical details).

Words
- No long explanation text under headings. Short, plain, no dev words first.
- One word per idea, the same everywhere (case, proposal, request, version).
- Never the em dash.
- Say "could not check", "owner unknown", "counted 11 of 14": never round an unknown into a pass.
- Real brand logos where Figma, GitHub, Jira, Confluence are named.

Behaviour
- Every click gives a visible signal (state change or toast).
- Every save confirms first and acknowledges after; anything outward shows what goes out and waits for a press.
- Ask once per task, never per command; read-only never asks.
- Claude finishes the job: links open the page, "Chose:" is stated as fact, no closing offers.
- Every risky step shows its result before and can be undone after.
- Micro-interactions he can feel: light sweep while waiting, words glowing in, smooth height; off for reduced motion.
- Jira data and people's names never on a public link or a shared image.
- Verify like him: real clicks, a bare environment, the packed Loom.app, the build the team opens.

---

## 4. Ranked backlog

Top first. Format: what, job, why it matters for satisfaction, size (S, M, L). Items finished on 2026-12-09 are marked Done with their commit.

1. Done 2026-12-09 (e0fd636), first part: the Done card says "checked on the page (n pictures)" or "Not checked on the page" from what Claude really read, plus Still open. Still to add: thumbnail of the picture and the audit result on the card. Done card at the end of every turn: asked, done, how checked (screenshot thumbnail, audit result), what is open, "not checked" said plainly, no offers. J5. Kills "did it really do it?" and the ending-with-offers pain. M
2. Done 2026-12-09 (555e112): never lock the input; a message sent while Claude works waits as Next with Send now and remove. J5. His thought is never lost. S
3. Done 2026-12-09 (2c2e509, 7c20a0d): finish-the-job rules and the halfway guard; read-only commands need no Go card. J5. Stops "tell me if you want". S
4. Done 2026-12-09 (bacaa52): Preview follows This Mac and reloads after a room changes files. J5, J8. "The latest is what I just asked for". S
5. Done 2026-12-09 (2c2e509, 3af530a): page and case links in answers open Preview, in the state asked for. J5. No bare paths. S
6. Source stamp on every Preview: This Mac changed by room X at 14:32, Shared link deployed on date, v3 Final, Idea 2. J8, J5. Ends "which version is this?". S
7. What changed as before and after screens per affected case, most changed first, files second. J5, J7. He judges by picture. M
8. Done 2026-12-09 (e0fd636): live plain-words checklist at the start of each turn, ticked live, one line of current step and elapsed time, tool names behind details. J5. Tells slow from stuck. M
9. Undo this turn on every finished turn and Go back to here on earlier messages, kept across restarts, saying what cannot be undone (push, deploy). J5. Makes trying safe. M
10. One "Show the team" flow: freeze Presented or Final, one outward card (link, version, changes since last, Jira text), then deploy and verify:live by themselves. J8. Zero versions used so far; the team sees stale work. M
11. Claude's provisional calls visible as "not agreed" on the screen, and built where the designer decides (main or idea). J4. Prevents a repeat of the 24-11 review incident. M
12. Part done 2026-12-09 (e0fd636, the same read a third time is refused); still open: stop after 2 failed fixes. Loop guard: after 2 failed attempts at the same fix, stop with a plain card (what broke, what was tried, undo or another way). J5, J13. No paying for Claude's loops. S
13. Stop keeps the work and says so, with Undo beside it. J5. Stop never looks like undo. S
14. Ask once up front as a multiple-choice card with a recommended default, otherwise decide and log "Chose:". J5, J4. Only real product calls reach him. S
15. Waiting on you inbox on Today that includes Claude Code sessions outside Loom, with a one-line recap on return and an OS notification when a room finishes. J1. He runs several streams at once. M
16. "What is this" first line for rooms started from a screenshot or link: page, ticket, layer, which app, sections read. J2. Starts right without correction. S
17. Change list by layer on every Final version, plus one-page requests for locked layers and their status. J10. Dev never builds the wrong thing or another team's part. M
18. Handler check per ticket: walk the UX doc scenarios, screenshot each step, flag missing signal, ambiguous labels, missing confirm, basic accessibility. J7. Catches what he would catch. M
19. Fork: one intent gives three idea rooms in their own worktrees, compared as live screens. J6. The make-or-break test of "no Figma". L
20. Every state on one screen: AC x persona x size grid, tied to the code it came from, click opens it live. J7. Coverage without drawing. L
21. Figma generator for every screen in specs.json, the Desktop Bridge proven, and the fixer proven on a real failure. J11. Keeps Figma cheap beyond Claim overview. M
22. Route-and-shell check before any new Figma screen (same route, same frame, same active menu item). J11. Prevents the dashboard-in-claim-shell incident. S
23. Case paired with its Figma frame (person confirms) and a list of mismatches saying which side is newer. J11. One answer to "is Figma in sync". M
24. "This room knows" strip (project, ticket in focus, files read, rules in use, the brief), each item removable, brief editable. J5. No hidden memory. S
25. Calm cost: a quiet daily bar per room as the main view, per-turn price behind a tap, turns fixing Claude's own mistake marked, a cheaper-model hint for mechanical work. J13. Cost without worry. S
26. Catch "I like, I hate, I said" in rooms and offer them as rules in Learn; apply before UI work; count repeats per rule. J14. He never says a rule twice. M
27. Feedback inbox per ticket from Jira and Figma comments, sorted into decisions, questions, ideas; a comment after Final becomes a pending decision. J9. No lost feedback. M
28. Stand-in labels: "CHAMP shell stand-in, from the repo on date, may not match" when the real one moved. J3. Honest about what is a copy. S
29. Prove Point: measure that Claude edits the right file on the first round across real tasks. J5. Point is the base of Intend and Fork. S
30. Cookbook view: recipes with status, Regenerate, screens that break a recipe. J12. One book the team actually follows. M
31. `loom.project.json` for every project value, then the four-step fresh install screen. J15. A teammate starts without him. M
32. Team page and claims for shared pieces, only when a second designer is real. J15. No overwriting each other. M
33. Way to production: L5 changes as a pull request on the real MFE repo, after company permission is clear. J10. No handoff gap. L
34. Done 2026-12-09 (c8f386c): User flow v2, map of the work and per-ticket analysis with every state. J3. Where the ticket sits. L
35. Done 2026-12-09 (e67bc6e): ticket header with one primary action and More. All. One primary action rule. S
36. Done 2026-12-09 (b319e58): Loom.app, the Dock says Loom, opens from the Dock with the right PATH. J15. A real app, not Electron. S
37. Done 2026-12-09 (f4f48eb): brand purple buttons from the logo, through tokens. All. Colour that belongs to Loom. S

---

## 5. Open questions only the designer can answer

1. **Who presses Final (D1)?** The recommendation in the notes is: the designer, after the BA agrees, with the name recorded. Still not confirmed.
2. **Where are Claude's provisional calls built?** On main (fast, but the BA can see a guess on the main link after deploy) or on an idea branch until confirmed (safe, but slower to look at).
3. **Which word goes on the buttons: "Freeze" or "Save version / Agreed"?** The 25-11 decision said save and agreed, never freeze; the Versions tab now says Freeze as Presented and Freeze as Final.
4. **Per-turn price or a calm daily bar?** The cost plan shows a price on every result; the research says that creates worry. Which one leads?
5. **How much Figma stays?** Keep the Kit and cookbook in Figma for other teams for good, or plan the day the cookbook lives in Loom and Figma is export only.
6. **What do teammates get?** The shared Loom copy on GitHub is public and the Commercial Claims knowledge pack is left out. Should a teammate get the pack through the company GitHub instead?
