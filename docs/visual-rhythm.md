# Rhythm and page frame (2026-11-29)

Background: the user sent pictures of a schema viewer (tree + panel) and an Activity stream (kanban) to show why they are easy on the eye. We counted ours before fixing: 39 padding values, 16 gap values, 10 text sizes (6 of them hand-written px), 8 kinds of corner radius. Every spot was decided fresh in every place, so there was no rhythm.

## Rhythm (enforced by tools/rhythm.mjs)

- Spacing: 4 / 8 / 12 / 16 / 24 (2 allowed in chips, 32 for the icon in the search field)
- Text: 12 secondary info, 14 body, 18 page heading
- Corner radius: md (buttons, chips, rows), lg (inner boxes), xl (cards), full (dots, pills)
- `node tools/rhythm.mjs` checks, `--fix` moves stray values to the nearest step (the first run moved 215 values)

## Shared pieces (styles.css, @layer components)

- `loom-rail`, `loom-rail-item`, `loom-rail-badge`: left rail, icon above the word
- `loom-panel`, `loom-panel-head`, `loom-panel-body`, `loom-group`, `loom-row` (32px), `loom-row-2` (two lines), `loom-meta` (secondary info aligned right), `loom-tree` (lines showing the levels), `loom-dot`
- `loom-page`, `loom-card`, `loom-inset`, `loom-facts` (112px label + value), `loom-fact-label`, `loom-section-title`, `loom-hint`
- `loom-chip` + `loom-tone-need | live | ok | quiet | bad` (meanings as in docs/color.md)
- `loom-tabs`, `loom-tab`

## Page frame

- Left rail 64px: Today, Tickets, Screens, Preview, Compare, Figma, Learn; at the bottom Share (if there is unshared work) and Machine. Orange number = waiting for you, grey = information
- Header: breadcrumb, search field in the middle (press / from anywhere), Claude button
- Each page's own panel is 288px and replaces the old list column (it is not an addition): Tickets (recent + grouped by module, filters as chips with counts, List/Board), Screens (tree by app area, coloured dot for the owner layer), Figma (pages in the Kit down to the part)
- No panel: Today, Preview, Compare, Learn, Machine
- Working area at 1440 with chat open: from about 150px to about 650px

## Pages that changed

- Ticket: header + facts card (status, decisions, cases built + bar, version, ideas, Jira, latest change) + tabs Decisions / Versions / Ideas / Changes; note cards are white with an orange bar instead of a yellow background
- Board: columns No version / Draft / Presented / Final with counts. Cards have an inner facts box
- Screen: facts card (owner layer, editable or not, owner, comes from, cases) + list of tickets as single rows
- Figma part: facts card + a "made from what > this piece > who uses it" picture on a dotted canvas-style background
- Compare: the Take this idea button is outlined, the Changed label is purple (one filled button per page)

## Micro-interactions and drags (measured 2026-11-29)

Measured with a script that times from the press to the first screen change (tmp friction.mjs): ordinary clicks respond within 80ms, no drag. The real drags and their fixes:

1. Waiting 2 to 6 seconds for the first word with an empty room: now there is a grey bar with a moving shine where the answer will appear + it says what it is doing + counts seconds. Past 4 seconds it says the first room is the slowest because it opens a session
2. Copy and Adjust hidden until hover (opacity 0): the latest answer shows them all the time, older ones show them on hover
3. Search could not be used with arrow keys: ↑ ↓ select, Enter opens, Esc leaves, mouse hover also selects
4. Chat opened and closed by popping: slides in 220ms, out 160ms
5. Switching tab or ticket swapped content instantly: fades in 350ms
6. Permission cards arrived silently: one ring of light when they arrive, ⌘↵ = Allow (except things that leave the machine, which need a click)
7. Reading above while the answer streams, then getting pulled down: follows down only when at the bottom. If you scrolled up, a "New below" button appears

prefers-reduced-motion turns off all animation
