# After Figma: Loom makes the world no longer need drawings of screens

Written 2026-12-01 (claim-management-f2) from the instruction "กูไม่ต้องการเป็น figma แต่ต้องการสร้างสิ่งใหม่ที่โลกไม่จำเป็นต้องใช้ figma อีกต่อไป" [I don't want to be Figma, I want to build something new so the world no longer needs Figma]

## 1. Core belief

Figma exists because the real thing is too expensive to play with, so people draw a picture of the screen first and then translate the picture into the real thing.
Every problem the team hits comes from the gap between the picture and the real thing: the picture lies about data, states are incomplete, nobody knows who owns what, and the translation drifts
(prototype repo: 199 of 395 commits are fixes or reverts).

When AI can build the real thing fast enough, drawings are not needed.
**Loom is not a better drawing tool. It is a place where the designer decides directly on the real thing.**

If Loom ends up like Figma (canvas, boxes, dragging), it has lost, because that admits a picture is still needed.

## 2. The jobs Figma does, and how each one goes away

Do not copy the tool. Copy the job, then make that job need no picture.

1. **Try many ways (explore)**
   Figma: draw several rough versions.
   Loom: state the intent in one sentence and get several real versions at once. Each is a branch that runs. Choose by eye, not by drawing.
   Roughness does not come from pencil lines but from trying a new way costing almost nothing.
2. **Say what you want (specify)**
   Figma: redlines, spacing specs.
   Loom: point at the real thing and talk. Loom knows which component, which file, which tokens and who owns what you pointed at.
   The spec is code that has passed audit. There is no second translation.
3. **Get people to see the same thing (align)**
   Figma: share a file link, comment on the picture.
   Loom: share a link to the real thing in every state. Comments are attached to the element and the AC.
   BA and PO decide on what users will really meet.
4. **Keep the system (system)**
   Figma: a library that must be maintained alongside the code.
   Loom: the system is the real components and tokens. Misuse is impossible because audits block it.
   As for the Figma Kit, if people still need it, export it from the real thing (the figma-doc pipeline already does this).
5. **Every state covered (coverage)**
   Figma: draw as much as you have energy for.
   Loom: AC times persona times screen size times extreme data, built from mock data, without drawing a single picture.
6. **Know what you can change (ownership)**
   Figma: no idea at all.
   Loom: layers L1 to L6 on the real screen. A layer that is not ours becomes a request to its owner, with before and after pictures and the impact.
7. **Remember why (memory)**
   Figma: none.
   Loom: every change is tied to intent, AC, evidence, and lessons that become rules.

## 3. Loom's five primitives (everything is built from these five)

1. **Point:** point at anything on the real thing and know its full identity: component, file, token and owner.
2. **Intend:** say what you want and AI changes the real thing. If it is ours you get a diff; if it is someone else's you get a request.
3. **Fork:** one intent gives several ways. Every way runs and can be compared.
4. **Judge:** see every state of every way, with evidence that expires by itself when the code changes.
5. **Learn:** what gets fixed again and again becomes a rule. A rule must prove with Replay that it really reduces repeat fixes, or it must be retired.

Today Loom has parts of 2 (the Claude room), 4 (Compare as still pictures) and 5 (Learn).
What is missing is **Point accurate to the element level**, which is the base of all of them. If pointing is not accurate, Intend has to be explained in words, and it turns back into a chat room.

## 4. What is still missing

- **Element-level Point:** right now it can only point at a "part" of the page (header, page section) but does not know which component, file or token it is.
- **Several runnable options at once:** every room writes to the same folder. No worktree yet.
- **Every state on one screen:** Preview opens one case at a time.
- **A link for people who don't use git to decide on:** the shared link has not been deployed since 24-11 and the version is still 0.
- **A way to production:** the prototype is a copy. There is no conversion of L5 diffs into a PR on the real MFE repo yet.
- **Quality judges:** no automatic axe/a11y, and no persona walking the flow as a routine job yet.

## 5. Obstacles

1. **Trying many ways must really be cheap:** if getting 3 ways takes longer than drawing 3 pictures, the designer will go back to Figma. This is the make-or-break test.
2. **The organisation lives on Figma:** other teams, devs and the cookbook still use Figma. Loom must export Figma for those people automatically, not force them to stop using it.
3. **The prototype is not production:** ng-aquila 22.6 differs from 21.10, and the shell and other MFEs are copies. The screen must always say which parts are real and which are copies.
4. **Company permissions are unclear:** not yet known whether a tool built on the Agent SDK may be handed out, and whether the gateway supports it (runtime-plan §8).
5. **Still only one user:** Loom is not in git yet and is still tied to one machine.
6. **AI speed:** small value changes (spacing, variant) must show results instantly, with AI writing the code afterwards.

## 6. Why it can win

- **Knows truths the picture does not:** real data, real states, real owner layers.
- **Cannot break the system:** 23 audits check before commit.
- **No handoff:** what was decided is what ships.
- **Domain knowledge and the team's taste:** used for checking every time, not only in people's heads.

## 7. Build order (each step ends as something usable)

1. **Element-level Point** (started 2026-12-01)
   Point and see the component, template file, tokens used, owner, and send it to Claude with full identity.
   Passes when: Claude edits the right file on the first round without searching.
   **Status 2026-12-01: v1 works**
   - Point button in Preview: point anywhere, and that click does not act in the prototype.
   - Side panel shows: owner layer, the component that draws it, html/scss/ts files, the wrapping component, the NDBX piece, and style with tokens whose values match (filtered by type).
   - Tell Claude opens a room with full identity.
   - Files: `console/electron/prototype-probe.cjs` (the Point part), `console/src/app/point.ts`, `console/src/app/component-map.ts` (built with `node tools/component-map.mjs`, 210 tags), Preview
   - Test: `node tools/walk-point.mjs` real clicks on 10 items, all pass, console has no errors.
   - Not proven yet: whether Claude really edits the right file on the first round (needs trying with real work).
   - Limits:
     - a token whose "value matches" does not mean the file really uses that token (Claude has been told)
     - nested `var()` or `calc()` values may not match
     - the component map must be rebuilt when there are new components
     - pointing at an NDBX piece gives L1, which is the owner of the "piece", not of the "place it sits"
2. **Test the belief:** do one real ticket without opening Figma, and note when you wanted to go back to Figma and why.
3. **Fork:** one intent gives 3 ways in separate worktrees, then Compare as real screens.
4. **Every state on one screen:** use pictures tied to the code hash, and open as a real screen on click.
5. **Decision link for BA/PO:** comments attached to the element and AC.
6. **Export Figma automatically:** for people who still need it.
7. **Way to production:** L5 diffs become a PR on the MFE repo. Permissions must be cleared first.
8. **Team:** claims open when there is really a second person.

## 8. What we don't do

- No Figma-style canvas for dragging boxes
- No vector drawing tool
- No extra per-job documents like Azimuth
- Do not hide the "?" to make it look simple (principles item 6)

## 9. Not known yet

- How accurately an element can be traced back to its file on the real build (github.io is a production build with no debug info). For now it uses the component's tag name.
- How heavy dozens of canvases will be on Electron on one machine.
- Whether other designers will give up sketching in Figma. Step 2 will answer this.
