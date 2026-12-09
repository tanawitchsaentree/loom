# {{PROJECT_NAME}}: project rules

This file is the entry point for Claude. Detailed rules live in `.claude/`. Project facts (links, Figma files, knowledge packs) live in `project.config.json`, written by `npm run setup`.

---

## RULE -2: What may be built, and everything built is committed

**Every feature is committed in the same session it is built.** Uncommitted work is invisible to review and gets swept into unrelated commits.

A build trigger is a requirement the user hands over, or a ticket in `public/tickets/` with a real UI surface. An open spec question is not a reason to stop: pick the defensible reading, build it, and record the assumption as a numbered `ASSUMPTION [X-n]` comment in code and in the `CONVERSIONS.md` entry. Not a trigger: raw scrapes of a tracker, tickets of other teams' apps, backend-only work. Report those, don't build them.

---

## RULE -1: Read PROJECT.md first (tickets, DEV banner, ACs, mock state, stages)

For any change to `public/tickets/*.json`, `src/app/features/dev-banner/**`, `src/app/core/mock/state/**` (`ScenarioOverrides`), `src/app/core/scenario/**`, a component that implements a Stage interface, `scripts/audit-*.mjs`, or mock data a ticket relies on: **read `PROJECT.md` first.** It is the single source of truth for the ticket schema, the mutation entities and the conversion pipeline.

When you finish converting a ticket or fixing a recurring bug, append an entry to `CONVERSIONS.md`.

If you change anything in `src/app/core/mock/data/`, bump `STATE_VERSION` and run `npm run audit:ac-logic` before committing.

Run `npm run pre-commit` before declaring work done (see `.claude/POST_BUILD.md`). The git hook (`.githooks/pre-commit`, switched on by `npm install`) runs the same gate on every commit. Never commit with `--no-verify`: fix what it reports, or say in the commit message why a check is wrong and fix the check. Recurring failures and the check each one got: `docs/recurring-failures.md`. Lessons, one line each: `docs/lessons.md` (read it before building; add to it when a mistake could happen again). What the designers like and hate: `docs/design-taste.md` (check every UI change against it).

---

## RULE 0: /pre-build is mandatory

For **any** task involving UI, layout, components or SCSS, answer the pre-build checklist (`.claude/PRE_BUILD.md`) before writing code, including which blessed file the pattern comes from. Then wait for "go".

The wait does **not** apply when fixing a bug in work from this session or found in self-QA (fix it, then report), or when the user already said go for this exact work (record the checklist answers in the commit message instead). Still wait for genuine product or UX decisions the user owns.

User shortcuts: `/pre-build first` (stop and run the checklist), `blessed?` (cite the blessed file and line you copy), `stop, what pattern?` (pause and name the pattern source).

---

## RULE 1: Check the build the team opens, not only the dev server

The deployed build is different from `npm start` (production environment). After every deploy, run `npm run verify:live`. Before removing or moving anything in the DEV banner, ask: can the team still do this on the deployed link?

---

## Knowledge packs

Domain knowledge (patterns, cookbook, screen map, domain rules) comes from the packs listed in `project.config.json` `knowledge`, copied into `knowledge/<pack>/`. Read the pack's `README.md` before building a screen in that domain. A pack is knowledge, not data: it never contains tickets, people or project links.

---

## Documentation layout

| File                           | Use when                                                                                       |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| `.claude/CONTEXT.md`           | Stack, tokens, traps, folder structure, NDBX gotchas, accessibility: read once per session      |
| `.claude/PRE_BUILD.md`         | Before any UI/SCSS code: checklist, Figma to NDBX mapping, wizard steps, mock data              |
| `.claude/POST_BUILD.md`        | Before declaring done: audits, browser checks, evidence template, mock data verification       |
| `.claude/FORM_RHYTHM.md`       | Before any section, accordion body or modal body of fields: the spacing hierarchy and mixins   |
| `.claude/BLESSED.md`           | Reference implementations to copy                                                               |
| `.claude/THEMING.md`           | Before any colour/spacing/radius/font-size change, or "X doesn't follow A1"                      |
| `.claude/RUNTIME_OVERRIDES.md` | When CSS isn't applying: `[nxLayout]` inline padding, NxExpertModule cascade, formfield reserve |
| `.claude/SPACING.md`           | Spacing scale, icon sizes, icon colour and opacity                                              |
| `.claude/MODAL_WIDTH.md`       | Modal width tiers and height strategy                                                           |
| `docs/NDBX_RECIPES.md`         | Verified HTML snippets for every NDBX component                                                 |
| `docs/NDBX_ACCESSIBILITY.md`   | What NDBX does for accessibility and what you still have to do                                  |
| `docs/figma-library/`          | The NDBX and A1 Figma libraries: catalog, icon map, how to build from them                      |

---

## Task routing

| Task contains…                                         | Read                                                                   |
| ------------------------------------------------------ | ---------------------------------------------------------------------- |
| "build new step" / "add step to wizard"                | `PRE_BUILD.md` § Wizard step                                           |
| "add component" / "add dropdown" / "add modal"         | `PRE_BUILD.md` checklist + `docs/NDBX_RECIPES.md`                      |
| "mock data" / "new service" / "JSON data"              | `PRE_BUILD.md` § Mock Data + `BLESSED.md` § mock service               |
| "verify" / "audit" / "check" / "is this done"          | `POST_BUILD.md`                                                        |
| "Figma" / "design" / "implement from design"           | `PRE_BUILD.md` § Implementing from Figma, `.claude/skills/figma-doc`   |
| "layout broken" / "spacing wrong" / "padding ignored"  | `RUNTIME_OVERRIDES.md` first (DevTools Computed before tweaking)       |
| new section / form block / accordion body              | `FORM_RHYTHM.md` first, then screenshot every state before "done"      |

---

## Critical token traps (full detail in `.claude/CONTEXT.md`)

- **`--text-02` is WHITE** (`#ffffff`): invisible on white. Use `--text-01` or `--text-muted`.
- **`NxExpertModule` overrides `--interactive-primary` and `--text-02` at runtime**: re-asserted in `src/styles/themes/_ndbx.scss`, do not remove.
- **Theme switch (NDBX / A1): never write raw colour, px spacing, px radius or px font-size in a component.** `npm run audit:theme` enforces. NDBX pins go in `themes/_ndbx.scss`, project tokens in `src/styles/_tokens.scss`, their A1 mapping in `themes/_a1.scss`.
- **`--negative` is WHITE** (inverse text), never red. Red text = `--danger`.
- **`[nxLayout]` writes inline padding on its host**: wrap with an outer div before adding `padding-top`.
- **`<nx-radio>` must have `labelSize="small"`** (`audit:radio-size`).
- **`expert.css` is not loaded**: never use `appearance="outline"` on `nx-formfield`.
- **No `--text-muted` token in NDBX**: defined as a project token, resolves to `#767676`.

---

## Stack

- Angular 22 standalone (no NgModule), signals
- `@allianz/ng-aquila` and `@allianz/ngx-brand-kit` (from the Allianz Nexus registry, see `CONTRIBUTING.md`)
- Reactive Forms only (no `ngModel`)

---

## Forbidden (full table in `.claude/CONTEXT.md`)

- `subscribe()` in app code (use signals, `toSignal`, `firstValueFrom`)
- `: any` (define an interface in `core/models/`)
- Inline templates over 30 lines, inline styles
- Cross-feature imports (extract to `shared/` first)
- Native `<select>`, `<input type="date">`, raw `<input>` outside `nx-formfield`
- `nx-formfield appearance="outline"`
- Hardcoded hex/rgb in component scss
- `font-size` below 14px on readable text
- Em dash in any on-screen text, mock data or ticket text (`audit:emdash-copy`; code comments are fine)
- People's names in mock data: use roles and teams

---

## File size limits

`.ts` 300 lines, `.html` 200, `.scss` 250. Over the limit: split before adding code. `audit:file-size` enforces it as a ratchet (older files can be frozen in `scripts/file-size-baseline.json` and may only shrink).

---

## Definition of "working reference"

A file qualifies as blessed when all are true: renders correctly (confirmed by the user), zero console errors, all interactions work, passes `npm run pre-commit`. When the user confirms a feature works, ask: "Should I add `[file path]` to `.claude/BLESSED.md`?"

**Working code in this repo beats everything else**: not training data, not NDBX docs, not theories.
