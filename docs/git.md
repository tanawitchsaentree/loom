# Git in Loom: clone, see where the work is, push to a place you pick

Written 2026-12-09. Code: `console/electron/git.cjs` (main process), `console/src/app/git.ts`, `screens/sync.*`, the project menu in `app.html`. Test: `node tools/walk-git.mjs`.

## How to add a project from GitHub

1. Click the project name at the top left, then **Clone from GitHub**.
2. Paste the repository address: the page address, the clone address, or just `owner/repo`. Loom finds out where it is (GitHub.com or Company GitHub), its name, main branch and whether it is public.
3. If that GitHub is not connected yet, Loom shows one step for it (below). Do it once, press **Check again**.
4. Check the folder (it suggests `~/Downloads/<repo>`), press **Clone**. Loom opens the new project.
5. Sync shows the project's first steps (install packages, start it), each one runs in Loom's terminal.

Already cloned? Loom finds the copy on this Mac and offers **Open it** instead.

## Connecting GitHub (only when needed)

| Host | How Loom gets in | If it is not connected |
|---|---|---|
| GitHub.com | GitHub CLI (`gh auth status`); public repositories work without it | Run `gh auth login` (or `brew install gh && gh auth login` when gh is missing). Copy, or **Run in terminal** |
| Company GitHub (`github.developer.allianz.io`) | A personal token in `~/.github_enterprise_pat`, checked with one read-only call | Make a token with repo access (Settings, Personal access tokens), copy it, then `pbpaste > ~/.github_enterprise_pat && chmod 600 ~/.github_enterprise_pat` |

The token is read only at the moment Loom talks to Company GitHub and is handed to git through environment config (`GIT_CONFIG_*` with an `http.extraheader`), so it is never in a command line, a remote URL, a file Loom writes, a log, or on screen. Git never waits for a password (`GIT_TERMINAL_PROMPT=0`); a failed sign-in becomes plain words.

## Sync (`#/sync`)

- **This machine:** branch (switch from a list; a remote-only branch is made local and follows it), changes not committed grouped by area (Screens, App code, Workspace, Docs, Scripts...), last commits, and whether the repo's checks (`npm run pre-commit`, run from Loom) passed on this commit.
- **Each remote, named by what it is:** Company GitHub, Personal GitHub (public or private, asked once), a folder on this machine. For the current branch and the remote's main line: to push, to pull, up to date, not there yet. When it was last checked, or why it could not be.
- **Workspace on each remote:** every frozen version in `public/workspace/versions.json` (is its commit in the remote's main line, is its tag there) and every idea branch.
- **Check now** fetches every remote. Loom also fetches in the background every 4 minutes and when the window comes back (at most once a minute), quietly: a failure only shows on that remote's card.
- **Pull** only when it is a simple step forward (`--ff-only`). Anything else is explained: what is in the way and what to do.
- The menu's bottom card shows the branch and what waits ("2 to push · 1 to pull"); the Sync row in the menu counts commits not pushed.

## Push (`#/sync/push`)

1. **Where to:** the remotes, named by what they are, with a Public / Company / Private tag. It starts at the last place you pushed this project, else the remote the branch follows.
2. **Branch:** the same branch, a new branch (suggested `design/<branch>-<date>`), or an existing branch there.
3. **What goes:** the commits and files (by area), changes not committed (they do not go), and the checks on this commit.
4. **Guard for a public place:** blocked, with the file and line, when what would go has Jira data (`public/workspace/jira.json`, `.agents/jira-clone/`), a person's name from the Jira snapshot on this machine, a company email address, the tracker, `.env`, keys or what looks like a token. Push stays off until it is gone. A remote with nothing on it yet is checked file by file.
5. **One confirm:** "This sends N commits to ..., branch .... Loom cannot take a push back", plus "anyone on the internet can read it" for a public place. Then progress, and a link (the branch, or a pull request for a new branch).

Never: force push, tags, deploy. If the remote has commits you do not have, Loom says pull first or push to a new branch.

## Claude

Rooms get four tools in Loom's own MCP server: `git_sync`, `git_push_preview` (read only), `git_pull` (a change: it needs the task's Go) and `git_push`, which always shows the designer its own card with the destination and commits, even after Go, and is refused while the guard blocks it. `git push` typed in Bash still gets the outward card as before.

## ASSUMPTION

- G1: "Pull the workspace in so it can be tracked" = show, per remote, where the project's work and its workspace versions and ideas are, kept fresh by background fetches. Loom does not copy the workspace anywhere.
- G2: GitHub.com repositories are treated as public until GitHub says otherwise, so the guard errs on the safe side. Company GitHub counts as not public.
- G3: Names come only from the Jira snapshot on this machine (assignee, reporter, creator, author, owner fields, both "Last, First" and "First Last"). Names not in the snapshot are not caught.
- G4: The background fetch every 4 minutes updates remote branches in the project (what any git client does) and nothing else; it never pulls.
- G5: `owner/repo` alone is looked up on Company GitHub first (where the team's work lives), then GitHub.com.
- G6: First steps after a clone run in Loom's terminal so the designer sees them; installing packages asks once because it downloads from the internet.
- G7: Loom remembers up to 12 projects on this machine (in its own data folder, `loom-machine.json`), and the last push destination and the last checks result per project (`loom-git.json`).
- G8: Without GitHub CLI, the GitHub.com list of repositories is not available; pasting the address works for public repositories, and pushing uses the git sign-in this Mac already has.

## Not yet

- No commit button in Sync (Claude commits, or the terminal); no merge or rebase help beyond plain words; no stash.
- The guard reads added lines only; an old secret already on the remote is not its business.
- Windows and Linux untested; `brew` is assumed for installing gh.
