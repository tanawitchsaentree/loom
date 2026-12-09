# Recurring failures and their checks

What kept going wrong in earlier prototypes built this way, and what now stops each. Add your own when a failure repeats: write it here with the commits, then ask whether a script can see it. If yes, add an `audit:*` (a ratchet if old code breaks it), put it in `pre-commit`, and prove it fails on a planted example before trusting it. If no, it stays a rule, and the rule says why a script cannot see it.

1. **The gate was not connected to git.** Audits sat red for days and two checks passed silently for months. Guard: `.githooks/pre-commit`, switched on by `npm install` (`prepare`).
2. **A screen redesigned over and over in code.** Layout decided while coding. Guard: rule only (RULE 0: wait for product decisions; do the UX loop before code). A check cannot decide design.
3. **CI against the Nexus registry.** `@allianz` packages live only on Nexus, so hosted runners fail. Guard: `CONTRIBUTING.md`; run the gate locally.
4. **Data that never reaches other screens, or works only for the demo id.** Services importing frozen JSON. Guard: `audit:frozen-json`; `npm run smoke -- --all` by hand.
5. **Hand-rolled UI instead of NDBX.** Guard: `audit:ndbx-host-display`, `audit:status-colors`, `audit:table-empty`, `audit:button-size`, `audit:ndbx-wrapper`; the rest is `BLESSED.md` and `PRE_BUILD.md`.
6. **DEV banner and persona missing on the deployed build.** Guard: `npm run verify:live` after every deploy, RULE 1.
7. **Modal spacing drifting.** Guard: `audit:modal-padding` (the SCSS shape, not the rendered gap; measure the gap in a screenshot).
8. **Ticket ACs drifting from the tracker and the mock data.** Data side: `audit:ac-logic`. Tracker side: rule only.
9. **White tokens used as visible colour, raw values that ignore the theme.** Guard: `audit:token-traps`, `audit:theme`.
10. **Em dash in copy.** Guard: `audit:emdash-copy`.
11. **Uncommitted or mis-split work on the shared link.** Guard: `scripts/deploy-guard.mjs` (deploy stops on a dirty tree).
12. **Hand-rolled date formats.** Guard: `audit:date-format`.
13. **Mock state cache not invalidated.** Guard: `audit:state-version`.
