# Loom, every part checked: what it is for and how well it does the job (2026-11-26)

Judged against the real flow (`real-flow.md`), the designer's jobs (`designer-jobs.md` A to G) and the 10 principles (`principles.md`). Every part gets one of four results: **really works**, **halfway**, **still a sample** (not wrong yet, but not helping yet), **contradicts reality** (misleading, must be fixed first).

## 1. Part by part

**Left menu and screen header**: halfway
- For: takes you to every job, and opens Claude from anywhere
- Good: menu by job, not by system; the Claude button sits in the same place on every page; the Sample data label marks pages that are still fake
- Not good: real pages (Today, Tickets, Preview) are mixed with sample pages (Map, To review, Check machine) at the same level. The menu order does not follow the real flow (start > look > decide > send)

**Today**: really works
- For: A1 morning arrival, knowing what is running and what is waiting for us
- Good: real data from git and the workspace, a warning bar for stale shared links, starting work the way work really starts
- Missing: (1) the questions each Claude session **has left waiting**, which is the biggest thing "waiting for us" in real life (2) session names are fixed values, not live (3) no record of what was decided today

**Map (work per screen + claims)**: contradicts reality
- For: G team of several people, who holds what, shared pieces colliding (E1, E3)
- Problem: all the data is made up (Designer 2, an 8 hour claim, Card used on 14 pages) and the model does not match today's reality: one person with many sessions, nobody claims anything, and the real unit of work is the ticket, not the screen. That gives two units of work in one app (Work and Ticket)
- Its job is still real once the team grows, but for now it should be **Screens** built from real data: every page of the prototype, which tickets touch that page, the owner layer, when it was last changed. Add claims when there is a second person

**Tickets**: really works
- For: A2 take a ticket, F check and send, status, things to decide, version, idea
- Good: all real data, the Final rule enforced as in reality, no people's names from Jira shown
- Not good: (1) notes cannot be decided from here (you have to edit the file yourself), so it is only a reading page (2) no "is it right" per AC (built as written or deviation), even though the workspace already has the data (3) risk of duplicating the workspace's ticket page, which is made for the BA to read. Loom must be the view of the person doing the work (decide, save, compare, instruct Claude), not the view of the reader

**Preview**: really works
- For: B open a real case, view as whom, screen size, B6 who owns which part
- Good: the real prototype, honest about persona, layer labels over the screen
- Missing: (1) you cannot point at a part and instruct Claude (D1, the heart of giving instructions), even though the box for each part is already there (2) no matching Figma (C1, C2) (3) no two-screen compare

**To review**: contradicts reality
- For: reviewing other people's work
- Problem: made-up data ("Designer 2 asked for a review"), but the user's real review is **comparing pictures**: the working copy against each idea, per AC, then choosing. The workspace already takes real screenshots (BMPCC-22666 has 4 sets x 11 AC with md5 saying same or changed)
- It should be **Compare**: pick a ticket, see the pictures per AC side by side, Same / Changed, then decide the idea (merge or reject through the workspace's commands)

**Check machine**: still a sample
- A real job (first install) but not frequent. Checking the real thing is easy now (git, node, repo path, workspace files, gh-pages). It should be made real, because it is the first gate for the second designer

**Claude panel**: contradicts reality (in its model)
- It is one generic chat with Ask / Propose / Build modes set from the system's view, not from the job. Real life is many sessions on many topics, and most of the talking is Claude **asking him** or **reporting back**, not him asking. See section 4

## 2. Overall, how well the jobs are covered

- A know what to do: mostly (Today, Tickets), missing the waiting questions from sessions
- B look at the prototype: good (Preview)
- C look at Figma: nothing yet
- D instruct Claude: nothing real yet, and the sample panel has the wrong model
- E things that affect each other: only the layer labels in Preview; Impact is still made up
- F check and send: can read everything, cannot act yet (only copy commands), no picture compare yet
- G several people: only made-up data

Summary: the structure is right (the real parts do their job well), but **the core, instructing Claude and deciding, is not there yet**, and two pages (Map, To review) mislead because they tell a story that did not happen.

## 3. Scenario structure: wide to narrow

Every scenario is described in 7 dimensions so nothing is missed:
1. **Who**: one person with many sessions / team of 2 to 5 / reviewer / the BA who receives
2. **Starts from**: a screenshot / a link (Confluence, Jira, Figma) / a ticket / a problem in the real app / a question about meaning
3. **Scope**: one piece / one screen / one flow / one ticket / one epic or PI / across teams
4. **Layer**: ours / kit / shell / another team / library / unknown
5. **Stage**: explore / build / check / decide / save / share / change after Final
6. **Source of truth**: prototype / Figma / Jira and Confluence / git
7. **Risk**: undoable on the machine / writes to the repo / goes outside (deploy, Jira, Confluence)

**Wide (journey from start to end)**

- **W1 From a screenshot to an agreed version** (one person, screenshot, one ticket, ours, every stage)
- **W2 Comment after Final** (BA, Jira, one ticket, change after Final, goes outside)
- **W3 Wanting to change the CHAMP shell** (one person, screenshot, one screen, shell, explore up to sending a request)
- **W4 New PI, from open points to tickets** (one person, Confluence link, PI, several layers, explore)
- **W5 Understanding a dev word** (one person, question, no scope, changes nothing)
- **W6 A second designer joins** (team of 2, install, every scope, shared pieces collide)

**Narrow (testable one at a time, under each W)**

W1
- W1.1 Paste a screenshot + "ไม่เป็นระเบียบ" ["it's messy"] into Claude, and Claude says which page, ticket and stream this picture is before doing anything
- W1.2 Claude proposes a plan with the layers it touches, the user answers "เออ" ["yeah"], and the plan is carried out (yeah counts as approval only when a plan is waiting)
- W1.3 The result comes back as before and after pictures per AC, not a diff
- W1.4 Numbers on the screen contradict each other (for example 11 of 12 and 12 ACs): Claude must catch it by itself while checking
- W1.5 Can save as Presented, cannot save as Final because a note is open, and it says which one
- W1.6 Decide notes one by one (confirm / reject) with a name, and Final opens
- W1.7 Share: Loom shows everything that will go out (link, Jira text) and waits for the word go
- Edges: stale main link, the local prototype is not running, stale workspace data (show the time), slow network

W2
- W2.1 A Jira comment on v1 Final becomes a pending decision on that ticket
- W2.2 Try it on an idea branch, without touching the main link
- W2.3 Compare the idea pictures with v1 per AC (Same / Changed)
- W2.4 Merge then save v2; v1 becomes Superseded and says there is a v2
- Edges: two ideas change the same spot, the BA does not answer

W3
- W3.1 Click the header in Preview and instruct Claude; it says this is the CHAMP shell (L3) and only a proposal is possible
- W3.2 The proposal has a label on the screen saying it does not exist in the real app yet
- W3.3 Draft a one-page request for the CHAMP team (preview, not sent by itself)
- W3.4 The saved version states that this part is still waiting on another team
- Edges: owner unknown (left menu), the mock is older than the real thing

W4
- W4.1 Paste the Confluence open points link and Claude reads the whole page (does not stop at a timeout), summarised by priority
- W4.2 Lists which open points have no ticket yet
- W4.3 Which layer and which page each one touches
- Edges: big Confluence page, MCP drops, company data must never go to a public link

W5
- W5.1 Ask "MFE คืออะไร" ["what is an MFE"] and get an answer compared with Figma, pointing at the real thing on the screen (turn on Show owners)
- W5.2 No file is changed

W6
- W6.1 Check machine checks the real thing and passes
- W6.2 See who holds what (only now are claims needed)
- W6.3 Two people touch the same Card

## 4. Claude in Loom must not be a generic chat: split by job

From the real flow, the designer talks to Claude in 8 ways, and each needs something different back

1. **Point and tell (fix what you see)**: comes in as a picture or a part selected in Preview + one line. Must get: "what is this" (page, ticket, layer), then a short plan, then before and after pictures
2. **What is this (explain a word)**: must get an answer compared with Figma, pointing at the real thing on the screen, changes nothing
3. **Search wide (research)**: a link or a question. Must get a report with a source for every point, totals that add up, and whether it read everything
4. **Decide for me (straight answer)**: "คิดว่าตอบโจทย์ไหม" ["do you think it does the job?"] must get a one-line verdict + reason, willing to say "not yet"
5. **Compare and choose**: must get a picture board per AC, not text
6. **Decide a note or an idea**: must get a confirm card before saving, with the name of the person deciding
7. **Save and share (goes outside)**: must get a preview of everything that will go out, and wait only for the word go
8. **Claude asks back / reports back**: a session has done work and needs a decision. Must get a question with clear options and a recommendation, answerable in one click, from one place, without hunting for which session asked

The Claude panel structure that follows:
- **Rooms per stream and ticket**, not one chat. Rooms can be chosen, and a room knows its own context (page, ticket, case, selected part, pasted picture)
- **A box collecting what Claude is waiting on us for** (type 8) at the very top, and counted on Today
- **Messages are not just text**: plan card, before and after card, report card with sources, verdict card, card of what will go outside, "cannot / don't know" card. Each card has its own buttons
- **Language follows the user**: type Thai, get Thai, short, no em dash
- **Approve with a short word**: "เออ" ["yeah"], "เอาเลย" ["go ahead"], "go" count only when a card is waiting for approval, otherwise they are ordinary messages
- **Anything going outside must be clicked by hand** every time, even if he typed go ahead

## 5. Proposed next (ordered by effect on real work)

1. New Claude panel as in section 4 (sample first, using real examples from today for all 8 types)
2. To review becomes Compare, from the workspace's real pictures
3. Map becomes Screens, from real data (remove claims until there is a second person)
4. Today adds a "Claude is waiting on you" box (waiting questions from sessions)
5. Preview adds "Ask Claude about this part" on the Show owners rows
6. Check machine checks the real thing

## 6. Done 2026-11-26 (the user answered "All 6 in order")

1. New Claude panel: rooms per stream and ticket, a Waiting on you tab collecting questions from every session, cards per job for all 8 types (what, plan, result, explain, report, verdict, compare, ask, outward, cannot) built from today's real work (commit 2c97ec8b, d6dc8a57, 2a9b6a98), labelled Not connected yet everywhere
2. To review became Compare: real pictures from the workspace (BMPCC-22666, working copy + 3 ideas x 11 AC), md5 compared as Same / Changed, open large pictures side by side, Take this idea / Not this one shows the workspace's merge / reject command
3. Map became Screens: 23 real pages from the AC routes of every ticket, owner layer, tickets that touch them, open in Preview, ask Claude. Claims removed until there is a second person
4. Today: the Claude waits on you box and the count on the Claude button
5. Preview: an Ask Claude button on every Show owners row, sending that part, layer, page and case as context
6. Check machine checks 8 real things (git, Node, Claude Code, repo, workspace data, shared link, whether a company token exists, local prototype), does not read the token

Removed: all sample data (Designer 1/2, claims, thumbnail pictures), the Map page, To review, sample work details, `tools/walk.mjs`. Every page now has real data, except the Claude panel, which is labelled as a sample

## 7. Left menu (2026-11-26)

Every part says what is waiting behind it, not just a link: Find (tickets and screens, Enter opens the first one), the count on Today (Claude waiting), Tickets (tickets with a note blocking Final), Compare (ideas still open), each with a description on hover, the last case under Preview (opens straight on the same case #/preview/KEY:AC), Streams with a dot showing whether it changed today, click to enter the Claude room, Recent tickets (5), footer: work not shared yet and machine status. When collapsed to icons, counts become dots. The menu's memory is kept in this machine's localStorage only
