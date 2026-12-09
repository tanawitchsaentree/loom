# Design principles

## Hierarchy of every page

1. **Status first.** The first thing a person sees is where the thing stands (a chip or badge above the fold).
2. **One primary action, top right.** One primary button (Save, Approve, Submit) at the top right of the content area. Secondary and tertiary actions to its left, in falling importance.
3. **Data in the middle.** Sections with a heading and a divider. White space is structure, not waste.
4. **Meta at the bottom.** Created date, id, audit trail and last change at the bottom of the page or in a side panel.

---

## Layout patterns

### List page (`/records`)

```
┌─────────────────────────────────────────────┐
│  Page title                     [+ New ...]  │
├──────────┬──────────────────────────────────┤
│ Filters  │  Table (id / title / status /    │
│  (left)  │  date / owner / action)          │
│          ├──────────────────────────────────┤
│          │  Pagination                      │
└──────────┴──────────────────────────────────┘
```

- Filters: left, fixed width about 240px (or one search field above the table when there is little to filter)
- Table: `nxTable`, takes the rest
- The status column is always a chip, never plain text

### Detail page (`/records/:id`)

```
┌─────────────────────────────────────────────┐
│  ← Back   Reference   Status    [Action]    │
├──────────────────────┬──────────────────────┤
│  Main data (2/3)     │  Side panel (1/3)    │
│  - Section A         │  - Key numbers       │
│  - Section B         │  - Owner             │
│  - Section C         │  - Timeline          │
└──────────────────────┴──────────────────────┘
```

- Main `flex: 2`, side panel `flex: 1`, side panel at most 360px
- Every section has a heading and a divider

### Form page (`/records/new`, `/records/:id/edit`)

```
┌─────────────────────────────────────────────┐
│  Page title                                  │
├─────────────────────────────────────────────┤
│  ┌───────────────────────────┐               │
│  │  Form (max 720px)         │               │
│  └───────────────────────────┘               │
│                         [Cancel] [Submit →]  │
└─────────────────────────────────────────────┘
```

- One column, max 720px
- Submit is primary, Cancel secondary or tertiary, both right
- 24px between field groups (see `.claude/FORM_RHYTHM.md`)

### Dashboard page

```
┌─────────────────────────────────────────────┐
│  Header (full width)                         │
├──────────────────────────────┬──────────────┤
│  Main content                │  Side panel  │
│  - Action cards row          │  - Numbers   │
│  - Work list                 │  - Links     │
└──────────────────────────────┴──────────────┘
```

- Main takes the rest, side panel fixed about 328px

---

## Spacing scale (only these)

| Name | Value | Use                           |
| ---- | ----- | ----------------------------- |
| xs   | 4px   | icon to its label             |
| sm   | 8px   | between chips                 |
| md   | 16px  | card padding, between fields  |
| lg   | 24px  | between sections              |
| xl   | 32px  | page padding, between widgets |
| 2xl  | 48px  | large section breaks          |

No odd numbers such as 13px, 22px or 37px. Tokens: `.claude/SPACING.md`.

---

## Status colour convention

Only these tones (`styles/_status-tokens.scss`), picked per status in `core/config/status.config.ts`:

| Tone    | Background | Text      | For                         |
| ------- | ---------- | --------- | --------------------------- |
| info    | `#dce9f8`  | `#006192` | open, in progress           |
| warning | `#fdf3d6`  | `#7a5200` | waiting, in review, pending |
| success | `#d4edda`  | `#155724` | done, approved              |
| neutral | `#e8e8e8`  | `#404040` | draft, closed               |
| danger  | `#f8d7da`  | `#721c24` | rejected, blocked, error    |

---

## Never

- **Red** for anything but rejected, error or a failed check
- **Decorative icons**: every icon means an action or a status
- **Heavy shadows**: NDBX is flat; at most a light shadow token
- **Animation** other than a state change (loading, a success flash)
- **An empty empty state**: no data shows a helper text and, where it helps, an action
- **More than 3 buttons** in one action group; use a menu for the rest

---

## Component variant contracts

**VARIES** = safe to change per use. **FIXED** = one source, never forked: change the shared component or token, never inline. Needing a variant that is not listed means extending the shared component's API, not copying its markup.

- **Modal**: VARIES content, width tier (`MODAL_WIDTH.md`), step count. FIXED header (title + close), footer placement (right, Cancel left of primary), button size `small`, the `shared/styles/_modal-layout.scss` mixins (audit:modal-padding). Sanctioned variant: the bottom sheet (`panelClass: 'bottom-sheet-modal-panel'`, `shared/styles/_bottom-sheet-layout.scss`) for large full-width edits; list every sheet in `audit-modal-padding.mjs` EXEMPT with its reason.
- **Status chip** (`app-status-chip`): VARIES label and tone. FIXED shape (pill or text), size, colour mapping (tone tokens only).
- **Empty state** (`app-empty-state`): VARIES message, hint, icon, `[action]`/`[body]`. FIXED layout and type. A table with no rows uses it or carries `<!-- audit-exempt: reason -->`.
- **Page header** (`app-page-header`): VARIES title, eyebrow, subtitle, back, `[actions]`. FIXED structure, spacing (32px below), type (28px/400 title, 14px muted eyebrow and subtitle).
- **Card**: VARIES content. FIXED header pattern, body spacing (`FORM_RHYTHM.md`), border.
- **Table**: VARIES columns and data. FIXED `nxTable` base, header style, empty state.
- **Toast**: VARIES message and tone. FIXED position (bottom centre stack), durations (4000ms, 6000ms for errors), `ToastService` only.
- **Date display**: FIXED `AppDatePipe` only (`| appDate`, `| appDate:'withTime'`), DD-MM-YYYY (audit:date-format).
- **Status colours**: FIXED, consumed only through `app-status-chip` (audit:status-colors).
- **Button size**: FIXED `small` inside modals; siblings never mix sizes (audit:button-size). Full-size CTA allowed in an empty state's `[action]`.

---

## When unsure

1. Look at the closest page in this project (`BLESSED.md`) and in production, and copy that pattern
2. Check the component API in `docs/NDBX_RECIPES.md` and `node_modules/@allianz/ng-aquila/`
3. Show the user a text or ASCII layout before building, and record any guess as an ASSUMPTION
