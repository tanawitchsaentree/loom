# ทำให้ Figma ถูกที่สุด และให้การอ่าน context ซ้ำลดลงมาก โดยผู้ใช้ไม่ต้องเริ่มห้องใหม่เอง (แผน 2026-12-09)

คำสั่ง: "ทำไงให้การทำ figma ถูกที่สุด แล้วก็อ่าน context ซ้ำลดลงมหาศาล แบบไม่ต้องคอยให้ user มาเริ่มใหม่"

## 1. เงินหายไปตรงไหนจริงๆ (วัดจาก session Claim overview วันนี้, 32de2cde)

งานเดียว: "สร้างหน้า claim overview ใน figma ขอเหมือน prototype เป๊ะ" รันบน Sonnet 5.5

| ตัววัด | ค่า |
|---|---|
| จำนวนตา (model request) | 118 |
| context ตาแรก | 43,065 token (ยังไม่ได้ทำอะไรเลย) |
| context ตาสุดท้าย | 355,607 token |
| อ่าน context ซ้ำรวม (cache read) | 22.1 ล้าน token |
| เขียน cache รวม | 0.51 ล้าน token |
| output รวม | 0.2 ล้าน token |
| ราคาโดยประมาณ (ราคาบริษัท) | ประมาณ $6.8: อ่านซ้ำ 40%, output 36%, เขียน cache 23% |

ของที่ไหลผ่าน context (ตัวอักษร):
- `use_figma`: ส่งเข้า 100k (Claude พิมพ์สคริปต์ทั้งก้อนเป็น output) รับกลับ 229k
- `Read`: 122k ส่วนใหญ่คืออ่าน `/tmp/fit-body.js` แค่เพื่อจะพิมพ์ซ้ำลง `use_figma`
- `Write` 73k, `Bash` 67k/87k, MCP resource 41k, `search_design_system` 36k

ข้อสรุป 4 ข้อ:
1. **สคริปต์วิ่งผ่าน Claude สองรอบ** อ่านเข้า (input) แล้วพิมพ์ออก (output แพงสุด) แล้วค้างใน context ทุกตาที่เหลือ ทั้งที่ Claude ไม่ได้ต้องคิดอะไรกับมันเลย
2. **ตาเยอะเพราะงานเป็นกลไก** วัด, สร้าง, รัน, อ่านกลับ, เทียบ เป็นสคริปต์ที่มีอยู่แล้ว แต่ Claude ทำทีละขั้นด้วยมือ
3. **context โตไม่หยุด** จาก 43k เป็น 355k ราคาต่อตาจึงแพงขึ้นเรื่อยๆ โมเดล 1M context ไม่บีบอัดเองจนกว่าจะใหญ่มาก
4. **ฐานตั้งต้น 43k ก่อนทำอะไร** system prompt, CLAUDE.md, memory, รายชื่อ skill ทั้งเครื่อง (รวม skill เรื่องสมัครงาน, Cloudflare) และ schema ของเครื่องมือ ทุกตาจ่ายซ้ำ

ภาพรวม 30 วัน: $3,362, อ่าน context ซ้ำ 64%, งาน Figma $247 ส่วนใหญ่เป็น session ยาวบน Opus ที่ context หลายแสน token

## 2. หลัก 5 ข้อ

1. **งานกลไกไม่ต้องใช้ Claude** สิ่งที่สคริปต์ทำได้ Loom ทำเองใน main process ราคา $0
2. **ของใหญ่ไม่เข้า context** สคริปต์, node tree, screenshot, log ไหลระหว่าง Loom กับ Figma โดยตรง Claude เห็นแค่สรุปสั้นๆ
3. **context มีเพดาน** ไม่ว่าห้องจะคุยนานแค่ไหน ราคาต่อตาต้องคงที่ ไม่ใช่โตตามเวลา
4. **งานถูกใช้โมเดลถูก** Haiku 5.5 ถูกกว่า Sonnet 5.5 ประมาณ 20 เท่า (in $0.1 / out $0.5 ต่อล้าน) ใช้กับงานที่เป็นการทำตามขั้น
5. **ผู้ใช้เห็นห้องเดียวต่อเนื่อง** การตัด session, สรุป, ส่งต่อ ทำเบื้องหลังทั้งหมด ไม่มีปุ่ม "เริ่มใหม่"

## 3. Flow A: งาน Figma ที่ Loom รู้จัก (หน้าจอหรือ component ที่มีใน specs.json)

### A0. รู้ว่าเป็นงานแบบไหน (ไม่ใช้ Claude)
คำสั่งที่มีชื่อหน้าจอ/component ที่อยู่ใน `scripts/figma-doc/specs.json` และคำว่า Figma, Kit, สร้าง, อัปเดต, ให้ตรง ถูกจับเป็น **Figma job** ด้วยการเทียบข้อความ ถ้าไม่ชัดใช้ Haiku จัดประเภทครั้งเดียว (ข้อความสั้น ราคาต่ำกว่า $0.001)
ปุ่มตรงๆ ก็มี: หน้า Figma ของ Loom ทุกหน้าจอมีปุ่ม "Match the prototype"

### A1. การ์ดเดียว
"Update Claim overview in the Claims Kit to match the prototype · usually $0.00, up to $0.30 if a fix is needed" กด Go ครั้งเดียว (หรือพิมพ์ เอาเลย)

### A2. Loom ทำเองทั้งหมด ไม่มี token
แสดงทีละขั้นในห้อง เป็นแถวกิจกรรมเหมือนตอน Claude ทำ:
1. prototype ในเครื่องเปิดอยู่ไหม ถ้าไม่ เปิดและเก็บไว้อุ่น (ใช้ server เดียวกับ Ideas ที่ 4310 หรือของ repo เอง)
2. `npm run figma:measure` วัดหน้าจริง
3. `fit-run.mjs` สร้างสคริปต์จากตัวเลขที่วัด
4. **Loom ส่งสคริปต์เข้า Figma เอง** ผ่าน Figma executor (ข้อ 5) ไม่ผ่าน Claude
5. อ่านหน้า Figma กลับ (`measure-frame.js`) แล้ว `figma:verify` เทียบ
6. ตีตรา (stamp) และ `audit:figma-fit`

### A3. ผ่าน: จบ
การ์ดผล: ภาพหน้าจอ Figma (Loom ถ่ายเอง ไม่ส่งให้ Claude ดู), ลิงก์เปิดใน Figma, "3 mismatches left, at the baseline", ราคา $0.00 (Loom only)

### A4. ไม่ผ่าน: ส่งให้ช่างซ่อมที่ตัวเล็ก
Loom เริ่ม session ใหม่สำหรับซ่อมเท่านั้น:
- **โมเดล:** Haiku 5.5 ก่อน ถ้า 2 รอบไม่ลด ขยับเป็น Sonnet 5.5 (บอกในห้อง)
- **context ตั้งต้นประมาณ 6k ไม่ใช่ 43k:** system prompt สั้นของ Loom, ไม่โหลด skill ของผู้ใช้, ไม่โหลด MCP ภายนอก, มีแค่ Read/Edit กับเครื่องมือของ Loom 3 ตัว
- **สิ่งที่ส่งให้:** รายการ mismatch แบบโครงสร้าง (10 อันดับแรก: node, property, ค่าที่ควรเป็น, ค่าที่เป็น) และชื่อไฟล์ generator ที่เกี่ยว
- **เครื่องมือของ Loom (in-process MCP ผ่าน `createSdkMcpServer`):**
  - `figma_run(script, target)`: Loom อ่านไฟล์สคริปต์จากดิสก์แล้วรันใน Figma คืนผลเป็นบรรทัดเดียว ("ok, 12 nodes changed" หรือ error ที่ตัดแล้ว)
  - `figma_verify(target)`: วัดแล้วเทียบ คืนจำนวนกับ mismatch ที่เหลือ 10 อันดับ
  - `figma_inspect(nodeId, props)`: อ่านเฉพาะ property ที่ขอ ไม่ใช่ทั้ง tree
- **กติกา:** แก้ generator แล้ว run และ verify ซ้ำ ไม่เกิน 4 รอบ, หยุดเมื่อถึง baseline, เพดาน $0.50
- **ที่ซ่อมไม่ได้** (ต้องเพิ่ม component ใน Kit, เรื่องที่ต้องตัดสินใจ) กลายเป็นรายการ "Needs the Kit owner" ไม่ไล่ต่อ

### A5. ประมาณราคา (จากตัวเลขในข้อ 1)
- ผ่านในรอบเดียว: $0
- ต้องซ่อม (Haiku, 15 ตา, context ประมาณ 15k): ไม่ถึง $0.01
- ต้องซ่อม (Sonnet, 15 ตา, context ประมาณ 20k): ประมาณ $0.3
- เทียบกับวันนี้ $6.8 คือถูกลง 20 ถึงหลายร้อยเท่า และเร็วขึ้นเพราะไม่มี 118 ตา

## 4. Flow B: งาน Figma ที่ยังไม่มีสูตร (หน้าจอใหม่, ไอเดีย, concept)

1. **Scout (Haiku, อ่านอย่างเดียว):** หา route ของ prototype, หน้าจอที่ใกล้ที่สุดใน specs.json, component ใน Kit คืนสรุปไม่เกิน 300 คำ
2. **Planner (Sonnet, context เล็ก):** เขียน spec ใหม่ลง `specs.json` (screens[]) จากสรุปของ scout และผลวัด ไม่ใช่วาดใน Figma เอง
3. **ต่อด้วย Flow A** spec ใหม่ถูกวาดด้วย pipeline เดียวกัน
4. ผลคือหน้าจอใหม่กลายเป็นงานที่ Loom รู้จัก รอบต่อไปราคาเป็น $0

กฎ: Claude ไม่เขียนสคริปต์ Plugin API ยาวๆ ด้วยมือ ถ้าจำเป็นต้องเขียน ให้เขียนลงไฟล์ใน `scripts/figma-doc/` แล้วรันผ่าน `figma_run` ไม่พิมพ์ลง `use_figma`

## 5. Figma executor: Loom คุยกับ Figma เอง

ตอนนี้ทางเดียวที่สคริปต์ไปถึง Figma คือ Claude พิมพ์ลง `use_figma` นั่นคือต้นเหตุข้อ 1.1

- **ทางที่เลือก:** figma-console MCP ที่ติดตั้งอยู่แล้ว (user scope ใน `~/.claude.json`) ใช้ Desktop Bridge plugin ใน Figma desktop คุยผ่าน WebSocket ในเครื่อง ไม่ต้อง OAuth Loom main process เปิดเป็น MCP client ของตัวเอง (stdio) แล้วเรียก `figma_execute` ด้วยโค้ดจากไฟล์
- **ทางสำรอง:** ถ้า bridge ไม่ได้เปิด ใช้ Claude เป็นท่อแต่บังคับให้เรียก `use_figma` ด้วยโค้ดที่ Loom ใส่ให้ผ่าน hook `PreToolUse` (`updatedInput`): Claude ส่งแค่ `{"script":"fit-run","target":"Claim overview"}` แล้ว Loom แทนด้วยโค้ดเต็มก่อนส่งจริง output ของ Claude จึงสั้น ส่วนผลที่กลับมาตัดด้วย `PostToolUse` (`updatedMCPToolOutput`) ให้เหลือบรรทัดสรุป
- **ต้องลองก่อน (ASSUMPTION X1, X2):** `figma_execute` รันโค้ดแบบเดียวกับ `use_figma` (top-level await, return) ได้ไหม และ figma-console สองตัว (ของ Loom กับของ Claude Code ข้างนอก) แย่ง port กันไหม (figma-console ไล่ port 9223 ขึ้นไป)
- **กันพลาด:** executor เขียนได้เฉพาะไฟล์ Claims Kit เหมือนกฎเดิม เช็ก fileKey ของไฟล์ที่เปิดใน bridge ก่อนทุกครั้ง

## 6. Flow C: ห้องคุยยาว โดยไม่ต้องเริ่มใหม่ (ใช้กับทุกห้อง ไม่ใช่แค่ Figma)

### C1. ฐานบาง (ลด 43k ให้เหลือประมาณ 12 ถึง 18k)
- `settingSources: ['project']` ไม่โหลด skill และ plugin ระดับผู้ใช้ทั้งเครื่อง (job application, Cloudflare ฯลฯ ไม่เกี่ยวกับ Loom) skill ที่ห้องต้องใช้ใส่ผ่าน `plugins` ของ Loom
- MCP ต่อเฉพาะที่ประเภทงานต้องใช้: ห้อง ticket ได้ Jira/Confluence, ห้อง Figma ได้เครื่องมือ Figma ของ Loom
- วัดจริงก่อนและหลังด้วย `usage` ของตาแรก แสดงในหน้า Cost ("Base context")

### C2. พับห้องอัตโนมัติ (rolling brief)
หลังทุกคำสั่ง Loom อัปเดต **brief** ของห้อง:
- เป้าหมายของห้อง, การตัดสินใจ, ไฟล์ที่แก้ (จาก ledger), ผลล่าสุด, สิ่งที่ยังค้าง
- เขียนด้วย Haiku จากผลลัพธ์ของคำสั่งนั้น (ข้อความสั้น ราคาต่ำกว่า $0.001) ไม่ใช่จากบทสนทนาทั้งหมด
- ยาวไม่เกิน 1,500 token

เมื่อผู้ใช้ส่งข้อความถัดไป Loom เลือกเอง:
- **ต่อ session เดิม (resume)** เมื่อ context ยังเล็ก (ต่ำกว่า 60k), ส่งมาภายใน 5 นาที (cache ยังอุ่น) และเป็นงานเดียวกัน
- **เริ่ม session ใหม่พร้อม brief** เมื่อข้อใดข้อหนึ่ง:
  - context เกิน 60k
  - เงียบเกิน 5 นาที: cache หมดอายุแล้ว การ resume เท่ากับเขียน cache ใหม่ทั้งก้อนที่ราคา 1.25 เท่า การเริ่มใหม่พร้อม brief ถูกกว่ามาก
  - งานใหม่: ticket ต่าง, ประเภทงานต่าง หรือคำสั่งแรกหลังการ์ดผลที่จบงาน
- ผู้ใช้เห็นห้องเดิม ข้อความเดิม มีแค่เส้นบางๆ "Picked up from the brief" ที่กดดูได้ว่าส่งอะไรต่อไป
- ข้อความที่อ้างของเก่าชัดๆ ("อันเมื่อกี้", "ที่บอกตอนแรก") ไม่ทำให้ต้อง resume เพราะ Claude มีเครื่องมือ `room_history(query)` ค้น transcript เก่าของห้องแล้วคืนเฉพาะท่อนที่เกี่ยว ไม่มีอะไรหาย

### C3. กันโตระหว่างคำสั่ง
- **ผลของเครื่องมือมีเพดาน:** hook `PostToolUse` ตัดผลของ MCP ที่เกิน 4k token เหลือหัวและท้ายพร้อมบอกว่าตัดไปเท่าไหร่ ผลของ Bash ใช้ `PreToolUse` เติม `| head -c 16000` ให้คำสั่งที่ไม่มีตัวจำกัด
- **screenshot:** Claude ได้ภาพย่อกว้าง 1,000px เฉพาะเมื่อขอดู ภาพเต็มไปที่จอของผู้ใช้
- **สำรวจผ่าน scout:** การค้นหลายไฟล์ไปที่ subagent Haiku ที่คืนสรุป ตัวหลักไม่ต้องเก็บไฟล์ที่อ่าน
- **บีบอัดก่อนโต:** ถ้าคำสั่งเดียวยาวจน context เกิน 120k Loom สั่ง compact กลางทาง (ใช้กลไกของ Claude Code) ไม่รอถึงหลักแสนปลาย

### C4. cache ไม่แตกโดยไม่จำเป็น
- ของที่เปลี่ยนบ่อย (Context from Loom, กฎจาก Learn) อยู่ในข้อความผู้ใช้ ไม่อยู่ใน system prompt
- system prompt ของ Loom เหมือนเดิมทุกห้องทุกวัน จึงใช้ cache ร่วมกันได้

## 7. เลือกโมเดลอัตโนมัติ

| งาน | โมเดล |
|---|---|
| จัดประเภท, เขียน brief, scout | Haiku 5.5 |
| ช่างซ่อม Figma (A4) | Haiku 5.5 แล้วขยับเป็น Sonnet เมื่อไม่คืบ |
| คุยงานออกแบบ, เขียน spec, แก้โค้ด prototype | Sonnet 5.5 (ค่าเริ่ม) |
| ตัดสินเรื่องยาก, รีวิว | ตามที่ผู้ใช้เลือก |

ผู้ใช้เลือกโมเดลของห้องเองได้เหมือนเดิม Loom แค่ไม่ใช้โมเดลแพงกับงานกลไก และบอกในการ์ดผลว่าส่วนไหนใช้โมเดลอะไร

## 8. วัดว่าได้ผลจริง

เพิ่มในหน้า Cost:
- **Base context:** context ของตาแรก
- **Context per turn:** ค่ากลางกับค่าสูงสุดต่อคำสั่ง
- **Turns per command**
- **Figma per screen:** ราคาต่อการอัปเดตหน้าจอหนึ่งครั้ง แยกส่วน Loom ($0) กับส่วนช่างซ่อม

เป้า (เทียบกับวันนี้):
- Figma per screen: จาก $6.8 เหลือต่ำกว่า $0.3, ส่วนใหญ่ $0
- Base context: จาก 43k เหลือต่ำกว่า 18k
- ค่าสูงสุดต่อตา: ไม่เกิน 60k ในห้องปกติ
- สัดส่วนอ่าน context ซ้ำ: จาก 64% เหลือต่ำกว่า 30%

walk test ใหม่ `tools/walk-cheap.mjs`: สั่ง "match Claim overview" แล้วตรวจว่าไม่มีตาของ Claude เลยเมื่อผ่าน, ห้องที่คุยยาว 10 ข้อความ context ของตาแรกในแต่ละคำสั่งไม่เกินเพดาน, brief ถูกส่งต่อเมื่อเริ่มใหม่

## 9. ที่เดาไว้ (ASSUMPTION)

- X1: `figma_execute` ของ figma-console รันสคริปต์ของ figma-doc ได้โดยแก้น้อย (ห่อ async และ return)
- X2: figma-console สองตัวอยู่ด้วยกันได้ ถ้าไม่ได้ Loom จะเป็นเจ้าของ bridge ตัวเดียวและ Claude Code ข้างนอกใช้ `use_figma` แทน
- X3: เพดาน 60k และเงียบ 5 นาที เป็นค่าเริ่ม ปรับจากตัวเลขในหน้า Cost หลังใช้จริงหนึ่งสัปดาห์
- X4: brief 1,500 token พอสำหรับงานออกแบบหนึ่ง ticket ถ้า Claude เรียก `room_history` บ่อย แปลว่า brief สั้นไป
- X5: Haiku 5.5 พอสำหรับช่างซ่อมที่มี mismatch แบบโครงสร้างให้ ถ้าไม่พอ ขยับเป็น Sonnet อัตโนมัติ

## 10. ลำดับทำ

1. **Figma executor** (ข้อ 5) และเครื่องมือ `figma_run`, `figma_verify`, `figma_inspect` ใน Loom ลอง X1 กับ X2 ก่อนอย่างอื่น เพราะทุกอย่างใน Flow A ขึ้นกับมัน
2. **Flow A** ปุ่ม "Match the prototype", การ์ดเดียว, รันเองทั้งหมด, ช่างซ่อมตัวเล็ก
3. **ฐานบาง** (C1) วัด base context ก่อนและหลัง
4. **rolling brief และพับห้องอัตโนมัติ** (C2) กับ `room_history`
5. **เพดานผลเครื่องมือ, screenshot ย่อ, scout** (C3)
6. **Flow B** และตัวเลขใหม่ในหน้า Cost

## 11. สร้างแล้ว และวัดจริง (2026-12-09)

### ตัวเลขก่อนและหลัง

| ตัววัด | ก่อน | หลัง |
|---|---|---|
| อัปเดตหน้า Claim overview ใน Kit | 118 ตา, ประมาณ 40 นาที, ประมาณ $6.8 | 0 ตาของ Claude, 85 วินาที, $0.0136 (walk-cheap, กดจริงในแอป) |
| ช่างซ่อม (ถ้าเกิน baseline) | ไม่มี ใช้ห้องหลักไล่เอง | context ตาแรก 5.4k, ใหญ่สุด 34.9k, Haiku แล้ว Sonnet หนึ่งครั้ง รวม $0.08 (dry run) |
| base context ของห้องปกติ | 40.6k (settingSources user, project, local) | 26.1k ในแอป (23.5k ตอนวัดเปล่า) |
| context ต่อตาในห้องคุย 10 ข้อความ | ไม่ได้วัด (session เช้า: ค่ากลาง 35k ใหญ่สุด 356k) | 26k ถึง 27k ทุกคำสั่ง ไม่โต |
| ราคาต่อคำสั่งสั้นในห้องเดิม | | $0.0035 ถึง $0.004 (หลังคำสั่งแรก $0.08 ที่ต้องเขียน cache) |
| brief | | 540 ตัวอักษร, Haiku, รวม $0.0086 ต่อ 11 คำสั่ง |

### ที่พบ (FINDING)

- F1: **ถ้า `tools` ไม่มี ToolSearch ทุก schema ของ MCP ถูกโหลดตั้งแต่ตาแรก** วัดได้ 88.7k token ห้องของ Loom จึงต้องมี ToolSearch ในรายการเสมอ
- F2: **Figma MCP มี 51 เครื่องมือ** relay ที่เปิดไว้ทั้งหมดมี context 53k ($0.0095 ต่อครั้ง) พอปิดทุกตัวยกเว้นตัวที่ใช้ เหลือประมาณ 4k ($0.001) Loom จำรายชื่อจาก init ของ relay ครั้งแรก
- F3: `get_screenshot` ของ Figma MCP ตอบเป็น URL ชั่วคราว ไม่ใช่รูป Loom ดาวน์โหลดเอง (เฉพาะ `https://www.figma.com/`)
- F4: `use_figma` ไม่ต้องมี `sessionId` จาก `create_session` สคริปต์รันได้เลย
- F5: Haiku 5.5 ยังคิด (thinking) ราว 300 ถึง 500 token ต่อ relay แม้ตั้ง `thinking: disabled` และ `effort: low` ไม่แพง แต่ยังตัดไม่ได้
- F6: รัน measure ซ้ำเปลี่ยนแค่เวลาใน `claim-overview.json` Loom เก็บไฟล์เดิมไว้เมื่อข้อมูลเหมือนกัน repo จึงสะอาดหลังรัน

### ที่เดาหรือยังไม่ได้ลอง (ASSUMPTION ต่อจากข้อ 9)

- X1 (ยังไม่ได้ลอง): Desktop Bridge ไม่ได้เปิดใน Figma ตลอดวันนี้ (ทุก instance ของ figma-console ขึ้นว่า no plugin connected) Loom มีทาง bridge พร้อม probe ว่ารัน top-level await และ return ได้ไหม แต่ทุกงานวันนี้วิ่งผ่าน relay ที่ $0.001 ต่อครั้ง ถ้าเปิด plugin ใหม่ (มันหา server ตอนเริ่มเท่านั้น) Loom จะใช้ bridge เองโดยไม่มี token
- X2 (ตอบแล้ว): figma-console หลายตัวอยู่ด้วยกันได้ เห็น 5 instance บน port 9223 ถึง 9227 และ plugin ต่อกับทุกตัวตามเอกสาร
- X6: ช่างซ่อมยังไม่เคยแก้ของจริง วันนี้ Claim overview อยู่ที่ baseline (3) จึงลองแบบ dry run (ห้ามแก้ ห้ามส่ง) ด้วย baseline สมมติ 2 วัดได้แค่ context และราคา
- X7: Flow B ยังเป็นกฎใน system prompt (scout หา route, เขียน screens[] ใน specs.json, บอกว่าขาด fit part กับ baseline) ยังไม่มี generator ต่อหน้าจอ เพราะ `fit-run.mjs` วันนี้รู้จักแค่ Claim overview
- X8: ห้องที่เริ่มใหม่หลังเงียบ 5 นาทีราคาเท่ากับ resume ในห้องเล็ก (ต้องเขียน base ลง cache ใหม่ทั้งคู่) ได้เปรียบเมื่อบทสนทนายาว
- X9: งาน Figma ไม่ส่งต่อให้ด่านตรวจของ repo (pre-commit) เพราะไม่ได้แก้โค้ด ไฟล์ measure ที่เปลี่ยนจริงจะขึ้นในการ์ดผลให้ commit ตามปกติ
- X10: `LOOM_IDLE_MS` มีไว้ให้ walk test เท่านั้น
- X11: Opus ยังเป็นโมเดลที่ใช้เงินมากที่สุดในประวัติ ($30 จาก $58 ใน 7 วัน) Loom ยังไม่เปลี่ยนโมเดลให้เอง ผู้ใช้ยังเลือกเองในห้อง

### โค้ด

- `console/electron/figma-exec.cjs`: executor (bridge, relay, screenshot)
- `console/electron/figma-job.cjs`: Flow A ทีละขั้นด้วยสคริปต์ของ repo
- `console/electron/figma-fixer.cjs`: ช่างซ่อม และเครื่องมือ `figma_run`, `figma_verify`, `figma_inspect`
- `console/electron/figma-room.cjs`: การ์ด Go เดียว, ledger, ผลในห้อง
- `console/electron/room-brief.cjs`: brief, decide, `room_history`, ตัดผลเครื่องมือ, ย่อรูป, scout
- `console/src/app/screens/figma-job.*`: การ์ดผล, ปุ่ม Match the prototype ในหน้า Figma, "Picked up from the brief" ในห้อง, ส่วน Context kept small ในหน้า Cost
- ทดสอบ: `node tools/walk-cheap.mjs [figma|room]`
