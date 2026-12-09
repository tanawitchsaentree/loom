# Loom: a designer's jobs, from 1 person to many (draft 2026-11-26)

This document thinks from the designer's seat only. It is not yet tied to real integration (Agent SDK, git, Figma API). The dev environment parts are kept apart in section 9. The facts come from the claim-management prototype, the company repos, the team's Figma file and `docs/runtime-plan.md`.

---

## 1. The most important point: what you see on screen is stacked in layers, and each layer has an owner

Our prototype is a single Angular app that "imitates" the whole real page. But the real thing is put together by many teams, so a designer can really change only some layers. If Loom does not say so, the designer changes something that belongs to someone else, hands it to dev, and then dev cannot build it, or builds it and clashes with another team.

Layers from bottom to top:

- **L1 Library (NDBX, A1):** buttons, form fields, tables, icons. Owned by Allianz's NDBX / A1 teams. **Cannot be changed.** You can only ask (request), or wrap it as our team's own piece and record that it departs from the library.
- **L2 Team Kit (CO/\*):** masters our team built from the library, such as CO/Confirm Dialog, CO/Summary Row. They live in our Kit file. Owned by the designer who looks after the kit. **Can be changed, but only through the owner**, because it affects every page that uses it.
- **L3 CHAMP shell:** the header, system banner, right panel (tasks, notes, files, activity, AI summary), the claim page tab bar and moving between MFEs. Owned by the CHAMP team (repo `bmp-claims/claims-champ-fe`). **Cannot be changed.** In the prototype it is only a stand-in. If you change it here, the real thing does not change.
- **L4 Other teams' MFEs:** Policy overview, Financials, Make payment, Reserves, Parties. Owned by other teams in the train. **Cannot be changed.** The prototype has only stand-ins.
- **L5 Our team's MFEs:** Claim overview, Sections, Loss information, Loss overview, Entities & damages, Edit loss events, Orphan loss event, Summary, Portfolio widget. **Ours, can be changed** (subject to claiming).
- **L6 Prototype tools:** DEV banner, ticket runner, mock data, persona switcher. Not product. Real users never see them. They can be changed, but must never mix into what is handed to dev.

Rules Loom must keep visible at all times:

1. Every area on the prototype screen has a layer label and an owner, shown with one button ("Show owners"). Colour with words, never colour alone.
2. When a designer points at or asks to change an area in L1, L3 or L4, Loom does not change it in place. It turns it into a **proposal**, made on an idea branch with pictures, and creates a **request** to the owner. The prototype screen shows the proposal with the label "Proposal, not in the real product yet".
3. L3/L4 stand-ins always say what they imitate and as of which date, for example "CHAMP shell stand-in, from the repo on 26-11-2026". If the real thing has changed and ours has not caught up, it shows "May not match the real product".
4. If Loom does not know who owns an area, it says "Owner unknown". It never guesses that it is ours.

Where the owner map comes from (Loom reads it itself, then a person confirms): each MFE's `navigation.json`, CHAMP's shell-config, `nx-*` tags and the library catalog, the list of CO/\* masters in the Kit, page objects in `testing/src/pages/` (meaning the real thing exists but belongs to another team). Kept as one file in the repo (`.loom/owners.yaml`), editable and with history.

---

## 2. Words used on screen (one language for the whole team)

- **Work:** one screen or component that someone can hold (formerly called unit).
- **Case:** one situation you can view in the prototype = ticket + AC + persona + data set + screen size. For example "BMPCC-22666 AC-03, viewed as Klaus, a claim with two reserves, laptop screen".
- **Prototype:** the app that really runs, where every case can be viewed.
- **Frame:** a page in Figma paired with a case.
- **Layer / Owner:** the layer from section 1 and its owner.
- **Proposal:** a change not yet decided, kept off the main link.
- **Request:** an ask sent to the owner of a layer we cannot change.
- **Version (vN):** a frozen snapshot whose link never changes. The only thing dev uses as reference.

---

## 3. People involved

- **Designer (maker):** holds work, changes it, sends it to checks, sends it to review. Wants to be fast and not break other people's things.
- **Area owner / kit owner designer:** looks after L2 and one area (for example Financial pages). Approves changes to shared pieces.
- **Reviewer:** another designer with little time. Needs before and after pictures and the questions to decide.
- **Design lead:** wants to see the whole team's picture without asking, and does not want to look like they are watching people.
- **Outside Loom (affected, but do not use Loom):** BA / PO view frozen versions and decide, dev reads the version + Jira, the CHAMP team / other MFE teams / NDBX team receive requests.

---

## 4. The designer's jobs

Format: **When...** (situation) **I want to...** (action) **so that...** (desired outcome), followed by what Loom gives and the unusual cases.

### A. Know what to do

**A1 Start the machine in the morning**
When I start the day, I want to know which stage my work is at, what is waiting on me and who touched things I use, so that I start on the right work without asking anyone.
- Loom: Today (exists) + requests I sent that got an answer + stand-ins that may no longer match the real thing.
- Unusual: the machine cannot reach git. Go to the Check machine page first.

**A2 Receive a new ticket**
When I get a ticket from Jira, I want to see every AC turned into a case I can open, and know which ones touch layers that are not ours, so that I know the scope before I start.
- Loom: the ticket page = a list of ACs, each with the label of the layer it probably touches, for example "AC-04 touches CHAMP's right panel: proposal only".
- Unusual: the AC is unclear. Loom picks the defensible reading and records it as an assumption instead of asking back (the repo's way of working).

**A3 Tell what is agreed and what is still an idea**
When I open the prototype for others to see, I want to know whether what is shown is Final, Draft or Proposal, so that dev does not build from something not yet agreed (real incident 24-11-2026).
- Loom: every prototype screen has a bar showing the source: "Main link (in progress)", "v3 Final", "Proposal idea/22666-2".

### B. View the prototype

**B1 Open any page**
When I want to look at work, I want to open the page I need in Loom's panel right away, so that I do not have to open a terminal or a separate browser.
- Loom: the Preview panel runs the prototype from my worktree (my own, not someone else's). Pick the page from a list.
- Unusual: the build is broken. Show why in plain language, and a "Let Claude fix it" button.

**B2 Open a specific case**
When I want to view one situation, I want to pick the ticket, AC, persona, data set and screen size and get that screen right away, so that I see what a real user would see in that case.
- Loom: a five-field case picker on the Preview panel (uses the ticket runner, View as and stateOverrides the prototype already has, nothing new built). Remembers the last case.
- Unusual: the AC is not built yet (buildStatus todo). Say it does not exist yet and offer to have Claude build it.

**B3 Compare**
When there are several options or versions, I want to put two to four screens side by side (same case, different versions, or different cases), so that I can choose by eye.
- Loom: Compare mode (the prototype already has a Compare tab per AC). Scroll together, highlight the differences.

**B4 View as someone else**
When I design a page that each role sees differently, I want to switch persona without leaving the case.

**B5 Send others the same case**
When I want a reviewer or BA to look at one spot, I want a link that opens straight to that case in that version, so that I do not have to explain how to get there.
- Limit: public links must not contain Jira data (as agreed).

**B6 Know who owns each part of the screen**
When I look at the screen, I want to turn on layer labels over it (Show owners), so that I know at once which parts can be changed and which are CHAMP or another team.
- This is the answer to "the prototype does it, but the real thing is a shell that cannot be changed".

### C. View Figma

**C1 Find the frame that matches the case**
When I view a case, I want to see the paired Figma frame without hunting through the team file (which has duplicates in 2 to 4 places), so that I know which design is the agreed one.
- Loom: pairs case and frame with a person confirming (no guessing). Shows the frame's status from the section colour in the team file (Approved, In progress, To be discussed...). If statuses conflict, say they conflict.
- Unusual: not paired yet. Let the designer choose from a list of frames Loom has already shortlisted.

**C2 Put the prototype next to Figma**
When I check whether the build matches, I want to see both sides next to each other and a list of mismatches (spacing, swapped components, text), saying which side is newer, so that I choose myself which side to follow.
- Loom does not decide for you (former J11).

**C3 Find a component's master**
When I find a component on screen, I want to click and go to its master in the Kit or library, so that I see where it comes from and where else it is used.

**C4 Read Figma comments about my work**
When comments are left open (the team file has more than 100 since 05-2026), I want to see only those on frames of my work, sorted into decisions, questions or ideas.

### D. Tell Claude what to do

Principle: the designer speaks design language and points. Claude must know the context itself from the screen that is open.

**D1 Point and speak**
When I see something to fix, I want to click on the prototype screen (or on a Figma frame) and type what I want, so that I do not have to name a file or component.
- Loom sends Claude: the open case, the selected part with its layer and owner, the paired Figma frame, the repo's rules.
- Examples: "Here I want the Take claim button next to the name." "Make an empty state for the Tasks card following the existing pattern."

**D2 See the plan before the change**
After asking, I want to see what Claude will do, which layer it touches and how many cases it affects, before it makes the change, so that I can stop it before something breaks.
- Loom: a short plan in sentences + the list of affected cases + a label "Touches the Kit: the owner must approve" or "Touches the CHAMP shell: will be made as a proposal".
- Buttons: Do it, Make it a proposal, Change the plan, Cancel.

**D3 Watch it work, and be able to stop it**
While it works, I want to see progress in plain language ("Adding the empty state", "Taking check pictures of 6 cases") and be able to stop at any time.
- Claude's permission requests (edit files, run commands) appear as buttons in the panel. No need to see terminal commands unless you choose to look.

**D4 Get the result as pictures, not a diff**
When done, I want to see before and after pictures of every affected case, ordered from most changed to least, so that I accept by eye.
- The code diff sits in a folded "Technical details" section.

**D5 Go back**
When I do not like the result, I want to go back to before that instruction, so that I dare to try things.
- Every instruction Claude carries out = one checkpoint in the work. You can step back one at a time.

**D6 Just ask, no changes**
When I am unsure, I want to ask "Why is this like this?", "Where else is it used?", "How does the real product do it?" and be sure it will not change anything.
- Claude has three modes: **Ask** (read only), **Propose** (works on an idea branch, does not touch the main work), **Build** (changes the work I hold). The default is Ask for work I do not hold and Build for work I hold.

**D7 Claude must say when it cannot or does not know**
When an instruction needs a change to a locked layer, or there is not enough information, I want it to say so plainly and offer a way that works (proposal + request), instead of quietly changing the stand-in and acting as if it is done.

### E. Change components or the shell that affect each other

**E1 Know the impact before touching shared pieces**
When I am about to change a component in the Kit (L2) or a shared component in our MFE, I want to see every page and every case that uses it, with the names of the people holding those pages, so that we talk before the change.
- Loom: the Impact page = list of pages that use it + thumbnails + holders + the count that cannot be counted (say plainly how many pages could not be counted).

**E2 After the change, see everywhere it changed**
When I finish changing a shared piece, I want a grid of before and after pictures of every page that uses it, so that I catch pages that broke by accident.

**E3 Two people touch the same shared piece**
When another person and I both need to change Card, I want to know before we start and agree who goes first, or merge it into one piece of work, so that one change does not wipe out the other (there is already a warning bar in Today).
- Loom: claiming a shared piece is a separate claim. Who holds Card must be clear. The second person can choose: wait, ask to join (work together on one branch), or make a separate proposal.

**E4 Want to change the shell (CHAMP) or another team's MFE**
When my design needs the header, right panel or tabs to change, I want to make it as a proposal in the prototype so it can be seen, then send a request to the owning team with pictures and reasons, so that they can decide and our dev team does not change things that are not ours.
- Loom: a request is a one-page document: what, why, before and after pictures, related cases, who asked, status (sent, answered, accepted, declined).
- My work that depends on an unanswered request shows "Waiting for the CHAMP team", and the frozen version must state that this part is still a proposal.
- Unusual: it is not known which team owns it. Send it to the design lead to help find the owner.

**E5 Want to change a library component (NDBX / A1)**
When a library component is not enough, I want to know the right way: use an existing variant, wrap it as CO/\* in the Kit and record the departure, or ask the library team, so that I do not quietly overwrite the library.
- Never edit library files in Figma and never hack styles over it in code (a rule the repo already has).

**E6 The Figma Kit and the code must move together**
When I change a master in the Kit, I want Loom to tell me the prototype code has not caught up (and the other way round), so that the two sides do not drift further apart.

### F. Check and hand over

**F1 Check before sending:** a check list in sentences (already on the work page) + new items: "Did not change a locked layer directly", "Every proposal has a request", "Stand-ins are not older than the real thing".
**F2 Send for review:** the reviewer sees before and after pictures per case, the layer label of every changed spot, and the questions to decide (partly exists).
**F3 Answer comments:** from Jira and Figma gathered in one place, sorted into decisions / questions / ideas. Ideas become proposals and are never put on the main link directly.
**F4 Freeze and hand over:** you get vN + a link that never changes + **a list of changes by layer** ("3 items in our work, 1 item is a proposal to CHAMP waiting for an answer"). This is what dev needs most.
**F5 BA decides:** the BA sees the version and the proposals to choose from. The decision comes back as a status in Loom (Final: who pressed it, with the name recorded).

### G. Working with many people

**G1 Claim work:** one person at a time, expires on its own (already on screen).
**G2 Areas and owners:** teams of 6 or more split into areas (for example Claim file, Financials, FNOL), each with an owner. Use the divider pages the team's Figma file already has as the starting point.
**G3 Hand over mid-way:** when I go on leave, I want to leave a hand-over note (which stage, what is left, what has been decided) for the person taking over.
**G4 Team overview:** the design lead sees which work is stuck and why (waiting on a request, waiting on review, failed checks), not who is fast or slow.
**G5 Each person's Claude does not clash:** my Claude works only in my worktree and respects claims. If told to touch work someone else holds, it must stop and say so.

---

## 5. The same jobs, but different by team size

- **1 person:** no enforced claiming (just a note). Review yourself after a break. Requests to other teams are still needed (locked layers are always locked, however small the team). Claude's Build mode is the default.
- **2 people:** see each other's claims, warn on clashes, no blocking. Cross review. Touching the Kit only warns.
- **3 to 5 people:** enforced claiming. Touching the Kit needs the owner's approval. Maker and reviewer are different people. Claude is blocked from changing work someone else holds.
- **6 to 10 people:** areas and owners, a freeze queue, a daily summary. Requests to other teams go through the area owner first (so the CHAMP team does not get duplicate requests from several people).

What does not depend on team size: locked layers, Jira data never goes out on public links, dev refers only to frozen versions.

---

## 6. Test scenarios (continuing from S1 to S11 in designer-seat.md)

Built 2026-11-26: S12 (pick a case on the real prototype) and S13 (Show owners on the real screen) in the Preview page. Test with `node tools/walk-preview.mjs`.

- **S12** Open a case: pick BMPCC-22666 AC-03, persona Klaus, laptop screen, and see that screen in the Preview panel.
- **S13** Show owners: turn on layer labels on the Claim overview page. The header and right panel show as "CHAMP shell (cannot be changed)", Policy overview as "Other team", the cards on the page as "Ours".
- **S14** Point and instruct: click the Tasks card, type "Make an empty state", see a plan affecting 2 cases, press Do it, get before and after pictures.
- **S15** Instruct a shell change: click the header, type "Move the notification button to the left". Claude answers that it is the CHAMP shell and offers to make a proposal + request. Accept, and get a proposal with a label and a one-page request.
- **S16** Just ask: in Ask mode ask "Where is Card used?", get an answer, no file is changed.
- **S17** Go back: after S14 press back and return to the previous screen.
- **S18** Impact: open Card and see 14 pages, 11 counted + 3 that could not be counted, and the holder of each page.
- **S19** Shared piece clash: Designer 2 holds Card. I tell Claude to change Card. Claude stops and says Designer 2 holds it, and offers wait / ask to join / make a proposal.
- **S20** Figma next to the prototype: open a case and see the paired frame, status Approved, and a list of 2 mismatches saying which side is newer.
- **S21** Freeze: get v4 with a list of changes by layer "3 ours, 1 proposal to CHAMP waiting for an answer".
- **S22** Old stand-in: the real shell changed. Loom shows "CHAMP shell stand-in may not match the real product (the real one changed 3 days ago)".
- **S23** Solo: a team of 1, no blocking, but S15 is still a proposal + request as before.
- **S24** Hand over mid-way: Designer 2 goes on leave and leaves a note. I take over the work and see the note and the open stage.

---

## 7. Effect on Loom's screens (what must be added to what exists)

1. **Preview:** a prototype panel in the app + five-field case picker + Show owners button + a source bar (main link / vN / proposal).
2. **Figma side by side:** switch Preview into two sides, prototype | frame, with a list of mismatches.
3. **Claude panel:** an input tied to the selection, Ask / Propose / Build modes, plan before acting, progress, permission buttons, results as before and after pictures, go back.
4. **Impact:** per shared component.
5. **Requests:** the list of requests sent to other teams, their status, and the work waiting on each.
6. **Ticket:** ACs as a list of cases with layer labels.

Proposed order (fastest value first): Preview + case picker, Show owners, Claude panel in Ask mode, then Build / Propose, Impact, Requests, Figma side by side.

---

## 8. Assumptions (decided for now, recorded, can be changed)

- **[L-1]** Six layers as in section 1. L3 and L4 are told apart by the owning repo.
- **[L-2]** The prototype's left panel is that menu. It is not yet known where Commercial shows its menu in the real product (CHAMP's portal frame has no left menu), so it is labelled "Owner unknown" until confirmed.
- **[L-3]** case = ticket + AC + persona + data set + screen size, using the mechanisms the prototype already has (ticket runner, View as, stateOverrides). No new system is built.
- **[L-4]** Pairing a case with a Figma frame needs a person to confirm the first time. Loom can suggest but does not pair on its own, because the team file has duplicates in many places.
- **[L-5]** Each person's Claude works only in that person's worktree.
- **[L-6]** Claude's defaults: Ask on work not held, Build on work held.
- **[L-7]** In the first version, a request to another team is a document Loom creates, and the designer sends it themselves through the channel that team uses (Jira, Teams). Loom does not send it yet, because sending outside needs the designer to press.
- **[L-8]** L3/L4 stand-ins are tied to the date of the source repo, and are checked for staleness when Loom opens.

---

## 9. Kept apart: the dev environment (not the designer's job, but the boundary must be known)

Things on the dev side that Loom does not touch:
- all the real MFE repos, builds with packages from Nexus, CI on company runners, deploys through Helm to dev / test / preprod (the dev team presses).
- the CHAMP shell and other teams' MFEs belong to their owning teams.

Differences the designer must understand:
- the prototype is one app imitating the whole page. All data is mock. There is no backend.
- the real product is put together from many MFEs in the CHAMP shell. Data comes from real APIs.
- things that are easy in the prototype (moving things across layers, changing the shell) may need cross-team talks in the real product, or may not be possible. So Loom must label layers from design time, not at hand-over to dev.

Hand-over points between the two sides (the contract):
1. the frozen version (link never changes) + the link in Jira
2. the list of changes by layer, and requests still waiting
3. a case per AC that can be opened one at a time
4. nothing from the prototype tools (L6) mixed into what is handed over

What dev gains (without using Loom): the Claude review in the company CI can already read PRs. If later we want it to also check "does this PR change a layer the team does not own", it uses the same owner map file.
