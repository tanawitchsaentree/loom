# ค่าใช้จ่ายใน Loom: ทุกครั้งที่สั่ง เห็นว่าเสียเท่าไหร่ และเสียไปกับอะไร (แผน 2026-12-09)

คำสั่งผู้ใช้: "ทำให้มองเห็นชัดๆ ว่า cost จากการสร้าง figma เท่าไหร่ สั่งสร้างอะไรเท่าไหร่"

## 1. ตอนนี้เป็นยังไง (ตรวจจากโค้ด)

- `electron/agent.cjs` รับข้อความ `result` จาก Agent SDK แล้วเอาไปแค่ ok, text, files, sessionId **ทิ้ง** `total_cost_usd`, `usage`, `modelUsage`, `duration_ms`, `num_turns` ที่ SDK ส่งมาให้ฟรี
- `loom-events.jsonl` (415 บรรทัด) มี `send`, `result`, `decide`, `gate` แต่ไม่มีตัวเงิน ไม่มี token ไม่มีเวลา
- ผลคือวันนี้ตอบไม่ได้เลยว่า "สร้างหน้า Claim overview ใน Figma เสียเท่าไหร่" หรือ "สัปดาห์นี้ใช้ไปเท่าไหร่"

## 2. หลักการ

1. **เห็นก่อนกด, เห็นระหว่างวิ่ง, เห็นหลังจบ** ราคาไม่ใช่รายงานสิ้นเดือน มันเป็นส่วนหนึ่งของทุกการ์ด
2. **แยกตามงาน ไม่ใช่ตามโมเดล** ผู้ใช้ถามว่า "Figma เท่าไหร่" ไม่ได้ถามว่า "Sonnet กี่ token"
3. **บอกตรงๆ ว่าเป็นค่าประมาณ** ราคาที่ SDK คำนวณมาจากตารางราคาในเครื่อง ไม่ใช่ใบแจ้งหนี้ของ gateway ทุกตัวเลขมีป้าย "est."
4. **ชี้ของที่เสียเปล่า** รันซ้ำ, วาดใหม่, screenshot เยอะ, context ที่พกยาว ต้องเห็นเป็นบรรทัดของตัวเอง
5. **ข้อมูลอยู่ในเครื่อง** ไม่ส่งไปไหน ไม่มี server (เหมือนหลักใน onboarding-team.md)

## 3. เก็บอะไร: ledger หนึ่งแถวต่อหนึ่งคำสั่ง

ไฟล์ใหม่ `loom-cost.jsonl` ในโฟลเดอร์ข้อมูลของ Loom (แยกจาก loom-events เพราะจะถูกอ่านเป็นรายงาน) แต่ละแถว:

| ฟิลด์ | ที่มา |
|---|---|
| `id`, `at`, `roomId`, `sessionId` | main process |
| `kind` | จัดประเภทตอนส่ง: figma-build, figma-audit, prototype-code, review, adjust, ask, plan, other |
| `ticket` | ticket ที่เปิดอยู่ในห้อง (BMPCC-22395 ฯลฯ) หรือว่าง |
| `prompt` | 120 ตัวอักษรแรกของคำสั่ง ไว้ให้คนจำได้ว่าอันไหน |
| `model` | จาก `system:init` |
| `costUsd` | `result.total_cost_usd` |
| `tokens` | `result.usage`: input, output, cache read, cache write |
| `perModel` | `result.modelUsage` (รวม subagent และ reviewer) |
| `durationMs`, `turns` | `result.duration_ms`, `result.num_turns` |
| `breakdown` | ข้อ 4 |
| `outcome` | ok, stopped, error, budget-stop |

## 4. แยกว่าเสียไปกับอะไร (หัวใจของแผน)

ยอดรวมต่อคำสั่งได้จาก SDK อยู่แล้ว แต่ SDK ไม่บอกว่าแต่ละส่วนกินเท่าไหร่ Loom คิดเองได้จากข้อความ `assistant` ทีละตา ซึ่งมี `message.usage` และ `message.id` (ตาเดียวกันที่เรียกเครื่องมือขนานจะมี id ซ้ำ ต้องนับครั้งเดียว)

**ต่อหนึ่งตา (turn) คิดสามก้อน**

1. **ผลลัพธ์ของเครื่องมือที่เพิ่งกลับมา** = input ที่ขยายจากตาก่อนหน้า (ไม่นับ cache read) ราคาเข้ากับเครื่องมือที่ผลิตมัน เช่น screenshot จาก `get_screenshot` หรือ node tree จาก `get_metadata` ก้อนนี้คือที่มาจริงของค่า Figma ที่แพง
2. **สิ่งที่ Claude เขียนออกมาในตานั้น** = output token ราคาเข้ากับเครื่องมือที่ตานั้นเรียก ถ้าไม่เรียกเครื่องมือเลย เป็น "คิดและตอบ"
3. **context ที่พกมาอ่านซ้ำ** = cache read ทุกตา ยิ่งยาวยิ่งแพง แยกเป็นบรรทัดของตัวเอง "Carrying context" เพราะผู้ใช้ควบคุมได้ด้วยการเริ่มห้องใหม่

**หมวดของเครื่องมือ** (ตารางเดียวใน `cost-categories.json` แก้ได้)

- Figma write: `use_figma`, `figma_execute`, `generate_figma_design`, `figma_set_*`, `figma_create_child`
- Figma read: `get_screenshot`, `get_metadata`, `get_design_context`, `figma_capture_screenshot`, `search_design_system`
- Prototype code: Edit, Write, NotebookEdit
- Read and search: Read, Grep, Glob
- Run checks: Bash (audit, pre-commit, build, git)
- Jira and Confluence
- Think and answer: ตาที่ไม่เรียกเครื่องมือ
- Carrying context

ตาที่เรียกหลายหมวดพร้อมกัน แบ่งก้อนที่ 2 ตามจำนวนการเรียก

**รันซ้ำ (waste) ตรวจได้เอง:** `use_figma` ที่แก้ node เดิมซ้ำ, วาด section ชื่อเดิมใหม่, screenshot เดียวกันเกิน 2 ครั้ง ขึ้นเป็นแถว "Redraws" พร้อมจำนวนเงินที่เสียไป

## 5. เห็นตรงไหนใน UI

### 5.1 ก่อนกด: การ์ด Go บอกช่วงราคา
"Figma build, usually $0.8 to $2.5 (from your 6 similar runs)" คิดจาก ledger ของ kind เดียวกัน ค่ากลางกับ p90 ถ้ามีไม่ถึง 3 ครั้ง ขึ้น "No history yet" ไม่เดา ใช้กับการ์ดแผนใน chat-flow.md ข้อ 1

### 5.2 ระหว่างวิ่ง: มิเตอร์ที่หัวห้อง
ตัวเลขเดินสดข้างชื่อห้อง คิดจากข้อความ `assistant` ทุกตา (ไม่ต้องรอ result) และมีเพดานต่อคำสั่ง
- ตั้งค่าเริ่มต้นที่ $2 ต่อคำสั่ง ใช้ `maxBudgetUsd` ของ SDK เป็นเบรกจริง
- ถึง 80% ขึ้นแถบเหลือง "Near the limit"
- ถึงเพดาน SDK หยุดเอง ห้องขึ้น "Stopped at $2.00, raise the limit to continue" ไม่ใช่ error
- ปรับเพดานต่อห้องได้ ปุ่มเดียว

### 5.3 หลังจบ: การ์ดผลมีแถบราคา
บรรทัดเดียวใต้ "Changed 3 files": `$0.84 est. · 4 min · Figma 62%` กดขยายได้
- แถบสีแบ่งตามหมวดข้อ 4
- 3 ขั้นที่แพงที่สุด พร้อมชื่อ เช่น "get_metadata on Claim overview, $0.19"
- โมเดล, token (in, out, cache), จำนวนตา
- ถ้ามี Redraws ขึ้นบรรทัดแดงอ่อน "Redrew Claim overview 3 times: $0.51"

### 5.4 หน้า Cost (เมนูใหม่)
1. **ด้านบน:** วันนี้, 7 วัน, เดือนนี้ พร้อมเทียบช่วงก่อน
2. **ตามงาน:** Figma build, Figma audit, prototype code, review, อื่นๆ เป็นแท่งเดียวกันทุกช่วง
3. **Figma ใหญ่ที่สุด:** การ์ดของตัวเอง ยอดรวม, ต่อหนึ่งหน้าจอที่สร้าง, ต่อหนึ่ง component, สัดส่วนที่เป็น screenshot, สัดส่วนที่เป็นวาดซ้ำ
4. **ตาม ticket:** BMPCC-22395 เสียเท่าไหร่รวมทุกงาน (และโชว์ในแท็บของ ticket เองด้วย)
5. **ตารางทุกคำสั่ง:** เวลา, prompt, kind, ticket, ราคา, ระยะเวลา เรียงได้ กดแล้วเปิดห้องนั้น
6. **ตามโมเดล:** ใช้เทียบว่าเปลี่ยนโมเดลคุ้มไหม

### 5.5 ที่เล็กแต่สำคัญ
- ปุ่ม Claude บนแถบบนไม่โชว์เงิน (ไม่รก) แต่ Today มีบรรทัด "This week $X.XX est."
- ทุกที่ที่ขึ้นเงินใช้ฟอนต์เดียวกับทั้งแอป ตัวเลขเรียงหลัก (tabular) ตามกฎ design-taste

## 6. ความแม่นยำ

- **ราคามาจากตารางของ SDK/Claude Code** ที่คิดจากราคา list ของ Anthropic เครื่องนี้ใช้ Bedrock ผ่าน gateway (`eu.anthropic.*`) ราคาจริงของบริษัทอาจต่างกัน (ส่วนลด, ภูมิภาค, cache) จึงติด "est."
- `cost-prices.json` ใน Loom ให้ปรับราคาต่อโมเดลต่อล้าน token เองได้ ถ้าได้ตัวเลขจริงจาก gateway ใส่ที่เดียวทุกที่อัปเดต
- **ตรวจตัวเอง:** ผลรวมของ breakdown ต้องเท่า `total_cost_usd` ไม่เกิน 1% ถ้าไม่เท่าขึ้น "Unallocated" แทนการปัดทิ้ง walk test เช็กข้อนี้
- **ยังไม่รู้:** gateway ให้ดูยอดจริงต่อ user ได้ไหม ถ้าได้ จะเทียบสัปดาห์ละครั้งแล้วเขียนค่าชดเชยลง `cost-prices.json`

## 7. ย้อนหลังและนอก Loom

Claude Code เก็บ transcript ทุก session ไว้ที่ `~/.claude/projects/*/*.jsonl` พร้อม usage ทุกข้อความ Loom อ่านไฟล์พวกนี้เพื่อ:
- **เติมย้อนหลัง:** เปิดหน้า Cost ครั้งแรกก็เห็นข้อมูลของสัปดาห์ที่ผ่านมาแล้ว ไม่ต้องรอสะสม
- **นับงานที่ทำใน terminal ของ Loom หรือนอก Loom** (รวม session ที่สร้าง Figma Kit ใน claim-management) ติดป้าย "Outside Loom"
- อ่านอย่างเดียว ไม่แก้ไฟล์ ไม่ส่งออก ไม่เก็บเนื้อหาข้อความ เก็บแค่ตัวเลขกับ 120 ตัวอักษรแรกของ prompt

## 8. ทีม (ทีหลัง)

ยังไม่ทำ แต่ออกแบบไว้ไม่ให้ขวาง: ledger เป็นไฟล์ในเครื่อง ปุ่ม "Export my cost" ได้ CSV ที่ไม่มี prompt ให้ lead รวมเอง ถ้ามี `loom.project.json` ค่อยเพิ่ม `budget` ต่อสัปดาห์ต่อคน

## 9. ที่เดาไว้ (ASSUMPTION)

- C1: เพดานเริ่มต้น $2 ต่อคำสั่ง ปรับได้ต่อห้อง (เดาจากขนาดงาน Figma build ทั่วไป ต้องวัดจริงแล้วปรับ)
- C2: ใช้ราคา list ของ Anthropic จนกว่าจะรู้ราคาจริงของ gateway
- C3: ผลของเครื่องมือคิดราคาตาม input ที่ขยายระหว่างตา ไม่ใช่ขนาดไฟล์ ซึ่งแม่นกว่าแต่ผิดได้เมื่อ context ถูกบีบอัดกลางทาง ตาที่ context หดขึ้น "Compacted" และไม่คิดก้อนที่ 1
- C4: subagent และ reviewer นับรวมในคำสั่งที่เรียกมัน (SDK รวมให้ใน `modelUsage`) แต่แยกบรรทัดเป็น "Reviewer"
- C5: ledger ไม่เก็บเนื้อหา prompt เต็ม เพื่อความเป็นส่วนตัว

- C6: ราคาจริงของบริษัท = ราคา list x 1.23255 วัดเมื่อ 2026-12-09 ด้วย Haiku, Sonnet, Opus ผ่าน gateway (SDK รายงาน costBasis 'managed') ใส่ไว้ใน `electron/cost-prices.json` ถ้า gateway เปลี่ยนเรท ต้องวัดใหม่
- C7: session ที่ resume มี total_cost_usd สะสมทั้ง session (วัดแล้ว) คำสั่งหนึ่งจึง = total ตอนนี้ ลบ total ของบรรทัดก่อนใน ledger ของ session เดียวกัน ถ้าไม่มีบรรทัดก่อน (ห้องเก่าก่อนมี ledger) ใช้ผลรวมของการแยกเองและติด "estimated"
- C8: ผลรวมของการแยกต่ำกว่า SDK ส่วนต่างคือ call เบื้องหลัง (ตั้งชื่อห้อง, ตัวจัดสิทธิ์) ขึ้นเป็น Unallocated ถ้าสูงกว่า ย่อลงตามสัดส่วน
- C9: ตาแรกของคำสั่งที่ต่อจากห้องเดิม: ส่วนที่เกินข้อความของผู้ใช้ (ประมาณจากความยาว) คือประวัติที่ส่งซ้ำเพราะ cache หมดอายุ นับเป็น Carrying context
- C10: helper (subagent) ทั้งหมดนับเข้าคำสั่งที่เรียก เป็นบรรทัด Helpers ในประวัติจาก transcript ผูกกับคำสั่งตามเวลาที่ helper เริ่ม
- C11: redraw = สคริปต์ Figma ตั้งชื่อ (`.name = '...'`) ซ้ำกับสคริปต์ก่อนในคำสั่งเดียวกัน หรือ screenshot node เดิมครั้งที่ 3 ขึ้นไป ชื่อของงาน Figma = ชื่อที่บอกว่าเป็นจอ หน้า section concept ticket หรือ recipe ก่อน แล้วค่อยชื่อที่แพงสุด
- C12: ประวัติจาก transcript ไม่มี total ของ SDK ต่อคำสั่ง ใช้ราคา table แล้วปรับให้ตรงกับ cost-state ที่ Claude Code เขียนไว้ต่อรอบ (เฉพาะเมื่อห่างกันไม่เกิน 25%) วัดแล้ว 3 session ห่างจาก total ของ Claude Code 4% ถึง 7% ก่อนปรับ
- C13: เพดานต่อห้องเลือกได้ $0.50, $1, $2, $5, $10, ไม่จำกัด ค่าเริ่ม $2 ปุ่ม "Raise and go on" ขึ้นเป็นขั้นถัดไปแล้วส่ง "go on"
- C14: Go card ใช้ประวัติของ kind เดียวกันในโปรเจกต์นี้ (ถ้ามีไม่ถึง 3 ใช้ทุกโปรเจกต์) kind ก่อนวิ่งเดาจากว่า Go เป็น Figma หรือแก้ไฟล์

## สถานะ (2026-12-09)

ทำครบทั้ง 6 ขั้นในข้อ 10 โค้ด: `electron/cost.cjs` (ตัวแยก, ledger), `electron/cost-backfill.cjs` (ประวัติ, worker), `electron/cost-prices.json`, `electron/cost-categories.json`, `src/app/cost.ts`, `screens/cost.*`, `screens/cost-strip.*` ทดสอบ: `node tools/test-cost.mjs` (ไม่เสียเงิน) และ `node tools/walk-cost.mjs` (กดจริง เสียไม่กี่เซนต์) ภาพ shots/CO1 ถึง CO7

ยังอ่อน:
- helper นับรวมในคำสั่งที่เรียก งาน fork สองงานที่วิ่งพร้อมกันจึงแยกเงินกันไม่ได้
- ticket ของประวัติเดาจากข้อความ ชื่อใน Figma และ branch อาจผิด
- per-step เป็นการประมาณจากขนาดผลลัพธ์ ไม่ใช่ token จริงของแต่ละเครื่องมือ
- ช่วงราคาบน Go card ยังมีข้อมูลน้อย (จาก transcript มีให้แล้ว แต่ kind ก่อนวิ่งเดาหยาบ)

## 10. ลำดับทำ

1. **เก็บให้ครบ (ครึ่งวัน):** อ่าน `total_cost_usd`, `usage`, `modelUsage`, ระยะเวลา จาก `result` เขียนลง `loom-cost.jsonl` ส่งไปการ์ดผลเป็นแถบบรรทัดเดียว (ได้ค่าใช้ได้ทันที)
2. **แยกหมวด:** คำนวณรายตา, ตารางหมวด, แถบสีในการ์ดผล, เช็กผลรวมไม่เกิน 1%
3. **มิเตอร์สดและเพดาน:** `maxBudgetUsd`, สถานะ budget-stop
4. **หน้า Cost:** รวมรายวัน, ตามงาน, การ์ด Figma, ตาม ticket
5. **ย้อนหลังจาก transcript:** เติมสัปดาห์ที่ผ่านมา
6. **ช่วงราคาในการ์ด Go:** ต้องมีข้อมูลสะสมพอก่อน จึงทำท้ายสุด

## 11. ทดสอบ

- `tools/walk-cost.mjs` (กดจริง): ส่งคำสั่งเล็กใน Ask mode ได้แถวใน ledger และแถบบนการ์ด, ผลรวม breakdown เท่ายอดรวมในเกณฑ์, ตั้งเพดานต่ำมากแล้วห้องหยุดด้วย budget-stop และไม่ขึ้น error
- unit test ของตัวแยกหมวดด้วย transcript จริงที่เก็บไว้ (รวมกรณี id ซ้ำจากการเรียกขนาน และกรณี context ถูก compact)
- เทียบตัวเลขของเรากับ `total_cost_usd` ของ SDK ย้อนหลัง 20 session จาก transcript
