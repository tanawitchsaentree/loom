# Make Figma work as cheap as possible, and cut repeated context reading by a lot, without the user having to start a new room (plan 2026-12-09)

Instruction: "ทำไงให้การทำ figma ถูกที่สุด แล้วก็อ่าน context ซ้ำลดลงมหาศาล แบบไม่ต้องคอยให้ user มาเริ่มใหม่" (How do we make Figma work as cheap as possible, and cut repeated context reading massively, without the user having to keep starting over?)

## 1. Where the money really goes (measured from today's Claim overview session, 32de2cde)

One job: "สร้างหน้า claim overview ใน figma ขอเหมือน prototype เป๊ะ" (Build the claim overview page in Figma, exactly like the prototype), run on Sonnet 5.5.

| Measure | Value |
|---|---|
| Number of turns (model requests) | 118 |
| Context on the first turn | 43,065 tokens (before doing anything) |
| Context on the last turn | 355,607 tokens |
| Total repeated context reading (cache read) | 22.1 million tokens |
| Total cache writes | 0.51 million tokens |
| Total output | 0.2 million tokens |
| Estimated price (company price) | About $6.8: repeated reading 40%, output 36%, cache writes 23% |

What flowed through the context (characters):
- `use_figma`: 100k sent in (Claude typed the whole script as output), 229k back
- `Read`: 122k, mostly reading `/tmp/fit-body.js` only to type it again into `use_figma`
- `Write` 73k, `Bash` 67k/87k, MCP resource 41k, `search_design_system` 36k

4 conclusions:
1. **The script passes through Claude twice.** It is read in (input), then typed out (output, the most expensive), then stays in the context for every remaining turn, even though Claude does not need to think about it at all.
2. **Many turns because the work is mechanical.** Measure, build, run, read back, compare are scripts that already exist, but Claude does them one step at a time by hand.
3. **Context keeps growing.** From 43k to 355k, so each turn costs more and more. A 1M context model does not compact by itself until it is very large.
4. **A 43k base before doing anything.** System prompt, CLAUDE.md, memory, the list of every skill on the machine (including job application and Cloudflare skills) and tool schemas. Every turn pays for it again.

30-day picture: $3,362, repeated context reading 64%, Figma work $247, mostly long sessions on Opus with contexts of several hundred thousand tokens.

## 2. 5 principles

1. **Mechanical work does not need Claude.** What a script can do, Loom does itself in the main process, at $0.
2. **Big things do not go into the context.** Scripts, node trees, screenshots and logs flow directly between Loom and Figma. Claude only sees a short summary.
3. **The context has a ceiling.** However long a room talks, the price per turn must stay flat, not grow over time.
4. **Cheap work uses a cheap model.** Haiku 5.5 is about 20 times cheaper than Sonnet 5.5 (in $0.1 / out $0.5 per million). Use it for step-by-step work.
5. **The user sees one continuous room.** Cutting sessions, summarising and handing over all happen in the background. There is no "start over" button.

## 3. Flow A: Figma work Loom already knows (a screen or component in specs.json)

### A0. Know what kind of job it is (no Claude)
An instruction with a screen/component name that is in `scripts/figma-doc/specs.json` and the words Figma, Kit, สร้าง (build), อัปเดต (update), ให้ตรง (make it match) is caught as a **Figma job** by text matching. If unclear, Haiku classifies it once (short message, under $0.001).
There is also a direct button: every screen on Loom's Figma page has a "Match the prototype" button.

### A1. One card
"Update Claim overview in the Claims Kit to match the prototype · usually $0.00, up to $0.30 if a fix is needed". Press Go once (or type เอาเลย (go ahead)).

### A2. Loom does it all itself, no tokens
Shown step by step in the room, as activity rows like when Claude works:
1. Is the local prototype open? If not, open it and keep it warm (uses the same server as Ideas on 4310, or the repo's own).
2. `npm run figma:measure` measures the real page.
3. `fit-run.mjs` builds the script from the measured numbers.
4. **Loom sends the script into Figma itself** through the Figma executor (section 5), not through Claude.
5. Read the Figma page back (`measure-frame.js`), then `figma:verify` compares.
6. Stamp and `audit:figma-fit`.

### A3. Pass: done
Result card: a Figma screenshot (Loom takes it itself and does not send it to Claude), a link to open in Figma, "3 mismatches left, at the baseline", price $0.00 (Loom only).

### A4. Fail: hand to a small fixer
Loom starts a new session for fixing only:
- **Model:** Haiku 5.5 first. If 2 rounds do not reduce the count, step up to Sonnet 5.5 (said in the room).
- **Starting context about 6k, not 43k:** Loom's short system prompt, no user skills loaded, no outside MCP loaded, only Read/Edit and 3 Loom tools.
- **What it gets:** a structured mismatch list (top 10: node, property, expected value, actual value) and the names of the related generator files.
- **Loom's tools (in-process MCP through `createSdkMcpServer`):**
  - `figma_run(script, target)`: Loom reads the script file from disk and runs it in Figma, returns one line ("ok, 12 nodes changed" or a trimmed error)
  - `figma_verify(target)`: measures and compares, returns the count and the top 10 remaining mismatches
  - `figma_inspect(nodeId, props)`: reads only the requested properties, not the whole tree
- **Rules:** fix the generator, then run and verify again, at most 4 rounds, stop at the baseline, ceiling $0.50.
- **What cannot be fixed** (a component must be added to the Kit, something needs a decision) becomes a "Needs the Kit owner" list, not chased further.

### A5. Price estimate (from the numbers in section 1)
- Passes in one round: $0
- Needs a fix (Haiku, 15 turns, context about 15k): under $0.01
- Needs a fix (Sonnet, 15 turns, context about 20k): about $0.3
- Compared with today's $6.8, that is 20 to several hundred times cheaper, and faster because there are no 118 turns.

## 4. Flow B: Figma work with no recipe yet (new screen, idea, concept)

1. **Scout (Haiku, read only):** finds the prototype route, the closest screen in specs.json, and the components in the Kit. Returns a summary of at most 300 words.
2. **Planner (Sonnet, small context):** writes a new spec into `specs.json` (screens[]) from the scout's summary and the measurements. It does not draw in Figma itself.
3. **Continue with Flow A.** The new spec is drawn by the same pipeline.
4. The result is that the new screen becomes a job Loom knows, and the next round costs $0.

Rule: Claude does not write long Plugin API scripts by hand. If one must be written, write it to a file in `scripts/figma-doc/` and run it through `figma_run`, never type it into `use_figma`.

## 5. Figma executor: Loom talks to Figma itself

Right now the only way a script reaches Figma is Claude typing it into `use_figma`. That is the cause of point 1.1.

- **Chosen way:** the figma-console MCP that is already installed (user scope in `~/.claude.json`). It uses the Desktop Bridge plugin in Figma desktop and talks over a local WebSocket, no OAuth needed. The Loom main process opens its own MCP client (stdio) and calls `figma_execute` with code from a file.
- **Fallback:** if the bridge is not open, use Claude as a pipe but force it to call `use_figma` with code Loom fills in through the `PreToolUse` hook (`updatedInput`): Claude sends only `{"script":"fit-run","target":"Claim overview"}` and Loom replaces it with the full code before it is really sent. So Claude's output is short. The result that comes back is trimmed by `PostToolUse` (`updatedMCPToolOutput`) to a summary line.
- **Must try first (ASSUMPTION X1, X2):** can `figma_execute` run code the same way as `use_figma` (top-level await, return)? And do two figma-console instances (Loom's and the outside Claude Code's) fight over the port (figma-console tries port 9223 and up)?
- **Safety:** the executor can write only to the Claims Kit file, like the existing rule. It checks the fileKey of the file open in the bridge every time first.

## 6. Flow C: long rooms without starting over (for every room, not only Figma)

### C1. Thin base (cut 43k to about 12 to 18k)
- `settingSources: ['project']` does not load user-level skills and plugins from the whole machine (job application, Cloudflare and so on, not related to Loom). Skills a room needs are added through Loom's `plugins`.
- Connect only the MCP the job type needs: ticket rooms get Jira/Confluence, Figma rooms get Loom's Figma tools.
- Measure before and after with the first turn's `usage`, shown on the Cost page ("Base context").

### C2. Fold the room automatically (rolling brief)
After every command, Loom updates the room's **brief**:
- the room's goal, decisions, files changed (from the ledger), latest result, what is still open
- written by Haiku from that command's result (short message, under $0.001), not from the whole conversation
- at most 1,500 tokens

When the user sends the next message, Loom chooses by itself:
- **Continue the same session (resume)** when the context is still small (under 60k), the message comes within 5 minutes (cache still warm) and it is the same job.
- **Start a new session with the brief** when any one of these is true:
  - context over 60k
  - silent for more than 5 minutes: the cache has expired, so resuming means writing the whole cache again at 1.25 times the price. Starting fresh with the brief is much cheaper.
  - a new job: a different ticket, a different job type, or the first command after a result card that ended the job
- The user sees the same room and the same messages, with only a thin line "Picked up from the brief" that can be clicked to see what was passed on.
- Messages that clearly refer to older things ("อันเมื่อกี้" (the one just now), "ที่บอกตอนแรก" (what I said at the start)) do not force a resume, because Claude has a `room_history(query)` tool that searches the room's old transcript and returns only the related parts. Nothing is lost.

### C3. Stop growth within a command
- **Tool results have a ceiling:** the `PostToolUse` hook trims MCP results over 4k tokens to the head and tail and says how much was cut. For Bash, `PreToolUse` adds `| head -c 16000` to commands with no limit.
- **Screenshots:** Claude gets a thumbnail 1,000px wide only when it asks to see one. The full image goes to the user's screen.
- **Explore through a scout:** searches across many files go to a Haiku subagent that returns a summary. The main one does not need to keep the files it read.
- **Compact before it grows:** if a single command runs so long that the context goes over 120k, Loom orders a compact midway (using Claude Code's mechanism), not waiting until it reaches hundreds of thousands at the end.

### C4. Do not break the cache for no reason
- Things that change often (Context from Loom, rules from Learn) go in the user message, not the system prompt.
- Loom's system prompt is the same for every room every day, so the cache can be shared.

## 7. Automatic model choice

| Job | Model |
|---|---|
| Classifying, writing the brief, scout | Haiku 5.5 |
| Figma fixer (A4) | Haiku 5.5, then step up to Sonnet when it stalls |
| Design conversation, writing specs, editing prototype code | Sonnet 5.5 (default) |
| Hard decisions, review | Whatever the user chooses |

The user can still choose the room's model as before. Loom only avoids expensive models for mechanical work, and the result card says which part used which model.

## 8. Measure that it really works

Add to the Cost page:
- **Base context:** context of the first turn
- **Context per turn:** median and maximum per command
- **Turns per command**
- **Figma per screen:** price per screen update, split into the Loom part ($0) and the fixer part

Targets (compared with today):
- Figma per screen: from $6.8 to under $0.3, mostly $0
- Base context: from 43k to under 18k
- Maximum per turn: at most 60k in a normal room
- Share of repeated context reading: from 64% to under 30%

New walk test `tools/walk-cheap.mjs`: order "match Claim overview" and check there are no Claude turns at all when it passes; in a room with a 10-message conversation, the first turn's context of each command stays under the ceiling; the brief is passed on when starting fresh.

## 9. Guesses (ASSUMPTION)

- X1: figma-console's `figma_execute` can run figma-doc scripts with small changes (wrap in async and return).
- X2: two figma-console instances can live together. If not, Loom owns the single bridge and the outside Claude Code uses `use_figma` instead.
- X3: the 60k ceiling and 5 minutes of silence are defaults, to be tuned from the Cost page numbers after one week of real use.
- X4: a 1,500 token brief is enough for design work on one ticket. If Claude calls `room_history` often, the brief is too short.
- X5: Haiku 5.5 is enough for a fixer given structured mismatches. If not, it steps up to Sonnet automatically.

## 10. Build order

1. **Figma executor** (section 5) and the `figma_run`, `figma_verify`, `figma_inspect` tools in Loom. Try X1 and X2 before anything else, because everything in Flow A depends on it.
2. **Flow A:** the "Match the prototype" button, one card, runs everything itself, small fixer.
3. **Thin base** (C1): measure base context before and after.
4. **Rolling brief and automatic room folding** (C2) with `room_history`.
5. **Tool result ceiling, small screenshots, scout** (C3).
6. **Flow B** and the new numbers on the Cost page.

## 11. Built, and measured for real (2026-12-09)

### Numbers before and after

| Measure | Before | After |
|---|---|---|
| Update the Claim overview page in the Kit | 118 turns, about 40 minutes, about $6.8 | 0 Claude turns, 85 seconds, $0.0136 (walk-cheap, pressed for real in the app) |
| Fixer (if over the baseline) | None, the main room chased it by itself | First-turn context 5.4k, largest 34.9k, Haiku then Sonnet once, total $0.08 (dry run) |
| Base context of a normal room | 40.6k (settingSources user, project, local) | 26.1k in the app (23.5k measured empty) |
| Context per turn in a 10-message room | Not measured (morning session: median 35k, largest 356k) | 26k to 27k for every command, no growth |
| Price per short command in the same room | | $0.0035 to $0.004 (after the first command at $0.08, which has to write the cache) |
| brief | | 540 characters, Haiku, total $0.0086 for 11 commands |

### Findings (FINDING)

- F1: **If `tools` does not include ToolSearch, every MCP schema is loaded from the first turn.** Measured at 88.7k tokens. So Loom's rooms must always have ToolSearch in the list.
- F2: **Figma MCP has 51 tools.** A relay with all of them on has a 53k context ($0.0095 per call). With all off except the one used, it is about 4k ($0.001). Loom remembers the list from the relay's first init.
- F3: Figma MCP's `get_screenshot` answers with a temporary URL, not an image. Loom downloads it itself (only `https://www.figma.com/`).
- F4: `use_figma` does not need a `sessionId` from `create_session`. The script runs right away.
- F5: Haiku 5.5 still thinks about 300 to 500 tokens per relay even with `thinking: disabled` and `effort: low`. Not expensive, but it cannot be cut yet.
- F6: Running measure again only changes the time in `claim-overview.json`. Loom keeps the old file when the data is the same, so the repo is clean after a run.

### Guessed or not tried yet (ASSUMPTION, continued from section 9)

- X1 (not tried yet): the Desktop Bridge was not open in Figma all day today (every figma-console instance said no plugin connected). Loom has the bridge path ready, with a probe for whether top-level await and return work, but every job today ran through the relay at $0.001 per call. If the plugin is opened again (it only looks for servers when it starts), Loom will use the bridge itself with no tokens.
- X2 (answered): several figma-console instances can live together. 5 instances seen on ports 9223 to 9227, and the plugin connects to all of them, as documented.
- X6: the fixer has never fixed anything real yet. Today Claim overview is at the baseline (3), so it was tried as a dry run (no edits, no sending) with a made-up baseline of 2. Only context and price were measured.
- X7: Flow B is still a rule in the system prompt (scout finds the route, writes screens[] in specs.json, says when a fit part and baseline are missing). There is no per-screen generator yet, because `fit-run.mjs` today only knows Claim overview.
- X8: a room started fresh after 5 minutes of silence costs the same as a resume in a small room (both must write the base to the cache again). The gain comes when the conversation is long.
- X9: Figma jobs are not passed to the repo's gate (pre-commit) because no code is changed. Measure files that really changed show in the result card to commit as usual.
- X10: `LOOM_IDLE_MS` exists for walk tests only.
- X11: Opus is still the model that spent the most in the history ($30 of $58 in 7 days). Loom does not switch models by itself yet; the user still chooses in the room.

### Code

- `console/electron/figma-exec.cjs`: executor (bridge, relay, screenshot)
- `console/electron/figma-job.cjs`: Flow A step by step with the repo's scripts
- `console/electron/figma-fixer.cjs`: the fixer, and the `figma_run`, `figma_verify`, `figma_inspect` tools
- `console/electron/figma-room.cjs`: the single Go card, ledger, results in the room
- `console/electron/room-brief.cjs`: brief, decide, `room_history`, tool result trimming, image shrinking, scout
- `console/src/app/screens/figma-job.*`: result card, the Match the prototype button on the Figma page, "Picked up from the brief" in the room, the Context kept small section on the Cost page
- Test: `node tools/walk-cheap.mjs [figma|room]`
