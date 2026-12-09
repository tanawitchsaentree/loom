# Shell: grey chrome, one white surface, cards on it (2026-12-09)

Asked by the designer with `reference/shell-ref-2026-12-09.png`: "boxes placed on each other, a grey shade that does not look cheap, edges with a faint thin light, the top split into layers, good spacing".

## Layers, back to front

1. **Chrome** (`--chrome`, cool light grey): the window. The top bar and the menu sit straight on it, no borders.
2. **Surface** (`--surface`, near white, radius 16, `--shadow-surface` plus `--edge-light`): the one sheet the work sits on, 10px of chrome to its right and below. The page's own list (`.loom-panel`) is its left column behind a hairline; the Claude panel and the terminal dock live inside it too.
3. **Cards** (`--raised` white, radius xl, `--shadow-card` plus `--edge-light`): `.loom-card`, `.loom-shell`, `.loom-sheet`.
4. **Inset rows** (`--inset`, a hairline inside, radius lg): `.loom-inset`, `.loom-field`, rows in the menu card.

`--edge-light` is the faint white line along the top inside edge of every raised thing: what makes the boxes read as stacked, not drawn.

## Pieces

- **Top bar** (`.loom-top`): logo / menu fold button / project pill ⌄ / page pill, thin "/" between. Right: machine status pill (green "All OK", red "N to fix", grey "Checking", from Check machine), Terminal and Claude as white pills; a pill that is on turns ink.
- **Menu** (`.loom-side`): search with "/" (the same Find as before, now here), sections Work, Kit, Insight, rows of icon and word, current row = grey fill. Counts are quiet grey pills; cobalt for what waits on you (Today, Tickets); red for machine problems. At the bottom a small card with Machine and Shared link, real state only.
- **Fold**: the menu folds to icons below 1200px wide and on Preview and Compare (content first, docs/space-rules.md). The fold button in the top bar overrides it and the choice is kept (`localStorage loom.side`).
- **Segmented tabs** (`.loom-tabs`): grey track, the one in use is a raised white pill. Every page tab row uses it.
- **Label pills** (`.loom-chip` + tone): tinted fill, no outline, like "720 MB consumed".

## ASSUMPTION

- SH-1: The dotted drafting paper behind the work is gone; the reference has a plain surface. `.loom-paper` is kept as a class but is now just the surface colour.
- SH-2: The page panel (ticket list, screen tree) stays per page and sits inside the surface, instead of merging into the menu. The menu stays one fixed list, so it never changes under the hand.
- SH-3: The bottom card shows Machine and Shared link, not an upsell; the reference's card is copied in form only.
- SH-4: Cobalt counts are Today (Claude waits on you) and Tickets (decisions block Final); Compare's open ideas are neutral.
- SH-5: Page titles are 22px (was 28) to match the reference's weight; `rhythm.mjs` checks templates only, and the title lives in CSS, so the scale is unchanged.
- SH-6: Hairlines are lighter (`--hair` 0.9, `--hair-strong` 0.8, were 0.86 and 0.72): the reference's lines are barely there and the shadows carry the edges.
- SH-7: The Preview tool line wraps instead of running out of the surface on narrow windows.
