# Set up a new prototype

For designers. About 20 minutes the first time, most of it waiting for installs. If you use Loom, "New project" does steps 1 to 4 for you and shows the checks as a list.

## 1. Get the code

Make a copy of this starter in a new folder (Loom does it for you), or clone the project repo your team already made from it:

```bash
git clone <your project repo URL>
cd <folder>
```

## 2. Get access to the company packages

The design system packages come from the Allianz Nexus registry. Ask your team lead for registry access, then:

```bash
cp .npmrc.example .npmrc      # put the Nexus host you were given in place of <nexus-host>
npm install                   # also switches on the commit gate
```

If `npm install` fails with 404 or 401, see `CONTRIBUTING.md`.

## 3. Put your token files in place (only the ones you use)

Tokens never go into the project. Each lives in one file in your home folder, readable only by you:

| What for              | File                         | How                                                        |
| --------------------- | ---------------------------- | ---------------------------------------------------------- |
| Jira (read tickets)   | `~/.jira_pat`                | Jira > Profile > Personal Access Tokens > Create           |
| Confluence            | `~/.confluence_pat`          | Confluence > Profile > Personal Access Tokens > Create     |
| Company GitHub        | `~/.github_enterprise_pat`   | GitHub (company) > Settings > Developer settings > Tokens  |
| GitHub.com            | (none)                       | run `gh auth login` once                                   |

After saving each file: `chmod 600 ~/.jira_pat` (and the same for the others).

## 4. Answer the setup questions

```bash
npm run setup
```

It asks for: the project name, the product area, your Jira base URL and project key, Confluence space and pages, the deployed prototype link, your Figma files (the Kit you may write to, the team file and libraries that stay read only), which knowledge packs to switch on, and which cookbook to use. Paste whole URLs; it takes the parts it needs. You can run it again any time.

Without questions (what Loom uses): `npm run setup -- --answers setup.json` (see `setup.example.json`).

## 5. Connect Figma

Claude works with Figma through the Figma MCP server in Claude Code:

```bash
claude mcp add --transport http figma https://mcp.figma.com/mcp
```

Then open Claude Code, run `/mcp`, choose figma and log in with your Figma account. The Kit file you named in step 4 is the only file Claude may change; the team file and the libraries are read only.

Optional, for a faster and cheaper connection: the figma-console Desktop Bridge plugin in the Figma desktop app (open the Kit file, Plugins > Desktop Bridge).

## 6. Check everything

```bash
npm run setup -- --check
```

Each line says ok, missing or warn, and what to do. Missing items in Node, registry, packages or project answers stop the prototype; the rest only switch features off (no Jira token: no ticket import; no Figma: no Kit work).

## 7. Open it

```bash
npm start            # http://localhost:4200
```

You see a home page, the example records and a yellow DEV bar (tickets, View as, theme, reset).

## 8. Your first screen

Tell Claude which page you want and where it lives in production or in Figma. Claude follows `CLAUDE.md`: it answers the pre-build checklist, copies the closest blessed pattern (`.claude/BLESSED.md`, and the knowledge pack for your domain), builds it, runs `npm run pre-commit` and commits. Turn a ticket into a runnable spec with `PROJECT.md`. Replace the example records with your domain when you build the first real screen.
