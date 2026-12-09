# The Claude panel: real use (2026-11-26)

User: "มันเป็น shell เปล่า ... ต้องมีการใช้งานที่ดีแม่นยำ ตอบโจทย์กว่านี้ ดู state ด้วย อย่าห่วง data mock" [it's an empty shell ... it needs good, precise use that answers the need better than this, look at the states too, don't worry about mock data]. So this panel connects to the real Claude Agent SDK, with no sample conversation any more.

## How it works

- The Agent SDK runs in Electron's main process and calls the Claude Code installed on the machine (the same company gateway login, no API key needed)
- It works in the prototype repo and reads CLAUDE.md and the repo's rules like a normal session
- One room = one Claude session. The room remembers the session id, so messages can continue (resume)
- Context from Loom (page, ticket, case, the pointed-at part, owner layer) is attached to every message, no need to type it
- Screenshots can be pasted or dragged into the input. Loom keeps the file on the machine and sends the path for Claude to open

## Modes

- **Ask** (default): read, search, explain, plan; cannot change files (permission mode plan)
- **Build**: can change files and run commands. Every time it is about to change or run something, Claude must ask, and Loom shows a card to press Allow or Deny
- Commands that leave the machine (git push, npm run deploy, sending to Jira or Confluence, opening a PR) always show a "Leaves this machine" card, even in Build

## Room states (every state has its own look)

1. **Empty**: no messages yet; shows the context to be attached, and examples of what can be asked from that page
2. **Starting**: opening the session (the first time may be slow); the Stop button works
3. **Working**: says in plain words what it is doing (which file it reads, what it searches, what it runs); the reply streams in
4. **Waiting on you**: Claude asks permission or asks a question. The card sits at the end of the room, the input says what it is waiting for, and the count on the Claude button and in Today counts from here
5. **Done**: the final answer + changed files (if any) + a button to view it in Preview
6. **Stopped**: the user pressed Stop; says which step it stopped at; can continue
7. **Error**: says the cause in plain words (not logged in, Claude Code not found, network, gateway) with how to fix it and a retry button

## Short words that count as an answer

If a permission card is pending, "เออ" [yeah], "เอาเลย" [go ahead], "ได้" [OK], "ok", "go" = Allow; "ไม่" [no], "no", "stop" = Deny. Anything else is treated as a normal message.

## Does not

- Send anything off the machine by itself without a press
- Show data from jira.json as people's names
- Have sample conversations or invented data

## Real test 2026-11-27

- Asked from ticket BMPCC-22666 (Ask): answered from the real ticket data, said it did not change files
- Build, told to add a line to README: the permission card showed first, pressed No, and the file did not change (md5 checked). Claude answered in Thai that it did not do it because it was not allowed
- Stop while working: shows "Stopped" only, no error card follows
- Bug found: the first message always showed "This room is still working". In fact the SDK package was missing from console/node_modules and every kind of error was shown as busy. Now real errors show as they are, and Check machine has a "Claude inside Loom" item to catch this
- The permission card for shell commands strips `cd <repo> &&`, and if the command writes files (>>, sed -i, rm, mv, cp) it says it is a file change

## Choosing the model and Adjust the answer (2026-11-27)

- **Model per room:** the list comes from the Claude Code on the machine itself (supportedModels through the gateway). Now Default (Sonnet 5.5), Opus 5.5, Sonnet 5.5, Haiku 5.5. Every answer says which model it came from
- **Adjust:** under an answer there are Copy, Adjust and ‹ 1/2 ›. Press Adjust, then choose Shorter, Simpler words, More detail, As steps, Only the decision, In Thai/English, or type your own. Selecting part of the answer first = change only that part
- The new answer is written over the old one in place, so the room does not get longer. Every version is kept and can be switched with the arrows. Each version has a label saying how it was changed
- Adjust runs as a separate task with no tools, cannot change files, and does not touch the room's session. The selected version is told to Claude with the next message ("kept versions"), so the conversation continues from the chosen answer
- **Animation:** waiting = a light sweeps over the old answer; writing = new words glow purple and fade to the normal colour one word at a time, over the old answer that waits faded below (cut at line breaks, never mid-word); done = one light sweep, height grows/shrinks smoothly; prefers-reduced-motion turns it all off
- A normal answer that is streaming in uses the same glowing words and keeps its format (list, bold, code) throughout, with no jump at the end
- Tested by real clicks: choose model, ask, Adjust Shorter gives 2/2, back to 1/2 gives the original text exactly, the number of answers in the room stays the same, selecting text shows "Only this part"

## Panel navigation (2026-11-27)

- One-row header: the room name is the room switcher (dropdown), with "Waiting on you" at the top, then every room with a state dot, a new-message button, close. There is no separate list page to go back from any more
- Opening Claude = go back to the room waiting on us first, otherwise the latest room
- New conversation reuses the existing empty room. A room is named after its first question
- The model list is requested again on every open if it is still empty, and shows a real error with a retry button (before, it stayed on Starting... forever)
