# DATABASE_SCHEMA — PK Christmas 2026

ฐานข้อมูล: Google Sheets เดิม `13dvCcgFGYNBkveHeg-hy9PudP1qKhmoW9ScnhLk6VII` (ห้ามสร้างใหม่)

แหล่งความจริงของโครงสร้างคือ `SCHEMA` ใน `apps-script/Database.gs` — ไฟล์นี้สร้างจากโค้ดนั้น

## ประวัติเวอร์ชัน

| เวอร์ชัน | การเปลี่ยนแปลง |
|---|---|
| 1 | โครงสร้างเริ่มต้น 26 ชีต (Phase 1) |
| 2 | `Registrations` เพิ่ม `registrationCode`, `statusNote` (Phase 2) |
| 3 | `Competitions` เพิ่ม `competitionCode` (รหัสที่แอดมินกำหนด เช่น C01), `judgingCriteria` (เกณฑ์การตัดสินแยกจากกติกา) (Phase 3) |

อัปเดตโค้ดแล้วรัน `migrateDatabase()` หรือ `setup()` ทุกครั้ง

## หมายเหตุ Phase 4 (ไม่มีการเปลี่ยนโครงสร้างชีต)

- `ScoreSubmissions.revision` = clientRevision ล่าสุดที่ยอมรับ (เพิ่มขึ้นเสมอ) · `requestId` = คำขอล่าสุด (กันซ้ำ) · `submissionStatus`: `draft` / `submitted`
- `ScoreDetails.score` ว่าง = ยังไม่ให้คะแนน (ไม่ใช่ 0)
- `ScoringCriteria.status`: `draft` / `active` / `archived` / `deleted` · แต่ละเวอร์ชันมี criterionId ใหม่
- `GlobalJudgeFinalSubmissions.finalStatus`: `preparing` / `committed` / `failed` / `unlocked` · 1 แถวต่อการส่ง 1 ครั้ง (ไม่แยกรายระดับชั้น)
- `JudgeAssignments`: 1 แถวต่อกรรมการต่อระดับชั้น (`contestantId` ว่าง = ทุกคนในระดับชั้น) · `assignmentGroupId` = judgeId
- `Judges.tokenHash` = SHA-256 ของ Token (ไม่เก็บ Token จริง)
- `RankingSnapshots.rankingStatus` = `official` (สร้างเมื่อยืนยันผล) · `Results.sourceType` = `fashion_ranking`

## หลักการ

- Primary Key เป็น UUID (`Utilities.getUuid()`) ไม่ใช้หมายเลขแถว
- วันเวลาเก็บเป็น ISO 8601 พร้อม offset `+07:00` เช่น `2026-12-24T08:00:00+07:00`
- Boolean เก็บเป็นข้อความ `TRUE` / `FALSE`; Array/Object เก็บเป็น JSON string
- คอลัมน์ที่ระบบสร้างตั้งรูปแบบเป็น Plain text (กัน Sheets แปลงวันที่/เบอร์โทรเอง)
- ข้อความที่ขึ้นต้นด้วย `= + - @` ถูกบันทึกเป็นข้อความ (กัน Formula Injection)
- ไม่ลบแถวที่มีความสัมพันธ์ ใช้ `status` (inactive / archived / cancelled) แทน
- `initializeDatabase()` เพิ่มเฉพาะชีต/คอลัมน์ที่ขาดไว้ท้ายสุด ไม่ลบ ไม่ย้าย ไม่เขียนทับ; ชีตชื่อซ้ำที่มีข้อมูลไม่ตรงโครงสร้างเลยจะไม่ถูกแตะและรายงานเป็นคำเตือน
- การเปลี่ยนโครงสร้างในอนาคตเพิ่มเป็น migration ใหม่ใน `MIGRATIONS` แล้วรัน `migrateDatabase()`

## Script Properties ที่ระบบใช้

| Key | ความหมาย |
|---|---|
| `DB_SCHEMA_VERSION` | เวอร์ชันโครงสร้างล่าสุดที่ migrate แล้ว |
| `DB_INITIALIZED_AT` | เวลาที่รัน initializeDatabase ล่าสุด |
| `STRUCTURE_SEEDED` | สร้างข้อมูลห้องเรียนเริ่มต้นแล้ว (ไม่สร้างซ้ำแม้แอดมินแก้ไข) |
| `SAMPLE_SEEDED` | ใช้เฉพาะ Dev server/ทดสอบ (ไม่มีในระบบจริง) |
| `ADMIN_CRED_<adminId>` | `{salt, hash, iterations, mustChange}` ของรหัสผ่านแอดมิน |
| `CRITERIA_DRAFT_V_<divisionId>` | เลขเวอร์ชันของฉบับร่างเกณฑ์ที่ยังไม่มีเกณฑ์ (Phase 4) |
| `CEREMONY_TOKENS` | รายการลิงก์เวที `[{id, hash, label, createdAt, expiresAt}]` (Phase 5) |
| `STORAGE_ROOT`, `FOLDER_*` | Folder ID ใน Google Drive จาก `setupStorage()` |

## ชีตทั้งหมด (26 ชีต)

### Settings

ค่าตั้งค่าเว็บไซต์ (key/value) — ค่าเริ่มต้นเพิ่มเฉพาะ key ที่ยังไม่มี

| # | Column |
|---|---|
| 1 | `key` |
| 2 | `value` |
| 3 | `description` |
| 4 | `updatedAt` |

### Admins

บัญชีแอดมิน (ไม่มีรหัสผ่านในชีต — Hash+Salt อยู่ใน Script Properties `ADMIN_CRED_<adminId>`)

| # | Column |
|---|---|
| 1 | `adminId` |
| 2 | `username` |
| 3 | `role` |
| 4 | `status` |
| 5 | `createdAt` |
| 6 | `updatedAt` |

### EducationLevels

ช่วงชั้น (ม.ต้น / ม.ปลาย)

| # | Column |
|---|---|
| 1 | `educationLevelId` |
| 2 | `nameTH` |
| 3 | `nameEN` |
| 4 | `sortOrder` |
| 5 | `status` |

### GradeLevels

ระดับชั้น ม.1–ม.6

| # | Column |
|---|---|
| 1 | `gradeId` |
| 2 | `educationLevelId` |
| 3 | `gradeName` |
| 4 | `sortOrder` |
| 5 | `status` |

### Classrooms

ห้องเรียน (เริ่มต้น 15 ห้อง)

| # | Column |
|---|---|
| 1 | `classroomId` |
| 2 | `gradeId` |
| 3 | `classroomName` |
| 4 | `roomNumber` |
| 5 | `sortOrder` |
| 6 | `status` |

### Competitions

รายการแข่งขัน — status: draft | published | archived; competitionType: individual | team

| # | Column |
|---|---|
| 1 | `competitionId` |
| 2 | `nameTH` |
| 3 | `nameEN` |
| 4 | `category` |
| 5 | `competitionType` |
| 6 | `minMembers` |
| 7 | `maxMembers` |
| 8 | `rules` |
| 9 | `attachmentUrl` |
| 10 | `coverImageUrl` |
| 11 | `coordinator` |
| 12 | `contactInfo` |
| 13 | `maxCompetitionsPerStudent` |
| 14 | `status` |
| 15 | `sortOrder` |
| 16 | `createdAt` |
| 17 | `updatedAt` |
| 18 | `competitionCode` | (v3) |
| 19 | `judgingCriteria` | (v3) |

### CompetitionDivisions

แยกช่วงชั้นภายใต้ Competition เดียว — allowedGradeIds เป็น JSON array

| # | Column |
|---|---|
| 1 | `divisionId` |
| 2 | `competitionId` |
| 3 | `educationLevelId` |
| 4 | `allowedGradeIds` |
| 5 | `maxEntries` |
| 6 | `maxEntriesPerClassroom` |
| 7 | `registrationStart` |
| 8 | `registrationEnd` |
| 9 | `competitionStart` |
| 10 | `competitionEnd` |
| 11 | `location` |
| 12 | `rulesOverride` |
| 13 | `status` |

### CompetitionEligibility

เงื่อนไขคละชั้น/ห้อง (มี version) — allowMixedEducationLevels = FALSE เสมอ

| # | Column |
|---|---|
| 1 | `eligibilityId` |
| 2 | `competitionId` |
| 3 | `divisionId` |
| 4 | `allowMixedGrades` |
| 5 | `allowMixedClassrooms` |
| 6 | `allowMixedEducationLevels` |
| 7 | `minMembers` |
| 8 | `maxMembers` |
| 9 | `version` |
| 10 | `updatedAt` |

### Registrations

ใบสมัคร — status: pending | confirmed | needs_fix | cancelled

| # | Column | หมายเหตุ |
|---|---|---|
| 1 | `registrationId` |
| 2 | `competitionId` |
| 3 | `divisionId` |
| 4 | `educationLevelId` |
| 5 | `teamName` |
| 6 | `contactName` |
| 7 | `contactPhone` |
| 8 | `contactEmail` |
| 9 | `eligibilityVersion` |
| 10 | `status` |
| 11 | `submittedAt` |
| 12 | `updatedAt` |
| 13 | `registrationCode` | (v2) รหัสการสมัครที่แสดงให้ผู้สมัคร เช่น `PKAB12CD` |
| 14 | `statusNote` | (v2) หมายเหตุจากแอดมิน เช่น เหตุผลที่ "ต้องแก้ไข" |

### Participants

ผู้เข้าแข่งขันรายคนของแต่ละใบสมัคร — status: `active` / `replaced` (ถูกเปลี่ยนตัว เก็บเป็นประวัติ) / `cancelled`

| # | Column |
|---|---|
| 1 | `participantId` |
| 2 | `registrationId` |
| 3 | `studentName` |
| 4 | `educationLevelId` |
| 5 | `gradeId` |
| 6 | `classroomId` |
| 7 | `memberOrder` |
| 8 | `status` |
| 9 | `createdAt` |
| 10 | `updatedAt` |

### Announcements

ข่าวประชาสัมพันธ์ (วันเผยแพร่แยกจากวันกิจกรรม)

| # | Column |
|---|---|
| 1 | `announcementId` |
| 2 | `title` |
| 3 | `description` |
| 4 | `category` |
| 5 | `imageUrl` |
| 6 | `attachmentUrl` |
| 7 | `publishStart` |
| 8 | `publishEnd` |
| 9 | `eventStart` |
| 10 | `eventEnd` |
| 11 | `location` |
| 12 | `showInCalendar` |
| 13 | `calendarColor` |
| 14 | `isPinned` |
| 15 | `sortOrder` |
| 16 | `status` |
| 17 | `createdAt` |
| 18 | `updatedAt` |

### Calendar

กิจกรรมที่เพิ่มเอง หรือแก้ทับกิจกรรมอัตโนมัติ (sourceType + sourceId + eventType)

| # | Column |
|---|---|
| 1 | `eventId` |
| 2 | `sourceType` |
| 3 | `sourceId` |
| 4 | `title` |
| 5 | `description` |
| 6 | `eventStart` |
| 7 | `eventEnd` |
| 8 | `location` |
| 9 | `eventType` |
| 10 | `color` |
| 11 | `status` |

### AwardTypes

ประเภทรางวัลต่อ Division — สร้างค่าเริ่มต้นอัตโนมัติ: ชนะเลิศ(1) รองฯ1(2) รองฯ2(3) ชมเชย(4, 2 รางวัล) พิเศษ(90+) · อันดับ 1–3 รับ 1 รายการ · รางวัลพิเศษอนุญาตให้ซ้ำกับรางวัลอื่นได้

| # | Column |
|---|---|
| 1 | `awardTypeId` |
| 2 | `competitionId` |
| 3 | `divisionId` |
| 4 | `awardNameTH` |
| 5 | `awardNameEN` |
| 6 | `awardRank` |
| 7 | `maxRecipients` |
| 8 | `allowDuplicateRecipient` |
| 9 | `sortOrder` |
| 10 | `status` |

### Results

ผลรางวัลต่อ Division — publishStatus: `draft` → `finalized` → `ceremony_ready` → `published`; แถวที่ถูกแทนในร่าง = `void`; เวอร์ชันเก่าหลัง "เปิดแก้ไขผล" = `superseded` · ceremonyStatus: `ready` / `needs_review` (แก้ใบสมัครหลังยืนยันผล) · resultVersion เพิ่มทุกครั้งที่เปิดแก้ไข

| # | Column |
|---|---|
| 1 | `resultId` |
| 2 | `competitionId` |
| 3 | `divisionId` |
| 4 | `educationLevelId` |
| 5 | `registrationId` |
| 6 | `awardTypeId` |
| 7 | `awardRank` |
| 8 | `score` |
| 9 | `remark` |
| 10 | `sourceType` |
| 11 | `sourceRankingId` |
| 12 | `publishStatus` |
| 13 | `ceremonyStatus` |
| 14 | `resultVersion` |
| 15 | `finalizedAt` |
| 16 | `publishedAt` |
| 17 | `updatedAt` |

### FashionContestants

ผู้เข้าประกวด Fashion Show (อ้างอิง Registration)

| # | Column |
|---|---|
| 1 | `contestantId` |
| 2 | `registrationId` |
| 3 | `competitionId` |
| 4 | `divisionId` |
| 5 | `educationLevelId` |
| 6 | `gradeId` |
| 7 | `classroomId` |
| 8 | `contestantNumber` |
| 9 | `country` |
| 10 | `cultureName` |
| 11 | `costumeName` |
| 12 | `inspiration` |
| 13 | `photoUrl` |
| 14 | `runwayOrder` |
| 15 | `status` |
| 16 | `createdAt` |
| 17 | `updatedAt` |

### Judges

กรรมการ (Judge ID ไม่ซ้ำ, tokenHash สำหรับ Secure Link)

| # | Column |
|---|---|
| 1 | `judgeId` |
| 2 | `competitionId` |
| 3 | `judgeName` |
| 4 | `judgeNumber` |
| 5 | `tokenHash` |
| 6 | `tokenExpiry` |
| 7 | `status` |
| 8 | `createdAt` |
| 9 | `updatedAt` |

### JudgeAssignments

การมอบหมายกรรมการ ↔ ผู้เข้าประกวด/ระดับชั้น

| # | Column |
|---|---|
| 1 | `assignmentId` |
| 2 | `judgeId` |
| 3 | `competitionId` |
| 4 | `divisionId` |
| 5 | `educationLevelId` |
| 6 | `gradeId` |
| 7 | `contestantId` |
| 8 | `assignmentGroupId` |
| 9 | `status` |

### ScoringCriteria

เกณฑ์คะแนนแบบ Dynamic (มี version)

| # | Column |
|---|---|
| 1 | `criterionId` |
| 2 | `competitionId` |
| 3 | `divisionId` |
| 4 | `criterionName` |
| 5 | `description` |
| 6 | `minScore` |
| 7 | `maxScore` |
| 8 | `scoreStep` |
| 9 | `decimalPlaces` |
| 10 | `sortOrder` |
| 11 | `tieBreakPriority` |
| 12 | `version` |
| 13 | `status` |
| 14 | `createdAt` |
| 15 | `updatedAt` |

### ScoreSubmissions

คะแนนรวมต่อ judge+contestant+criteriaVersion (Upsert, revision)

| # | Column |
|---|---|
| 1 | `submissionId` |
| 2 | `competitionId` |
| 3 | `divisionId` |
| 4 | `gradeId` |
| 5 | `contestantId` |
| 6 | `judgeId` |
| 7 | `criteriaVersion` |
| 8 | `totalScore` |
| 9 | `maxTotalScore` |
| 10 | `submissionStatus` |
| 11 | `globalFinalSubmissionId` |
| 12 | `revision` |
| 13 | `requestId` |
| 14 | `lastAutoSavedAt` |
| 15 | `confirmedAt` |
| 16 | `updatedAt` |

### ScoreDetails

คะแนนรายเกณฑ์

| # | Column |
|---|---|
| 1 | `scoreDetailId` |
| 2 | `submissionId` |
| 3 | `criterionId` |
| 4 | `score` |
| 5 | `maxScore` |
| 6 | `revision` |
| 7 | `updatedAt` |

### GlobalJudgeFinalSubmissions

การส่งคะแนนครั้งสุดท้ายของกรรมการ (ครั้งเดียวครอบคลุมทุกระดับชั้น) — Preparing | Committed | Failed

| # | Column |
|---|---|
| 1 | `globalFinalSubmissionId` |
| 2 | `judgeId` |
| 3 | `competitionId` |
| 4 | `assignmentGroupId` |
| 5 | `assignedGradeIds` |
| 6 | `expectedContestantCount` |
| 7 | `completedContestantCount` |
| 8 | `finalStatus` |
| 9 | `submissionVersion` |
| 10 | `idempotencyKey` |
| 11 | `submittedAt` |
| 12 | `unlockedAt` |
| 13 | `unlockedBy` |
| 14 | `unlockReason` |
| 15 | `updatedAt` |

### FinalScoreSnapshots

Snapshot คะแนนที่ยืนยันแล้ว

| # | Column |
|---|---|
| 1 | `snapshotId` |
| 2 | `globalFinalSubmissionId` |
| 3 | `submissionId` |
| 4 | `contestantId` |
| 5 | `divisionId` |
| 6 | `gradeId` |
| 7 | `criteriaVersion` |
| 8 | `scoreRevision` |
| 9 | `totalScore` |
| 10 | `maxScore` |
| 11 | `snapshotData` |
| 12 | `createdAt` |

### RankingSnapshots

ผลจัดอันดับ (Provisional / Official)

| # | Column |
|---|---|
| 1 | `rankingId` |
| 2 | `competitionId` |
| 3 | `divisionId` |
| 4 | `educationLevelId` |
| 5 | `contestantId` |
| 6 | `totalScore` |
| 7 | `averageScore` |
| 8 | `maxScore` |
| 9 | `requiredJudgeCount` |
| 10 | `completedJudgeCount` |
| 11 | `rank` |
| 12 | `awardTypeId` |
| 13 | `rankingStatus` |
| 14 | `resultVersion` |
| 15 | `finalizedAt` |

### CeremonySettings

ตั้งค่าเวทีประกาศรางวัล

| # | Column |
|---|---|
| 1 | `ceremonyId` |
| 2 | `competitionId` |
| 3 | `divisionId` |
| 4 | `educationLevelId` |
| 5 | `announcementOrder` |
| 6 | `divisionAnnouncementOrder` |
| 7 | `showScore` |
| 8 | `showPhoto` |
| 9 | `soundEnabled` |
| 10 | `animationEnabled` |
| 11 | `accessMode` |
| 12 | `status` |
| 13 | `updatedAt` |

### Certificates

เกียรติบัตร

| # | Column |
|---|---|
| 1 | `certificateId` |
| 2 | `participantId` |
| 3 | `resultId` |
| 4 | `certificateNumber` |
| 5 | `certificateType` |
| 6 | `fileUrl` |
| 7 | `issuedAt` |
| 8 | `status` |

### AuditLogs

ประวัติการแก้ไขทุกครั้ง

| # | Column |
|---|---|
| 1 | `logId` |
| 2 | `actorId` |
| 3 | `actorType` |
| 4 | `action` |
| 5 | `targetType` |
| 6 | `targetId` |
| 7 | `oldValue` |
| 8 | `newValue` |
| 9 | `reason` |
| 10 | `timestamp` |
