# SETUP_GUIDE — ติดตั้ง PK Christmas 2026

## ติดตั้งแบบย่อ (8 ขั้นตอน)
1. แตกไฟล์ ZIP · เปิด Google Sheets ฐานข้อมูล → Share → ตั้งเป็น **Restricted**
2. ใน Sheets: **Extensions → Apps Script** → วางโค้ดทั้งหมดจาก `apps-script-single/ALL_IN_ONE.gs` ลงในไฟล์ `Code.gs` (แทนการสร้าง 21 ไฟล์) · เปิด *Show appsscript.json* ใน Project Settings แล้ววางทับด้วย `apps-script-single/appsscript.json`
3. เลือกฟังก์ชัน **`setup`** → **Run** → อนุญาตสิทธิ์ (Advanced → Go to …)
4. **Deploy → New deployment → Web app** · Execute as: **Me** · Who has access: **Anyone** → คัดลอก URL `/exec`
5. แก้ `assets/js/config.js` → `API_URL: 'URL ที่คัดลอก'` · วางโลโก้ที่ `assets/images/school-logo.png`
6. อัปโหลดทุกไฟล์ขึ้น GitHub → **Settings → Pages** → Branch `main` / `(root)` → Save
7. เปิด `https://<ชื่อผู้ใช้>.github.io/<repo>/admin/` → `admin` / `1234` → เปลี่ยนรหัสผ่านทันที
8. ตั้งค่าเว็บไซต์ → เพิ่มรายการแข่งขัน → ทดสอบสมัคร 1 ครั้ง

> แก้โค้ด Apps Script ภายหลัง: วางไฟล์ใหม่ → Run `migrateDatabase` → Deploy → Manage deployments → ✏ → **New version** (URL เดิม)

---

## รายละเอียดแต่ละขั้น

ใช้เวลาประมาณ 15–20 นาที ต้องใช้บัญชี Google ที่มีสิทธิ์ **แก้ไข** Google Sheets ฐานข้อมูล

```
GitHub Pages (หน้าเว็บ HTML/CSS/JS)
        │  fetch GET  ?action=...           (อ่านข้อมูลสาธารณะ)
        │  fetch POST text/plain JSON body   (เขียนข้อมูล / แอดมิน / กรรมการ)
        ▼
Google Apps Script Web App  (doGet / doPost → Action Router → ตรวจสิทธิ์)
        │  SpreadsheetApp / DriveApp  (สิทธิ์ของผู้ Deploy)
        ▼
Google Sheets 13dvCcgF…VII  +  Google Drive (ภาพ เอกสาร เกียรติบัตร)
```

ผู้เข้าชมไม่ได้รับสิทธิ์เข้าถึง Google Sheets โดยตรง ทุกการอ่าน/เขียนผ่าน Apps Script ที่ตรวจสิทธิ์ใน Backend

---

## ขั้นที่ 1 — เตรียม Google Sheets

1. เปิด https://docs.google.com/spreadsheets/d/13dvCcgFGYNBkveHeg-hy9PudP1qKhmoW9ScnhLk6VII/edit
2. **ปิดการแชร์แบบ "Anyone with the link"** (Share → General access → Restricted) ให้เหลือเฉพาะครูผู้ดูแล
   ลิงก์เดิมเป็น `usp=sharing` ถ้ายังเปิดให้ทุกคนแก้ไขได้ ข้อมูลส่วนบุคคลและคะแนนจะเสี่ยงรั่วไหล
3. ไม่ต้องสร้างชีตเอง ระบบจะสร้างให้ในขั้นที่ 3 (ข้อมูลเดิมที่มีอยู่จะไม่ถูกลบ)

## ขั้นที่ 2 — สร้าง Apps Script Project

1. ใน Google Sheets เมนู **Extensions → Apps Script** (Script จะผูกกับไฟล์นี้)
2. ตั้งชื่อโปรเจกต์ เช่น `PK Christmas 2026 API`
3. **Project Settings (⚙)** → ติ๊ก *Show "appsscript.json" manifest file in editor* → ตั้ง Time zone เป็น `(GMT+07:00) Bangkok`
4. สร้างไฟล์ตามโฟลเดอร์ `apps-script/` ให้ครบทุกไฟล์ (ปุ่ม + → Script) แล้ววางโค้ดทับ:

   | ไฟล์ | หน้าที่ |
   |---|---|
   | `Code.gs` | doGet/doPost, Action Router, หน้าแรก, Dashboard |
   | `Database.gs` | SCHEMA, initializeDatabase, migrateDatabase, setupStorage, Repository |
   | `Auth.gs` | Login แอดมิน, Session, เปลี่ยน/รีเซ็ตรหัสผ่าน |
   | `Settings.gs` | ค่าตั้งค่าเว็บไซต์ |
   | `Structure.gs` | ช่วงชั้น / ระดับชั้น / ห้องเรียน |
   | `Competitions.gs` | อ่านรายการแข่งขัน (Phase 3 เพิ่ม CRUD) |
   | `Announcements.gs` | อ่านข่าว (Phase 3 เพิ่ม CRUD) |
   | `Calendar.gs` | รวมกิจกรรมจากข่าว + รายการแข่งขัน + กิจกรรมที่เพิ่มเอง |
   | `Registrations.gs` | รับสมัคร, ตรวจสถานะ, ประกาศรายชื่อ, จัดการผู้สมัคร (Phase 2–3) |
   | `Results.gs` | ประกาศผล: ประเภทรางวัล, ร่าง → ยืนยัน → เวที → เผยแพร่ (Phase 3) |
   | `Uploads.gs` | อัปโหลดภาพ/PDF ไป Google Drive (Phase 3) |
   | `FashionShow.gs` | ผู้เข้าประกวด Fashion Show (Phase 4) |
   | `Judges.gs` | กรรมการ, ลิงก์/Token, การตรวจสิทธิ์กรรมการ (Phase 4) |
   | `ScoringCriteria.gs` | เกณฑ์คะแนนแบบมีเวอร์ชัน (Phase 4) |
   | `Scoring.gs` | หน้ากรรมการ + Auto-save (Phase 4) |
   | `FinalSubmission.gs` | ส่งคะแนนครั้งสุดท้าย/กู้คืน/ปลดล็อก (Phase 4) |
   | `Ranking.gs` | คะแนนสด จัดอันดับ ส่งผลเข้า Results (Phase 4) |
   | `Ceremony.gs` | เวทีประกาศรางวัล: ผลที่พร้อมขึ้นเวที, ลิงก์เฉพาะกิจ, ค่าตั้งเวที (Phase 5) |
   | `Reports.gs` | รายงาน/ส่งออก Excel·Word·PDF (Phase 6) |
   | `Certificates.gs` | เกียรติบัตร: เทมเพลต เลขที่ ตรวจสอบ (Phase 6) |
   | `Utilities.gs` | Helper: เวลา, Sanitize, Hash, Rate limit, Lock |
   | `appsscript.json` | Manifest (V8, Asia/Bangkok, Web App) |

   > ทางเลือกสำหรับผู้ใช้ CLI: `npm i -g @google/clasp` → `clasp login` → `clasp clone <scriptId>` ในโฟลเดอร์ `apps-script/` → `clasp push`

## ขั้นที่ 3 — สร้างฐานข้อมูลและพื้นที่จัดเก็บไฟล์

1. ใน Apps Script Editor เลือกฟังก์ชัน **`setup`** (อยู่ใน `Database.gs`) แล้วกด **Run**
2. ครั้งแรก Google จะขออนุญาต (Spreadsheet, Drive) → Review permissions → เลือกบัญชี → Allow
   (ถ้าเห็น "Google hasn't verified this app" ให้กด Advanced → Go to … เพราะเป็นสคริปต์ของโรงเรียนเอง)
3. เปิด **Execution log** ดูรายงาน: ชีตที่สร้าง, คอลัมน์ที่เพิ่ม, คำเตือน และ Folder ID
4. ตรวจใน Google Sheets ว่ามี 26 ชีต และ `Classrooms` มี 15 ห้อง

`setup()` = `migrateDatabase()` (รวม `initializeDatabase()`) + `setupStorage()` เรียกซ้ำได้ปลอดภัยทุกเมื่อ

> **อัปเดตเวอร์ชัน (เช่น Phase 2 → 3):** วางไฟล์ `.gs` ใหม่ทั้งหมด (Phase 3 เพิ่ม `Results.gs`, `Uploads.gs` · Phase 4 เพิ่ม `FashionShow.gs`, `Judges.gs`, `ScoringCriteria.gs`, `Scoring.gs`, `FinalSubmission.gs`, `Ranking.gs` · Phase 5 เพิ่ม `Ceremony.gs` · Phase 6 เพิ่ม `Reports.gs`, `Certificates.gs`) → รัน `migrateDatabase` → Deploy → Manage deployments → New version
> การอัปโหลดภาพต้องรัน `setupStorage()` (รวมอยู่ใน `setup()`) อย่างน้อยหนึ่งครั้ง

## ขั้นที่ 4 — Deploy เป็น Web App

1. **Deploy → New deployment** → Select type: **Web app**
2. Execute as: **Me** · Who has access: **Anyone**
   (จำเป็นเพื่อให้หน้าเว็บบน GitHub Pages เรียกได้โดยไม่ต้อง Login Google — ความปลอดภัยตรวจที่ Backend)
3. กด Deploy → คัดลอก **Web app URL** (ลงท้าย `/exec`)
4. ทดสอบ: เปิด `<URL>?action=getSystemStatus` ในเบราว์เซอร์ ต้องเห็น `"success":true` และ `"initialized":true`

> **เมื่อแก้โค้ด Apps Script:** Deploy → Manage deployments → ✏ Edit → Version: **New version** → Deploy
> URL เดิมจะยังใช้ได้ (ถ้ากด New deployment จะได้ URL ใหม่ ต้องแก้ config.js อีกครั้ง)

## ขั้นที่ 5 — ตั้งค่า Frontend

แก้ไฟล์ `assets/js/config.js` **จุดเดียว**:

```js
API_URL: 'https://script.google.com/macros/s/AKfycb..../exec',
```

ใส่โลโก้จริงของโรงเรียนที่ `assets/images/school-logo.png` (PNG พื้นหลังโปร่งใส แนะนำ 512×512)
ระหว่างที่ยังไม่มีไฟล์ ระบบแสดง `school-logo-placeholder.svg` แทนอัตโนมัติ

## ขั้นที่ 6 — Deploy GitHub Pages

1. สร้าง Repository ใหม่ใน GitHub เช่น `pk-christmas-2026` (Public หรือ Private ที่มี Pages)
2. อัปโหลดไฟล์ทั้งหมดในโฟลเดอร์ `pk-christmas-2026/` (โฟลเดอร์ `apps-script/` และ `tests/` อัปโหลดได้ ไม่มีความลับ)
3. **Settings → Pages** → Source: *Deploy from a branch* → Branch: `main` / `(root)` → Save
4. รอ 1–2 นาที เปิด `https://<username>.github.io/pk-christmas-2026/`

ทุกลิงก์ในเว็บใช้ Relative Path จึงทำงานกับ Project Site (`/<repo>/`) ได้ทันที

## ขั้นที่ 7 — ตั้งค่าแอดมินครั้งแรก

1. เปิด `…/admin/index.html` → Username `admin` / Password `1234`
2. ระบบบังคับเปลี่ยนรหัสผ่านทันที (≥ 8 ตัว มีทั้งตัวอักษรและตัวเลข) — **ก่อนเปลี่ยน แก้ไขข้อมูลใด ๆ ไม่ได้**
3. ไปที่ **ตั้งค่าเว็บไซต์** กำหนดวันจัดงาน (Countdown) สถานที่ ข้อมูลติดต่อ
4. ตรวจ **จัดการระดับชั้นและห้องเรียน** ให้ตรงกับปีการศึกษาจริง

ลืมรหัสผ่าน: Apps Script Editor → เลือก `resetAdminPassword` → Run (รีเซ็ตเป็น 1234 และบังคับเปลี่ยนใหม่)

## ขั้นที่ 8 (แนะนำ) — สำรองข้อมูลอัตโนมัติ

Apps Script → **Triggers (⏰)** → Add Trigger → function `backupDatabase` → Time-driven → Day timer
ไฟล์สำรองจะอยู่ในโฟลเดอร์ `PK Christmas 2026 — Storage/Backups`

---

## ทดสอบบนเครื่อง (ไม่บังคับ — macOS)

```bash
./tests/run-backend-tests.sh
```

```bash
python3 tests/dev-server.py --sample
```

`dev-server.py` เปิด http://localhost:8787 โดยรันโค้ด `apps-script/*.gs` จริงกับ Google Sheets จำลองในหน่วยความจำ
`--sample` ใส่ข้อมูลตัวอย่าง (รวม Fashion Show + กรรมการ 3 คนในโหมดเลือกชื่อ + ผลที่พร้อมขึ้นเวที) (ขึ้นต้น "[ตัวอย่าง]") ในฐานข้อมูลจำลอง ลบ `tests/.dev-state.json` เพื่อเริ่มใหม่ ใช้ดูหน้าเว็บก่อน Deploy เท่านั้น — **ไม่แทนการทดสอบกับ Deployment จริง**

## แก้ปัญหาที่พบบ่อย

| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| แถบเหลือง "โหมดติดตั้ง" | ยังไม่ได้ใส่ `API_URL` ใน config.js |
| "เซิร์ฟเวอร์ตอบกลับในรูปแบบที่ไม่ถูกต้อง" | Deploy ไม่ได้ตั้ง *Who has access: Anyone* หรือ URL ไม่ใช่ `/exec` |
| `DB_NOT_INITIALIZED` | ยังไม่ได้รัน `setup()` |
| แก้โค้ดแล้วไม่เปลี่ยน | ต้อง Deploy → Manage deployments → New version |
| `SERVER_BUSY` | มีคำขอพร้อมกันจำนวนมาก (LockService) ลองใหม่ได้ |
| `LOGIN_LOCKED` | Login ผิด 5 ครั้ง รอ 15 นาที |
