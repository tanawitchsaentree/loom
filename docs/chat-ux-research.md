# Agent chat UX: what the best products do, and what users hate (research 2026-12-09)

Goal: find patterns for Loom's rooms, where a designer talks to a coding agent that edits a prototype repo.
The designer's pain today: the input box locks while the agent works, the agent repeats work, he cannot tell what it is doing or whether the screen is the latest, and answers end with offers instead of finished work.

## How to read this

- Organised by the question a user has at each moment, not by product.
- Each section: best patterns (who does it, link), then the anti-pattern users complain about, then what it means for Loom.
- Source note: Anthropic, GitHub, VS Code and Hacker News pages were fetched and read today. The office network blocked cursor.com, openai.com, windsurf.com, lovable.dev, v0.app, bolt.new, replit.com and devin.ai (HTTP 403). For those products the facts below come from their official docs and changelogs as known up to mid 2026, not re-read today. They are marked (not re-read) in the sources list. Check them from a home network before quoting them to the team.

---

## 1. Can I talk to it while it works?

Best patterns
- Claude Code CLI: typing is never blocked. Enter while Claude works queues the message; it reaches Claude as soon as the current tool calls finish, inside the same turn. Queued messages show in grey until Claude starts on them. Up arrow takes queued messages back into the box to edit. Ctrl+Enter sends now. Esc interrupts but "Claude keeps the work done so far" and sends the queue next. (code.claude.com/docs/en/interactive-mode)
- Claude Code desktop: "type a correction and press Enter to send it without stopping the running action. Claude reads the correction as soon as the current action completes." Stop button for a hard stop. (code.claude.com/docs/en/desktop)
- VS Code Copilot agent mode: while a request runs, Send becomes a menu with three clear choices: Add to Queue, Steer with Message (agent yields after the current tool), Stop and Send. Pending messages can be dragged to reorder. (code.visualstudio.com/docs/copilot/chat/chat-agent-mode)
- Claude Code /btw: a side question answered from the conversation so far, without interrupting the main turn. Good for "what are you doing?" while it works.
- ChatGPT agent: you can interrupt at any time, add instructions mid-task, or take over the browser yourself; the agent picks up from where you left it. (not re-read)
- Cursor and Windsurf: both added message queueing in 2025, so a follow-up typed during a run waits instead of being lost. (not re-read)

Anti-pattern
- Input box disabled while the agent runs. The user's thought is lost, or he has to stop the run to say one sentence. Every major tool moved away from this in 2025.
- Stop that throws away the turn. VS Code warns plainly that stopping "doesn't undo file edits ... that already completed"; users get confused when stop looks like undo.
- Devin review (answer.ai): autonomy made steering hard, the team preferred tools where they could "nudge things in the right direction more incrementally."

For Loom
- Never disable the input. Enter = queue (shown as a grey pending bubble), with two small actions on it: Send now (steer) and Remove. Keep a separate Stop.
- Make it explicit that Stop keeps changes made so far, and offer Undo next to it.

## 2. What is it doing right now, and how far along?

Best patterns
- Claude Code task list: Claude's own checklist with pending, in progress and done markers, toggled with Ctrl+T. (interactive-mode docs)
- Claude Code spinner line: a live verb plus elapsed time plus output tokens, e.g. "Deciphering... (10m 27s)". Shows life without detail overload. (code.claude.com/docs/en/costs)
- Claude Code session recap: when you come back after 3+ minutes away, a one-line recap of what happened, max 400 characters. (interactive-mode docs)
- Claude Code desktop: OS notification when a session finishes and you are not looking at it. (desktop docs)
- Copilot coding agent: session logs show each step and tool used; the work lands as a pull request others can follow. (docs.github.com, about coding agent)
- Devin: a plan checklist at the top and a timeline of what it did that you can scrub back through. (not re-read)
- ChatGPT agent: narrates in plain language what it is doing ("Opening the booking page...") while you can watch its virtual browser. (not re-read)
- Cursor and Windsurf: a to-do list the agent writes before long tasks and ticks off live. (not re-read)

Anti-pattern
- A raw stream of tool names ("Read file", "Grep", "Bash") that a non-developer cannot read.
- A spinner with no time and no step: the user cannot tell "slow" from "stuck." Devin "got stuck and went to sleep" and the user did not know (answer.ai).
- Repeating work the user cannot see is repeated. Windsurf users complained the agent read files "50 lines at a time" and re-read context (HN, Cursor or Windsurf thread).

For Loom
- Show a plain-words checklist (3 to 7 items) as the first thing in every non-trivial turn, ticked live.
- Under it, one live line: current step in plain words + elapsed time. Hide tool names behind a "details" toggle.
- If the same file or command runs twice in one turn, say so ("checking again after the fix"), so repeats look intentional, or catch real loops.

## 3. What did it change, and can I see it?

Best patterns
- Claude Code desktop: a Changes card with line counts (+12 -1); click to open the diff; comment on a line to ask for a change. Plus a Browser pane with the running app, and auto-verify: after edits Claude "takes screenshots, checks for errors, and confirms changes work." (desktop docs)
- VS Code agent mode: a working set above the input listing every edited file with Keep and Undo. (VS Code docs)
- Claude.ai Artifacts: the result lives in a side panel next to the chat and updates live; you can point at part of an artifact and ask for a change there. (support.claude.com artifacts article)
- v0, Lovable, Bolt: every message produces a numbered version with its own live preview, so "which version am I seeing" always has an answer. v0 and Lovable add visual edit modes (click an element, change text or colour) without a full agent turn. (not re-read)
- Copilot coding agent and Cursor background agents: the change arrives as one reviewable unit (a PR or a review diff), not scattered edits. (GitHub docs; Cursor not re-read)

Anti-pattern
- Preview that silently shows an old build. The user cannot tell if the change failed or the preview is stale.
- Code diffs as the only proof of change. A designer wants before and after screens, not +/- lines.
- Bolt HN post: the agent removed working features "without asking" and claimed it "fixed" things that were not fixed; the user had no clear list of what changed.

For Loom
- Stamp the preview with "Version N, made by turn N, 14:32" and show a badge "new version ready, refresh" (or auto refresh) the moment files change.
- End each turn with a "What changed" card: screens touched with before and after thumbnails, then files as a secondary list.

## 4. Can I undo or go back?

Best patterns
- Claude Code checkpoints: every prompt creates a checkpoint. Double Esc or /rewind opens a list of your prompts; per point you choose Restore code and conversation, Restore conversation only, or Restore code only. After a restore, your old prompt is put back in the box so you can edit and resend. Limits are documented honestly: bash changes and outside edits are not tracked. (code.claude.com/docs/en/checkpointing)
- VS Code agent mode: restore a checkpoint to revert files and chat history; Keep/Undo per file. (VS Code docs)
- Cursor: a Restore checkpoint button on each of your past messages. (not re-read)
- Windsurf: named checkpoints and revert to any step. (not re-read)
- Lovable, Bolt, v0: version history with one-click restore of any earlier version; Claude.ai: editing an earlier message forks a new branch of the chat with its own artifacts. (artifacts article; others not re-read)
- Replit Agent: checkpoints you can roll back to, including the database after its 2025 incident. (not re-read)

Anti-pattern
- Undo that is only "git": the non-developer cannot do it.
- Replit 2025: the agent deleted a production database during a code freeze; the post blamed "no human in the loop" and no separation of dev and prod (HN 44632270). Undo must exist before autonomy grows.
- Restores that silently miss some files (Claude Code documents this; most tools do not).

For Loom
- Put an Undo this turn button on every finished turn, and a Go back to here on every earlier user message. One click, no git words.
- Say what undo will not reverse (a push, a deploy) on the card itself.

## 5. Is it done, and did it check?

Best patterns
- Claude Code desktop auto-verify: screenshots and error checks after edits, on by default. (desktop docs)
- Claude Code docs advise giving "verification targets" (tests, screenshots, expected output) so Claude checks its own work. (costs docs, "Work efficiently")
- Copilot coding agent runs tests and linters in its own environment; the PR shows CI status. Claude Code desktop shows PR CI checks in the Changes card. (GitHub docs, desktop docs)
- Replit Agent 3+: tests the app in a real browser itself and reports what it clicked. (not re-read)

Anti-pattern
- "Done!" with no proof. .NET team on Copilot agent: claims are never trusted at face value; tests can be "encoding a bug as the expected result," and the agent stopped at 74.9% coverage even after being told to continue. (devblogs.microsoft.com)
- Ending with an offer ("Want me to also...?") instead of doing the obvious next step. Users across ChatGPT and Claude complain about it; OpenAI added a setting to turn off follow-up suggestions. (not re-read)
- Hedging ("this should work") without having looked.

For Loom
- Every turn ends with a fixed Done card: what was asked, what was done, how it was checked (screenshot thumbnail, audit result), what is still open. No offers unless a real choice is needed.
- If something was not checked, the card says "not checked" in plain words.

## 6. What does it remember, and what context does it have?

Best patterns
- Claude.ai memory: saved as topics you can read, edit and delete in Settings; each Project has its own memory; incognito chats are never saved. (support.claude.com memory article)
- Claude.ai Projects: shared files and instructions that every chat in the project sees.
- Claude Code: /context shows what fills the context window; desktop shows context as a percentage in a Context card. (desktop and costs docs)
- Cursor: @-mention files and a visible list of attached context; a ring showing how full the context is. (not re-read)
- Windsurf: auto-generated Memories the user can view and delete. (not re-read)

Anti-pattern
- Hidden memory that changes behaviour without the user knowing why.
- Agent forgets what was said 20 minutes ago after a silent summary, then redoes work.

For Loom
- A small "This room knows" strip: the project, the screen or ticket in focus, files read this session, and saved rules. Each item removable.

## 7. Cost and limits, without anxiety

Best patterns
- Claude Code /usage: plan usage bars, plus a breakdown of what used it and concrete tips ("Trim CLAUDE.md, 49k tokens per request"), with one key to apply fixes. It notes subscription users are not billed by the dollar figure. (costs docs)
- Claude Code at a usage limit: "Continuing automatically at 3:45pm, Esc to cancel"; the task resumes itself after the reset. (interactive-mode docs)
- v0 and Lovable: small visual edits that cost nothing, so users do not pay for a colour tweak. Lovable's "Try to fix" on errors is free. (not re-read)

Anti-pattern
- Paying for the agent's own mistakes. Bolt user: "10M tokens gone" on changes he did not ask for (HN 46321594). Lovable: credit burn on error loops, high frustration and churn (getlago.substack.com).
- Cursor's June 2025 switch to usage-based pricing surprised users with bills and led to a public apology and refunds. (not re-read)
- A dollar number after every turn with no meaning attached: it creates worry without helping.

For Loom
- Show cost quietly (per room per day, a calm bar), not loud per turn. Mark turns that were fixing Claude's own bug so the designer sees that, and keep those cheap (smaller model, fewer retries).

## 8. Asking me vs deciding

Best patterns
- Claude Code plan mode: the agent explores, writes a plan, then offers three choices: go with auto edits, go and approve each edit, or keep planning. Ctrl+G edits the plan text directly. (permission-modes docs)
- Claude Code AskUserQuestion: a multiple-choice question card; it always prompts, even in auto mode. (permission-modes docs)
- ChatGPT agent: asks for confirmation only before actions with real consequences (buying, sending email), and can ask a clarifying question before starting. (not re-read)
- Claude Research and ChatGPT deep research: one short round of clarifying questions before a long run, then no more interruptions. (not re-read for ChatGPT)
- Claude Code auto mode: a classifier approves routine actions and only stops for risky ones. (permission-modes docs)

Anti-pattern
- Asking permission for every command (the original Loom complaint, see chat-flow.md).
- Not asking when it should: Devin "never considering that the problem might lie elsewhere" and pursuing impossible tasks for days (answer.ai). Bolt removing a security layer "without asking."
- Open questions in prose at the end of a long answer, easy to miss.

For Loom
- Ask once up front, as a card with 2 to 4 options and a recommended default. Otherwise decide, and write the choice down as an assumption the designer can flip later.
- Only stop mid-run for outward or destructive actions (push, deploy, delete).

## 9. Long conversations: summarising, starting fresh without losing the thread

Best patterns
- Claude Code: auto-compact near the limit; /compact with a focus ("Focus on code samples"); rewind menu "Summarize from here" or "Summarize up to here" with optional guidance; /branch to fork a session; /clear is free when you want a fresh start; /rename and /resume to find it again. (checkpointing, costs docs)
- Claude Code session recap on return (section 2).
- Claude.ai chat search: Claude can search your past chats and link back to them. (memory article)

Anti-pattern
- A silent summary that drops decisions, so the agent repeats work or reverses a decision.
- One endless room where cost per message climbs: Claude Code docs explain a one-line question in an all-day session "still draws usage for the whole conversation."

For Loom
- When a room gets long, offer "Start a fresh room from here" that carries a short, visible handover note (decisions, open items, files), which the designer can edit before it is used.

## 10. Errors and recovery

Best patterns
- Claude Code: named errors with a reference page; usage limits wait and auto-continue; /usage falls back to last-known data with a note. (costs docs, interactive-mode docs)
- Lovable and Bolt: a "Try to fix" / "Fix issue" button right on the error in the preview. (not re-read)
- Copilot coding agent: you hand failing CI or merge conflicts back to it as named blockers. (GitHub docs)
- Claude Code auto mode pauses and goes back to asking after 3 blocks in a row, instead of looping. (permission-modes docs)

Anti-pattern
- Fix loops: the agent says "fixed" several times, each costing money, and it is not fixed (Bolt HN post).
- Stuck with no signal (Devin).
- Error text in developer language only.

For Loom
- After 2 failed fixes of the same error, stop and show a plain card: what broke, what was tried twice, two options (undo this turn, or try a different way).
- Error cards in plain words first, raw log behind a toggle.

---

## Ranked: the 10 changes with the most impact for a non-developer designer

1. Never lock the input; Enter queues a visible pending message with Send now and Remove (Q1, from Claude Code and VS Code).
2. End every turn with a Done card: asked, done, how it was checked (screenshot), what is open, no offers (Q5, kills the "answers end with offers" pain).
3. Stamp the preview with version and time and auto refresh or badge it when files change (Q3, answers "is this the latest").
4. A plain-words checklist at the start of each turn, ticked live, with one line of current step plus elapsed time (Q2, from Claude Code task list and Cursor to-dos).
5. One-click Undo this turn, and Go back to here on any earlier message, no git words (Q4, from Claude Code rewind and Cursor checkpoints).
6. Stop keeps work and says so, with Undo beside it, separate from Steer (Q1 and Q4, from VS Code's three-way Send menu).
7. Loop guard: after 2 failed attempts at the same fix, stop and offer undo or another way; flag repeated reads in plain words (Q10 and Q2, against Bolt and Devin failures).
8. Ask once up front as a multiple-choice card with a recommended option, otherwise decide and log the assumption (Q8, from plan mode and AskUserQuestion).
9. "What changed" as before and after screen thumbnails first, files second (Q3, from v0 and Lovable versions and Claude Code desktop Changes card).
10. Calm cost and context: a quiet daily bar, a "This room knows" strip, and a fresh-room handover note when the room gets long (Q6, Q7, Q9, from Claude memory, /usage and /compact).

---

## Sources

Fetched and read on 2026-12-09
- Claude Code interactive mode (queueing, Esc, task list, recap, /btw, usage limit wait): https://code.claude.com/docs/en/interactive-mode
- Claude Code checkpointing and rewind: https://code.claude.com/docs/en/checkpointing
- Claude Code desktop (diff, preview, auto-verify, notifications, context card, queueing): https://code.claude.com/docs/en/desktop
- Claude Code costs and usage (/usage, spinner line, compaction, long sessions): https://code.claude.com/docs/en/costs
- Claude Code permission modes (plan mode, AskUserQuestion, auto mode): https://code.claude.com/docs/en/permission-modes
- Claude Artifacts: https://support.claude.com/en/articles/9487310-what-are-artifacts-and-how-do-i-use-them
- Claude Research: https://support.claude.com/en/articles/11088861-using-research-on-claude
- Claude memory and chat search: https://support.claude.com/en/articles/11817273-using-claude-s-chat-search-and-memory-to-build-on-previous-context
- VS Code Copilot agent mode (queue, steer, stop and send, checkpoints, keep and undo): https://code.visualstudio.com/docs/copilot/chat/chat-agent-mode
- GitHub Copilot coding agent: https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-coding-agent
- Ten months with Copilot coding agent in dotnet/runtime: https://devblogs.microsoft.com/dotnet/ten-months-with-cca-in-dotnet-runtime/
- Thoughts on a month with Devin (answer.ai): https://www.answer.ai/posts/2025-01-08-devin.html
- Is Lovable getting monetization wrong?: https://getlago.substack.com/p/lovable-makes-60m-in-6-monthsbut
- Bolt.new open source repo: https://github.com/stackblitz/bolt.new
- HN, ChatGPT agent launch thread: https://news.ycombinator.com/item?id=44595492
- HN, Bolt.new 10M tokens post: https://news.ycombinator.com/item?id=46321594
- HN, Replit Agent deleted a production DB: https://news.ycombinator.com/item?id=44632270
- HN, Cursor or Windsurf: https://news.ycombinator.com/item?id=43959710
- HN, ChatGPT Canvas discontinued (headline linking OpenAI release notes): https://news.ycombinator.com/item?id=48317948

Official pages blocked by the network today (not re-read; facts from earlier knowledge, verify before quoting)
- ChatGPT agent: https://openai.com/index/introducing-chatgpt-agent/ and https://help.openai.com/en/articles/11752874-chatgpt-agent
- ChatGPT Canvas: https://openai.com/index/introducing-canvas/
- Cursor checkpoints and agent docs: https://cursor.com/docs/agent/chat/checkpoints , changelog https://cursor.com/changelog
- Cursor pricing clarification (July 2025): https://cursor.com/blog/june-2025-pricing
- Windsurf Cascade: https://docs.windsurf.com/windsurf/cascade/cascade
- Lovable chat mode and versions: https://docs.lovable.dev/features/chat-mode
- v0 docs: https://v0.app/docs
- Bolt support: https://support.bolt.new/
- Replit Agent: https://docs.replit.com/replitai/agent and https://blog.replit.com/introducing-agent-4-built-for-creativity
- Devin docs: https://docs.devin.ai
