# Loom design principles: complexity must be easy to understand, but the tool must never be a toy

Set by the user (the tool's designer) on 2026-11-26, after three rounds of screen fixes in one day. Every point has a real example from that day.

## Two ways to get it wrong, and both must be avoided

- **Too hard:** putting the complexity of dev tools right in front of people. Example: a VS Code style layout (tree explorer, Problems/Output panels, branch name and commit shown first). Everything is there, but a designer cannot read it.
- **Too simple to be useful:** cutting the complexity until nothing can be decided. Example: a full page of large image cards. It looks nice, but you cannot tell who holds what or what is stuck, and nothing can be compared.
- **Right:** a hybrid. A dense list you understand in one read, plus a detail panel for the selected item, plus images only when the job is looking at images (the review page).

## Principles

1. **Real complexity must have a place, never disappear.** It can be hidden, but it must always be possible to open it. Example: branch and commit are not shown first, but they sit in a folded "Technical details". The diff sits behind the before and after images.
2. **The top of the page answers the question people actually ask**, not what the system has. Example: "1 thing to fix before review" instead of "Checks: 4 pass 1 fail 1 unknown".
3. **Name the complexity in the user's words, then use the same word everywhere.** Example: case, proposal, request, version instead of pipeline terms.
4. **Complexity that changes a decision must show up by itself when it matters.** Example: no need to teach the 6 layers before use, but when the user asks to change the header, Claude says right away that it is the CHAMP shell and offers a way that can be done.
5. **One button opens the whole picture.** Example: Show owners puts layer labels over the whole screen, so there is no need to ask about each spot one by one.
6. **Say it straight when you do not know, never make it look easy by guessing.** Example: "Could not check" is not a pass, "Owner unknown" is not ours, "counted 11 of 14 pages" is not "14 pages".
7. **Every risky action shows its result before it runs and can be undone after.** Example: Claude's plan with the affected cases before you press, a checkpoint for every command, a confirm dialog before sending to someone else.
8. **Let people choose a level of power instead of cutting power out.** Example: Claude has Ask / Propose / Build instead of only being allowed to ask. A team of 1 and a team of 10 use the same tool, but the rules get stricter with size.
9. **Rules that do not depend on convenience must not vanish when things are made easy.** Example: locked layers are always locked even for a one-person team, Jira data never goes on a public link, dev only refers to frozen versions.
10. **Simplicity must come from the right model, not from cutting screens.** If the model (work, case, layer, owner, version) is right, a simple screen can handle hard cases by itself. If the model is wrong, no screen, however nice, can handle the hard cases.

## Test every screen with two questions

- Does a designer who does not know git open it and know what to do next? (If not = too hard)
- When a hard situation really happens (two people touch something shared, the shell must change, a check cannot run), does this screen still tell the truth and lead to the right path? (If not = a toy)
