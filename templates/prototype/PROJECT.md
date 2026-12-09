---
schema-version: v1.0
ticket-schema:
  required: [ticketId, module, title, pages, walkthroughSteps, acceptanceCriteria]
  optional: [targetRecord]
  file-location: public/tickets/<lowercase-ticket-id>.json
  registry: public/tickets/index.json
ac-schema:
  required: [id, statement, page, buildStatus, setup, expectedUI, howToTest]
  optional: [plainStatement, expectedOutcome, postLand]
  buildStatus-values: [done, partial, todo]
mutations:
  primitive: ScenarioOverrides
  defined-in: src/app/core/mock/state/scenario-overrides.model.ts
  entities: [recordStatuses, recordPatch, recordsAppend, empty, activePersona]
deviation-marker: '[accepted-deviation]'
---

# PROJECT.md: tickets as runnable specs

> **Read this first** in any session that touches tickets, the DEV banner, ACs, mock state, scenario stages or the audits. It is the single source of truth for the ticket schema, the mutation entities and the conversion process.

## Overview

The prototype turns every ticket into something a reviewer can run. Each acceptance criterion (AC) says how to set the mock world (`setup.stateOverrides`), where to go (`howToTest.route`), what should happen (`expectedUI`, and machine-checkable `expectedOutcome`). The DEV banner lists a ticket's ACs; **Apply** resets the mock data, applies the AC, opens its route and runs its post-land hooks. A link `<route>?pt=<ticket>&ac=<AC>` does the same on any build.

## Ticket conversion pipeline

Turning a Jira or verbal brief into a runnable ticket, in this order:

1. **Audit what is built.** For each AC, find the affordance in code. Record `buildStatus` (below).
2. **Pick mutation entities.** Match each AC's setup to the entity menu. If one is missing, extend `ScenarioOverrides` (below) before writing the ticket; never add ad-hoc keys.
3. **Decide the route.** Concrete ids only (`/records/rec-001`). A new page needs a route in `app.routes.ts` (audit:prototype-links).
4. **Write `<ticket-id>.json`** in `public/tickets/`, lowercase file name.
5. **Register it** in `public/tickets/index.json`: `{ "ticketId": "KEY-123", "file": "key-123.json", "title": "..." }`.
6. **Mirror in `scripts/audit-ac-logic.mjs`** if you added a mutation entity or an assertion key.
7. **Verify.** `npm run pre-commit` (all ACs pass, routes exist), `npm run build`, open each AC with Apply.

A finished ticket adds an entry to `CONVERSIONS.md`.

## Schema reference

### Ticket file

```ts
interface DevTicket {
  ticketId: string;          // "KEY-123"
  module: string;            // the area of the product
  title: string;
  targetRecord?: string;     // the record id the ticket is about
  pages: string[];           // the pages a reviewer will visit
  walkthroughSteps: string[];
  acceptanceCriteria: TicketAc[];
}
```

### AC

```ts
interface TicketAc {
  id: string;                 // "AC-01"
  statement: string;          // plain English
  plainStatement?: string;    // markdown, preferred for display
  page: string;
  buildStatus: 'done' | 'partial' | 'todo';
  setup: { description: string; preconditions: string[]; stateOverrides: ScenarioOverrides };
  expectedUI: { description: string; visualCues: string[] };
  expectedOutcome?: Record<string, unknown>;    // asserted by audit:ac-logic
  howToTest: { route: string; trigger: string; expectedResult: string };
  postLand?: PostLandHook[];  // what the page does by itself after landing (open a modal, ...)
}
```

### ScenarioOverrides (mutation primitive)

Source: `src/app/core/mock/state/scenario-overrides.model.ts`, applied by `MockStateService.apply()`.

```ts
interface ScenarioOverrides {
  recordStatuses?: Record<string, RecordStatus>;           // by record id
  recordPatch?: { id: string; patch: Partial<SampleRecord> };
  recordsAppend?: SampleRecord[];                          // deduped by id
  empty?: boolean;                                         // start with no records
  activePersona?: string;                                  // personas.json id, runtime only
}
```

> **When extending:** add the field, apply it in `MockStateService.apply()`, mirror it in `simulate()` in `scripts/audit-ac-logic.mjs`, update this section, bump `schema-version` above. Rename `SampleRecord` and these entities to your domain when you build your first real screen.

## Mutation entity menu

| Entity           | Type                          | Match key           | Notes                                       |
| ---------------- | ----------------------------- | ------------------- | ------------------------------------------- |
| `recordStatuses` | `Record<id, RecordStatus>`    | `record.id`         | Status enum in `core/models/record.model.ts` |
| `recordPatch`    | `{ id, patch }`               | `record.id`         | Partial merge                               |
| `recordsAppend`  | `SampleRecord[]`              | dedupe by `id`      | New rows                                    |
| `empty`          | `boolean`                     | (all)               | Shows the empty states                      |
| `activePersona`  | `string`                      | `personas.json` id  | Runtime only, the audit skips it            |

Reset: every Apply starts from the seed (`MockStateService.reset()`), so ACs never leak into each other.

## BuildStatus

| Status    | Meaning                                                                             | Apply                 |
| --------- | ----------------------------------------------------------------------------------- | --------------------- |
| `done`    | The affordance exists and matches the AC, literally or with an `[accepted-deviation]` | Apply and navigate    |
| `partial` | Partly there, or a deviation not yet signed off                                     | Apply disabled        |
| `todo`    | Not built                                                                           | Apply disabled        |

Never mark `done` without reading the code path. `done` means Apply works; visual verification is still a person's job (`npm run shots`).

## Audit mirror

`scripts/audit-ac-logic.mjs` loads every ticket, applies `setup.stateOverrides` to the seed in Node and asserts `expectedOutcome`. Keys today: `recordCount`, `openCount`, `recordExists`, `recordStatuses`, `recordFields`. A new mutation entity goes into `simulate()`; a new assertion key into `ASSERT`; a runtime-only entity gets a "skipped here" comment.

## Deviation notation

When the build differs from the literal AC, keep `buildStatus: "done"` and add to `plainStatement`:

> **NOTE [accepted-deviation]:** what the AC said, what the build does instead, why (a `DESIGN DECISION` comment in the code). Treated as `done`, pending product sign-off.

Search for `[accepted-deviation]` to list every open product decision.

## Blessed patterns

### ScenarioStage registration

A page that a ticket AC can drive implements a Stage interface (`core/scenario/scenario-stage.model.ts`) and registers itself as the **first statement** of `ngOnInit`, unregistering in `ngOnDestroy` (audit:stage-pattern). Reference: `features/records/record-detail/record-detail.component.ts` (`RecordDetailStage.openEditAuto`).

### Reactivity bridge

Mock data lives in signals (`MockStateService`); screens read `computed()` signals from mock services, forms bridge with `toSignal(control.valueChanges)`. No `.subscribe()` anywhere in app code (audit:subscribe).

### AC id collision

AC ids repeat across tickets (`AC-01` everywhere). Always address an AC as ticket + AC (`?pt=KEY-123&ac=AC-01`), never by AC id alone.

## Why `isDevMode()` is not used

The DEV banner must be on the deployed link too (the team reviews there), so it is switched by `environment.devBannerMode`, not by dev mode.
