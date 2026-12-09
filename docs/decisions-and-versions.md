# Decisions, versions and ideas from Loom (2026-12-09)

All on a ticket's page (Tickets > a ticket). Everything is committed in the prototype repo; nothing leaves the machine unless the designer presses a button that says so and then confirms the outward card.

## Decisions tab: don't wait for the BA

- **Let Claude decide and build** (also in the ticket header): one Go card with the price, then a fresh room `decide:<key>`. For every waiting note without a call, Claude picks the most defensible answer (ticket ACs, UX doc, Jira snapshot, repo knowledge), writes `provisional { choice, why, by: 'Claude', at, builtIn }` (ticket schema v2.9, PROJECT.md), changes screens, mock data and ACs on main where the choice needs it, runs pre-commit, commits with the note ids. `status` stays `waiting`: Final stays blocked and dev must not build on a call until a person confirms. The cards show "Claude's call", its why and commit, and "<n> decided by Claude, waiting for the BA".
- **Paste feedback**: the room waits for the BA's text, a Jira comment or a screenshot. Claude maps it to notes, sets confirmed or rejected with `decidedBy` from the feedback (a role if no name; never an invented name), removes `provisional`, fixes rejected ones, shows a table first, one Go card, pre-commit, `workspace:sync --key`, commit.
- **Copy questions for the BA**: the waiting notes as a short numbered list with our current choice, ready for Jira or Teams.
- Measured once (`tools/walk-decide.mjs` on a throwaway clone, BMPCC-22395, Sonnet, cap $1): 66 s, $0.19, 12 notes got a call, 2 commits, no screen changes needed (the prototype already matched every choice).

## Versions tab

- **Freeze as Presented** (one line summary) and **Freeze as Final** (who agreed; off while assumed or open notes wait, naming them; Claude's calls do not count). Each runs `npm run proto:version -- freeze` and commits `versions.json`; the tag `proto/<KEY>/vN` is made by the command.
- **Publish link** (a frozen version) and **Deploy the main link** leave the machine: they go to the Claude room, which runs `node scripts/version-build.mjs KEY N --publish` or `git push origin main`, `npm run deploy`, `npm run verify:live` behind Loom's outward card. The BA sees the main link only after deploy and verify:live.

## Ideas tab

- **Propose idea** (title, where it came from): `proto:version -- propose` makes `idea/<key>-<n>` from main; main stays as it is.
- **Merge**: first shows what it brings (commits, files, files both sides changed); refuses while main is not checked out, has uncommitted changes or would conflict; then `proto:version -- merge` and a commit.
- **Reject** with a reason.
- Tested with real clicks on a throwaway clone (`tools/walk-versions.mjs`): freeze, propose, merge after preview, reject; the real repo's `versions.json` and tags unchanged.
