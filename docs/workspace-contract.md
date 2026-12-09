# Loom กับ /workspace ของ prototype: ข้อตกลงตรงรอยต่อ (2026-11-26)

ยืนยันกับ session ของ prototype สองตัว (claim-management-c9 ผู้แก้ /workspace วันนี้, claim-management-a4) ข้อมูลอ้างอิง: `scripts/proto-version.mjs` (หัวไฟล์) และ `docs/ux/prototype-versions.md` ของ claim-management

## Loom อ่านอย่างเดียว

- `public/workspace/data.json` (versions, proposals, design notes ต่อ ticket, ACs, commits) สร้างโดย `npm run workspace:sync` ไม่ commit ไม่ deploy (404 บนลิงก์หลักเป็นเรื่องตั้งใจ) Loom อ่านจาก repo ในเครื่องผ่าน main process และบอกเวลาที่ไฟล์ถูกสร้าง
- `public/workspace/versions.json` เขียนได้โดย `proto-version.mjs` เท่านั้น
- `public/workspace/jira.json` ข้อมูลบริษัท อยู่ในเครื่องเท่านั้น Loom ใช้แค่ key, ประเภท, ชื่อเรื่อง, สถานะ, ทีม, sprint และ openPoints **ไม่แสดงชื่อคน** และห้ามขึ้นลิงก์สาธารณะหรือรูปที่แชร์

## กฎที่ Loom ต้องเรียกใช้ ไม่ใช่ทำเลียนแบบ

1. Final ต้องมี `--decided-by` (D1: ผู้ใช้กด Final หลัง BA ตกลง บันทึกชื่อ) และต้องไม่มี note ประเภท assumed หรือ open ที่ยัง waiting (added ไม่บล็อก) `proto-version` บังคับเอง
2. Presented หรือ Final ใหม่ทำให้ตัวเก่าเป็น Superseded ไม่มีอะไรถูกลบ
3. freeze สร้าง tag `proto/KEY/vN` ห้ามย้ายหรือสร้าง tag ซ้ำ
4. ข้อเสนอคือ branch `idea/<key>-<n>` ตัดสินด้วย `merge` / `reject --decided-by`
5. `proto:announce` และ `workspace:confluence` เป็น preview ก่อนเสมอ Loom ก็ preview เท่านั้น ไม่ส่งอะไรออกไปเอง
6. ตัดสิน design note ยังไม่มีคำสั่ง: แก้ `designNotes[].status` ในไฟล์ ticket (`public/tickets/*.json`) พร้อม `decidedBy`, `decidedAt` แล้ว `workspace:sync`

## ที่มาของ feedback (ไม่มีที่อื่น)

- design notes ในไฟล์ ticket (assumed / added / open, waiting / confirmed / rejected)
- proposals ใน versions.json
- open points จาก Confluence ใน jira.json `openPoints`

## ถ้าโครงข้อมูลเปลี่ยน

session ของ prototype สัญญาว่าจะส่งข้อความถึง claim-management-7d (session ของ Loom) ก่อนเปลี่ยน `WsVersion`, `WsProposal`, `WsDesignNote` หรือ openPoints ฝั่ง Loom ชนิดข้อมูลอยู่ใน `console/src/app/workspace.ts`
