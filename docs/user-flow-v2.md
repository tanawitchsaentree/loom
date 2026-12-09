# User flow v2: ticket นี้อยู่ตรงไหนของงานจริง (แผน 2026-12-09)

คำสั่ง: "user flow มันกระจอกไป ... สำคัญตรงบอกว่า point ของ ticket มันคือส่วนไหนใน userflow หรือบางอันไม่มี user flow ... state ยังไง context ยังไงก็ต้องคิดก่อน"

## 1. ของเดิมคืออะไร (ตรงๆ)

แท็บ User flow ไม่ได้วิเคราะห์อะไร มันคือ **ตัวอ่านข้อความ** (`console/src/app/flows.ts`) ที่หยิบหัวข้อ `## Journey` ใน `docs/ux/<key>.md` มาวาดเป็นกล่องเรียงต่อกัน
- ถ้า doc เขียน Journey เป็นลิสต์ 7 บรรทัด ก็ได้ 7 กล่องเรียงเส้นตรง (BMPCC-22395 คือภาพที่ผู้ใช้ส่งมา)
- ไม่รู้ว่า ticket เปลี่ยนอะไร, ไม่รู้ว่าอยู่ตรงไหนของงานทั้งหมด, ไม่รู้ว่ามีคนกี่บทบาท, ไม่รู้ว่าบาง ticket ไม่มี flow เลย
- ticket ที่ไม่มี doc ใน `docs/ux` (ส่วนใหญ่ของ 46 ticket) ไม่มีอะไรให้ดู

การเข้าใจ flow จริงต้องอ่านหลายแหล่งแล้วคิด (Jira, AC, UX doc, หน้าจอใน prototype, ภาพรวมของ domain) ซึ่ง parser ทำไม่ได้ จึงต้องเป็น **AI analyze** ที่มีโครงผลลัพธ์ตายตัว แล้ว Loom วาดจากโครงนั้น

## 2. คำถามที่หน้านี้ต้องตอบ (เรียงตามความสำคัญ)

1. **ticket นี้แตะตรงไหนของงานจริง** ช่วงไหนของวงจรเคลม ใครทำ บนจอไหน
2. **มันเปลี่ยนอะไรตรงนั้น** ขั้นใหม่, ขั้นที่เปลี่ยน, ทางแยกใหม่, กฎที่จุดตัดสินใจ, สถานะใหม่ หรือแค่หน้าตา
3. **ก่อนกับหลังต่างกันยังไง** งานของคนเร็วขึ้น ลดขั้น หรือเพิ่มขั้น
4. **AC แต่ละข้อพิสูจน์ส่วนไหน** และส่วนไหนของ flow ที่ไม่มี AC รองรับ (ช่องโหว่)
5. **อะไรยังไม่รู้** คำถามที่เปิดอยู่ ผูกกับขั้นที่มันกระทบ
6. **ชนกับ ticket อื่นไหม** ticket อื่นที่แตะขั้นเดียวกัน
7. **ถ้าไม่มี user flow** บอกตรงๆ ว่าเป็น ticket ชนิดไหน และคนจะเจอมันตรงไหน

## 3. flow มีหลายแบบ (ticket หนึ่งมีได้มากกว่าหนึ่ง)

| แบบ | ตอบอะไร | ตัวอย่าง |
|---|---|---|
| Lifecycle | ticket อยู่ช่วงไหนของวงจรเคลม | FNOL, triage, assign, investigate, reserve, pay, recover, close |
| Task | คนหนึ่งคนทำงานหนึ่งอย่างจนจบ บนจอไหน | reassign เคลมของตัวเอง |
| Roles (swimlane) | ใครส่งต่อให้ใคร | handler, claims manager, broker, ระบบ |
| State | สิ่งของเปลี่ยนสถานะยังไง ticket เปลี่ยนกฎตรงไหน | claim: open, pending, closed, reopened |
| Navigation | เข้าจอนี้จากไหน ไปต่อไหน | dashboard ไป claim overview ไป edit |
| Decision | ทางแยก, กรณีผิดปกติ, สิทธิ์, ข้อมูลว่าง | มีงานค้าง ปิดเคลมไม่ได้ |

**ไม่มี user flow** (ระบุชนิดให้ชัด ไม่ปล่อยว่าง):
- **Content / template / document** เช่น จดหมายยืนยัน, template แจ้งเตือน: แสดงว่าใครได้รับ ได้ตอนไหนในวงจร
- **Rule / config** เช่น เกณฑ์อนุมัติ: แสดงจุดตัดสินใจที่กฎนี้ไปเปลี่ยน
- **Visual / polish** เช่น UI enhancements: แสดงจอที่โดนแตะ ไม่สร้าง flow ปลอม
- **Data / backend / integration**: แสดงขั้นที่ข้อมูลนี้ไปโผล่ให้คนเห็น
- **Research / spike**: แสดงคำถามที่มันตอบ และขั้นที่รอคำตอบนั้น

## 4. ภาพหลัก: "Big picture" ที่ใหญ่พอ

### 4.1 แผนที่ domain (สร้างครั้งเดียว ใช้ร่วมทุก ticket)
- วงจรเคลม commercial ทั้งเส้น แบ่งเป็นช่วง (stage) และขั้น (step) พร้อมบทบาท, จอ (route ใน prototype), และ domain/ทีมเจ้าของ (15 domain จาก Commercial Claims Master Deck)
- สร้างด้วย AI จาก: Master Deck, Lead_Designer_Overview.md, cookbook screen map, route ของ prototype, Jira epic ทั้งหมด
- เก็บใน repo ของโปรเจกต์ `docs/ux/flows/domain.json` (ทีมเห็นตรงกัน, git เก็บประวัติ) designer แก้ได้ใน Loom
- ticket ทุกใบผูกกับ id ของขั้นในแผนที่นี้ จึงเรียงอยู่บนแผนที่เดียวกันได้

### 4.2 สามระดับของการดู (ซูมจากใหญ่ไปเล็ก)
1. **Portfolio:** แผนที่ domain ทั้งเส้น มีจุดของทุก ticket ใน PI วางตามขั้นที่แตะ เห็นว่าช่วงไหนแน่น ช่วงไหนว่าง ticket ไหนชนกัน (ใช้ในหน้า Tickets ด้วย)
2. **Ticket in context:** แผนที่เดิม แต่จางทุกอย่างยกเว้นช่วงที่ ticket นี้แตะ ช่วงนั้นขยายออกพร้อมป้าย "This ticket" และบอกชนิดการเปลี่ยน (new step, changed, new branch, rule, state, visual only)
3. **Ticket flows:** flow ของ ticket เอง แท็บตามแบบที่มีจริงเท่านั้น (Task, Roles, State, Decision) ไม่มีแท็บว่าง

### 4.3 สิ่งที่อยู่บนแต่ละกล่อง
- ป้ายการเปลี่ยน: New, Changed, Same, Removed (สีตามความหมาย ไม่ใช่สีสุ่ม)
- AC ที่พิสูจน์ขั้นนี้ (กดแล้วเปิดเคสใน Preview)
- คำถามที่เปิดอยู่ที่กระทบขั้นนี้ (จุดส้ม)
- จอ: route ของ prototype และปุ่ม Try
- เจ้าของ: ชั้น L1 ถึง L6 (ใช้ owners.ts เดิม)
- **ที่มาและความมั่นใจ:** ทุกกล่องบอกว่ามาจากไหน (AC-3, comment ใน Jira, บรรทัดใน UX doc, route) กล่องที่ AI เดาเป็นเส้นประ และถูกนับในรายการ "Assumed"

### 4.4 Before / After
สลับดูได้ทันที ขั้นที่ถูกเพิ่มหรือตัดเห็นเป็นเงา, ด้านบนบอกผลสั้นๆ เช่น "2 steps fewer for the handler, 1 new decision"

### 4.5 ช่องโหว่ (Gaps)
รายการที่ AI หาเจอ: ขั้นที่ไม่มี AC, ทางแยกที่ไม่มีใครเขียนว่าเกิดอะไร (สิทธิ์ไม่พอ, ข้อมูลว่าง, error, หลายเคลมพร้อมกัน), บทบาทที่ถูกพูดถึงแต่ไม่มีขั้น กดแล้วได้คำถามที่ copy ไปถาม BA หรือ PO ได้

## 5. ปุ่ม AI analyze: state

| state | เห็นอะไร | ทำอะไรได้ |
|---|---|---|
| Not analysed | flow จาก UX doc ถ้ามี (ติดป้าย "From the UX doc, not analysed") หรือว่าง พร้อมปุ่ม "Analyse the flow" และราคาโดยประมาณ | วิเคราะห์ |
| Needs the domain map | ยังไม่มี domain.json | "Build the domain map first" (ทำครั้งเดียวต่อโปรเจกต์) |
| Analysing | ขั้นที่ทำอยู่ทีละแถว (อ่าน Jira, อ่าน AC, ดูจอ, วางบนแผนที่, หาช่องโหว่), มิเตอร์ราคา, หยุดได้ | หยุด |
| Analysed | ทั้งหมดในข้อ 4 พร้อมวันที่และแหล่งที่ใช้ | แก้, วิเคราะห์ใหม่ |
| Stale | แหล่งเปลี่ยนหลังวิเคราะห์ (Jira, AC, UX doc, route) แถบบอกว่าอะไรเปลี่ยน | "Update" วิเคราะห์เฉพาะส่วนที่เปลี่ยน |
| No user flow | การ์ดชนิดของ ticket (ข้อ 3) และจุดที่คนจะเจอมัน | ยืนยันหรือแย้ง |
| Needs answers | วิเคราะห์ได้แต่ติดคำถามสำคัญ บอกว่าคำตอบไหนจะเปลี่ยน flow | copy คำถาม |
| Failed | เหตุผลเป็นภาษาคน และส่วนที่ได้แล้ว | ลองใหม่ |

**designer แก้ได้:** ลากจุดของ ticket ไปขั้นอื่น, เปลี่ยนชนิดการเปลี่ยน, เปลี่ยน "No user flow" เป็นมี flow, แก้ชื่อขั้น ทุกการแก้ถูกเก็บเป็น `overrides` แยกจากผลของ AI วิเคราะห์ใหม่แล้วไม่ทับของที่คนแก้ และการแก้ที่ซ้ำกันกลายเป็นกฎใน Learn

## 6. context: AI ได้อะไร และเท่าไหร่

**ต่อโปรเจกต์ (ครั้งเดียว, แผนที่ domain):** Master Deck (ส่วนที่เกี่ยว), Lead_Designer_Overview.md, cookbook screen map, รายการ route, epic ทั้งหมดใน Jira ใช้ Opus หรือ Sonnet ครั้งเดียว คาดว่าไม่เกิน $1 ผลถูก review โดย designer แล้วค่อยใช้

**ต่อ ticket:**
- Jira: summary, description, AC ทั้งหมด, comment ล่าสุด, epic, ticket ที่ link (`public/tickets/<key>.json` และ Jira API)
- UX doc ของ ticket ถ้ามี (`docs/ux/<key>.md`)
- แผนที่ domain แบบย่อ (id, ชื่อ, บทบาท, route เท่านั้น ประมาณ 3k token)
- จอที่เกี่ยว: route กับชื่อ component จาก screen map (ไม่ส่ง screenshot เว้นแต่ขอ)
- ticket อื่นที่แตะขั้นเดียวกัน: ชื่อกับจุดที่แตะ (จาก analysis ที่มีแล้ว)
- รวมประมาณ 10k ถึง 25k token ใช้ Sonnet 5.5 ราคาต่อ ticket ประมาณ $0.05 ถึง $0.15 (วัดจริงหลังทำ)
- ทำตามหลักใน cheap-runs.md: session ใหม่ทุกครั้ง, ฐานบาง, ผลกลับเป็น JSON ตาม schema ไม่ใช่ข้อความ

**ผลลัพธ์:** `docs/ux/flows/<key>.json` ใน repo ของโปรเจกต์
- `kind`: มี flow หรือชนิดที่ไม่มี (ข้อ 3)
- `anchors`: id ของขั้นในแผนที่ domain ที่ ticket แตะ พร้อมชนิดการเปลี่ยน
- `flows[]`: แบบ, ขั้น, ทางแยก, บทบาท, before/after
- ทุกชิ้นมี `source` (AC id, jira field, doc line, route) และ `confidence`
- `gaps[]`, `questions[]`, `overlaps[]`
- `inputs`: hash ของแต่ละแหล่ง ใช้ตัดสินว่า Stale
- `overrides`: สิ่งที่ designer แก้

ไฟล์นี้ใช้ต่อได้: Preview เปิดเคสตาม AC, ticket readiness, cookbook, และส่งออกเป็น mermaid ใน UX doc ให้ทีมเห็นบน GitHub

## 7. ที่เดาไว้ (ASSUMPTION)

- U1: แผนที่ domain หนึ่งอันต่อโปรเจกต์พอ ถ้าทีม Retail กับ Commercial ต่างกันมาก แยกเป็นหลายอันได้ภายหลัง
- U2: ผลเก็บใน repo ของโปรเจกต์ ไม่ใช่ในเครื่อง เพราะทีมต้องเห็นตรงกัน การเขียนเป็นการแก้ไฟล์ในเครื่องเหมือนเดิม push เมื่อผู้ใช้สั่ง
- U3: ห้ามชื่อคนจาก Jira ลงไฟล์ (กฎเดิมใน workspace-contract.md) ใช้บทบาทแทน
- U4: ไม่ส่ง screenshot ในการวิเคราะห์ปกติ ใช้ route กับชื่อ component พอ
- U5: flow จาก UX doc ที่มีอยู่ยังแสดงได้ แต่ติดป้ายว่าไม่ได้วิเคราะห์ และถูกใช้เป็น input ของ AI

## 8. ลำดับทำ

1. schema ของ `domain.json` กับ `<key>.json` และตัวตรวจ (validate) ก่อนอย่างอื่น
2. สร้างแผนที่ domain ครั้งแรก แล้วให้ designer ดูและแก้ในหน้า Big picture
3. ปุ่ม Analyse ต่อ ticket ครบทุก state ในข้อ 5 ลองกับ 3 ticket ที่ต่างกัน: BMPCC-22395 (dashboard, มีหลายบทบาท), BMPCC-22666 (มี flow map อยู่แล้ว ใช้เทียบ), BMPCC-22635 (เอกสาร: ไม่มี user flow)
4. มุมมอง Ticket in context และ Ticket flows, Before/After, Gaps
5. Portfolio บนหน้า Tickets และ overlap ระหว่าง ticket
6. Stale และการวิเคราะห์เฉพาะส่วนที่เปลี่ยน, overrides, กฎใน Learn
