# Template decisions

How the blank starter and the knowledge packs were made from a working Commercial Claims prototype, and the readings taken where the brief left room. Numbered so a later change can say which one it overturns.

## Where this goes

- **ASSUMPTION T-1:** this folder is staged to drop into the Loom repo as is: `templates/prototype/` (the starter app, its rules, audits, Figma tooling and setup wizard) and `knowledge/` (packs) at the Loom repo root. Loom's "New project" copies `templates/prototype/` into a new folder and runs `npm run setup -- --answers <file> --knowledge-dir <loom>/knowledge`, then `npm run setup -- --check` for the status list. Nothing here refers to its own location, so the move is a copy.
- **ASSUMPTION T-2:** the natural home is the company GitHub, not public github.com: the starter installs `@allianz/ng-aquila` and `@allianz/ngx-brand-kit` from the Allianz Nexus registry and the knowledge packs summarise internal programme knowledge. No remote was created; the destination is the user's call.

## The three layers

- **ASSUMPTION T-3:** generic kit = everything a new prototype needs whatever its domain: app skeleton, theming, mock-state and scenario framework, DEV banner, rules for Claude, every audit and the commit gate, Figma tooling, setup. It is rebuilt fresh, not stripped from the source app: 868 source files are claim screens, so a small new app that shows every pattern (list, detail, edit modal with confirm, empty states, status chip, toast, ScenarioStage) is cleaner and easier to read than a gutted one.
- **ASSUMPTION T-4:** knowledge packs keep what a domain team knows and other prototypes reuse: the Commercial Claims cookbook (recipes, examples, how a recipe is made), proven patterns (the source's BLESSED.md, paths kept and labelled as the source's), domain rules (domain map, cause of loss, sections and Edit claim, parties, skeleton conversion), the shell and menu, the Claims UI Kit notes and a worked Figma fit runner.
- **ASSUMPTION T-5:** project data is left out entirely and its folders exist empty with a README: `public/tickets/`, `docs/ux/` (per-ticket UX docs), `public/workspace/` (versions, Jira snapshot), CONVERSIONS history (a fresh `CONVERSIONS.md` with the format only), tracker data, screenshots. Three per-ticket UX docs that read like domain notes (CBI fields, financial pages, multi-claim reserves) were dropped too: they cite ticket files, page versions and people.
- **ASSUMPTION T-6:** "the master deck in abstract form" = domains and bounded contexts with their scope, no team code names, people, PI dates or design status. Team code names in the screen map example are replaced by the domain they own ("Finance team").

## The generic kit

- **ASSUMPTION T-7:** the sample entity is a neutral "record" (reference, title, team, status, date, amount, notes) with values chosen for edge cases (long title, zero, a very large amount). Personas are roles (Handler, Team lead, Viewer). Rename the entity when the first real screen is built; PROJECT.md says how.
- **ASSUMPTION T-8:** statuses get colour through six tones (neutral, info, success, warning, danger, accent) picked in `core/config/status.config.ts`, instead of the source's per-domain status tokens. Tokens are renamed from `--claim-*` to `--app-*`; domain-only tokens (priority dots, chart bars, coverage tints, admin icons) are dropped.
- **ASSUMPTION T-9:** mock services expose signals from one state service instead of the source's Observable `MockBaseService` with delays. It matches the audits (no subscribe), is smaller, and ACs apply synchronously. Latency simulation can come back per service when a screen needs a loading state.
- **ASSUMPTION T-10:** the DEV banner is rebuilt small (tickets and AC Apply, View as, theme, reset), on the deployed link too (`devBannerMode: 'full'` in production), because the team reviews there. The source's tour, arrival panel, state inspector, tracker and Supabase pieces are left out.
- **ASSUMPTION T-11:** audits that assumed claim files were made neutral rather than dropped: AC logic, route overrides and prototype links work on the template's entities and an empty tickets folder; stage-pattern reads the Stage interfaces from the model; exemption lists start empty. `audit:wizard-footer` and `screen-frames.mjs` are left out (they check the source's wizard and claim menu); PRE_BUILD says how to add the wizard check with the first wizard.
- **ASSUMPTION T-12:** `audit:theme` now also reads one-line rules (`.x { padding: 13px; }`), found by planting a violation during this work. Lesson 1 in `docs/lessons.md` is about exactly that.
- **ASSUMPTION T-13:** browser scripts (verify:live, smoke, theme snapshot, review shots) read their pages and the deployed link from `project.config.json` through `scripts/lib/project.mjs`; no script carries a URL of its own.
- **ASSUMPTION T-14:** the source's Thai design-principles text is rewritten in English for any team; the rules are the same.
- **ASSUMPTION T-15:** `TECH_STACK.md` (a narrative about the source prototype) and the `human-tone` skill (a personal writing tool, symlinked from outside the repo) are not in the starter.

## Figma

- **ASSUMPTION T-16:** the Figma tooling ships with empty `specs.json`, `manifest.json` and `recipes.json`. The Kit and team file keys come from setup (whole URLs accepted). Kit components are named with one prefix from `project.config.json` (`figma.prefix`, default `KIT/`); the generators keep `CO/` as the placeholder and get the real prefix when printed.
- **ASSUMPTION T-17:** the shared Allianz library catalog (`docs/figma-library/`, NDBX Web, NDBX Icons, A1 Components, A1 screen collection) stays in the generic kit: it is company-wide, not project data. Its README lost the source's scratch-file key and claim wording; the Claims UI Kit document moved to the pack.
- **ASSUMPTION T-18:** the source's claim-overview fit scripts are a worked example in the pack (`figma/fit-example/`), not part of the kit: they encode one Kit's component names. The skills describe the method (measure, one runner, verify) without them.

## Keeping data out

- **ASSUMPTION T-19:** `audit:template-clean` is the permanent guard. It fails on ticket-key and record-id shapes of the source project, e-mail addresses, links to one issue or page, Confluence page ids, Figma keys that are not the shared libraries (URL, `fileKey` or bare 22-character key shapes), token shapes, and people's names. Names are matched by hash (`scripts/lib/name-hashes.json`, from the source's mock and Jira data) so the guard itself carries no names. It runs in the template's gate only while `project.config.json` says `"template": true`; setup turns that off, because a real project is supposed to hold tickets. `npm run knowledge -- check` runs it on any pack.
- **ASSUMPTION T-20:** two company-wide A1 documentation page ids in the library catalog are allowed (A1 Get started, A1 Migration): design-system references, not project pages.

## Setup

- **ASSUMPTION T-21:** `npm run setup` never reads or writes a secret. It checks that `~/.jira_pat`, `~/.confluence_pat` and `~/.github_enterprise_pat` exist and are private (mode 600), that `gh` is logged in and that Claude Code has a Figma MCP server; `--check` prints that as JSON (`{ ok, checks: [{ id, label, status, detail, fix }] }`) and exits 1 only when something required (Node, registry, packages, answers) is missing.
- **ASSUMPTION T-22:** "drop in a cookbook" accepts a pack name, a pack folder (copied into `knowledge/`) or a `recipes.json` (copied as the project's own); a URL is recorded but not fetched, because cookbooks in Figma or Confluence need summarising into the recipe format first (knowledge/README.md says how).
- **ASSUMPTION T-23:** `loom.project.json` follows the shape in Loom's onboarding plan (name, prototype, figma with kit and readOnly, owners, streams, team, assign) plus jira, confluence, knowledge and the ideas server command. Team and assign stay empty: people join from Loom by git email, never from Jira data.
