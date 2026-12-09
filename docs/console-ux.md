# Loom Console: screen-level UX (draft v0.1, no code yet)

Following on from `journeys-and-plan.md`, this doc says which Pane components each screen uses, what the main button does, and which states it must cover. Things not yet confirmed against Pane's code are marked (not confirmed).

Sources: `reference/pane-npm/` (pane-react 0.8.2, knowledge base `dist/mcp/pane-knowledge.json`) and `reference/pane/` (docs 0.8.7). The web Foundations and Principles have not been read yet (see `design-system-pane.md`).

## 1. Base used on every page

Material and theme
- `Environment material="solid"` set once at the app root (Pane's rule: set material only at the root Environment, never put glass and solid side by side on one page, an overlay uses the material of the page it opens over). Why solid: this is a data-heavy reading tool, which is the case Pane's docs say should use solid.
- Theme follows the system (`data-theme` not set). The user can switch it in settings.
- Language: `PaneProvider locale="th-TH"` with Pane's Thai messages as the default, with an English switch (to decide: item 8).

Font sizes (Pane `--ds-type-*` tokens): main reading text `body` 15px, labels `label` 14px, secondary descriptions `caption` 13px. Never use `micro` 11px for data users must read to decide (status, names, times).

Accessibility criteria (numbers)
- Text contrast at least 4.5:1 (Pane measured every line). Never use your own colour values.
- Touch target 44px. Size `sm` (32px) only for dense rows and toolbars.
- Every page usable by keyboard alone, including KanbanBoard (Pane supports moving by keyboard and announces the move).
- Focus always visible (token `--ds-focus-ring`).
- At 375px no horizontal scroll, except tables and code.
- Thai text with stacked vowel and tone marks is not clipped in any field.
- Motion reduces with the system reduced motion setting (Pane handles it).

Status must have a symbol and a word, not colour alone: use `Badge` (tone: neutral, info, positive, warning, critical; each tone has its own shape) and `Banner`.

Status words (reused across the app)
- Check results: Pass (positive), Fail (critical), Unknown (neutral with a leading dot), Not checked (neutral with a leading dot). "Unknown" must always be kept separate from "Not checked".
- Claims: Free (neutral dot), Held (info), Stale (warning, past its time), Frozen vN (info)

## 2. Six states every page must have

1. **Empty:** `EmptyState` says why it is empty and one way out (one main button, at most one secondary). Size `md` full page, `sm` in a card.
2. **Loading:** `Skeleton` in the shape of the real content. A working button uses `loading` (width does not change).
3. **Error:** `Banner tone="critical"` says what went wrong and what to do next, with a "Try again" button.
4. **Partial data:** show what exists, and a `Banner tone="warning"` saying which part is missing and why, for example "Could not read the claims branch, showing only what is stored on this machine". Never stay silent.
5. **Offline:** `Banner tone="warning" live="polite"`. Claims become "temporary" (confirmed when push works), and buttons that need the network are disabled with a reason, not hidden.
6. **Conflict:** `Dialog` or `Banner` by severity, saying who holds what, how much time is left, and the options (ask, wait, split, take over when stale).

## 3. Page layout

`AppShell`: `header` = `Navbar` (project name, search/`CommandPalette`, theme/language switch), `sidebar` = `Sidebar` (Start here, Map, Review, Freeze room, Import, doctor, Settings), `bottomNav` = `BottomNav` on narrow screens, `aside` = details of the selected item (on narrow pages it drops below the content).

Shortcuts: `CommandPalette` opens with a shortcut key, searches units and runs actions (claim, release, send to check, freeze). People who work in a terminal are used to this pattern (not confirmed: CommandPalette props).

## 4. Screens (in sidebar order)

**4.1 Start here** Main button: depends on state ("Claim your first job" if there is no job, "Continue" if there is).
- Content: three sections in a card, at most three lines per section: my work now, who holds what, latest important reasons.
- components: `Card`, `List`, `Avatar`, `Badge`, `Timeline` (latest reasons)
- Differs by team level: solo does not show "who holds what".
- Specific state: whole page empty = new project, show the first step of journey J1.

**4.2 Map** Main button: "Claim" on the selected unit (in `aside`). Other buttons are glass or ghost.
- View switched with `SegmentedControl`: cards (`Grid` + `Card`) or by stage (`KanbanBoard`).
- Unit card: name, status `Badge`, holder `Avatar` with time left (`Meter` with text, not colour alone), pace label (fast or detailed) as a `Tag`.
- `KanbanBoard`: moving a card across columns must pass the gate before `onChange` saves. If the gate fails, the card must move back and a `Banner` explains what is missing (never just move and stop, because that opens a way to skip stages).
- Filters: `SegmentedControl` (All, Mine, Free, Stale) and `SearchInput`.
- Specific state: conflict = a card two people want, show `Badge tone="warning"` "Conflict" on the card and open a `Dialog` on click.

**4.3 Unit page** Main button: the action of the next stage, its name changes by stage: "Claim", "Send to check", "Send for people to see", "Mark ready", "Freeze". Always exactly one main button.
- `Stepper` with seven stages (Think, Claim, Make, Check, Show people, Ready, Freeze), `current` = current stage. Horizontal on wide screens, vertical (`orientation="vertical"`) on mobile.
- `Tabs`: Overview, Check results, Evidence, History
- Overview: `DescriptionList` (holder, expiry, branch, latest commit, suggested pace with its reason)
- Check results: a `List` of checks. Each row has a result `Badge`, a question sentence, and when failing, a one-line fix with a ghost button "Skip with a reason" (opens a `Dialog` to enter the reason, saved as an assumption). Use `ConfidenceChip` to show "confidence of evidence" where check results have evidence of different levels (not confirmed: whether it fits this case, so try it with real results before deciding).
- Evidence: pictures per AC (`Image` in a `Card`, `AspectRatio`), and a label "fresh" or "stale" compared with the latest commit.
- History: `Timeline` (`label` "History of this unit"), events in order, who did what when. These are events of the unit, not per-person statistics.
- Specific state: stale check results (commit changed after checking) show `Banner tone="warning"` "These results were checked before the latest change" and a "Check again" button.

**4.4 Impact scope (shared component)** Main button: "Ask the owner for approval" (small team level and up) or "Continue" (solo/pair).
- `NetworkGraph` + `NodeCard` shows the component in the middle and the pages using it around it, with the holder of each page, paired with a text `Table` version (required, because a graph alone is hard to read for screen readers and small screens).
- Specific state: partial data = the catalog does not know some tags, show how many pages could not be counted. Never say "affects 14 pages" when really only 11 could be counted, without saying so.

**4.5 Review** Main button: "Pass". Secondary glass button: "Ask for changes". Ghost button: "Ask".
- One page: pictures per AC, check results, difference from the previous version (paired pictures), questions to decide.
- "Ask for changes" requires a reason (`Dialog` + `Textarea`, the field is in a `FormField` with a `label`).
- Solo: show a `Wizard`/self-check list after a break. No second-person "Pass" button, and it is recorded as a self review.

**4.6 Freeze room** Main button: "Freeze vN" (opens a `Dialog` to confirm first).
- `Table` of versions (number, status Draft/Presented/Final/Superseded as a `Badge`, link, date), `CodeBlock` for the equivalent command, `Toast` on success.
- Queue: if someone is freezing right now, show `Banner tone="info"` with the queue position, and the main button is disabled with a reason.

**4.7 Import project (adopt)** Main button: "Confirm import" (after seeing the report). Before that the main button is "Scan (changes nothing)".
- `Wizard`: 1 Scan, 2 Read report, 3 Snapshot v0 of the current state, 4 Choose team level
- Report: `DataGrid` of what was found, each row "Known" or "Unknown" (Badge), summary on top as three `Stat`s (pages found, components matching the design system, unknown things).
- Page wording: "This is the map of what Loom understands right now". No words that sound like scoring.

**4.8 doctor** Main button: "Try again" (when a check fails) or "Done" (close).
- `AgentStatus` with `steps`: check git, check repo access, check token, check the machine's license, check remote. Status thinking/working/waiting/done/failed, `elapsed`, and one `action`.
- When a check fails: `Banner tone="critical"` in human words, for example "git has not accepted the Xcode license yet", with the command in a `CodeBlock` (Copy button), and say whether admin rights are needed.
- Never show any token or secret on this page (only check that it exists/works).

**4.9 Settings** Main button: "Save" (enabled only when something changed).
- `SettingsLayout` (`Switch` for values that take effect at once, `Select` for team level, check sets on/off, claim expiry time).
- Changing the team level in a way that makes rules stricter must have a `Dialog` explaining what will change.

**4.10 Read-only page for outsiders** (a separate app, exported as a static page)
- No main button, no actions: list of frozen versions, status, links. Shows no Jira data and no people's names.
- Being a separate app, it can choose its own material (rule: never mix glass and solid on one page).

## 5. Text that needs special writing (not system sentences)

- Claim refused: say who, the time left and the options. Do not use the word "failed".
- "Unknown" check result: say why it could not be measured, and do not make it look like the user's fault.
- Import: no scoring words.
- Skipping a check: ask for a reason without judging.
- No em dash in on-screen text, following the rule the user set in another project (not confirmed whether this rule applies to Loom, need to ask the user).

## 6. What the console does not do

- Does not edit designs. It is not a place to draw. Design work lives in Figma and code.
- Does not score or rank people.
- Does not move status without passing the gate.
- Does not store or show any token.

## 7. Build order of pages (per P3 in the plan)

1. AppShell frame + Environment solid + Thai language + theme (prove that Pane really works in this app)
2. Map as cards (read only) + unit page (read only), real data from git
3. doctor (does not have to wait for the whole core, and it is every user's first gate)
4. Add actions: claim, release, send to check
5. Review, Freeze room, Impact scope
6. Import, Settings, read-only page

## 8. Not known yet, and for the user to decide

1. UI language: Thai first with an English switch, or English first
2. Do the no em dash rule and other rules of the claim project apply to Loom
3. Do the main buttons I proposed for each page match what a designer would expect (needs testing with real people)
4. Props of `CommandPalette`, `Dialog`, `SettingsLayout`, `NetworkGraph` not yet confirmed against the 0.8.2 code. Read the types before starting.
5. Pane's Foundations and Principles pages not read yet
