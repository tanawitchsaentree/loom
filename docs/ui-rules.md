# UI rules (2026-12-10)

Every screen in Loom follows these rules, whoever builds it and whoever clones the repo. They are checked by
`tools/audit-ui.mjs` on every commit (`.githooks/pre-commit`, switched on by `npm install` in `console/`).
The point: a designer should feel one tool, the same spacing, the same grid and the same motion everywhere,
without anyone having to remember it.

## 1. Layout comes from the hierarchy, not from numbers

A screen is built only from layout parts. Gaps, padding and columns are never written by hand.

| Part | Use | Values |
|---|---|---|
| `loom-page="wide"` / `"read"` | a screen | page padding, max width, sections apart |
| `loom-stack="level"` | things one under another | `page` 32, `section` 24, `group` 16, `item` 8, `inline` 4 |
| `loom-row="level"` | things side by side, wrapping | same levels; `align="start / end / between / baseline"`, `nowrap` |
| `loom-grid="kind"` | columns from the room there is | `cards`, `fields`, `wide`, `facts` (label and value), `split` |
| `loom-pad="kind"` | padding of a surface | `page`, `card`, `tight`, `inline` |
| `grow` / `keep` | in a row or stack: take the rest / never shrink | |

The spacing algorithm is the proximity law: what belongs together sits closer. A level inside another level
is always tighter (a `group` inside a `section`, an `item` inside a `group`). The audit fails a stack or grid
nested at the same or a bigger level than its parent. Rows are exempt (a row inside a stack is how a line is
laid out).

Columns are never a fixed count: a grid fills the room with columns of a minimum width (`--col-card` 280,
`--col-field` 220, `--col-wide` 420), so the same screen works at 1024 and at 1920.

## 2. Everything moves

- Every interactive thing (buttons, links, rows, tabs, chips, pills, fields) eases between its states with
  `--dur-fast` and `--ease-out`. A press is felt (a 1 px dip).
- Everything a layout part renders arrives: it fades in and rises `--rise` (6 px), children one after another
  (20 ms apart, at most 100 ms), with `--dur-base`.
- What opens over the page (popovers, dialogs) arrives from above in the same way.
- Work in progress shows on the thing being worked on (the analysing frame), not in a separate box.
- People who turn motion off in macOS get none: every duration and `--rise` become 0.
- A template never switches motion off or times it by hand (`transition-none`, `duration-300`, `[style.transition]`).

## 3. Colour and type are tokens

No colour, spacing or radius is written in a screen: tokens in `console/src/styles.css` only, with a light and
a dark value (`:root.dark`). `tools/rhythm.mjs` keeps text sizes and radii on the scale.

## 4. What the screen shows comes from the project

The project's `loom.project.json` (and the git-ignored `loom.project.local.json`) decides which pages exist,
the Preview sources, personas, the Figma Kit, the real app, ownership and the work streams
(`electron/project-config.cjs`). Loom's code names no project or person; `tools/audit-hardcode.mjs` fails when
it does.

## 5. The ratchet

The rules came after most screens were built. `tools/ui-baseline.json` freezes what each template had on
2026-12-10 (2,132 findings; the User flow tab was the first at zero). A count may only go down; a new
template starts at zero. After cleaning a screen: `node tools/audit-ui.mjs --lower`. To see what is left in
one: `node tools/audit-ui.mjs --list tickets.html`.
