# Prototype starter

A blank, working Angular 22 + NDBX prototype with the rules, checks and Figma tooling that make Claude build screens the same way every time. Start here: **[SETUP.md](SETUP.md)**.

```bash
npm install
npm run setup        # your links, Figma files, knowledge packs
npm start            # http://localhost:4200
```

## What is in it

| Part | Where |
| ---- | ----- |
| App shell, example list / detail / edit pages, DEV banner | `src/app/` |
| Mock data owned by one state service, scenarios per ticket AC | `src/app/core/mock/`, `src/app/core/scenario/`, `PROJECT.md` |
| Theming (NDBX and A1, switchable live) | `src/styles/`, `.claude/THEMING.md` |
| Rules for Claude | `CLAUDE.md`, `.claude/*.md`, `docs/` |
| Checks on every commit | `scripts/audit-*.mjs`, `npm run pre-commit`, `.githooks/pre-commit` |
| Figma: Kit docs, pipeline, measure and verify a screen, cookbook | `scripts/figma-*`, `scripts/cookbook/`, `docs/figma-library/`, `.claude/skills/` |
| Domain knowledge you switch on | `knowledge/<pack>/` (copied by `npm run setup`) |
| Your project data (empty here) | `public/tickets/`, `docs/ux/`, `public/workspace/` |

## Daily commands

| Command | What it does |
| ------- | ------------ |
| `npm start` | the prototype on http://localhost:4200 |
| `npm run pre-commit` | every check, all reported |
| `npm run shots -- KEY-123` | a review page of every AC of a ticket, screenshotted |
| `npm run smoke` | opens every page, flags crashes and "undefined" |
| `npm run verify:live` | checks the deployed link the team opens |
| `npm run setup -- --check` | what is connected (JSON) |
| `npm run knowledge -- list` | knowledge packs and which are on |
| `npm run figma:measure -- "<screen>"` / `figma:verify` | measure a prototype page, compare the Kit screen with it |
