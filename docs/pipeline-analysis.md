# How we compare with poteto's closed-loop pipeline (2026-11-27)

Source: the Inverted Trust Pyramid idea and the 5-stage pipeline the user sent. This document compares it with what really exists in 3 places: the prototype repo `claim-management`, the sub-repo `scripts/figma-pipeline`, and Loom. Every number is counted from the repo today.

## Summary in one paragraph

We are a pipeline where **a person owns stages 1 and 5 and AI does stages 2 to 4**. One person works alone, but with several Claude sessions in parallel. Our strongest stage is **the pipeline upgrade loop (stage 5)**: almost every rule and audit came from a real incident where something broke. Our weakest stages are **stage 3, which nobody enforces** (no CI, no git hook, running pre-commit is only a rule in CLAUDE.md), and **stage 1, which has no isolation** (every session writes to the same working tree on main). Where we differ from poteto on purpose: we do not measure by number of PRs, but by "how fast an idea becomes something the system and others on the team can use". This matches the version adapted for designers.

## What we are

- **User:** a designer who is the system architect and art director of his own work, not a dev. He decides intent, UX and taste, and approves with short words ("เอาเลย" [go ahead]).
- **Agent:** several Claude Code sessions in parallel, split by topic, not by small task:
  - c9: /workspace
  - a4: Kit, cookbook and figma-pipeline
  - 7d: Loom
  - cb: history and bio
  - Sessions talk to each other through cross-session messages. For example, today 7d and a4 agreed on the Figma pipeline between themselves in three rounds.
- **Harness:** made of
  - rules in CLAUDE.md, PROJECT.md and 9 `.claude/*.md` files, 3,402 lines in total
  - 51 scripts in package.json
  - 23 audits in `npm run pre-commit`
  - 46 tickets with ACs checked against mock data
  - 89 entries in CONVERSIONS.md
- **Two outputs:**
  - prototype: localhost and the shared link on GitHub Pages
  - Figma: the Claims Kit, built only from generators
- **Loom:** the control room that holds everything in one place. It reads status, points at parts of the screen, gives Claude instructions in context, and gates everything that leaves the machine.

## Stage 1: take in work and isolate it

Already have:
- **Work sources:**
  - ticket tracker in Supabase (`ticket` / `ticket_state`)
  - Jira (`jira.json`)
  - requests in chat
  - CLAUDE.md RULE -2 says clearly what counts as work and what does not (old scrapes in `.agents/`)
- **Parallel work:** 4 to 6 sessions at once. Each room in Loom has its own context (ticket, case, the part pointed at, owner layer).
- **worktree:** there are 3 in `.proto-builds/`, but they hold builds of saved versions (`p-bmpcc-22666-1..3`), not to isolate agent work.
- **Small pieces of work:** commit step by step per RULE -2. Commit messages are long and give reasons, but commits go straight into main, with no PR and no stack.

Gaps:
- Every session writes to the same tree. If two rooms edit the same file, they collide and nobody knows. The 2026-11-20 history of uncommitted files across more than 10 features is a symptom of this.
- Rooms in Loom still run directly in the main repo.

## Stage 2: write inside a frame that makes mistakes impossible

Already have:
- **Strict types:** TypeScript strict + Angular strictTemplates, strictInjectionParameters, strictInputAccessModifiers
- **UI frame:**
  - NDBX components only
  - tokens live in `_tokens.scss` and map to A1
  - no raw colours, px or `appearance="outline"`
  - all of this enforced by audits
- **Patterns to copy:** BLESSED.md and `docs/NDBX_RECIPES.md`. Before writing UI, answer PRE_BUILD Q1 to Q5 with which file the pattern is copied from.
- **Figma:**
  - screens are built only from CO/* masters
  - masters are built from the library catalog
  - every write goes through a generator
  - router R1 to R11 decides where new things go
- **Design level (the part poteto does not have):** owner layers L1 to L6 make "editing someone else's work" impossible in practice. L1, L3 and L4 cannot be edited, only proposed. A layer with an unknown owner shows "?" and must not be guessed.

Gaps:
- **Context is not short:** the rules total 3,402 lines, the opposite of "AGENTS.md short but sharp". Some rules are only text, with no checker (for example RULE 0 must wait for the word go, RULE 1 must run verify:live after deploy).
- **Code and Figma are not yet tied by types:** variants in Angular and variants of CO masters cannot be compared yet. a4 said itself that count-mismatch has no way to read the Angular side yet.

## Stage 3: checks that do not use AI to judge

Already have:
- **23 audits in pre-commit:**
  - colour, radio size, formfield errors, imports, `any`, `subscribe`, hardcoded data, status colours, date format, button size, empty tables, modal padding, host display, theme
  - AC logic, AC route overrides, prototype links, stage pattern, appearance, NDBX wrappers, wizard footer, em dash and file size
  - `run-audits.mjs` runs them all and fails if any one fails
- **ratchet:** about 40 files are already oversized, frozen in `file-size-baseline.json`. These files can only shrink, never grow.
- **Tickets checked against data:** `audit:ac-logic` catches ticket JSON that went stale after mock data changed.
- **Figma:**
  - `cli.mjs check` checks that links in the manifest really resolve. It can be clicked from the Figma page in Loom. Today's result: `ok: 21 artifacts`
  - `cli.mjs audit` compares property hashes with the stamp, so a hand edit shows at once. Baseline is `drift: []` on 21 pieces
  - `figma-doc.mjs audit` checks that doc pages still match the master
- **Loom:**
  - every file edit must go through a card
  - writes to the team file or library are rejected automatically
  - commands that leave the machine need a click. Typing yes does not count.

Gaps (our biggest):
- **Nobody enforces it:** no CI (Nexus cannot be used) and no git hook (`.git/hooks` has only samples). So stage 3 only works when Claude remembers to run it.
- **Thin unit tests:** 8 spec files for 417 source files, no property-based tests.
- **No self-fix loop with a cap:** the agent runs audits and fixes on its own, but there is no round counter and no hand-off point to a person.
- **No automatic a11y:** no axe-core in scripts, only the accessibility-guardian agent, which must be called by hand.

## Stage 4: run for real and keep evidence

Already have:
- **prototype:**
  - `npm run smoke` (smoke-sweep)
  - `npm run verify:live` after every deploy (RULE 1 came from the incident where the team lost user switching for 10 days)
  - FORM_RHYTHM requires a screenshot of every state before saying done
- **Loom:**
  - `tools/walk-clicks.mjs` clicks real links on every page
  - Electron Playwright tests cover every chat state: empty, starting, working, waiting, done, stopped, error, Adjust, version and plan card
  - every time work is handed in, Claude opens the images and looks itself. This rule came from the user catching that a test that sets the hash itself is not the same as a real click.
- **Visual evidence:** /workspace keeps images of each version. The Compare page in Loom uses md5 to say same or changed.
- **usability:** the tester sees only screenshots and the persona pack, never code.
- **Figma:** every generator takes a screenshot after building, per the VISUAL VALIDATION rule.

Gaps:
- **Evidence does not travel with the work:** images and test results sit in `/tmp` or in chat, not attached to a commit or version. The "Done" card in Loom says which files changed, but not whether stage 3 and stage 4 passed.
- **Extreme data is not systematic yet:** empty, loading and error states exist in many tickets, but three-line names, numbers in the millions and narrow screens have no shared test set yet.

## Stage 5: ship and upgrade the pipeline

Already have:
- **Levels:**
  - everything that leaves the machine (deploy, push, Jira, Confluence, writing to Figma) is always level 2, which needs a person to click
  - work on the machine is level 1, but it is not merged automatically, because commits already go straight into main
  - Final is only possible with `--decided-by` and no assumed or open notes left
- **Upgrade loop (our strongest point):** almost every rule has an incident behind it
  - stale `closedSections` led to `audit:ac-logic`
  - uncommitted files nobody committed led to RULE -2
  - the Persona strip missing for 10 days led to RULE 1
  - em dash leaking onto the screen led to `audit:emdash-copy`
  - bloated files led to the file-size ratchet
  - a white screen in Loom because a test set the hash itself led to walk-clicks
  - a fake "still working" error led to the "Claude inside Loom" row in Check machine
  - CONVERSIONS.md has 89 entries, and the user's memory keeps lessons as feedback

Gaps:
- No canary and no auto-revert, but a prototype does not need them, because our "production" is the link the BA looks at.
- The upgrade loop still depends on session memory. Some lessons live only in memory and have not become checks, for example "do not use findOne on text inside nested instances", which a4 just found.

## The human stages (the part the designer version stresses, and where we do more)

- **Intent before code:** `docs/ux/` has 16 per-ticket documents, such as bmpcc-22666.md, and the UX loop must finish before writing.
- **taste:** the user decides micro-interactions himself (running light, glowing words), use of space (prototype 1:1, one panel open at a time) and language ("agreed", not "freeze").
- **Adjust without losing the good parts:** Adjust in Loom keeps every version in the same place. It makes a person's taste a control point without starting over.
- **Learning from the user:** the user caught bugs the tests missed many times: white screen, stale model list, bad navigation. Each time it became a new way to check.

## The variables of the prediction model, compared with us

- **N (parallel agents):** 4 to 6 sessions, split by topic, not by sub-task. The limit is not tokens but the attention of the one person who must approve.
- **P_pass (passes without a person fixing it):** not measured yet. From today: work with clear criteria passes on its own (audit, check, walk-clicks), while UX work needs the user to fix almost every round (navigation, image size, wording). This matches the theory that design work cannot be measured by fixed gates.
- **T_loop:**
  - Claude in a room answers the first words in about 10 seconds
  - Adjust about 10 seconds
  - headless Figma calls 7 to 23 seconds
  - Loom build 2 to 3 seconds
  - full chat tests 2 to 5 minutes
  - the slowest is waiting for a person to answer
- **C_harness:** high. 3,402 lines of rules, 51 scripts, 23 audits, figma-pipeline about 760 lines. It is worth it because the prototype is long-running work, but watch for rules with no checker, which are a cost with nothing back.
- **What to measure instead of number of PRs:** how many times the user has to come back and fix after work is handed in, and how many times a person has to step into each room.

## Order to invest in next

Decided by the principle "make the system tell at once where it broke" before "scale up":

1. **Enforce stage 3 on the machine:**
   - add a git pre-commit hook that runs `npm run pre-commit` and `figma-pipeline check`
   - Loom does not show a green "Done" if a Build room edited files and has not run these two. It shows "not through the checks yet" with the results instead.
2. **Receipt attached to the work:** the result card in Loom shows the audits run, the check result, and before and after images from Compare, then keeps them with the version in /workspace.
3. **One worktree per room:** a Build room in Loom opens its own git worktree and merges back when it passes stages 3 and 4. This prevents file collisions between sessions.
4. **Self-fix loop with a cap:** if stage 3 fails, send the error back into the room automatically, at most 5 rounds, then show a "needs a person to look" card.
5. **Shared states:** a standard set of states per screen: empty, loading, error, long name, numbers in the millions, narrow screen. Screenshot them automatically through Preview and add axe-core too.
6. **Lessons as checks:** for every feedback in memory, ask "can a script check this?" If yes, write it as an audit and remove it from the text rules, to bring the 3,402 lines down.
7. **Measure:** Loom counts per room how many rounds, which stage failed, and how many times a person stepped in, then shows it in Today.

Items 1, 2 and 4 live in Loom and the repo and can be done now. Item 3 changes how other sessions work (c9, a4), so it must be agreed with those sessions' owners before changing.
