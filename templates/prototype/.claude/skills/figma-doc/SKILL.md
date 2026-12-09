---
name: figma-doc
description: >
  Use when documenting, annotating or changing the project's Kit in Figma (the file in
  project.config.json figma.kit): doc pages for Kit masters, screen annotations with leader lines, adding a
  component or variant to the kit, or checking the kit for drift. Triggers: "document this component",
  "annotate the screen", "เพิ่ม variant", "doc page", "leader line", "เส้นโยง", "kit drift", "audit the kit".
  Do NOT use for building app code or for capturing the prototype into Figma (see
  docs/figma-library/README.md for library builds).
---

# Kit documentation

Everything a reader sees on a doc page or a screen annotation is generated. Hand-placed docs drift
from the masters; generated ones are rebuilt in one call. Library reference: `docs/figma-library/README.md`.
Kit masters are named with one prefix (`project.config.json` figma.prefix, e.g. `KIT/`); the generators get it when printed.

## Canvas structure (keep it)

`📘 Cover` · `📖 Read me` · `---` · `🎨 Foundations` · `⚛️ Atoms` · `🧬 Molecules` · `🧩 Organisms` ·
`🖼 Templates` · `---` · `📄 Screens` · `🧪 Playground` · `---` · `🛠 Doc kit` · `🗄 Archive`

- Level pages: a `Masters` section at the top, `Doc / <component>` frames in a row below at y 640.
- Screens: one section per screen holding the screen frame, `Annotations / <name>` and `Leader lines / <name>`.
- Doc parts come only from `🛠 Doc kit` (Doc/Marker, Doc/Tag, Doc/Note, Doc/Section Label, Doc/Prop Row)
  and the `Doc/*` text styles. Colours only from NDBX paint styles.

## Workflow

1. Change the master (variant, property, description) on its level page. A new Kit master needs a
   description and an entry in `scripts/figma-doc/specs.json` `docs[]` (level, status, wraps, usage).
2. `node scripts/figma-doc.mjs all` (or `page "<page>"`, `doc "<component>"`): paste the output into
   one `use_figma` call. Old doc frames are replaced in place.
3. If a screen changed, or its notes did: edit `screens[]` in specs.json (target = layer name in the
   screen frame), then `node scripts/figma-doc.mjs screen "<name>"`.
4. `node scripts/figma-doc.mjs audit` in `use_figma`: it must return `ok: true`. Fix what it lists,
   regenerate, re-run.
5. Screenshot the pages you changed and look at the leaders before saying it's done.
6. Commit `scripts/figma-doc*` and `docs/figma-library` in the same session.

## Measure first, verify after (a screen that mirrors a prototype page)

A screen drawn from memory or from NDBX defaults comes out wrong (a first detail screen had 316 mismatches
against the real page). The prototype is the truth, so:

1. `npm run figma:measure -- "<screen>"` reads the running prototype (it starts a dev server on 4321) into
   `docs/ux/measure/<slug>.json`: every text with box, size, weight, colour, plus boxes and icons.
2. Draw from those numbers, never from memory. Put the fixes in generator scripts under `scripts/figma-doc/`
   (one runner that prints ONE `use_figma` body, idempotent, failing loudly when a step could not apply),
   never as one-off edits on the canvas. A knowledge pack may ship a worked example of such a runner.
3. `node scripts/figma-verify.mjs figma-body "<screen>"` gives a read script; paste it in `use_figma`, save the
   result as `docs/ux/measure/<slug>.figma.json`, then `npm run figma:verify -- "<screen>"` lists the
   mismatches (position and size 4 px, font 0.5 px, colour 14 per channel).
4. `npm run audit:figma-fit` (in pre-commit) fails when a measured screen gets worse than
   `scripts/figma-doc/verify-baseline.json`. Lower the baseline after a fix, never raise it.
5. Setting size or weight by hand detaches the text style and the audit then flags it: the runner must
   re-apply the project's text styles last.

## Rules

- Never hand-edit `Doc /`, `Annotations /` or `Leader lines /` layers. Change the master or specs.json,
  then regenerate.
- No emoji in canvas text: Allianz Neo has no emoji glyphs, so they render as gaps. The generators write
  👔 as "(Expert)"; the audit flags any emoji left.
- Leaders: 1px Primary/Action/600 ending in a 6px dot on the part's edge. No leader crosses another
  part. Straight when the marker height lands on the part, otherwise one elbow in the gutter. Lanes are
  outer-first so elbows nest. The router handles this; if a page looks wrong, fix the router in
  `scripts/figma-doc/doc-page.js` or `annotate-screen.js`, don't move lines by hand.
- Section children use the section's coordinates (`absoluteBoundingBox` minus the section's), and a
  name lookup inside a screen is breadth-first (a nested shell layer can share a name).
- Write only to the Kit file. Never write to the team file or the shared library files (NDBX Web, NDBX Icons,
  A1): they are read-only references.
