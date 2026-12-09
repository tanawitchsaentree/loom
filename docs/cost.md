# Cost in Loom: every instruction shows how much it cost and what it was spent on (plan 2026-12-09)

User instruction: "ทำให้มองเห็นชัดๆ ว่า cost จากการสร้าง figma เท่าไหร่ สั่งสร้างอะไรเท่าไหร่" [make it clearly visible how much the cost of building Figma is, and how much each thing I ask to build costs]

## 1. How it is now (checked in the code)

- `electron/agent.cjs` takes the `result` message from the Agent SDK and keeps only ok, text, files, sessionId. It **throws away** `total_cost_usd`, `usage`, `modelUsage`, `duration_ms`, `num_turns`, which the SDK sends for free
- `loom-events.jsonl` (415 lines) has `send`, `result`, `decide`, `gate` but no money, no tokens, no time
- So today there is no way to answer "how much did building the Claim overview page in Figma cost" or "how much was used this week"

## 2. Principles

1. **See it before clicking, while running, and after finishing.** The price is not a month-end report, it is part of every card
2. **Split by job, not by model.** The user asks "how much is Figma", not "how many Sonnet tokens"
3. **Say plainly that it is an estimate.** The price the SDK calculates comes from a local price table, not the gateway's invoice. Every number has an "est." label
4. **Point at waste.** Reruns, redraws, many screenshots, long carried context must each show as their own line
5. **Data stays on the machine.** Nothing is sent anywhere, no server (same as the principle in onboarding-team.md)

## 3. What to keep: a ledger, one row per instruction

New file `loom-cost.jsonl` in Loom's data folder (separate from loom-events because it will be read as a report). Each row:

| Field | Source |
|---|---|
| `id`, `at`, `roomId`, `sessionId` | main process |
| `kind` | classified when sent: figma-build, figma-audit, prototype-code, review, adjust, ask, plan, other |
| `ticket` | the ticket open in the room (BMPCC-22395 etc.) or empty |
| `prompt` | first 120 characters of the instruction, so a person can tell which one it was |
| `model` | from `system:init` |
| `costUsd` | `result.total_cost_usd` |
| `tokens` | `result.usage`: input, output, cache read, cache write |
| `perModel` | `result.modelUsage` (includes subagents and reviewer) |
| `durationMs`, `turns` | `result.duration_ms`, `result.num_turns` |
| `breakdown` | section 4 |
| `outcome` | ok, stopped, error, budget-stop |

## 4. Splitting what it was spent on (the heart of the plan)

The total per instruction already comes from the SDK, but the SDK does not say how much each part used. Loom can work it out from the `assistant` messages turn by turn, which have `message.usage` and `message.id` (one turn that calls tools in parallel repeats the id, so count it once)

**Per turn, count three chunks**

1. **The result of the tool that just came back** = the input that grew since the previous turn (not counting cache read). The cost goes to the tool that produced it, for example a screenshot from `get_screenshot` or a node tree from `get_metadata`. This chunk is the real source of the expensive Figma cost
2. **What Claude wrote in that turn** = output tokens. The cost goes to the tool that turn called. If no tool was called, it is "think and answer"
3. **Context carried and read again** = cache read on every turn. The longer, the more expensive. It gets its own line, "Carrying context", because the user can control it by starting a new room

**Tool categories** (one table in `cost-categories.json`, editable)

- Figma write: `use_figma`, `figma_execute`, `generate_figma_design`, `figma_set_*`, `figma_create_child`
- Figma read: `get_screenshot`, `get_metadata`, `get_design_context`, `figma_capture_screenshot`, `search_design_system`
- Prototype code: Edit, Write, NotebookEdit
- Read and search: Read, Grep, Glob
- Run checks: Bash (audit, pre-commit, build, git)
- Jira and Confluence
- Think and answer: turns that call no tool
- Carrying context

A turn that calls several categories at once splits chunk 2 by the number of calls

**Reruns (waste) can be detected automatically:** `use_figma` editing the same node again, redrawing a section with the same name, the same screenshot more than 2 times. They show as a "Redraws" row with the amount of money lost

## 5. Where it shows in the UI

### 5.1 Before clicking: the Go card shows a price range
"Figma build, usually $0.8 to $2.5 (from your 6 similar runs)" worked out from the ledger for the same kind, median and p90. With fewer than 3 runs it shows "No history yet", no guessing. Used on the plan card in chat-flow.md section 1

### 5.2 While running: a meter at the top of the room
A live number next to the room name, worked out from every `assistant` turn (no need to wait for the result), with a cap per instruction
- Default $2 per instruction, using the SDK's `maxBudgetUsd` as the real brake
- At 80% a yellow bar shows "Near the limit"
- At the cap the SDK stops by itself, and the room shows "Stopped at $2.00, raise the limit to continue", not an error
- The cap can be changed per room, one button

### 5.3 After finishing: the result card has a price strip
One line under "Changed 3 files": `$0.84 est. · 4 min · Figma 62%`, click to expand
- Colour bar split by the categories in section 4
- The 3 most expensive steps with names, for example "get_metadata on Claim overview, $0.19"
- Model, tokens (in, out, cache), number of turns
- If there are Redraws, a light red line "Redrew Claim overview 3 times: $0.51"

### 5.4 Cost page (new menu item)
1. **Top:** today, 7 days, this month, compared with the previous period
2. **By job:** Figma build, Figma audit, prototype code, review, other, as the same bar for every period
3. **Figma is the biggest:** its own card: total, per screen built, per component, share that is screenshots, share that is redraws
4. **By ticket:** how much BMPCC-22395 cost across all work (also shown in the ticket's own tab)
5. **Table of every instruction:** time, prompt, kind, ticket, price, duration, sortable, click to open that room
6. **By model:** to compare whether changing the model is worth it

### 5.5 Small but important
- The Claude button on the top bar does not show money (no clutter), but Today has a line "This week $X.XX est."
- Everywhere money shows uses the same font as the rest of the app, with tabular figures, as the design-taste rules say

## 6. Accuracy

- **Prices come from the SDK/Claude Code table**, based on Anthropic's list prices. This machine uses Bedrock through a gateway (`eu.anthropic.*`). The company's real price may differ (discounts, region, cache), so it is labelled "est."
- `cost-prices.json` in Loom lets you set the price per model per million tokens yourself. Once the real numbers come from the gateway, put them in one place and everything updates
- **Self-check:** the sum of the breakdown must match `total_cost_usd` within 1%. If it does not, show "Unallocated" instead of rounding it away. The walk test checks this
- **Not known yet:** whether the gateway shows the real total per user. If it does, compare once a week and write the correction into `cost-prices.json`

## 7. History and outside Loom

Claude Code keeps the transcript of every session in `~/.claude/projects/*/*.jsonl` with usage for every message. Loom reads these files to:
- **Backfill:** the first time the Cost page opens, last week's data is already there, no waiting to build up
- **Count work done in Loom's terminal or outside Loom** (including the sessions that built the Figma Kit in claim-management), labelled "Outside Loom"
- Read only: no file edits, no export, no message content kept. Only the numbers and the first 120 characters of the prompt

## 8. Team (later)

Not built, but designed so it does not get in the way: the ledger is a local file, an "Export my cost" button gives a CSV with no prompts for the lead to combine. If there is a `loom.project.json`, add a weekly `budget` per person later

## 9. Guesses (ASSUMPTION)

- C1: default cap $2 per instruction, changeable per room (guessed from the size of a typical Figma build, must be measured and adjusted)
- C2: use Anthropic's list prices until the gateway's real price is known
- C3: a tool's result is priced by the input that grew between turns, not by file size. This is more accurate but can be wrong when the context is compacted midway. A turn where the context shrinks shows "Compacted" and chunk 1 is not counted
- C4: subagents and the reviewer count toward the instruction that called them (the SDK includes them in `modelUsage`), but get their own line, "Reviewer"
- C5: the ledger does not keep the full prompt, for privacy

- C6: the company's real price = list price x 1.23255, measured on 2026-12-09 with Haiku, Sonnet, Opus through the gateway (the SDK reports costBasis 'managed'). Set in `electron/cost-prices.json`. If the gateway changes its rate, measure again
- C7: a resumed session has total_cost_usd accumulated over the whole session (measured). So one instruction = the total now minus the total of the previous line in the ledger for the same session. If there is no previous line (old room from before the ledger), use the sum of our own split and label it "estimated"
- C8: if the sum of the split is lower than the SDK's, the difference is background calls (room naming, the permission handler) and shows as Unallocated. If it is higher, scale it down proportionally
- C9: the first turn of an instruction that continues an existing room: the part beyond the user's message (estimated from its length) is history sent again because the cache expired, counted as Carrying context
- C10: all helpers (subagents) count toward the instruction that called them, as a Helpers line. In history from transcripts, they are tied to an instruction by the time the helper started
- C11: redraw = a Figma script setting a name (`.name = '...'`) that repeats a previous script's in the same instruction, or a screenshot of the same node for the 3rd time or more. The name of a Figma job = a name that says it is a screen, page, section, concept, ticket or recipe first, then the most expensive name
- C12: history from transcripts has no SDK total per instruction. Use the price table, then adjust to match the cost-state Claude Code writes per round (only when they are within 25% of each other). Measured on 3 sessions: 4% to 7% off Claude Code's total before adjusting
- C13: the per-room cap can be $0.50, $1, $2, $5, $10, or no limit, default $2. The "Raise and go on" button moves up one step and sends "go on"
- C14: the Go card uses the history of the same kind in this project (if fewer than 3, use all projects). The kind before running is guessed from whether the Go is Figma or file edits

## Status (2026-12-09)

All 6 steps in section 10 done. Code: `electron/cost.cjs` (splitter, ledger), `electron/cost-backfill.cjs` (history, worker), `electron/cost-prices.json`, `electron/cost-categories.json`, `src/app/cost.ts`, `screens/cost.*`, `screens/cost-strip.*`. Tests: `node tools/test-cost.mjs` (costs nothing) and `node tools/walk-cost.mjs` (real clicks, costs a few cents). Shots: shots/CO1 to CO7

Still weak:
- helpers count toward the instruction that called them, so two fork jobs running at the same time cannot have their money split apart
- the ticket in history is guessed from text, Figma names and branch, and can be wrong
- per-step is estimated from result size, not each tool's real tokens
- the price range on the Go card still has little data (transcripts provide some now, but the kind before running is a rough guess)

## 10. Build order

1. **Collect everything (half a day):** read `total_cost_usd`, `usage`, `modelUsage`, duration from `result`, write to `loom-cost.jsonl`, send to the result card as a one-line strip (useful right away)
2. **Split by category:** per-turn calculation, category table, colour bar in the result card, check the sum within 1%
3. **Live meter and cap:** `maxBudgetUsd`, budget-stop status
4. **Cost page:** daily totals, by job, Figma card, by ticket
5. **History from transcripts:** backfill last week
6. **Price range on the Go card:** needs enough data built up first, so it comes last

## 11. Tests

- `tools/walk-cost.mjs` (real clicks): send a small instruction in Ask mode, get a ledger row and the strip on the card, breakdown sum matches the total within the threshold, set a very low cap and the room stops with budget-stop and shows no error
- unit tests of the category splitter with real saved transcripts (including the repeated id case from parallel calls and the compacted context case)
- compare our numbers with the SDK's `total_cost_usd` over 20 past sessions from transcripts
