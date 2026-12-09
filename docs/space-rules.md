# Loom's rules for dividing space (2026-11-26)

Origin: the user sent a picture of the Preview page where the prototype was shrunk until it could not be read, because everything was open at once (Loom menu, a two-line case bar + AC text, the prototype's DEV banner, the Why you're here panel, the Claude panel). "ไม่ใช่กางออกมาหมดก็มองไม่เห็นอะไรเลย" [Not opening everything at once so you can't see anything at all]

## Pages come in three kinds, by what the star is

1. **Content is the star** (Preview, Compare): the thing being viewed gets space first.
   - The left menu collapses to icons on its own on entry, and opens back to how it was on exit (if the user opens it in the meantime, leave it that way).
   - The page's tools fit on one line, with options behind a single button.
   - Side panels (Claude, Owners) float over from the right and do not squeeze the content.
   - There is a full-screen mode: hide all of Loom, leave a small floating bar, Esc to leave.
2. **List and detail** (Tickets, Screens): two panes with a draggable divider. The Claude panel docks at the side when the screen is at least 1500 px wide; narrower than that, it floats over.
3. **Reading pages** (Today, Check machine): a centre column. The Claude panel can always dock at the side.

## Rules for every page

- The most visible at once: menu + two panes. A third pane must float over.
- Side panels open one at a time: opening Claude closes the Owners list, and the other way round (the Owners frames on the screen stay).
- The thing being viewed shows at real size 1:1 and never shrinks on its own. The default "Fill" = as wide as the space available. A fixed size larger than the space scrolls. It shrinks only when Fit is chosen, and shows the percentage.
- Things in the prototype that duplicate Loom (DEV banner, Why you're here panel) are hidden by default and can be shown with the "Prototype tools" switch. The prototype code is not changed (CSS is only injected into the webview).
- Long text (AC) is never placed permanently. It lives in the popover of the case button.
