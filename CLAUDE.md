# Loom: rules for Claude

Loom is a desktop console for designers (Electron + Angular 22 standalone, signals, spartan/ui on Tailwind v4)
in `console/`. The designer is not a developer: never hand them a command, finish the job and check it.

## Before any UI change

Read `docs/ui-rules.md`. In short:

- Build screens only from the layout parts: `loom-page`, `loom-stack`, `loom-row`, `loom-grid`, `loom-pad`
  (levels `page > section > group > item > inline`). Never write `flex`, `grid`, `gap-*`, `space-*`, `p-*`,
  `m-*`, `justify-*` or `items-*` in a template, never padding or margin in a style.
- A nested stack or grid is always a tighter level than its parent (proximity).
- Motion: everything interactive eases with the motion tokens, everything rendered arrives; never switch it
  off or time it by hand.
- Colours, spacing, radius only from tokens in `console/src/styles.css`, each with a dark value.
- Nothing project specific in Loom's code: it comes from the project's `loom.project.json`.
- Taste: `docs/` (console-ux, visual-rhythm, shell) and the designer's notes; one primary action per screen,
  colour means something, no long explanation text.

## Before saying done

From the repo root: `node tools/audit-hardcode.mjs && node tools/audit-ui.mjs`, a build (`cd console && npx ng
build`), `node tools/walk-clicks.mjs`, and a screenshot of what changed in light and dark. The commit hook runs
the audits too; never commit with `--no-verify`. After cleaning a screen, `node tools/audit-ui.mjs --lower`.

## Changes to console/electron

The main process loads only at start: after a change, build the app (`cd console && npm run pack`) and restart
the designer's open Loom.
