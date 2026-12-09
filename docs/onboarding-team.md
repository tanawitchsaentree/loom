# Fresh install, starting a project, team (draft 2026-11-27)

## How it is now (checked from the code)

Not covered yet. Loom is tied to one project on one machine:
- `electron/main.cjs`: the repo path is hard-coded (`LOOM_PROTOTYPE_REPO` or a path on the user's machine), the prototype address is `github.io/claim-management-prototype` and `localhost:4200`
- `electron/agent.cjs`: Figma file keys (Kit, team file, 3 libraries)
- `src/app/streams.ts`: all 3 work streams with session names (c9, a4)
- `src/app/prototype.ts`: the main link and the local link
- `owners.ts`: the owner map of claim-management
- There is no first screen on a fresh install, no place to choose or add a project, and no notion of team or members at all. Check machine can only say what is missing, it cannot take you to fix it.

## Design principles

1. **No server:** team and project are kept in a file in the project repo. git is used to share, to keep history and to resolve clashes. This matches Loom's existing git-based approach.
2. **Loom holds no keys:** tokens and logins stay where each tool already keeps them: Claude Code login, Figma MCP OAuth, `gh auth` and token files in home. Loom only checks that they exist and work. It does not read the values out and does not send them anywhere.
3. **Separate team things from machine things:**
   - Team things (can be committed) live in `loom.project.json` in the repo
   - Machine things (not committed) live in Loom's data folder: where the repo is cloned and which project is open
4. **Everything that leaves the machine needs a click:** adding a member or changing who is responsible is a local file edit first. On push, the card shows as before.

## Project file `loom.project.json` (team's, lives in the repo)

- `name`: project name
- `prototype`:
  - `shared`: the shared link
  - `local`: local port
  - `workspace`: path of data.json, versions.json
- `figma`:
  - `kit`: fileKey that can be written
  - `readOnly`: fileKeys of the team file and libraries, never write
  - `pipeline`: path of `scripts/figma-pipeline`
- `owners`: path to the owner map (manifest or screen map), not copied here
- `streams`: work streams, their names, working folders and rooms
- `team`: each member has
  - `email`: git email is used to identify the person
  - `name`
  - `role`: lead, designer or viewer
  - `owns`: the streams, layers (for example L2, Kit owner) or tickets they look after
  - `figma`: Figma handle
- `assign`: ticket to the design owner. The real assignee is read from Jira, not stored twice

Everything that used to be hard-coded in Loom's code moves here. A new project just has a new file.

## Fresh install: first screen in 4 steps

1. **Who you are:** Loom reads it itself, no typing
   - name and email from git
   - Claude Code account
   - Figma account (whoami)
   - If not logged in yet, the command to run is shown with a copy button, then press check again
2. **Project:** 3 ways to choose
   - open an existing folder (one that has `loom.project.json`)
   - clone from GitHub (uses the logged-in `gh`)
   - start from scratch (next section)
3. **Connections:** a list. Each row has a status, a Test button and how to connect, in plain words
   - Claude Code: installed yet, logged in yet
   - Figma: MCP in Claude Code connected yet, checked with whoami, can the Kit file be opened
   - GitHub: checked with `gh auth status`, can the repo be reached
   - Jira and Confluence: is there a token file, one read-only test call
   - local prototype: is it running, with a button to run `npm start`
   - Rows that are not required say "can skip, without it you cannot do X". For example, without Jira you do not see ticket status from Jira, but everything else still works
4. **Team:**
   - If your email is already in `team`, it shows who you are and what you look after
   - If not, it shows "Ask to join the team", which is a local file edit, then sent by push or by opening a PR through the card. The lead accepts it

When done, it goes to Today. If something is still missing, Today shows a "Setup not finished" bar with a link back to the missing step.

## Starting a project from scratch

Claude does it in Build mode one step at a time. Every step has a card:
1. Name it, choose where to keep it, then create the repo (`git init` or `gh repo create`, which leaves the machine, so it needs a click)
2. Lay down the starting frame:
   - `loom.project.json`
   - a short `CLAUDE.md` that points to the test and audit commands
   - shared `.claude/skills` (figma-pipeline, figma-doc)
   - a prototype frame from the team template (Angular + NDBX like claim-management) or choose to connect an existing app
3. Figma:
   - create a new Kit file or point to an existing one
   - put the key into the project file
   - run `figma-pipeline check` to see it is empty and ready
4. Add yourself as lead in `team`
5. First commit. Whether to push is your own click

## Managing the team (new Team page)

- **List:** each member shows name, role, what they look after and the latest status that can be read automatically, for example latest commit and rooms waiting for them, if on the same machine
- **Add a person:** the lead fills in email, name, role and Loom edits the local file. Push needs a click on the card. The new person gets the repo link and how to install Loom
- **Assign work:**
  - tickets in Tickets have a "Design owner" field, chosen from members, stored in `assign`
  - streams and layers have owners, for example Kit (L2) must go through its owner. The owner's name shows on the permission card
- **Role sets permissions in Loom:**
  - viewer: cannot use Build, cannot press Go on a Figma plan, view only
  - designer: can Build, can write to the Kit only for pieces they look after. For other pieces, only proposals
  - lead: can add people, assign work and be the `--decided-by` at Final
- **Clashes:** if two people edit the team file at the same time, git reports it. Loom shows the two versions to choose from instead of a raw conflict
- **Limits to say plainly:** these are only permissions inside Loom, not real security. Anyone with write access to the repo can still edit the file by hand. Real permissions live in GitHub (branch protection) and Figma (file permissions)

## Build order

1. Move the hard-coded values into `loom.project.json` and create the file for claim-management as the first project. Loom must work exactly as before
2. The 4-step fresh install first screen and the Connections page (building on Check machine)
3. Team page: list, add a person, assign work, role permissions
4. Start from scratch: repo template and Kit
5. Multiple projects: a project switcher at the top of the sidebar
