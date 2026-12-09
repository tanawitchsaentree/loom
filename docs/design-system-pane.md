# Pane as Loom's design system: what I read and how it affects the plan

Sources read: https://pane-design-system.pages.dev/ (llms.txt, llms-full.txt, skill.md, pane-tokens-0.8.7.css), copies kept in `reference/pane/`. The Foundations and Principles sections of the docs are an app rendered with JavaScript and cannot be fetched with curl, so those two sections have not been read yet (they need a browser, or the source files).

## Facts

- React, 127 components (the home page says 126, llms.txt says 127), English and Thai, light and dark modes, three token layers (`--ds-*`, 3,853 entries in the token file), MIT
- There is a Claude Code skill (`skill.md`) that already writes down the rules for building pages
- npm: `pane-react` exists and the maintainer matches the user's GitHub account. The latest version on npm is 0.8.2, but the site says 0.8.7 and the docs say "not on npm". These three contradict each other, so it must be decided what the real source is
- A package named `pane-mcp` **does not exist on npm** (404), but the MCP server already exists as a command (bin) inside `pane-react` itself. The command the docs give, `npx pane-mcp`, is therefore wrong, because `npx` will look for a package named `pane-mcp`, which is still free. Anyone who registers that name gets their code run on the machine of whoever follows the docs. The correct form is `npx -p pane-react pane-mcp` (I did not run it). The docs should be fixed, and registering the name `pane-mcp` to hold it should be considered

## Pane's rules that Loom must follow (from skill.md)

1. One pane may have only one primary (loud) button
2. A state must have both a symbol and a word, never colour alone
3. No raw values: colours and sizes come from tokens. The lint rejects hex and px in component CSS
4. Text sits on glass (Card), not floating on the backdrop
5. Every control has a name a screen reader can read, and inputs sit in a `FormField`
6. Touch targets of 44px
7. "Hue" colours are used for content only (charts, ConfidenceChip)
- States to cover: inputs (default, focus, filled, error, warning, disabled, read-only, required), buttons (including loading that does not change width), data (loading, empty, error with retry, one row, many rows, long values), overlays
- Before calling it done: check on both an image backdrop and a plain backdrop, dark and light modes, keyboard only works, Thai text with stacked vowels and tone marks is not clipped, no horizontal scroll at 375px (except tables and code)

These rules match Loom's "check set" idea almost completely, so they are the first set of checks that can be built from rules that already exist, with nothing new to invent.

## Choosing the material: solid for this console

skill.md says the `glass` style shows the backdrop through the glass, while `solid` is used for tools that read heavy data (the full sentence was cut off where I read it). Loom is a console that reads heavy data, so `solid` is proposed as the default. Pages seen by outside viewers might use glass; that must be decided when designing the page.

## Map of Loom's screens to Pane components (every name is in llms.txt)

- Page frame: `AppShell` + `Navbar` + `Sidebar` (narrow pages use `BottomNav`). The `aside` slot shows details of the selected unit
- Map: `Grid` + `Card`, status with `Badge`/`Tag`, holder with `Avatar`, time left on a claim with `Meter` or `Progress`
- A unit's seven-step path: `Stepper`, history with `Timeline`, supporting data with `DescriptionList` and `Tabs`
- View by step: `KanbanBoard`. Caution: dragging a card changes its status, so `onChange` must pass the checkpoint first, not just move and finish, otherwise it opens a way to skip steps
- Check results: pass/fail/unknown with `Banner` (tone) or `Badge` and `ConfidenceChip`, which matches Loom's rule "unknown is not pass"
- Impact scope of a shared component: `NetworkGraph` + `NodeCard` or `Table`
- Claim clash: `Dialog` + `Banner` (warning), one primary button
- `loom doctor`: `AgentStatus` (thinking, working, waiting, done, failed with steps) fits very well, because doctor is a set of steps that runs and must say where it got stuck and what to do next
- Freeze room: `Table`/`DataGrid`, `CodeBlock` for commands, `Toast`
- Importing a project (adopt): `Wizard`, `EmptyState`, `DataGrid`
- Shortcuts: `CommandPalette` (terminal users are used to this), notifications of claims about to expire with `NotificationCenter`, first use with `CoachMark`
- Read-only page for outsiders: exported as a static page

## Decided: the source of Pane (2026-11-25)

Use `pane-react@0.8.2` from npm, fetched as a tarball and kept in `reference/pane-npm/` (fetched with `npm pack`, not installed, so no script runs at install, and the package has no install script anyway). Reasons: it has every component Loom needs, types, CSS, the MCP knowledge base (`dist/mcp/pane-knowledge.json`) and `skill/SKILL.md` built in. I checked 11 props named in the 0.8.7 docs (for example `Button.chevron`, `Banner.live`, `AppShell.aside`, `HumanHandoff.wait`) and all are in 0.8.2. Known unknown: other differences between 0.8.2 and 0.8.7; only this sample was checked. If a prop is found in the docs but not in the code, record it as a Pane gap.

## To decide

1. (Decided, see above)
2. Loom is the first real product on Pane, and Pane's maintainer is the same person who builds Loom. This helps with speed of fixes, but it must be clear which side owns "a Pane gap found". Loom must not fill the gap with raw values
3. The Foundations and Principles sections not read yet: the source files are needed, or open them in a browser
