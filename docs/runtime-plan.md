# Loom works like Claude Code without opening VS Code (study 2026-11-26)

Goal: a designer opens Loom in one place, types or presses a button, and the agent reads, changes files, runs checks, commits, pushes and opens a PR for them, with CI visible and the demo viewable on one page.

## 1. What already exists (checked for real, not guessed)

- **This machine logs in to Claude through the company gateway.** `managed-settings.json` forces `forceLoginMethod: gateway` (allowed providers: gateway, anthropic). There is no API key on the machine. Models are of the form `eu.anthropic.*` (Bedrock EU)
- **The team's real repo (`commercial-claims/claims-management` on github.developer.allianz.io) already has CI.** 25 workflows, 1,807 runs, environments: dev, test, preprod (+ approval)
- **The company has already connected Claude to CI.** `ci-claude-review.yaml` (automatic PR review, skipped above 1,000 lines) and `ci-claude-tag.yaml` (calling `@claude` in a comment). Pattern: runner `adp-runner-small` (self-hosted, can reach Nexus), an AWS OIDC role to Bedrock `eu-central-1`, claude-code installed from Nexus, `anthropics/claude-code-action` pinned by commit SHA, `use_bedrock: true`
- **The team's deploy:** `cd-deployment.yaml`, triggered by hand choosing dev/test, updates the Helm chart (fe, be, mcp) through the shared action `cwb/.github`. No preview per branch
- **The personal prototype on github.com has no CI**, because github.com runners cannot reach Nexus (tried more than 20 times, see the deploy memory). It deploys to GitHub Pages from the machine

## 2. The Claude Agent SDK is the core (from the docs at code.claude.com/docs/en/agent-sdk)

- Install with `npm install @anthropic-ai/claude-agent-sdk`; needs Node 18.14 or later
- Inside, it calls the `claude` program (the same Claude Code already in use) as a child process, **so it cannot run in a pure browser**. It needs a Node process on the machine (a small local server, or an Electron/Tauri desktop app)
- Because it calls the same `claude`, login through the company gateway should work straight away (inferred, must be tried for real). The designer does not need an API key
- `query({ prompt, options })` sends messages back as a stream that the UI can show step by step
- `canUseTool` is called every time the agent asks to do something that needs permission; used to make the "Allow / Deny" buttons in Loom
- `cwd` points at the work's repo, `settingSources: ['project']` loads that repo's CLAUDE.md, skills and audits, `plugins` adds Loom's own rules, `hooks` blocks skipping steps, `resume` continues from last time, `agents` splits off sub-agents
- Caution from the docs: third-party apps must not offer login with a personal claude.ai account without permission. In our case we use the company gateway, not a personal account, but this should be confirmed with the GenAI / Developer Platform team (owners of Azimuth) before handing it to the team

## 3. Options that need no building, and why they are not enough

- **The Claude desktop app, Code tab**, has a work folder, worktree, preview server and PR tracking, but its look is for developers, it cannot be embedded or driven from another app, and it knows nothing about claims, work clashes or visual review
- **Claude Code on the web** does not work with Bedrock and the gateway, so the company probably cannot use it
- Summary: usable as a fallback, but Loom needs its own UI on the Agent SDK

## 4. Proposed structure

```
designer
  └─ Loom Electron app
       ├─ window: Angular + spartan/ui (done)
       └─ main process (Node) talks to the window through preload/IPC
            ├─ Claude Agent SDK → claude → company gateway → Bedrock
            ├─ git: a worktree per person per task, branch loom/<task>/<person>, push with the GHES token
            ├─ checks: run the repo's audits locally before push
            ├─ CI: read the PR's check status from the GHES API and show it
            └─ preview: run the worktree's dev server and open it in a Loom pane
```

Install for a designer (goal: do it once)
1. Have git, Node and Claude Code (gateway login once), which company machines mostly have already
2. Install Loom as a .dmg app (the wrapper is not made yet; for now it opens with `npm run app` in `console/`)
3. On first open, `loom doctor` checks git, the Xcode license, the GHES token, the Claude login and Node, then says how to fix things in plain words (the Check machine page that already exists)

## 5. CI/CD with GitHub

- **Company repo:** no new CI needed, use what exists. Loom only pushes a branch and opens a PR (`gh` with `GH_HOST=github.developer.allianz.io`), and the PR gets an automatic Claude review from the existing workflow. Loom pulls the result into the right pane. If Claude should also check the designer's rules in CI, add a workflow like `ci-claude-review.yaml` (same runner, OIDC role, action pinned by SHA). This must go through the repo owner
- **Prototype on github.com:** stays without CI (Nexus). Loom runs `npm run pre-commit` locally instead and counts it as a checkpoint

## 6. Demo environment in three levels

1. **Look yourself while working:** Loom runs that worktree's dev server and opens it in a Loom pane, no waiting for anyone (like the Claude desktop preview)
2. **Send for others to see:** a static build on a link that does not change (a frozen vN). The personal prototype uses GitHub Pages as now. Company code must never go on github.com or personal Pages; an internal place is needed (GHES Pages or internal hosting, not yet checked whether it is available)
3. **The team's environments (dev, test, preprod):** use the existing CD through Helm, triggered by the dev team. Loom only shows the link and version and does not deploy itself

## 7. Build order

1. One-day spike: call `query()` in Electron's main process on the prototype repo, show live messages in the right pane, an allow button from `canUseTool`, and confirm the gateway login works without an API key
2. Connect git: a worktree per task, Claim = create a branch, Send for review = push + open a PR
3. Preview in the app (level 1)
4. Read the PR's CI status from GHES
5. Wrap as a desktop app with a single install command

## 8. Unknown, needs confirming

- Does the company gateway really work with the Agent SDK (try in the spike)
- Does the GenAI team allow handing designers a tool built on the Agent SDK
- Does GHES have Pages, or is there internal hosting for demo links
- Do designers have the right to push branches and open PRs in the company repo
