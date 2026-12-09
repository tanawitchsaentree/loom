# Contributing

## Prerequisites: Allianz Nexus registry access

`npm install` fails without it. The app depends on `@allianz/ng-aquila` and `@allianz/ngx-brand-kit`, which are published only to Allianz's private Nexus registry (no public mirror).

`.npmrc` is not tracked (see `.gitignore`): it points at an internal hostname, and internal registry URLs should not end up in a repo that may travel.

1. Request access to the Allianz Nexus npm registry through your team's internal-tooling process (your onboarding buddy or team lead knows which one).
2. Copy the example and fill in the host you were given:
   ```bash
   cp .npmrc.example .npmrc
   ```
3. `npm install`

What failure looks like:

- `404 Not Found` on `@allianz/ng-aquila`: `.npmrc` is missing or still has the placeholder host
- `401` / `403`: right host, no access yet, or the company network/VPN is not connected
- the packages come from `registry.npmjs.org`: a global `~/.npmrc` overrides the project one

## Setup

```bash
npm install        # also switches on the commit gate (.githooks/pre-commit)
npm run setup      # your URLs, Figma files, knowledge packs (see SETUP.md)
npm start          # http://localhost:4200
```

Read `CLAUDE.md` first, then `PROJECT.md` when you touch tickets, the DEV banner, mock state or scenario stages.

## Before a commit

```bash
npm run build
npm run pre-commit
```

`pre-commit` runs every audit (`scripts/run-audits.mjs`), prints pass or fail for each, and exits non-zero if any failed. The same gate runs on `git commit`. Never skip it with `--no-verify`: fix what it reports, or say in the commit why a check is wrong and fix the check. On a fresh copy of this template every check passes.
