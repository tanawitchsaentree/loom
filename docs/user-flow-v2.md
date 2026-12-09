# User flow v2: where this ticket sits in the real work (plan 2026-12-09)

Instruction: "user flow มันกระจอกไป ... สำคัญตรงบอกว่า point ของ ticket มันคือส่วนไหนใน userflow หรือบางอันไม่มี user flow ... state ยังไง context ยังไงก็ต้องคิดก่อน" (the user flow is too weak ... what matters is saying which part of the user flow the point of the ticket is, or that some have no user flow ... what the states are and what the context is must be thought through first)

## 1. What the old one is (plainly)

The User flow tab does not analyse anything. It is a **text reader** (`console/src/app/flows.ts`) that takes the `## Journey` heading in `docs/ux/<key>.md` and draws it as boxes in a row
- If the doc writes the Journey as a 7-line list, you get 7 boxes in a straight line (BMPCC-22395 is the picture the user sent)
- It does not know what the ticket changes, where it sits in the whole work, how many roles there are, or that some tickets have no flow at all
- Tickets with no doc in `docs/ux` (most of the 46 tickets) have nothing to show

Understanding the real flow needs reading several sources and thinking (Jira, AC, UX doc, screens in the prototype, the domain overview), which a parser cannot do. So it has to be **AI analyze** with a fixed output shape, and Loom draws from that shape

## 2. Questions this page must answer (in order of importance)

1. **Where this ticket touches the real work:** which part of the claim lifecycle, who does it, on which screen
2. **What it changes there:** a new step, a changed step, a new branch, a rule at a decision point, a new state, or only looks
3. **How before and after differ:** is the person's work faster, fewer steps or more steps
4. **Which part each AC proves**, and which parts of the flow have no AC behind them (gaps)
5. **What is still unknown:** open questions, tied to the step they affect
6. **Does it clash with other tickets:** other tickets that touch the same step
7. **If there is no user flow:** say plainly what kind of ticket it is and where people will meet it

## 3. There are several kinds of flow (one ticket can have more than one)

| Kind | Answers | Example |
|---|---|---|
| Lifecycle | which part of the claim lifecycle the ticket is in | FNOL, triage, assign, investigate, reserve, pay, recover, close |
| Task | one person doing one job to the end, on which screen | reassign your own claim |
| Roles (swimlane) | who hands over to whom | handler, claims manager, broker, system |
| State | how a thing changes state, where the ticket changes the rules | claim: open, pending, closed, reopened |
| Navigation | where you come into this screen from, where you go next | dashboard to claim overview to edit |
| Decision | branches, unusual cases, permissions, empty data | open tasks left, the claim cannot be closed |

**No user flow** (state the kind clearly, never leave it blank):
- **Content / template / document**, for example a confirmation letter or a notification template: show who receives it and when in the lifecycle
- **Rule / config**, for example approval thresholds: show the decision point this rule changes
- **Visual / polish**, for example UI enhancements: show the screens touched, do not make up a fake flow
- **Data / backend / integration**: show the step where this data appears for people to see
- **Research / spike**: show the question it answers and the step waiting for that answer

## 4. Main picture: a "Big picture" that is big enough

### 4.1 Domain map (built once, shared by every ticket)
- The whole commercial claim lifecycle, split into stages and steps, with roles, screens (routes in the prototype), and owning domain/team (15 domains from the Commercial Claims Master Deck)
- Built by AI from: Master Deck, Lead_Designer_Overview.md, cookbook screen map, prototype routes, all Jira epics
- Kept in the project repo at `docs/ux/flows/domain.json` (the team sees the same thing, git keeps history). Designers can edit it in Loom
- Every ticket is tied to step ids in this map, so they can all be laid out on the same map

### 4.2 Three levels of viewing (zoom from big to small)
1. **Portfolio:** the whole domain map, with a dot for every ticket in the PI placed at the step it touches. You see which parts are crowded, which are empty, which tickets clash (also used on the Tickets page)
2. **Ticket in context:** the same map, but everything is faded except the part this ticket touches. That part expands with a "This ticket" label and says the kind of change (new step, changed, new branch, rule, state, visual only)
3. **Ticket flows:** the ticket's own flows, with tabs only for the kinds that really exist (Task, Roles, State, Decision). No empty tabs

### 4.3 What is on each box
- Change label: New, Changed, Same, Removed (colours by meaning, not random colours)
- The AC that proves this step (click to open the case in Preview)
- Open questions that affect this step (orange dot)
- Screen: the prototype route and a Try button
- Owner: layer L1 to L6 (uses the existing owners.ts)
- **Source and confidence:** every box says where it comes from (AC-3, a Jira comment, a line in the UX doc, a route). Boxes the AI guessed are dashed and counted in the "Assumed" list

### 4.4 Before / After
Switch instantly. Steps added or removed show as shadows. At the top, a short result, for example "2 steps fewer for the handler, 1 new decision"

### 4.5 Gaps
A list the AI finds: steps with no AC, branches where nobody wrote what happens (not enough permission, empty data, error, several claims at once), roles mentioned but with no step. Click to get a question you can copy to ask the BA or PO

## 5. The AI analyze button: states

| state | What you see | What you can do |
|---|---|---|
| Not analysed | the flow from the UX doc if there is one (labelled "From the UX doc, not analysed") or empty, with an "Analyse the flow" button and an estimated price | analyse |
| Needs the domain map | no domain.json yet | "Build the domain map first" (once per project) |
| Analysing | the step being done, one row at a time (reading Jira, reading AC, looking at screens, placing on the map, finding gaps), price meter, can stop | stop |
| Analysed | everything in section 4, with the date and the sources used | edit, analyse again |
| Stale | a source changed after the analysis (Jira, AC, UX doc, route). A bar says what changed | "Update" analyses only the changed part |
| No user flow | a card with the ticket kind (section 3) and where people will meet it | confirm or dispute |
| Needs answers | could analyse but is stuck on key questions. It says which answer would change the flow | copy the questions |
| Failed | the reason in plain words, and the part already done | try again |

**Designers can edit:** drag a ticket's dot to another step, change the kind of change, change "No user flow" to having a flow, rename steps. Every edit is kept as `overrides`, separate from the AI result. A new analysis does not overwrite what people edited, and repeated edits become rules in Learn

## 6. Context: what the AI gets, and how much

**Per project (once, the domain map):** Master Deck (the relevant parts), Lead_Designer_Overview.md, cookbook screen map, the route list, all epics in Jira. Uses Opus or Sonnet once, expected to cost no more than $1. The result is reviewed by a designer before use

**Per ticket:**
- Jira: summary, description, all AC, latest comments, epic, linked tickets (`public/tickets/<key>.json` and the Jira API)
- The ticket's UX doc if there is one (`docs/ux/<key>.md`)
- A short version of the domain map (id, name, role, route only, about 3k tokens)
- Related screens: route and component name from the screen map (no screenshots unless asked)
- Other tickets that touch the same step: name and the point they touch (from existing analyses)
- In total about 10k to 25k tokens, using Sonnet 5.5, about $0.05 to $0.15 per ticket (measure for real after building)
- Follow the principles in cheap-runs.md: a new session every time, a thin base, results come back as JSON to the schema, not text

**Output:** `docs/ux/flows/<key>.json` in the project repo
- `kind`: has a flow, or which no-flow kind (section 3)
- `anchors`: ids of the domain map steps the ticket touches, with the kind of change
- `flows[]`: kind, steps, branches, roles, before/after
- every piece has `source` (AC id, jira field, doc line, route) and `confidence`
- `gaps[]`, `questions[]`, `overlaps[]`
- `inputs`: a hash of each source, used to decide Stale
- `overrides`: what the designer edited

This file can be reused: Preview opens cases by AC, ticket readiness, the cookbook, and export as mermaid in the UX doc so the team sees it on GitHub

## 7. Guesses (ASSUMPTION)

- U1: one domain map per project is enough. If the Retail and Commercial teams differ a lot, it can be split into several later
- U2: results are kept in the project repo, not on the machine, because the team must see the same thing. Writing is a local file edit as before, pushed when the user says so
- U3: no people's names from Jira in the files (existing rule in workspace-contract.md). Use roles instead
- U4: no screenshots in normal analysis. Route and component name are enough
- U5: flows from existing UX docs can still be shown, but labelled as not analysed, and they are used as input to the AI

## 8. Build order

1. The schema of `domain.json` and `<key>.json`, and the validator, before anything else
2. Build the first domain map, then have a designer review and edit it on the Big picture page
3. The Analyse button per ticket with every state in section 5. Try it with 3 different tickets: BMPCC-22395 (dashboard, several roles), BMPCC-22666 (already has a flow map, use it to compare), BMPCC-22635 (document: no user flow)
4. The Ticket in context and Ticket flows views, Before/After, Gaps
5. Portfolio on the Tickets page and overlaps between tickets
6. Stale and analysing only the changed part, overrides, rules in Learn

## 9. Built (2026-12-09)

| Part | Where |
|---|---|
| Schema and checks for both files, plain-word reasons | `console/electron/flow-schema.cjs`, `tools/test-flow-v2.mjs` (17 checks, no Claude) |
| Map of the work and per-ticket analysis: Loom gathers the inputs, one fresh Sonnet turn with no tools, the answer is checked, one retry with the reasons, then the file is written | `console/electron/flow-analysis.cjs` |
| The tab: every state of section 5 (needs the map, not analysed, analysing with Stop, analysed, out of date with what changed, no user flow, needs answers, failed) | `console/src/app/screens/flow-v2.*` |
| Where it sits in the work (lit steps with the kind of change, other tickets on the same steps), its flows on the board (changed boxes coloured, assumed boxes dashed), before and after, gaps with the question to copy | `flow-v2.html`, `flow-map.ts`, `flow-canvas.html` |
| The designer's changes (kind, move or add or remove a step, change type) kept in `overrides`; Back to Claude's answer | `flow-v2.ts` |
| Portfolio: every analysed ticket on the map, on the Tickets overview | `tickets.html` (`data-portfolio`) |
| Real walk: builds the map, analyses 3 tickets, checks files and screen, edits and resets | `tools/walk-flow-v2.mjs` |

Decided while building (ASSUMPTION):

- U6: "Update" analyses the whole ticket again rather than only the part that changed. One analysis costs about $0.13, so the saving is small and a partial update could leave the parts out of step. The designer's overrides are kept either way.
- U7: the map of the work is built from what is in the repo (routes, screens, ticket files, UX docs, epic titles from the Jira snapshot). The Master Deck is a confidential PDF outside the repo, so it is not sent. A designer can add `docs/ux/flows/domain-notes.md`; its words win over everything else.
- U8: the map is changed through Claude ("The map itself is wrong" opens a room), not with an editor in Loom. Step ids that tickets already use must stay.
- U9: rules in Learn from repeated designer edits are not built yet: there are no repeated edits to learn from.
