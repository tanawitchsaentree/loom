# Loom ทำงานแบบ Claude Code โดยไม่ต้องเปิด VS Code (ศึกษา 2026-11-26)

เป้าหมาย: designer เปิด Loom ที่เดียว พิมพ์หรือกดปุ่ม แล้ว agent อ่าน แก้ไฟล์ รันตรวจ commit push เปิด PR ให้ เห็น CI และดู demo ได้ในหน้าเดียว

## 1. สิ่งที่มีอยู่แล้ว (ตรวจจริง ไม่ได้เดา)

- **เครื่องนี้ login Claude ผ่าน gateway ของบริษัท** `managed-settings.json` บังคับ `forceLoginMethod: gateway` (อนุญาต provider: gateway, anthropic) ไม่มี API key ในเครื่อง โมเดลเป็นแบบ `eu.anthropic.*` (Bedrock EU)
- **repo จริงของทีม (`commercial-claims/claims-management` บน github.developer.allianz.io) มี CI อยู่แล้ว** 25 workflow, 1,807 runs, environments: dev, test, preprod (+ approval)
- **บริษัทต่อ Claude กับ CI สำเร็จแล้ว** `ci-claude-review.yaml` (รีวิว PR อัตโนมัติ ข้ามถ้าเกิน 1,000 บรรทัด) และ `ci-claude-tag.yaml` (เรียก `@claude` ใน comment) รูปแบบ: runner `adp-runner-small` (self-hosted เข้า Nexus ได้), AWS OIDC role ต่อ Bedrock `eu-central-1`, ลง claude-code จาก Nexus, `anthropics/claude-code-action` pin ด้วย commit SHA, `use_bedrock: true`
- **deploy ของทีม** `cd-deployment.yaml` กดเองเลือก dev/test, อัปเดต Helm chart (fe, be, mcp) ผ่าน action กลาง `cwb/.github` ไม่มี preview ต่อ branch
- **prototype ส่วนตัวบน github.com ไม่มี CI** เพราะ runner ของ github.com เข้า Nexus ไม่ได้ (ลองมา 20 กว่าครั้ง ดู memory deploy) deploy เป็น GitHub Pages จากเครื่อง

## 2. Claude Agent SDK คือหัวใจ (จากเอกสาร code.claude.com/docs/en/agent-sdk)

- ติดตั้ง `npm install @anthropic-ai/claude-agent-sdk` ต้องการ Node 18.14 ขึ้นไป
- ข้างในมันเรียกโปรแกรม `claude` (Claude Code ตัวเดียวกับที่ใช้อยู่) เป็น process ลูก **จึงรันในเบราว์เซอร์ล้วนไม่ได้** ต้องมี process Node ฝั่งเครื่อง (server เล็กๆ ในเครื่อง หรือแอปเดสก์ท็อป Electron/Tauri)
- เพราะมันเรียก `claude` ตัวเดิม การ login ผ่าน gateway ของบริษัทน่าจะใช้ได้ทันที (อนุมาน ต้องลองจริง) designer ไม่ต้องมี API key
- `query({ prompt, options })` ส่งข้อความกลับมาเป็นสายให้แสดงใน UI ได้ทีละขั้น
- `canUseTool` เรียกทุกครั้งที่ agent ขอทำสิ่งที่ต้องขออนุญาต ใช้ทำปุ่ม "อนุญาต / ไม่อนุญาต" ใน Loom
- `cwd` ชี้ไปที่ repo ของงาน, `settingSources: ['project']` ให้โหลด CLAUDE.md, skills, audits ของ repo นั้น, `plugins` ใส่กฎของ Loom เอง, `hooks` ใช้กั้นไม่ให้ข้ามขั้น, `resume` ทำต่อจากครั้งก่อน, `agents` แยก agent ย่อย
- ข้อควรระวังจากเอกสาร: ห้ามแอปบุคคลที่สามเสนอ login ด้วยบัญชี claude.ai ส่วนตัวโดยไม่ได้รับอนุญาต กรณีเราใช้ gateway ของบริษัท ไม่ใช่บัญชีส่วนตัว แต่ควรยืนยันกับทีม GenAI / Developer Platform (เจ้าของ Azimuth) ก่อนแจกให้ทีม

## 3. ทางเลือกที่ไม่ต้องสร้างเอง และเหตุที่ไม่พอ

- **Claude desktop app แท็บ Code** มีโฟลเดอร์งาน worktree preview server และติดตาม PR แต่หน้าตาเป็นของ developer ฝังหรือสั่งจากแอปอื่นไม่ได้ และไม่รู้เรื่องจอง งานชน รีวิวภาพ
- **Claude Code บนเว็บ** ใช้กับ Bedrock และ gateway ไม่ได้ บริษัทจึงน่าจะใช้ไม่ได้
- สรุป: ใช้เป็นทางสำรองได้ แต่ Loom ต้องมี UI ของตัวเองบน Agent SDK

## 4. โครงที่เสนอ

```
designer
  └─ Loom แอป Electron
       ├─ หน้าต่าง: Angular + spartan/ui (ทำแล้ว)
       └─ main process (Node) คุยกับหน้าต่างผ่าน preload/IPC
            ├─ Claude Agent SDK → claude → gateway บริษัท → Bedrock
            ├─ git: worktree ต่อคนต่องาน, branch loom/<งาน>/<คน>, push ด้วย token GHES
            ├─ checks: รัน audit ของ repo ในเครื่องก่อน push
            ├─ CI: อ่านสถานะ checks ของ PR จาก GHES API มาแสดง
            └─ preview: รัน dev server ของ worktree แล้วเปิดในแผงของ Loom
```

ติดตั้งสำหรับ designer (เป้า: ทำครั้งเดียว)
1. มี git, Node, Claude Code (login gateway ครั้งเดียว) ซึ่งเครื่องบริษัทมีอยู่แล้วเป็นส่วนใหญ่
2. ลง Loom เป็นแอป .dmg (ยังไม่ได้ทำตัวห่อ ตอนนี้เปิดด้วย `npm run app` ใน `console/`)
3. ครั้งแรกที่เปิด `loom doctor` ตรวจ git, license Xcode, token GHES, login Claude, Node แล้วบอกวิธีแก้เป็นภาษาคน (หน้า Check machine ที่มีแล้ว)

## 5. CI/CD กับ GitHub

- **repo บริษัท:** ไม่ต้องสร้าง CI ใหม่ ใช้ของที่มี Loom ทำแค่ push branch เปิด PR (`gh` กับ `GH_HOST=github.developer.allianz.io`) แล้ว PR จะได้ Claude review อัตโนมัติจาก workflow เดิม Loom ดึงผลมาแสดงในแผงขวา ถ้าอยากให้ Claude ตรวจกฎของ designer ใน CI ด้วย ให้เพิ่ม workflow แบบเดียวกับ `ci-claude-review.yaml` (runner, OIDC role, action pin SHA เหมือนเดิม) ต้องผ่านเจ้าของ repo
- **prototype บน github.com:** ไม่มี CI ต่อไป (Nexus) Loom รัน `npm run pre-commit` ในเครื่องแทน และนับเป็นด่านตรวจ

## 6. Demo environment สามระดับ

1. **ดูเองระหว่างทำ:** Loom รัน dev server ของ worktree นั้น แล้วเปิดในแผงของ Loom ไม่ต้องรอใคร (แบบเดียวกับ preview ของ Claude desktop)
2. **ส่งให้คนอื่นดู:** build แบบ static แล้วขึ้นลิงก์ที่ไม่เปลี่ยน (vN ที่แช่แข็ง) prototype ส่วนตัวใช้ GitHub Pages แบบที่ทำอยู่ ส่วนโค้ดบริษัท ห้ามขึ้น github.com หรือ Pages ส่วนตัว ต้องหาที่ภายใน (GHES Pages หรือ hosting ภายใน ยังไม่ได้ตรวจว่าเปิดไหม)
3. **environment ของทีม (dev, test, preprod):** ใช้ CD เดิมผ่าน Helm ทีม dev เป็นคนกด Loom แสดงแค่ลิงก์และเวอร์ชัน ไม่ deploy เอง

## 7. ลำดับลงมือ

1. Spike หนึ่งวัน: เรียก `query()` ใน main process ของ Electron บน prototype repo, แสดงข้อความสดในแผงขวา, ปุ่มอนุญาตจาก `canUseTool` และยืนยันว่า login gateway ใช้ได้โดยไม่มี API key
2. ต่อ git: worktree ต่องาน, Claim = สร้าง branch, Send for review = push + เปิด PR
3. preview ในแอป (ระดับ 1)
4. อ่านสถานะ CI ของ PR จาก GHES
5. ห่อเป็นแอปเดสก์ท็อป และคำสั่งติดตั้งเดียว

## 8. ยังไม่รู้ ต้องยืนยัน

- gateway ของบริษัทใช้กับ Agent SDK ได้จริงไหม (ลองใน spike)
- ทีม GenAI อนุญาตให้แจกเครื่องมือที่สร้างบน Agent SDK ให้ designer ไหม
- GHES เปิด Pages หรือมี hosting ภายในสำหรับลิงก์ demo ไหม
- designer มีสิทธิ์ push branch และเปิด PR ใน repo บริษัทไหม
