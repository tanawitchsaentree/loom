# Loom

A desktop console for designers working on a prototype with Claude Code.

## Install (once)

1. You need: a Mac, [Node.js 22+](https://nodejs.org), and [Claude Code](https://claude.com/claude-code) signed in (run `claude` once in Terminal).
2. Get Loom: `git clone <this repo URL>` (or Download ZIP and unzip it).
3. Double-click **Install Loom.command** and wait until it says Done.
4. Double-click **Loom.command** to open Loom. On first open it asks for your prototype folder; pick it, or use **Clone from GitHub** in the project menu.

To update later: `git pull` in the Loom folder, then double-click **Install Loom.command** again.

## For whoever works on Loom


## แอป: `console/`

แอปเดสก์ท็อป **Electron 45 + Angular 22** (standalone, zoneless, signals) หน้าตาเป็น **spartan/ui** (shadcn ฉบับ Angular, style Nova) บน Tailwind v4 ไอคอน lucide ผ่าน `@ng-icons`, toast ด้วย `ngx-sonner` ภาษาอังกฤษ โหมดสว่างอย่างเดียว ข้อมูลตัวอย่างทั้งหมด

- ดับเบิลคลิก `Loom.command` : เปิดแอป (build ให้ถ้ายังไม่มี)
- `npm run app` : build แล้วเปิดแอป
- `npm run app:dev` : เปิดแอปต่อกับ `ng serve` (พอร์ต 4300) แก้โค้ดแล้วเห็นทันที
- `npm run build` : build อย่างเดียว ไปที่ `dist/console/browser`
- เมนู: Today, Tickets, Screens, Preview, Compare, Check machine ทุกหน้าใช้ข้อมูลจริง แผง Claude เป็นตัวอย่างที่ติดป้าย (ดู docs/app-audit.md)
- `node ../tools/walk-clicks.mjs` : กดเมนูและลิงก์ในแอปทุกตัวแบบคนกด ตรวจว่ายังอยู่ในแอปและไปถูกหน้า (รันก่อนบอกว่าเสร็จทุกครั้ง)
- Control+` : terminal at the bottom of the window (real shell, tabs, search, vim, claude). Docs: docs/terminal.md
- `node tools/walk-terminal.mjs` : drives the terminal with real keys and checks no shell is left behind (run after `npm run build`)
- `node ../tools/walk-preview.mjs` : เดินหน้า Preview บน prototype จริง (ต้องมีเน็ต)

โครง
- `electron/main.cjs` : หน้าต่างแอป และที่ที่ Claude Agent SDK, git, checks จะรันในอนาคต (process นี้เป็น Node อยู่แล้ว ไม่ต้องมี server แยก)
- `electron/terminal.cjs` : real shells (node-pty), batching and flow control, clean kill
- `electron/preload.cjs` : สะพานเดียวระหว่างหน้าต่างกับ Node (`window.loom`) เพิ่มความสามารถทีละคำสั่งที่ตั้งชื่อ
- `electron/prototype-probe.cjs` : สคริปต์วัดตำแหน่งที่รันใน Preview (prototype จริง) ส่งกล่องของแต่ละส่วนกลับมา ไม่เปิดอะไรให้หน้าเว็บ
- `src/app/owners.ts` : แผนที่เจ้าของ 6 ชั้น ร่างแรก ทุกข้อบอกที่มา ไม่รู้ = Owner not known
- `src/app/prototype.ts` : แหล่ง prototype (Main link, My machine), ticket, persona, ขนาดจอ, URL ของ case
- `src/app/` : หน้าจอ (`screens/`), state (`store.ts`), เส้นทางแบบ hash (`route.ts`), ข้อความ (`content.ts`), ข้อมูลตัวอย่าง (`data.ts`)
- `libs/ui/` : component ของ spartan ที่ CLI สร้างให้ (แก้ได้ เป็นโค้ดของเรา)

ความปลอดภัย: `contextIsolation` + `sandbox` เปิด, `nodeIntegration` ปิด, มี CSP, ลิงก์ภายนอกเปิดในเบราว์เซอร์ปกติ

## เอกสาร

- docs/real-flow.md : flow การทำงานจริงของผู้ใช้ (ถามจาก session prototype) และสิ่งที่ Loom ทำตามแล้ว
- docs/workspace-contract.md : Loom อ่าน /workspace ของ prototype อย่างเดียว กฎ Final / tag / idea branch / preview-only และห้ามชื่อคนจาก jira.json
- docs/principles.md : หลักการ ความยุ่งยากต้องเข้าใจง่ายแต่เครื่องมือต้องไม่กระจอก (10 ข้อ + คำถามทดสอบ 2 ข้อ)
- docs/designer-jobs.md : งานของ designer ตั้งแต่ 1 ถึงหลายคน, 6 ชั้นของสิ่งที่เห็นในจอและเจ้าของ, scenario S12 ถึง S24, ขอบเขต dev environment
- docs/space-rules.md : หลักแบ่งพื้นที่ หน้าเนื้อหาเป็นพระเอก (Preview, Compare) เมนูพับเอง แผงลอยทับ ทีละอัน ขนาดจริง 1:1 เต็มจอได้
- docs/app-audit.md : ตรวจทุกส่วน, ภาพรวมตอบงานแค่ไหน, scenario 7 มิติ กว้าง W1 ถึง W6 แคบ W1.1..., Claude 8 แบบตามงาน
- docs/designer-seat.md : (เก่า สมัย Map ตัวอย่าง) คนที่นั่ง, โครง hybrid สามช่อง, scenario S1 ถึง S11 (สเปกปัจจุบัน)
- docs/runtime-plan.md : ทำให้ Loom ทำงานแบบ Claude Code, CI/CD, demo environment
- docs/journeys-and-plan.md : แผน state, journey, scenario (ร่าง v0.1)
- docs/technique-cards.md : รูปแบบการ์ดเทคนิคและการ์ดแรก 14 ใบ
- docs/field-report-prompt.md, docs/intake-prompt.md : prompt เก็บรายงานจาก designer คนอื่น
- docs/console-ux.md, docs/design-system-pane.md, docs/pane-gaps.md, reference/pane*/ : ประวัติสมัยใช้ Pane (เลิกใช้ 2026-11-26)

## Added 2026-11-27
- docs/architecture/loom-system.png (+ .html): how Loom is built, left to right
- docs/architecture/loom-figma-pipeline.png (+ .html): building in Figma and the prototype from Loom, agreed with the Kit session
- docs/pipeline-analysis.md: Loom and the prototype repo against the 5-stage closed-loop pipeline, with what to build next
- Figma page in Loom: reads scripts/figma-pipeline (manifest, router), Check links, Check Figma, Plan a change; plan and audit JSON render as cards in the chat

## Added 2026-11-29
- Fresh machine: Today leads with Set up Loom (Claude Code, pick the prototype folder, ticket data); the folder choice lives in Loom's data folder (loom-machine.json)
- Rail + panel layout, rhythm (docs/visual-rhythm.md, tools/rhythm.mjs), ticket facts + tabs + Board, Screens tree, Figma tree + dependency view
- After work: Build rooms run the repo's gate and show what failed; events kept locally (loom-events.jsonl); Learn page turns repeats into rules for Claude
- tools/walk-clicks.mjs clicks every rail item; tools/rhythm.mjs checks spacing, text and radius

## Added 2026-12-08
- Terminal dock (Control+`): docs/terminal.md, electron/terminal.cjs, src/app/terminal.ts, src/app/screens/terminal-dock.*, tools/walk-terminal.mjs

## Added 2026-12-09
- Cost (docs/cost.md): every command writes one line to loom-cost.jsonl (SDK total, split by what it was spent on, Figma share, redraws); one-line strip on each result, live meter and per-command limit in the room header, price range on the Go card, a Cost page, This week on Today, a Cost tab per ticket; history from ~/.claude/projects (read only)
- `node tools/test-cost.mjs` (no spend) and `node tools/walk-cost.mjs` (real clicks, a few cents)

## Added 2026-12-09 (cheap runs)
- docs/cheap-runs.md §11: measured before and after
- Figma page: "Match the prototype" on Claim overview. Loom measures, updates the Kit, reads it back, compares, stamps and takes a picture by itself (no Claude turns, about $0.01); a small fixer starts only over the baseline
- Rooms: thinner base, a brief after each command, fresh start with the brief instead of a big resume ("Picked up from the brief"), room_history, capped tool answers, a scout helper
- Cost page: Context kept small (base, per turn, turns, Figma per screen)
- `node tools/walk-cheap.mjs` checks all of it with real clicks

## Added 2026-12-09: projects from GitHub (docs/git.md)

How to add a project from GitHub:
1. Click the project name at the top left, then **Clone from GitHub**.
2. Paste the repository address (page address, clone address, or `owner/repo`). Loom shows its name, main branch and whether it is public.
3. If that GitHub is not connected, do the one step Loom shows (GitHub.com: `gh auth login`; Company GitHub: a token in `~/.github_enterprise_pat`, `chmod 600`), then **Check again**.
4. Check the folder, press **Clone**. Loom opens it; Sync shows its first steps (install, start) to run in the terminal.

Sync (`#/sync`) shows the branch, what is not committed, and every remote named by what it is (Company GitHub, Personal GitHub public or private) with what waits to push and pull, plus where each workspace version and idea is. **Push to...** picks the place and branch, shows what goes, blocks Jira data and names going public, and asks once. `node tools/walk-git.mjs` walks clone, push, pull and the guard against throwaway repos in /tmp.
