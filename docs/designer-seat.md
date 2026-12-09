# Loom Console: the designer's seat (2026-11-26)

Replaces the old `shell-spec.md` (deleted), which was an IDE layout (activity bar, explorer tree, tabs, Problems/Output panels, status bar). That layout had every px measured, but not one line said what a designer would do after opening it.

**2026-11-26 the design system changed from Pane to shadcn/ui** (Radix + Tailwind v4, preset Nova), and the same day it moved to **Electron + Angular 22** as the user asked. The look is still shadcn through spartan/ui (the Angular version of shadcn). The user does not want Pane and does not want a page of only big picture cards. He wants a hybrid: dense data like a tool, but still with pictures to help memory. The docs `console-ux.md` and `design-system-pane.md` that refer to Pane components are retired for those parts and kept as history.

## Who sits here

Designer 1 in a small team of 3 to 5 people, working in Figma all day. Opens Loom a few times a day: in the morning, before touching something shared, and when about to hand in work. Not fluent in git and does not want to see it. Remembers work by picture, not by name or branch.

## What every opening must give

1. Where my work is and what to do next (one button)
2. Is anyone waiting for me
3. Is anyone else touching the thing I am about to touch
4. Every click gets a signal back (a toast or a visible status change), and anything sent out to other people must be confirmed first

## What is hidden

Branch names and commits are in a closed "Technical details". The words Problems, Output, Explorer are not used. Check results are phrased as "what is left to fix" and say how to fix it. Results that cannot be measured say why, and are not made to look like the maker's fault.

## Layout (hybrid, three columns)

- Left: spartan Sidebar by job: Today, Map, To review (count of people waiting), Versions, and a Setup group: Check machine. Can collapse to icons. On a narrow screen it opens as a sheet.
- Middle (Map): a dense list, one job per row: small picture 64x40, name, next thing to do, holder, and warning badges. Can filter and search.
- Right: details of the selected job: picture at a fitting size, one main button, things to fix, current stage, time left; history and technical details folded. Width can be dragged. Never empty (starts on my work). Below 1024px this panel opens as a sheet.
- Big pictures have one place only, the review page, because the work there is comparing pictures.

## Scenarios

- **S1 Morning:** open Today, see my work card with its picture, current stage and "1 thing to fix". Main button Open in Figma.
- **S2 Someone is waiting:** Today has a Waiting for you section saying Designer 2 asks me to look at Edit loss information, and the Sidebar shows 1 at To review.
- **S3 Shared things:** Today has a warning Banner that Dashboard (Designer 2) and my Claim overview touch the same Card.
- **S4 Who holds what:** Map is cards with pictures, holder name, status. Filter All / Mine / Free / Frozen and search by job name or person name.
- **S5 Claim a free job:** open Save confirmation dialog (free, no picture yet), click Claim for 8 hours, get a toast and the status becomes Held by you. The card moves into Mine.
- **S6 Shared component:** open Card, it says it is used on 14 pages. Main button Ask the owner, toast says the request was sent.
- **S7 Fix then send:** Claim overview has one failing item (missing empty state) with how to fix it. Click Check again after fixing in Figma, all pass, the main button changes to Send for review. A Dialog confirms who it goes to and says one item could not be measured and the reviewer will see it. After sending, a toast, and the stage moves to In review.
- **S8 Review someone else's work:** To review opens Designer 2's work, showing before and after pictures side by side, the owner's note and the check results. Main button Approve (confirm first). Secondary button Ask for changes requires a reason; if empty, an error shows. When done, a toast, and the count in the Sidebar disappears.
- **S9 Old versions:** Versions is a table of frozen versions, status and links that do not change.
- **S10 Machine has a problem:** Check machine says where it is stuck and the command to run.
- **S11 Narrow screen:** at 390px the left menu opens from a button in the header, the list is full screen, choosing a job opens details as a full-screen sheet, no horizontal scroll, before and after pictures stack top and bottom.

## Pictures

Job pictures come from the claim app's `.theme-snapshots` (final2 is current, a1-before is before the fix) in `app/public/thumbs/`. Jobs with no picture yet show "No picture yet". No fake pictures are drawn.
