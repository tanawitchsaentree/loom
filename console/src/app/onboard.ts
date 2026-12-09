import type { Setup } from './setup';

// The prompt a designer copies for a teammate. They paste it into their own Claude Code, which then sets
// up the prototype and Loom on their machine with them, step by step, checking before it changes anything.
// Built from what a fresh machine really needed when tested on 2026-11-29 (docs/onboarding-team.md).

export function onboardPrompt(s: Setup | null): string {
  const repo = s?.remote || '<the prototype repo link: ask the designer who sent you this>';
  return `You are helping me, a designer on the Commercial Claims team, set up two things on this Mac: the claim-management prototype and Loom (a desktop console for designers that runs Claude inside it). I am not a developer: explain each step in one plain line before you do it.

Rules while you work:
- Check first, change second. Tell me what you found before you install or change anything.
- Ask me before anything that needs a password, a login, or company access, and before anything that sends data off this machine. Never print or read token files; only check that they exist.
- If a step fails, stop, tell me why in plain words, and suggest the fix. Do not work around company rules.
- At the end, give me a short list: ready / not ready / what I must do myself.

Steps:

1. Tools on this machine. Check git, Node (22 or newer), npm, and Claude Code itself (you are running in it, so check that I am logged in). gh (GitHub CLI) is optional.

2. The prototype.
   - Clone ${repo} into ~/Downloads (or where I prefer). It is on the company GitHub, so I may need to log in.
   - It needs the Allianz Nexus npm registry for @allianz packages. Read CONTRIBUTING.md in the repo ("Prerequisites, Allianz Nexus registry access") and help me set up .npmrc from its template. I may need to request access; tell me how, do not guess the host.
   - Run npm install. This also switches on the repo's git hook (core.hooksPath .githooks), which checks every commit. Confirm it with git config core.hooksPath.
   - Run npm run workspace:sync once, so the ticket data exists (public/workspace/data.json).
   - Run npm run pre-commit and tell me it passes.
   - Read CLAUDE.md and docs/lessons.md (if it exists) so you know the team's rules and lessons.

3. Loom.
   - Loom is not in a shared repo yet. Ask me where I got the loom folder (the designer who sent this can give a copy); put it at ~/Downloads/loom.
   - In loom/console run npm install. If Electron did not download, run node node_modules/electron/install.js.
   - Build it once: npx ng build.
   - Open it by double-clicking ~/Downloads/loom/Loom.command.

4. Figma (for Kit and cookbook work). Check claude mcp list for a Figma server. If it is missing, tell me how to add the official Figma MCP server and let me log in to Figma myself. Never write to the team Figma file; only our Kit is written, and only through Loom's plan cards.

5. Jira and Confluence (optional). Only check whether ~/.jira_pat and ~/.confluence_pat exist. If not, tell me who to ask; do not create them yourself.

6. In Loom: on Today, under Set up Loom, press Pick folder and choose the prototype folder. Then open Machine (bottom of the left rail) and read me every line. Fix what is red with me, one line at a time.

When everything is green, tell me the three things to try first in Loom: open a ticket, press Try it in Preview, and ask Claude about one part of the screen.`;
}
