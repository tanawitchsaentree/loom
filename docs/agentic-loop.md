# A loop that learns from mistakes (2026-11-29)

User: "อยากให้เป็น agentic workflow ที่ไม่ธรรมดา เรียนรู้จากข้อผิดพลาดและมองหาช่องทางพัฒนาเสมอ ไม่ว่าทำอะไร ต้องมีการอ่าน แก้ไข มองหาความผิดพลาดจากเล็กไปใหญ่ จนเก่งขึ้นเรื่อยๆ" (I want an agentic workflow that is not ordinary, that learns from mistakes and always looks for ways to improve. Whatever it does, it must read, fix, and look for mistakes from small to big, so it keeps getting better.)

## Where the knowledge lives (checked)

- Claude in Loom runs in the prototype repo with the user, project and local settings, so it sees the same CLAUDE.md, rules in .claude/, repo skills and memory (MEMORY.md) as the session that talks with the user. Tested: it could list all the memories.
- Memory lives only on this machine. Teammates do not get it. What the team gets is what is in git: CLAUDE.md, docs/recurring-failures.md, docs/lessons.md, the checks and the git hook.
- Rules from the Learn page's "Keep for me" live only on this machine (sent to Claude in every room on this machine).

## The loop after every piece of work (a Build room that changed files)

1. **Hard check:** Loom runs the repo's `npm run pre-commit` (the same one as the git hook). If it fails, Loom sends what failed back to Claude by itself.
2. **Review:** a second, read-only Claude reads the diff and looks from small to big.
   - Small: typos, em dash, raw colour or px, spacing off the scale, aria
   - Medium: pattern not copied from BLESSED, NDBX used wrong, file over size, duplicate code, mock data, checks that will fail
   - Big: touching things that are not ours (L1, L3, L4), UX that conflicts with the AC or docs/ux, missing states
   - Compare with docs/recurring-failures.md and docs/lessons.md to see if it repeats an old one
3. **Fix by itself:** small and medium points are sent back to Claude automatically, at most 2 rounds. Every fix still shows the permission card as before. Big points wait for the user to decide.
4. **Keep the lesson:** the reviewer proposes a one-line lesson when the mistake could happen again. It goes to Learn. The user chooses Share with the team (written to docs/lessons.md in the repo and committed), Keep for me (a rule for this machine) or Drop.
5. **Turn it into a check:** a lesson a script can check should become an audit (see "When a new failure repeats" in docs/recurring-failures.md).

Can be turned off per room: the Self-check button in the input box (shown only in Build).

## Real test

- A Build room created a test file with an em dash on purpose: the hard check passed 26/26, the reviewer found the em dash (small), Loom sent it back by itself, Claude changed it to a comma, the round 2 reviewer warned that a word was changed without saying so and that the test file should not be committed, and 2 lessons came out in Learn. It took about 70 seconds, then the file was deleted.
- Used on its own work: the reviewer read the token-traps check that was just written and found that reading line by line missed several cases. Fixed, planted proof cases, then committed (7408e3b2). The first lesson in docs/lessons.md came from this.

## Onboard a teammate

The "Onboard a teammate" button in chat (on the room page, and in the room switcher) copies a message the teammate pastes into their own Claude Code. It then walks them through setting up the prototype (clone from the company repo, Nexus .npmrc per CONTRIBUTING.md, npm install which turns on the git hook, workspace:sync, pre-commit), Loom, Figma MCP, token files (only checks that they exist), and ends at Machine in Loom. The message has no tokens or personal data.

Gap still open: Loom is not yet in a repo that can be shared, so the message tells the teammate to ask the user for the loom folder. This can be fixed once Loom goes into the company git (leaving this machine needs the user's go).
