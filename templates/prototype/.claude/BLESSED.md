# Blessed patterns: copy these

A pattern is listed here only when it exists in this repo, renders correctly, has zero console errors and passes `npm run pre-commit`. When the user confirms a new feature works, add it here (file, what it is for, what to copy).

Knowledge packs carry more patterns proven in other prototypes (for example `knowledge/commercial-claims/patterns/BLESSED.md`: filter bars, tree rows in a table, wizard footer, card form sections). Use them as the source when you build the first one here, then list your own file below.

---

## Page shell (header + menu + content)

**Files:** `src/app/features/layout/shell/shell.component.*`, menu in `src/app/core/config/nav.config.ts`
**Use for:** every page. Pages render inside the shell's `<main>`; they never add their own outer padding.

## List page: header, one filter, table, empty state, status chip

**Files:** `src/app/features/records/record-list/record-list.component.*`
**Copy:** `app-page-header`; a search `nx-formfield` bound to a `FormControl` and bridged with `toSignal`; a `computed()` list; `nxTable` with `nxTableRow`, `nxHeaderCell`, `nxTableCell`; row click and Enter open the detail; `app-empty-state` for "no data" and for "no match" (two different messages); status through `app-status-chip` with label and tone from `core/config/status.config.ts`.

## Detail page: back, one primary action, cards of label/value rows

**Files:** `src/app/features/records/record-detail/record-detail.component.*`
**Copy:** header with `showBack` and the primary button in `[actions]`; the action disabled with a reason in `title` when the persona may not use it; cards with a heading and a `<dl>` of fields; an empty state inside a card when a field group is empty; a not-found state with a way back. It is a ScenarioStage (registers first in `ngOnInit`).

## Edit in a modal, saved through a confirm window

**Files:** `src/app/features/records/edit-record-modal/edit-record-modal.component.*`, opened from `record-detail.component.ts`
**Copy:** `NX_MODAL_DATA` in, `NxModalRef.close(result)` out, `firstValueFrom(ref.afterClosed())` at the caller (never subscribe); reactive form in `nx-formfield`s with `nx-error nxFormfieldError`; `nx-dropdown` fed from config, not an inline array; footer Cancel + Save, both `small`; Save opens `ConfirmDialogComponent` (every save needs a confirm window) and only a yes closes the modal with the patch; the caller saves through the mock service and shows a toast.

### Mandatory modal SCSS: the shared mixin

```scss
@use '../../../shared/styles/modal-layout' as modal;

:host { @include modal.shell; }
.xxx-header { @include modal.header; }
.xxx-header-row { @include modal.header-row; }
.xxx-title { @include modal.title; }
.xxx-body { @include modal.body; }
.xxx-footer { @include modal.footer; }
```

```ts
// Width via open() options, never on :host
const ref = this.dialog.open(XxxComponent, { data, width: '640px', maxWidth: '92vw' });
```

The mixin owns every value (header 20px bottom padding, body 24/24 with a 20px gap, footer 20px top padding, `:host` max-height + `overflow: hidden`, full-bleed dividers). Never override locally: a modal that needs different spacing means the mixin needs a parameter. Hand-copied modal CSS drifts; every copy found in one audit disagreed with every other copy.

Why: missing `max-height` + `overflow: hidden` makes the dialog taller than the viewport; horizontal padding doubles the 40px inset `NxModalContainer` already applies; `width` on `:host` leaves white space on the right.

Pre-ship checklist:

- [ ] `:host { @include modal.shell; }`
- [ ] header/body/footer each use the mixin, no local padding
- [ ] `width` passed to `open()`, not on `:host`
- [ ] a real `.component.scss` file (the audit cannot see inline styles)
- [ ] `npm run audit:modal-padding` passes

## Confirm dialog

**Files:** `src/app/shared/components/confirm-dialog/confirm-dialog.component.*`
**Use for:** every save and every destructive action. Plain message by default (`hideIcon: true` for a routine save); `confirmDanger` for delete; `showChanges` with `changes[]` for a multi-field edit that should show Field / Original / Updated; `acknowledgeOnly` for an info window with one button.

## Mock service over the state service

**Files:** `src/app/core/mock/services/mock-record.service.ts`, `src/app/core/mock/state/mock-state.service.ts`
**Copy:** screens inject the mock service; it exposes `computed()` signals from `MockStateService`; only the state service imports `core/mock/data/*.json`; edits go through the state service so they reach every screen; seed changes bump `STATE_VERSION`.

## DEV banner and runnable tickets

**Files:** `src/app/features/dev-banner/*`, `src/app/core/services/ticket.service.ts`
**Use for:** reviewer tools that must work on the deployed link: tickets and AC Apply, View as (persona), theme, reset. `?pt=<ticket>&ac=<AC>` on any URL applies one scenario before the first render.

## Toast

**Files:** `src/app/shared/components/toast/*`
**Use for:** feedback after an action. `ToastService.success/info/warning/error`; never a local `setTimeout` + `nx-message`.

---

## How to use this file

When the task involves a pattern listed above:

1. Open the reference file
2. Copy the working pattern exactly
3. Adjust only field names, bindings, labels and routes
4. Do not add attributes the reference does not have, and do not remove ones it has

When the pattern is not listed:

1. Say which pattern is needed
2. Check the knowledge packs for a proven one
3. Ask the user before improvising
4. After the user verifies it works, add the file here
