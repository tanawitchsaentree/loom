# Post-Build — Verification Before "Done"

**Source code reading is NOT verification — CSS cascade lies. "Should work" ≠ Done.**

You MUST complete ALL these checks and include evidence in your response before claiming done.

---

## Required commands (in this order)

```bash
# 1. Compile check — must pass with 0 errors
npm run build

# 2. Full pre-commit suite (= audit:all + audit:appearance + audit:ndbx-wrapper)
npm run pre-commit

# 3. File size ratchet (also in pre-commit)
npm run audit:file-size

# 4. Visual gate for a ticket: every AC opened with its own setup, screenshotted,
#    next to its "Should show". Opens review/<ticket>/index.html. Send the owner
#    this page, not a written report. Add --live after a deploy for side by side.
npm run shots -- <TICKET-ID>

# 5. After npm run deploy: the build the team opens (CLAUDE.md RULE 1)
npm run verify:live
```

Any scenario link can be opened directly: `<route>?pt=<TICKET-ID>&ac=<AC-ID>` applies that AC's setup, on the dev server and on the deployed link. Scenarios marked "same starting screen" in the review page only differ after the click in their "How to try it".

`pre-commit` includes:

- every check listed below under "Blocking", in one run (`scripts/run-audits.mjs` runs all of them even when one fails)
- the same gate runs on every `git commit` through `.githooks/pre-commit` (switched on by `npm install`)

> **If you modified any file in `core/mock/data/`:** run `npm run audit:ac-logic` before committing, even outside the full `pre-commit` chain. Ticket JSONs assert against this data and go stale silently — a mock-data edit that removes/renumbers records can leave every AC's `expectedOutcome` counts wrong with zero compile-time or visual signal. It has happened: a seed edit left nine ACs asserting counts that no longer existed.

---

## All audit scripts

```bash
# ── Blocking (in pre-commit) ─────────────────────────────────────────────────
npm run pre-commit             # every check below, all reported
npm run audit:colors           # no hardcoded hex/rgb in component scss/html
npm run audit:theme            # no raw colour, px spacing, px radius or px font-size (NDBX / A1 switch)
npm run audit:token-traps      # white tokens (--text-02, --negative) not used as visible colour
npm run audit:radio-size       # every <nx-radio> has labelSize
npm run audit:formfield-error  # every <nx-error> in <nx-formfield> has nxFormfieldError
npm run audit:imports          # no cross-feature imports
npm run audit:any              # no TypeScript :any
npm run audit:subscribe        # no .subscribe() in app code (signals, toSignal, firstValueFrom)
npm run audit:hardcoded-data   # no inline arrays of objects in features
npm run audit:status-colors    # status colour only through app-status-chip
npm run audit:date-format      # dates only through AppDatePipe
npm run audit:button-size      # modal buttons small, no mixed sizes side by side
npm run audit:table-empty      # every table has an empty state
npm run audit:modal-padding    # every modal uses the modal-layout mixin
npm run audit:ndbx-host-display # no display override on NDBX hosts
npm run audit:appearance       # no appearance="outline" on nx-formfield
npm run audit:ndbx-wrapper     # no bare <input> outside nxInput
npm run audit:emdash-copy      # no em dash in on-screen text, mock data, tickets
npm run audit:file-size        # .ts 300 / .html 200 / .scss 250 lines (ratchet)
npm run audit:state-version    # mock data changed => STATE_VERSION bumped
npm run audit:frozen-json      # screens never import mock JSON
npm run audit:ac-logic         # ticket AC expectedOutcome holds on the mock data
npm run audit:ac-route-overrides # an AC's route is reachable with its setup
npm run audit:prototype-links  # every AC route exists in the router
npm run audit:stage-pattern    # ScenarioStage.register(this) first in ngOnInit
npm run audit:figma-fit        # Kit screens stay within their measured baseline
npm run audit:template-clean   # (template only) no project data in the starter

# ── Report-only (manual) ──────────────────────────────────────────────────────
npm run audit:font-size        # px font sizes in component scss
```

---

## How to interpret results

| Output                            | Meaning                                            |
| --------------------------------- | -------------------------------------------------- |
| Command exits 0, no output        | PASS                                               |
| Lines printed                     | FAIL — each line is a violation with file:line     |
| `OVER LIMIT file.html: 213 lines` | File exceeds limit — split before adding more code |

### Existing baseline violations

None in the template. When you adopt older files that fail a ratchet check (file-size, token-traps, frozen-json), freeze them once with the check's `--rebase` and say so in the commit. New code must pass.

---

## Browser checks (cannot skip)

```bash
npm start   # open http://localhost:4200 at the modified page
```

1. **Console** — DevTools → Console → must show 0 errors, 0 warnings
   - `"Can't bind to 'X'"` = NDBX module missing from component `imports`
2. **DOM** — Right-click a form field → Inspect → verify `<nx-formfield>` wrapper present with underline style
3. **Interactions** — test every interactive element on the page:
   - Dropdowns: open → select → value updates → closes
   - Date pickers: click → calendar opens → pick date → ISO string in form
   - Text inputs: type → form value binds
   - Checkboxes / radios: toggle correctly
   - Buttons: click → correct action fires
   - Validation: submit empty → errors appear
   - Navigation: Back / Next / Cancel all route correctly
4. **DevTools Computed** — for any layout fix, confirm the property you set actually applies (catches `[nxLayout]` inline override trap — see `RUNTIME_OVERRIDES.md`)

---

## Required evidence in response

```
VERIFICATION:
  ✅ build — 0 errors
  ✅ pre-commit — all audits pass (baseline violations only)
  ✅ file-size — [file].html Xlines / .ts Y / .scss Z ✓
  ✅ console — 0 errors
  ✅ interactions — [list what was tested]
  ✅ computed CSS — [the property you fixed = expected value]
```

**If you cannot provide this evidence → state what's blocking you and wait.**

---

## Definition of Done

Done = code written + terminal checks pass + browser evidence + **user confirms visually**.

- "Code looks correct" ≠ Done
- "Theoretically correct" ≠ Done
- Build passes + audits pass — still ≠ Done until user confirms
- Only user confirmation = Done

---

## NDBX compliance checklist (before declaring done)

- [ ] No `appearance="outline"` on any `nx-formfield`
- [ ] No native `<select>`, `<input type="date">`, raw `<input>` outside `nx-formfield`
- [ ] All colors via CSS tokens (`var(--token)`) — no hardcoded hex/rgb in `.scss`
- [ ] No hardcoded px — use NDBX or project tokens (Token Traps in `CONTEXT.md`)
- [ ] Every `<nx-radio>` has `labelSize="small"`
- [ ] Every `<nx-error>` in `<nx-formfield>` has `nxFormfieldError`
- [ ] Wizard steps use the shared footer component (once the project has a wizard)
- [ ] Component is `standalone: true`
- [ ] No `subscribe()` in `.ts`
- [ ] No `: any`
- [ ] File sizes within limits: `.ts` ≤ 300 / `.html` ≤ 200 / `.scss` ≤ 250

---

## Accessibility checklist (WCAG 2 Level AA — full rules in `CONTEXT.md`)

### Manual checks (cannot skip)

- [ ] **Keyboard tab through page** — every interactive element reachable, focus indicator visible at each stop
- [ ] **Tab order matches reading order** — no surprise jumps
- [ ] **Icon-only buttons** have `aria-label` (kebab, close ✕, sort toggles, etc.)
- [ ] **Modal traps focus** — open modal, Tab cycles inside it; Esc closes; focus returns to trigger
- [ ] **Toast/banner success messages** wired to `LiveAnnouncer.announce()` — verify NVDA/VoiceOver announces them
- [ ] **Scroll containers** have `tabindex="0"` on the scroll element
- [ ] **No color-only info** — status/priority must also use icon, label, or shape

### Automated checks (recommended)

```bash
# Run axe in browser DevTools or as Playwright/Jasmine integration
# (project does not yet have axe wired — add for new feature work)
```

**Axe Jasmine snippet** (add to component spec when ready):

```ts
import * as axe from 'axe-core';

it('passes a11y checks', async () => {
  const results = await axe.run(fixture.nativeElement);
  expect(results.violations).toEqual([]);
});
```

### High-contrast check (Edge / Windows)

Open page in MS Edge → Windows Settings → Vision → High Contrast → toggle on. Verify:

- [ ] All text remains readable
- [ ] Custom SVGs have visible fill (use `currentColor` or `@media (-ms-high-contrast: active) { fill: windowText }`)
- [ ] Borders + focus indicators stay visible

### Screen reader smoke test

- **macOS:** Cmd+F5 (VoiceOver) → tab through the page → must announce every label, status, and toast
- **Windows (NVDA):** install NVDA → tab through → confirm dynamic content (toasts, banners) is announced

---

---

## /verify-data — Mock Data Integrity Audit

Run when: adding new mock data, changing references between JSON files, or as part of `/post-build` for any data-layer change.

### Commands

```bash
# Every id in the seed
grep -h '"id"' src/app/core/mock/data/*.json | sort | uniq -c | sort -rn | head

# Every value of one enum field (replace status with yours), to spot a typo
grep -rh '"status"' src/app/core/mock/data/ | sort | uniq -c
```

### Cross-reference rules

For each JSON file that references ids from another file, every referenced id must exist there. Write the pairs down here as the data grows, one line per reference:

- (example) `tasks.json` `recordId` must exist in `records.json` `id`

### Enum values

Every enum field in the seed uses only the values its model allows (`core/models/`). A value outside the union type is a bug the compiler cannot see in JSON.

### Report

```
Mock data check:
  Ids per file:      [list]
  References:        [pairs checked, any missing]
  Enum fields:       [field: values, flag any not in the model]
  STATE_VERSION:     [bumped yes/no]
```

---

## When the user confirms a feature works

Immediately ask:

> "Should I add `[file path]` to BLESSED.md as a verified reference implementation?"

A file qualifies as blessed when ALL are true:

- ✅ Renders correctly in browser (confirmed by user)
- ✅ DevTools console shows zero errors
- ✅ All interactions work
- ✅ Passes `npm run audit:all`

**Working code in this repo beats everything else** — not training data, not NDBX docs, not theories about what should work. If it runs without errors in this project, it is the truth.
