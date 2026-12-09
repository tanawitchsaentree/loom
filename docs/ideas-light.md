# Ideas, light: one folder and one server for every idea

Written 2026-12-01 (f2). Code: `console/electron/ideas.cjs`, `console/src/app/ideas.ts`, Preview source "Ideas on this machine".

## The rule

Showing an idea must cost the same whether a ticket has 1 idea or 10 flows times 10 ideas.

- **One git worktree for every idea:** at `<Loom data>/ideas/<repo>`. `node_modules` is a link to the project's own, so packages are never installed per idea.
- **One dev server:** on `localhost:4310`, started the first time an idea is shown (about 10 to 30 s), then reused.
- **Showing an idea:**
  1. Put today's `main` in the folder.
  2. Lay the idea's own change on top: `git diff <where it started>..<idea branch>`, applied with `--3way`.
  3. Only the files the idea touches change on disk, so the server rebuilds in seconds.
  4. Measured on BMPCC-22666 (3 ideas, 2 files each): 0.5 to 5 s per switch.
- **Nothing is built or copied per idea.** The idea's branch is never rewritten.
- **When an idea no longer fits on today's main:** Loom says which files are in the way and shows the idea as it was made.
- **"Ready" means the server finished rebuilding:** Loom counts the server's own "bundle generation complete / failed" lines, counted from before any file changed.
- **Code stays light:** ideas live only on their branch (`idea/<key>-<n>`), never as flags or `if (variant)` in main.

## What it is not (yet)

- **Making an idea:** still `npm run proto:version -- propose KEY "..."` (the prototype's own writer, owned by the workspace session). There is no Loom button yet.
- **Building an idea with Claude:** Claude works in the main folder today. An idea room that edits the idea folder and commits to its branch is the next step. It needs the room to run in another folder, so it goes through the Go card and the protected-path fence in agent.cjs.
- **Publishing a version** is unchanged (`scripts/version-build.mjs`, one full build per version). The light way to publish is planned: shared content-named files, each version adding only what changed. Not built or measured yet.

## Another project

It needs only git, an idea branch prefix and a dev server that takes a port. Set them in the project's `loom.project.json`:

```json
{ "ideas": { "prefix": "idea/", "serve": ["npx", "ng", "serve", "--port", "{port}", "--host", "127.0.0.1"] } }
```

A Vite project would use `["npx", "vite", "--port", "{port}"]`. The rebuild line it waits for also matches Vite ("page reload", "hmr update"). The default fits the claim prototype.

## Tests

`node tools/walk-flow-ideas.mjs` uses real clicks:

1. The ticket opens on its User flow, and a step opens its four parts.
2. Try this flow opens its case, and Back returns to the ticket.
3. Ideas > Show in Preview starts the idea server with idea 1 in place (its design note is served).
4. Switching to idea 3 and back to main through the case picker works, and main has no idea in place.
