# PK Christmas 2026 — Competition & Event Management System

**“Give love on Christmas Day”** · โรงเรียนพิทยาลงกรณ์พิทยาคม

เว็บไซต์บริหารจัดการกิจกรรมและการแข่งขันงานคริสต์มาส
Frontend: HTML5 / CSS3 / Vanilla JS บน GitHub Pages · Backend: Google Apps Script · Database: Google Sheets (ไฟล์เดิม) · Storage: Google Drive

| เอกสาร | เนื้อหา |
|---|---|
| [SETUP_GUIDE.md](SETUP_GUIDE.md) | ติดตั้ง Sheets → Apps Script → Deploy → GitHub Pages |
| [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | โครงสร้าง 26 ชีต และหลักการจัดเก็บ |
| [API_DOCUMENTATION.md](API_DOCUMENTATION.md) | รูปแบบคำขอ/คำตอบ และรายการ action |
| [ADMIN_GUIDE.md](ADMIN_GUIDE.md) | คู่มือแอดมิน (ส่วนที่พร้อมใช้) |
| [JUDGE_GUIDE.md](JUDGE_GUIDE.md) | คู่มือกรรมการ Fashion Show |
| [CEREMONY_GUIDE.md](CEREMONY_GUIDE.md) | คู่มือเวทีประกาศรางวัล |
| [TEST_CASES.md](TEST_CASES.md) | รายการทดสอบ ผลที่ทดสอบแล้ว และสิ่งที่ต้องทดสอบจริง |

## สถาปัตยกรรม

- **หน้าเว็บสาธารณะ** เป็นไฟล์ HTML หลายหน้าที่ใช้ `main.js` ร่วมกัน (Navigation, Footer, หิมะ, Helper)
- **Admin** เป็น Single Page (`admin/dashboard.html` + `assets/js/admin.js`) ใช้ hash routing — ครบทุกเมนูในหน้าเดียว แทนการแยก 18 ไฟล์ (Spec ข้อ 35 อนุญาต)
- **Backend** ใช้ Action Router เดียว (`Code.gs`) แยก Public / Judge / Admin ตรวจสิทธิ์ทุกคำขอใน Backend
- อ่านสาธารณะใช้ `GET`, เขียนข้อมูลใช้ `POST text/plain` (Simple Request ไม่มี CORS preflight)
- ทุกข้อมูลที่แสดง (ห้องเรียน, รายการแข่งขัน, ข่าว, ปฏิทิน, สถิติ) มาจาก Google Sheets — ไม่มีการ Hardcode
- ไม่มี Mock data ใน Production: ถ้ายังไม่ได้ตั้ง `API_URL` หน้าเว็บจะแจ้ง "โหมดติดตั้ง" แทนการแสดงข้อมูลปลอม

## Progress Checklist

สัญลักษณ์: ✅ เสร็จและผ่านการทดสอบตรรกะบนเครื่อง · 🟡 เสร็จบางส่วน · ⬜ ยังไม่เริ่ม
**ยังไม่มีส่วนใดผ่านการทดสอบกับ Google Apps Script Deployment จริง** — ต้องทดสอบตาม SETUP_GUIDE ก่อนใช้งาน

### Phase 1 — Foundation ✅ (ส่งมอบรอบนี้)

- ✅ วิเคราะห์ Requirement + System Architecture
- ✅ Database Schema 26 ชีตตามข้อ 30 (`SCHEMA` ใน Database.gs)
- ✅ `initializeDatabase()` — เรียกซ้ำได้ ไม่ลบ/ไม่เขียนทับ เพิ่มเฉพาะชีต/คอลัมน์ที่ขาด ข้ามชีตที่ไม่ตรงโครงสร้างพร้อมคำเตือน
- ✅ `migrateDatabase()` — ระบบ migration ตามเวอร์ชัน
- ✅ `setupStorage()` — โฟลเดอร์ Google Drive + บันทึก Folder ID ใน Script Properties; `backupDatabase()`
- ✅ ข้อมูลเริ่มต้น: 2 ช่วงชั้น, 6 ระดับชั้น, 15 ห้องเรียน, ค่าตั้งค่าเริ่มต้น, บัญชี admin
- ✅ Action Router + Response JSON มาตรฐาน + Error codes + LockService สำหรับทุกการเขียน
- ✅ Authentication: Hash+Salt (HMAC-SHA256 ×1000) ใน Script Properties, Session Token หมดอายุ 6 ชม., ล็อกหลัง Login ผิด 5 ครั้ง, Logout, บังคับเปลี่ยนรหัส 1234 ก่อนเขียนข้อมูล, `resetAdminPassword()`
- ✅ ป้องกัน Formula Injection, XSS (escape ทุกจุดที่แสดงผล), กรอง URL ที่ไม่ใช่ https
- ✅ Design System (สี/ฟอนต์/ปุ่ม/การ์ด/Badge/Form/Modal/Skeleton/Empty/Error), Responsive, `prefers-reduced-motion`
- ✅ กราฟิก SVG ตกแต่ง (ต้นคริสต์มาส, กล่องของขวัญ, ตุ๊กตาหิมะ, ดาว, ระฆัง, ถ้วยรางวัล)
- ✅ หน้าแรก: Hero + Countdown, Current Status + NOW, Quick Access, Statistics (แยกเดี่ยว/ทีม), Latest News, Upcoming Events + Modal
- ✅ หน้าติดต่อสอบถาม (ข้อมูลจาก Settings)
- ✅ Admin: Login, Dashboard ภาพรวม + Chart, จัดการระดับชั้นและห้องเรียน, ตั้งค่าเว็บไซต์, ประวัติการแก้ไข, เปลี่ยนรหัสผ่าน, ออกจากระบบ
- ✅ Public read API สำหรับรายการแข่งขัน/ข่าว/ปฏิทิน (พร้อมให้ Phase 2 ใช้)
- ✅ เอกสาร: README, SETUP_GUIDE, DATABASE_SCHEMA, API_DOCUMENTATION, ADMIN_GUIDE, TEST_CASES
- ✅ Unit test backend (37 กรณี) + Dev preview server

### Phase 2 — Public Website ✅ (ส่งมอบรอบนี้)
- ✅ ประชาสัมพันธ์: ค้นหา, กรองประเภท, ปักหมุด, แบ่งหน้า, หน้ารายละเอียด + ไฟล์แนบ, ซ่อนข่าวหมดอายุ
- ✅ ปฏิทิน 3 มุมมอง: รายเดือน / Timeline / กิจกรรมที่กำลังจะมาถึง, สีตามประเภท, NOW, กรองประเภท, Modal รายละเอียด
- ✅ รายการแข่งขัน: Card Grid, Progress Bar ต่อช่วงชั้น, จำนวนรับ/สมัคร/เหลือ, ค้นหา + กรองช่วงชั้น/หมวดหมู่/ประเภท/สถานะ, Modal กติกา
- ✅ รับสมัคร 4 ขั้นตอน: ฟอร์ม Dynamic ตามประเภทเดี่ยว/ทีมแบบ A/B/C, เพิ่ม-ลดสมาชิก, ตรวจทั้งหน้าเว็บและ Backend, LockService, idempotencyKey กันกดซ้ำ, เก็บร่างใน sessionStorage, รหัสการสมัคร
- ✅ ตรวจสอบสถานะด้วยรหัส + ชื่อ (POST, จำกัดความถี่)
- ✅ รายชื่อผู้สมัคร: ภาพรวม → Tab ม.ต้น/ม.ปลาย, กรองระดับชั้น/ห้อง/ค้นหา/เรียง/แบ่งหน้า, ตาราง (เดี่ยว) / Team Card (ทีม), ป้ายคละชั้น/คละห้อง, นโยบายเปิดเผยชื่อ (PDPA)
- ✅ Schema v2 (`registrationCode`, `statusNote`) + migration
- ✅ Unit test เพิ่ม 41 กรณี (รวม 78) + Dev server `--sample`

### Phase 3 — Admin Management ✅ (ส่งมอบรอบนี้)
- ✅ จัดการรายการแข่งขัน: เพิ่ม/แก้/จัดลำดับ/เก็บถาวร, รหัสรายการ, ภาพปก + เอกสาร (อัปโหลด Drive), กติกา + เกณฑ์การตัดสิน, เลือกช่วงชั้นด้วย Checkbox → Division แยก ม.ต้น/ม.ปลาย ใต้รายการเดียว, ระดับชั้นที่มีสิทธิ์, จำนวนรับ/ต่อห้อง, กำหนดการ, Toggle คละระดับชั้น/คละห้อง (บังคับกติกา A/B/C อัตโนมัติ) + สรุปเงื่อนไขก่อนบันทึก, Eligibility มีเวอร์ชัน
- ✅ จัดการผู้สมัคร: ค้นหา/กรองรายการ ช่วงชั้น ระดับชั้น ห้อง สถานะ, ยืนยัน/ต้องแก้ไข(พร้อมหมายเหตุถึงผู้สมัคร)/ยกเลิก ทีละรายการและหลายรายการ, แก้ชื่อทีม/สมาชิก/เปลี่ยนตัว/ย้ายรายการ (ตรวจเงื่อนไขเดียวกับหน้าสมัคร), เพิ่มผู้สมัครเอง, ตรวจผู้สมัครซ้ำ, เตือนเมื่อมีผลรางวัลยืนยันแล้ว, Audit ทุกครั้ง
- ✅ จัดการข่าว: เพิ่ม/แก้/ลบ(soft)/ซ่อน/ปักหมุด/จัดลำดับ, อัปโหลดภาพและ PDF, วันเผยแพร่แยกจากวันกิจกรรม, แสดงในปฏิทิน, เก็บข่าวหมดอายุเข้า Archive
- ✅ จัดการปฏิทิน: เพิ่ม/แก้/ลบกิจกรรมเอง, ซ่อน/แสดงกิจกรรมอัตโนมัติจากข่าวและรายการแข่งขัน
- ✅ จัดการผล: ภาพรวมทุกรายการ/ช่วงชั้น, เลือกผู้ชนะจากผู้สมัครที่ยืนยันแล้วด้วย Searchable Dropdown, เพิ่มจำนวนชมเชย/รางวัลพิเศษ, กันเลือกซ้ำ, Draft → Finalized → Ceremony Ready → Published, เปิดแก้ไขผล = เวอร์ชันใหม่ (เก็บประวัติ), ผลที่ต้องตรวจใหม่ถูกกันจากเวที/เผยแพร่
- ✅ หน้าประกาศผลสาธารณะ: Winner Podium ทอง/เงิน/บรอนซ์ + การ์ดชมเชย/รางวัลพิเศษ, กรองรายการและช่วงชั้น, ปุ่มเวทีประกาศรางวัล
- ✅ Schema v3 + unit test เพิ่ม 69 กรณี (รวม 147)

### Phase 4 — World Culture Fashion Show ✅ (ส่งมอบรอบนี้)
- ✅ ตั้งค่า: เลือกรายการ Fashion Show, เปิด/ปิดระบบให้คะแนน, ช่วงเวลาประเมิน, โหมดกรรมการ, จำนวนชมเชย
- ✅ ผู้เข้าประกวด: ดึงจากใบสมัครที่ยืนยันแล้ว (ไม่กรอกซ้ำ, เรียกซ้ำได้, ถอนตัวอัตโนมัติเมื่อยกเลิก), หมายเลขไม่ซ้ำ, ลำดับขึ้นเวที, ประเทศ/วัฒนธรรม/ชุด/แนวคิด/ภาพ, หน้า Contestant Card สาธารณะ
- ✅ กรรมการ: Judge ID (UUID), เพิ่ม/แก้/ปิด/จัดลำดับ, ระดับชั้นที่รับผิดชอบ, Secure Link + QR Code (Token อายุจำกัด เก็บเฉพาะ Hash, ยกเลิกได้), Simple Mode พร้อมคำเตือน, ปลดล็อกพร้อมเหตุผล
- ✅ เกณฑ์คะแนน Dynamic ต่อช่วงชั้น: ไม่จำกัดจำนวน, คะแนนต่ำสุด/เต็ม/ทศนิยม/ขั้น, ลำดับ, ลำดับตัดสินคะแนนเท่ากัน, คะแนนเต็มรวมอัตโนมัติ (ไม่บังคับ 100), ฉบับร่าง → เผยแพร่เวอร์ชัน, ล็อกเมื่อมีคะแนน (เวอร์ชันใหม่ + เตือนผลกระทบ), คัดลอกระหว่างช่วงชั้น, ดูตัวอย่างแบบประเมิน
- ✅ หน้ากรรมการ: เลือกชื่อครั้งเดียว/ลิงก์, Tab ม.1–ม.6 พร้อมความคืบหน้าและสี, เลือกผู้เข้าประกวดได้ทุกคน, ช่องตัวเลขใหญ่ + ปุ่ม −/+, คะแนนรวมทันที, ตรวจคะแนน (ว่าง ≠ 0)
- ✅ Auto-save: Debounce 1 วินาที, รอ Backend ยืนยันก่อนแสดงสถานะ, สถานะ Inline 7 แบบ, Upsert ตาม Unique Key, clientRevision กันคำขอเก่าทับ, requestId กันคำขอซ้ำ
- ✅ Offline: เก็บร่างใน localStorage แยก Judge/Competition/Contestant, Retry + Backoff, Sync เมื่อกลับมาออนไลน์/รีเฟรช, ตรวจคะแนนขัดแย้งและให้กรรมการเลือก
- ✅ Global Final Submission: ปุ่มเดียวครอบคลุมทุกระดับชั้น, ตรวจครบ/รอ Sync/เวลา/เวอร์ชันเกณฑ์, Confirmation Dialog ตาม Spec, Preparing → Committed + Snapshot, กู้คืนอัตโนมัติเมื่อบันทึกไม่ครบ, Idempotency, หน้าสำเร็จ + Read-only, ปลดล็อกโดยแอดมินและเก็บประวัติทุกเวอร์ชัน
- ✅ Admin Live Scoring: Polling 8 วินาที (30 วินาทีเมื่อไม่มีการใช้งาน), Judge Progress Matrix, Scoring Matrix 5 สี + ดูคะแนนรายเกณฑ์, อันดับชั่วคราว
- ✅ จัดอันดับแยก ม.ต้น/ม.ปลาย: Provisional vs Official, คะแนนเฉลี่ย/รวม/เต็มรวม/%, Tie-break ตามลำดับเกณฑ์, Tie — รอการตัดสิน (ไม่สุ่ม), เสนอรางวัลอัตโนมัติ + รางวัลพิเศษ, Finalize → Ranking Snapshot → Results → Ceremony Ready โดยไม่กรอกซ้ำ, กดซ้ำไม่สร้างรางวัลซ้ำ, ปลดล็อกหลังยืนยันผล → ผลต้องตรวจสอบใหม่
- ✅ JUDGE_GUIDE.md + unit test เพิ่ม 87 กรณี (รวม 234)

### Phase 5 — Live Award Ceremony ✅ (ส่งมอบรอบนี้)
- ✅ เวที 16:9 รองรับ Full Screen: พื้นหลังแดงเข้ม ม่านเวที Spotlight ดาว หิมะ การ์ตูนคริสต์มาส โลโก้ ชื่องานและคำขวัญ · ชื่อรายการ/ช่วงชั้นแสดงตลอด · ตัวอักษรอิงขนาดเวที (cqw) อ่านได้จากระยะไกล
- ✅ หน้าตั้งค่าผู้ดำเนินรายการ: เลือกรายการ/ช่วงชั้น (ประกาศต่อเนื่องได้), ลำดับรางวัล (ค่าเริ่มต้น ชมเชย → 3 → 2 → 1 ปรับได้), เสียง, Animation, แสดง/ซ่อนคะแนนและภาพ
- ✅ State 1–6: ปก → ชื่อรางวัล (ซ่อนชื่อ) → เปิดชื่อเมื่อกดเท่านั้น → รอคำสั่ง → สรุปผล → ช่วงชั้นถัดไป → ปิดพิธี
- ✅ ปุ่มควบคุมครบตาม Spec + ปุ่มลัด Space/←/→/F/Esc (+ H/A/R/M/N), แถบปุ่มซ่อนเองเมื่อไม่ใช้งาน
- ✅ Animation ตามรางวัล: ชมเชย/พิเศษ = Sparkle + Fade · อันดับ 3/2 = เหรียญบรอนซ์/เงินหมุนลง · อันดับ 1 = ถ้วยทองลอยขึ้น + รัศมี + Confetti · รองรับ prefers-reduced-motion
- ✅ เสียงสังเคราะห์ด้วย Web Audio (กลองรัว ฉาบ แตร ระฆัง ปรบมือ) ไม่ใช้ไฟล์ภายนอก — ไม่มีปัญหาลิขสิทธิ์ และเริ่มหลังผู้ใช้กดปุ่ม
- ✅ ดึงผลจาก Results ตาม Competition/Division (ทั่วไป + Fashion Show พร้อมภาพ/หมายเลข) เฉพาะ Ceremony Ready/Published และไม่ needs_review · ไม่ฝังผลใน HTML
- ✅ ลิงก์เฉพาะกิจ (Token อายุจำกัด เก็บเฉพาะ Hash, ยกเลิกได้, QR) เพื่อเก็บผลเป็นความลับ · Token ถูกลบออกจาก URL ทันที
- ✅ ประกาศต่อได้เมื่ออินเทอร์เน็ตหลุด (โหลดชุดผลครั้งเดียว + preload ภาพ + cache ในแท็บ)
- ✅ เมนูแอดมิน "ตั้งค่าเวทีประกาศรางวัล" + CEREMONY_GUIDE.md + unit test เพิ่ม 27 กรณี (รวม 261)

### Phase 6 — Reports, Certificates & Hardening ✅ (ส่งมอบรอบนี้)
- ✅ รายงาน 15 ประเภทตาม Spec ข้อ 26.2 + ตัวกรองครบ 11 แบบ + ดูตัวอย่างก่อนส่งออก
- ✅ Excel (.xlsx จริง, SheetJS) แยก Worksheet ตามหัวข้อหรือรวมชีตเดียว · Word (.docx จริง, docx.js) A4 มีโลโก้ หัวกระดาษ เลขหน้า ช่องลงนาม · PDF ผ่าน Google Docs (ฟอนต์ Sarabun ภาษาไทย) · Print Preview A4
- ✅ ข้อมูลติดต่อไม่อยู่ในรายงานเว้นแต่เลือกเอง (PDPA) · รายงานทั้งหมดเฉพาะแอดมิน · บันทึก Audit ทุกครั้งที่ส่งออก
- ✅ เกียรติบัตร: เปิด/ปิดโมดูล, อัปโหลดเทมเพลต, ปรับตำแหน่ง/ขนาด/สีข้อความพร้อมตัวอย่างสด, แบบเริ่มต้นสวยงามเมื่อไม่มีเทมเพลต, เลขที่ไม่ซ้ำ (PK26-A/P-000001), ออกซ้ำได้เลขเดิม, PDF รายบุคคล/หลายใบ, ตรวจสอบสาธารณะ (verify.html), ยกเลิกรายใบ, ไม่ออกเกียรติบัตรรางวัลก่อนผลเผยแพร่ และใบเดิมไม่มีผลเมื่อผลถูกเปิดแก้ไข
- ✅ ตรวจความปลอดภัยอัตโนมัติ: ทุก Admin API ปฏิเสธเมื่อไม่มี/ปลอม Token, ทุก Judge API ปฏิเสธเมื่อไม่มีตัวตนกรรมการ, การเขียนข้อมูล/ข้อมูลส่วนบุคคลไม่รับ GET, Public API ไม่ส่งข้อมูลติดต่อผู้สมัคร/รหัสการสมัคร/Token hash
- ✅ unit test เพิ่ม 44 กรณี (รวม 305)

## สถานะโดยรวม: พัฒนาครบทั้ง 6 Phase ✅
ทดสอบตรรกะบนเครื่องผ่าน 305 กรณี และตรวจหน้าเว็บกับโค้ด Backend จริงผ่าน Dev server แล้ว
**ยังต้องทดสอบกับ Deployment จริง** ก่อนวันงาน: การเชื่อมต่อ GitHub Pages ↔ Apps Script, สิทธิ์ Google Drive/Docs, PDF ภาษาไทยจาก Google Docs, อัปโหลดไฟล์, กรรมการหลายคนพร้อมกัน, เวทีบนโปรเจกเตอร์/ลำโพงจริง (ดู TEST_CASES.md)

## ข้อจำกัดที่ทราบ

- Session เก็บใน `CacheService` (สูงสุด 6 ชม.) Google อาจล้าง Cache ก่อนกำหนดในบางกรณี → แอดมินต้อง Login ใหม่ (ไม่กระทบข้อมูล)
- Apps Script ไม่ให้ IP ของผู้เรียก การจำกัดความถี่จึงเป็นแบบต่อบัญชี/ทั้งระบบ ไม่ใช่ต่อ IP
- Apps Script มี Quota (เช่น เวลา Execution, จำนวน URL Fetch/วัน) — หน้าแรกออกแบบให้ใช้ 1 Request
- โลโก้โรงเรียนจริงยังไม่ได้แนบมา ต้องวางไฟล์ที่ `assets/images/school-logo.png`
- ไฟล์ที่อัปโหลดถูกตั้งเป็น "ทุกคนที่มีลิงก์ดูได้" เพื่อแสดงบนเว็บ — ห้ามอัปโหลดเอกสารที่มีข้อมูลส่วนบุคคล
- PDF จาก Google Docs ไม่มีเลขหน้า (ข้อจำกัดของ DocumentApp) — ใช้ Word หรือ Print Preview หากต้องการเลขหน้า · Word ใช้ฟอนต์ TH Sarabun New (ถ้าเครื่องไม่มี Word จะใช้ฟอนต์ไทยอื่นแทน)
- Excel/Word/เกียรติบัตรสร้างในเบราว์เซอร์ ต้องต่ออินเทอร์เน็ตเพื่อโหลดไลบรารีครั้งแรก
- Auto-save ใช้ LockService ทุกครั้ง เหมาะกับกรรมการประมาณ 3–10 คนพร้อมกัน (Apps Script ประมวลผลทีละคำขอ) ควรทดสอบความเร็วกับ Deployment จริงก่อนวันงาน
- เวที: ระบบเปลี่ยนเข้าเต็มจอเมื่อกด Start (บางเบราว์เซอร์/iPhone ไม่อนุญาต — กด F หรือใช้โหมดเต็มจอของเบราว์เซอร์) · ภาพผู้ได้รับรางวัลแสดงเฉพาะ Fashion Show ที่มีภาพ
- Simple Mode ไม่สามารถยืนยันตัวบุคคลได้จริง (ตาม Spec ข้อ 22) — แนะนำ Secure Link
- เบราว์เซอร์โหมดไม่ระบุตัวตนอาจไม่เก็บคะแนนร่างข้ามการปิดหน้าต่าง (ระบบแจ้งเตือนถ้าเก็บในเครื่องไม่ได้)
- ข้อมูลตัวอย่าง (`--sample`) ใช้ได้กับ Dev server เท่านั้น ห้ามกรอกลงชีตจริง
- การตรวจนักเรียนซ้ำอิงชื่อ + ระดับชั้น (ไม่มีรหัสนักเรียนตามข้อกำหนด PDPA) ชื่อสะกดต่างกันจะไม่ถูกจับว่าซ้ำ — แอดมินตรวจซ้ำได้ใน Phase 3
- กราฟิกเป็น SVG แบบ vector ไล่สี ไม่ใช่ภาพ 3D render — เปลี่ยนเป็นภาพจริงได้ที่ `assets/images/decor/`

## โครงสร้างไฟล์

```
pk-christmas-2026/
├── index.html · contact.html · news.html · calendar.html · competitions.html · registration.html · participants.html · results.html
├── fashion-show.html · judge-scoring.html · judge-review.html · award-ceremony.html · verify.html  ← ใช้งานได้ทุกหน้า
├── admin/index.html (Login) · admin/dashboard.html (SPA)
├── assets/css/  style.css · responsive.css · admin.css · judge-scoring.css · fashion-show.css · award-ceremony.css
├── assets/js/   config.js · api.js · main.js · home.js · admin.js · news.js · calendar.js · competitions.js · competition-utils.js · registration.js · participants.js · results.js · admin-competitions.js · admin-registrations.js · admin-content.js · admin-results.js · admin-fashion.js · admin-ceremony.js · admin-reports.js · admin-certificates.js · award-ceremony.js · ceremony-fx.js · fashion-show.js · judge-core.js · judge-scoring.js · judge-review.js · auto-save.js · offline-sync.js
├── assets/images/ school-logo-placeholder.svg · decor/*.svg   (+ school-logo.png ที่ต้องเพิ่ม)
├── apps-script/ Code.gs · Database.gs · Auth.gs · Settings.gs · Structure.gs · Competitions.gs · Announcements.gs · Calendar.gs · Registrations.gs · Results.gs · Uploads.gs · FashionShow.gs · Judges.gs · ScoringCriteria.gs · Scoring.gs · FinalSubmission.gs · Ranking.gs · Ceremony.gs · Reports.gs · Certificates.gs · Utilities.gs · appsscript.json
└── tests/       run-backend-tests.sh · backend.test.js · backend.phase2.test.js · backend.phase3.test.js · backend.phase4.test.js · backend.phase5.test.js · backend.phase6.test.js · sample-data.js · gas-mock.js · dev-server.py
```
