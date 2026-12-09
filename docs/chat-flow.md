# แชทไม่สะดุด: แผน UX (2026-12-01)

ผู้ใช้: "สั่งงานในแชทแล้วมันหยุดถามบ่อย สะดุดฉิบหาย"

## วัดจริงก่อน (loom-events.jsonl ในเครื่องนี้)

- ส่งข้อความ 8 ครั้ง ขึ้นการ์ดให้ตัดสินใจ 20 ใบ เฉลี่ย 2.5 ใบต่อข้อความ
- กด Allow 19 ใบ ไม่อนุญาต 1 ใบ (เป็นการ์ดแผน) การ์ดแบบ "ขออนุญาตเฉยๆ" ไม่เคยถูกปฏิเสธเลย = ไม่ได้ปกป้องอะไร ได้แต่ขวาง
- ที่ขวางมากสุด: Bash 9 ใบ, Figma use_figma 6 ใบ (ทุกสคริปต์), Edit/Write/Read อย่างละใบ (Read ก็ยังถาม)

## ต้นเหตุในโค้ด (electron/agent.cjs)

1. `canUseTool` ถามทุกอย่างที่ไม่ใช่ Read ใน Build: ทุก Edit, ทุก Bash (รวม `git status`, `npm run audit`) ไม่แยกอ่านกับแก้
2. Figma ถามทีละสคริปต์ งาน build หนึ่งชิ้นมีหลายสคริปต์
3. `AskUserQuestion` และ `ExitPlanMode` เป็นการ์ดที่หยุดงานเสมอ system prompt ก็ไม่ได้ห้ามถามเรื่องที่เดาได้
4. คำขออนุญาตถามก่อนทำ ทั้งที่ทำแล้วย้อนได้ถูกกว่าถาม (หลักข้อ 7: แสดงก่อน ถอยได้หลัง)

## หลัก: ถามครั้งเดียวต่องาน ไม่ใช่ครั้งเดียวต่อคำสั่ง

### 1. การ์ด Go ใบเดียว
Build room: Claude บอกแผนสั้นๆ (กฎเดิม 2 ถึง 3 บรรทัด) แล้วขึ้นการ์ดเดียว "Go with this" บอกขอบเขต: จะแก้ไฟล์อะไร จะรันอะไร จะแตะ Figma Kit หน้าไหน กด Go ครั้งเดียว งานทั้งก้อนวิ่งจนจบ ไม่มีการ์ดระหว่างทาง ข้อความสั้น "เออ / go / เอาเลย" ใช้แทนการกดได้ (มีอยู่แล้ว)

### 2. สามชั้นของสิ่งที่ Claude ทำ
- **ทำเลย ไม่ถาม:** อ่านทุกอย่าง, Edit/Write ไฟล์ในโค้ด prototype, รันคำสั่งของ repo (`npm run audit:*`, `pre-commit`, build, test), `git status/diff/log/add/commit` ในเครื่อง, Figma อ่าน, Figma เขียนใน Kit หลังกด Go
- **ถามหนึ่งครั้งเมื่อเกิดขึ้น (การ์ดแดง):** ออกนอกเครื่อง (push, deploy, ส่ง Jira/Confluence/PR) เหมือนเดิมเสมอแม้กด Go แล้ว, ลบหลายไฟล์ (`rm -r`, `git reset --hard`, `git clean`, `checkout --`), `npm install`, แก้ไฟล์ที่ป้องกันไว้ (`.git*`, `.githooks`, `package*.json`, ตัวตรวจ `scripts/audit-*`, ไฟล์ลับ)
- **ปฏิเสธเลย ไม่ถาม:** เขียนลง team Figma file และ library (เดิมอยู่แล้ว)

### 3. Claude ไม่ถามเรื่องที่เดาได้
system prompt เพิ่ม: ห้ามใช้ AskUserQuestion ถ้ามีทางเลือกที่ป้องกันได้ ให้เลือกแล้วเขียนไว้ท้ายคำตอบเป็น "Assumed: ..." ถามได้เฉพาะ (ก) ไม่รู้ว่าใครเป็นเจ้าของ "?" และเรื่องนั้นเปลี่ยนว่าจะแก้อะไร (ข) การตัดสินใจเรื่องผลิตภัณฑ์ที่ย้อนยาก การ์ดคำถามที่เหลือเลือกข้อแนะนำไว้ล่วงหน้า กด Enter ผ่านได้
Ask mode: ไม่ต้องมีการ์ดแผนสำหรับคำถามธรรมดา การ์ดแผนเก็บไว้เฉพาะเมื่อ Claude จะเปลี่ยนไปแก้ของ

### 4. ย้อนได้แทนการขออนุญาต
ก่อน Edit/Write ครั้งแรกของไฟล์ในงานนั้น main process เก็บสำเนาไฟล์เดิมไว้ (นอก repo) จบงานการ์ดผลบอก "Changed 3 files" พร้อมปุ่ม Undo ที่คืนไฟล์ทั้งชุดในครั้งเดียว และ Technical details ยังเปิดดู diff ได้ (หลักข้อ 1)

### 5. ระหว่างรอไม่ให้รู้สึกค้าง
ถ้ามีการ์ดแดงจริง งานที่ไม่ขึ้นกับมันทำต่อไม่ได้ (SDK รอคำตอบ) จึงให้การ์ดนั้นเด่นที่ท้ายห้อง มีป้ายนับบนปุ่ม Claude (มีอยู่แล้ว) และจำคำตอบ "เหมือนกัน" ในงานเดียวกัน (กด Allow คำสั่งแบบเดียวกันครั้งเดียว)

## ที่เดาไว้ (ASSUMPTION)

- A1: ขอบเขตที่ทำเลยใช้รายการไฟล์ป้องกันแบบตายตัวก่อน ยังไม่ผูกกับแผนที่เจ้าของ L1 ถึง L4 ใน owners.ts (ผูกได้ทีหลัง)
- A2: Figma กด Go ครั้งเดียวต่องานครอบคลุมทุกสคริปต์ใน Kit ของงานนั้น ต่างจากข้อตกลงเดิมกับ a4 ที่ให้กดทุกสคริปต์ ถ้าไม่ชอบย้อนกลับได้ด้วยค่าเดียว
- A3: Undo คืนเฉพาะไฟล์ที่ Claude แก้ผ่าน Edit/Write และคำสั่งที่ `writesTo` จับได้ ไม่คืนสิ่งที่คำสั่ง shell แบบซับซ้อนทำ จึงเก็บ `git stash`-style snapshot ของไฟล์ที่เปลี่ยนตาม `git status` ก่อนและหลังงานด้วย
- A4: งานที่สั่งใน Ask mode ไม่เปลี่ยน (ยังแก้ไฟล์ไม่ได้)

## ลำดับทำ

1. แยกอ่าน/แก้ใน `canUseTool` และสามชั้น (agent.cjs) + system prompt ข้อ 3
2. การ์ด Go เดียว และสถานะ "task approved" ต่อรอบ (agent.ts, chat-panel)
3. Snapshot + Undo บนการ์ดผล
4. Figma Go ต่องาน
5. วัดซ้ำจาก loom-events: เป้าหมาย การ์ดต่อข้อความ ≤ 1 และการ์ดแดงที่ไม่ใช่ outward ≈ 0

## ทดสอบ

ด้วยการกดจริง (walk-clicks) และ env เปล่า: งาน Build ที่แก้ 3 ไฟล์ + รัน audit ต้องมีการ์ด 1 ใบ, `git push` ต้องขึ้นการ์ดแดงแม้หลัง Go, Undo คืน md5 เดิมครบ

## Status 2026-12-01

Built: Go card once per task (self-check rounds reuse it), three tiers in `canUseTool` (agent.cjs), protected-path and danger-command cards with a reason line, Figma Kit scripts free after Go (other Figma files still a red card, team file and libraries refused), "Assumed:" rule in the system prompt, snapshot + Undo all on the result card.

Tested live with a bare repo: a 4-step task (create file, edit file, git status, git push) gave 2 cards (Go, then the red push card); before, the same task gave 4 or more. Undo restored both files and removed the created one. walk-clicks passes (32 links).

Not tested yet: the Go card and Undo button on screen by real click, the Figma Go path, the numbers from loom-events after a few days of use. Undo only covers files changed through Edit/Write and simple shell writes (A3); it is lost if Loom restarts. Step 5 (remember an identical allowed command) was dropped: after Go it is not needed.
