# API_DOCUMENTATION — PK Christmas 2026

Base URL: Web App URL จาก Apps Script (`…/exec`) ตั้งค่าใน `assets/js/config.js`

## รูปแบบคำขอ

| ประเภท | วิธีเรียก |
|---|---|
| Public (อ่านอย่างเดียว) | `GET <API_URL>?action=<name>&payload=<JSON ที่ encode แล้ว>&requestId=<uuid>` |
| ทุก action ที่เขียนข้อมูล / Admin / Judge | `POST <API_URL>` · Header `Content-Type: text/plain;charset=UTF-8` · Body = JSON |

```json
{ "action": "updateSettings", "payload": { "settings": { "eventVenue": "หอประชุม" } }, "token": "<admin token>", "requestId": "<uuid>" }
```

เหตุผลทางเทคนิค (ข้อ 32):
- Apps Script ไม่รองรับ CORS preflight (OPTIONS) จึงต้องเป็น *Simple Request* — ใช้ `text/plain` และไม่ส่ง Header กำหนดเอง
- Token จึงอยู่ใน Body ไม่ใช่ `Authorization` header
- Apps Script ตอบด้วย 302 ไปที่ `script.googleusercontent.com` ซึ่งมี `Access-Control-Allow-Origin: *` — `fetch` follow ให้อัตโนมัติ
- ห้ามใช้ `mode: 'no-cors'` (จะอ่าน Response ไม่ได้)
- คำขอแบบ GET ที่เรียก action ประเภท write/admin จะได้ `METHOD_NOT_ALLOWED`

## รูปแบบคำตอบ (ทุก action)

```json
{ "success": true, "message": "", "data": {}, "errorCode": null, "requestId": "…", "serverTime": "2026-12-24T08:00:00+07:00" }
```

### Error codes

| errorCode | ความหมาย |
|---|---|
| `VALIDATION_ERROR` | ข้อมูลไม่ครบ/ไม่ถูกต้อง |
| `DUPLICATE` | ข้อมูลซ้ำ |
| `NOT_FOUND` | ไม่พบข้อมูล |
| `IN_USE` | ข้อมูลถูกอ้างอิงอยู่ แก้ไขแบบนี้ไม่ได้ |
| `UNAUTHORIZED` / `SESSION_EXPIRED` | ไม่มี/หมดอายุ Token |
| `PASSWORD_CHANGE_REQUIRED` | ยังใช้รหัสผ่านเริ่มต้น ต้องเปลี่ยนก่อนเขียนข้อมูล |
| `INVALID_CREDENTIALS` · `LOGIN_LOCKED` · `RATE_LIMITED` · `WEAK_PASSWORD` | ระบบ Login |
| `METHOD_NOT_ALLOWED` | ต้องใช้ POST |
| `SERVER_BUSY` | รอ Lock ไม่ได้ ลองใหม่ |
| `NOT_IMPLEMENTED` | action อยู่ใน Spec แต่ยังไม่พัฒนา (data ระบุ Phase ใน message) |
| `UNKNOWN_ACTION` · `BAD_REQUEST` · `PAYLOAD_TOO_LARGE` · `SERVER_ERROR` · `DB_NOT_INITIALIZED` | อื่น ๆ |

---

## ✅ พร้อมใช้งานทั้งหมด (Phase 1–6)

### System / Public

| Action | Payload | คืนค่า |
|---|---|---|
| `getSystemStatus` | – | `{initialized, missingSheets, schemaVersion, storageReady, timezone}` |
| `getHomeData` | – | `{settings, statistics, announcements, currentStatus, upcomingEvents, eventColors}` — ข้อมูลหน้าแรกใน 1 request |
| `getPublicSettings` | – | settings (boolean แปลงแล้ว, ซ่อน key ส่วนตัว) |
| `getPublicStatistics` | – | `{totalCompetitions, openCompetitions, individualParticipants, individualRegistrations, teamCount, teamMembers, totalParticipants, publishedResultCompetitions, publishedResultDivisions}` |
| `getPublicAnnouncements` | `{limit?, category?, announcementId?}` | ข่าวที่อยู่ในช่วงเผยแพร่ เรียง ปักหมุด → sortOrder → ใหม่สุด |
| `getPublicCalendar` | `{from?, to?}` | `{events[], colors}` — รวม Calendar + ข่าว + Division, กันซ้ำ, มี `status` upcoming/ongoing/ended |
| `getPublicCompetitions` | `{competitionId?}` | รายการ `published` พร้อม `divisions[]` (entryCount, remaining, registrationState, eligibility) |
| `getCompetitionDivisions` | `{competitionId}` | divisions ของรายการ |
| `getCompetitionEligibility` | `{divisionId}` | `{allowMixedGrades, allowMixedClassrooms, allowMixedEducationLevels:false, minMembers, maxMembers, version}` |
| `getEducationLevels` | – | ช่วงชั้นที่ active |
| `getGradeLevels` | `{educationLevelId?}` | ระดับชั้นที่ active |
| `getClassrooms` | `{gradeId?}` | ห้องเรียนที่ active |
| `getSchoolStructure` | – | ช่วงชั้น → ระดับชั้น → ห้องเรียน แบบซ้อนกัน |

### Public — Phase 2 (รับสมัคร / รายชื่อ)

| Action | Method | Payload | คืนค่า / หมายเหตุ |
|---|---|---|---|
| `submitRegistration` | POST | `{divisionId, teamName, contactName, contactPhone?, contactEmail?, members:[{studentName, gradeId, classroomId}], idempotencyKey}` | `{duplicateRequest, registration:{registrationCode, competitionNameTH, educationLevelNameTH, teamName, members[], status, statusLabel, submittedAt}}` |
| `checkRegistrationStatus` | **POST เท่านั้น** (มีชื่อบุคคล ห้ามอยู่ใน URL) | `{registrationCode, studentName}` | สรุปใบสมัคร (ไม่มีเบอร์โทร/อีเมล) · จำกัด 10 ครั้ง/10 นาที ต่อรหัส |
| `getPublicParticipants` | GET | `{competitionId?}` | ไม่ระบุ → ภาพรวมจำนวนทุกรายการ (ไม่มีรายชื่อ); ระบุ → `{disclosure, competitions:[{..., divisions:[{entryCount, teamCount, participantCount, maxEntries, remaining, entries:[{entryNo, teamName, status, statusLabel, members:[{name, gradeId, classroomId, gradeName, classroomName}], isMixedGrades, isMixedClassrooms}]}]}]}` |
| `getParticipantsByDivision` | GET | `{divisionId}` | `{disclosure, competition, division}` |

**ลำดับการตรวจของ `submitRegistration` (ทั้งหมดภายใต้ LockService):**
module_registration เปิด → rate limit → idempotencyKey (กดซ้ำได้ใบเดิม) → Division/Competition เผยแพร่ → อยู่ในช่วงรับสมัคร →
จำนวนสมาชิก → ชื่อ–นามสกุล → ระดับชั้นอยู่ในช่วงชั้นและ allowedGradeIds → ห้องตรงกับระดับชั้น → เงื่อนไขคละ (A/B/C, ห้ามคละ ม.ต้น/ม.ปลาย) →
ผู้ติดต่อ → จำนวนรับต่อ Division (`FULL`) → ชื่อทีมซ้ำ → จำนวนต่อห้อง → นักเรียนสมัครรายการเดียวกันซ้ำ → `maxCompetitionsPerStudent`

- การเทียบนักเรียนซ้ำใช้ ชื่อ (ตัดคำนำหน้า/ช่องว่างซ้ำ/ตัวพิมพ์) + ระดับชั้น
- ทีมคละห้องนับโควตา "ต่อห้อง" ให้ทุกห้องที่มีสมาชิก
- สถานะเริ่มต้น `pending` หรือ `confirmed` ตาม Settings `registrationAutoConfirm`
- `participantDisclosure`: `full` ชื่อเต็ม · `initial` นามสกุลย่อ (เช่น "สมหญิง เจ.") · `hidden` ส่งเฉพาะจำนวน
- Error codes เพิ่มเติม: `FULL`, `REGISTRATION_NOT_OPEN`, `REGISTRATION_CLOSED`, `MODULE_DISABLED` · `VALIDATION_ERROR` มี `data.errors[]` ครบทุกข้อ

### Admin (POST + token)

| Action | Payload | หมายเหตุ |
|---|---|---|
| `adminLogin` | `{username, password}` | คืน `{token, expiresAt, admin, mustChangePassword}` · ผิด 5 ครั้งล็อก 15 นาที |
| `adminLogout` | – | ลบ session |
| `getAdminSession` | – | ตรวจ token + สถานะต้องเปลี่ยนรหัส |
| `changeAdminPassword` | `{currentPassword, newPassword}` | ≥ 8 ตัว มีตัวอักษรและตัวเลข |
| `getAdminDashboard` | – | สถิติ, จำนวนต่าง ๆ, ความพร้อมระบบ, Audit ล่าสุด |
| `getAdminSettings` | – | `{values, definitions}` |
| `updateSettings` | `{settings: {key: value}}` | อนุญาตเฉพาะ key ที่กำหนดใน `DEFAULT_SETTINGS` |
| `getAdminStructure` | – | โครงสร้างรวม inactive |
| `updateEducationLevels` | `{items:[{educationLevelId?, nameTH, nameEN, sortOrder, status}]}` | ไม่มี id = เพิ่มใหม่ |
| `updateGradeLevels` | `{items:[{gradeId?, educationLevelId, gradeName, sortOrder, status}]}` | ย้ายช่วงชั้นไม่ได้ถ้ามีผู้สมัครแล้ว |
| `updateClassrooms` | `{items:[{classroomId?, gradeId, classroomName, roomNumber, sortOrder, status}]}` | ชื่อห้องห้ามซ้ำในระดับชั้นเดียวกัน |
| `getAuditLogs` | `{page, pageSize, action?, actorType?, search?}` | ใหม่สุดก่อน + รายชื่อ action สำหรับตัวกรอง |

ทุก action ที่เขียนข้อมูลทำงานภายใต้ `LockService` และบันทึก `AuditLogs`

### Public — Phase 3 (ประกาศผล)

| Action | Payload | คืนค่า |
|---|---|---|
| `getPublishedResults` | `{competitionId?}` | `{showScore, competitions:[{nameTH, divisions:[{educationLevelNameTH, publishedAt, awards:[{awardNameTH, awardNameEN, awardRank, winners:[{teamName, score|null, members:[{name, gradeName, classroomName}]}]}]}]}]}` — เฉพาะ `published`, ไม่มี registrationId/ข้อมูลติดต่อ, ชื่อตาม `participantDisclosure` (hidden → นามสกุลย่อ) |
| `getResultsByDivision` | `{divisionId}` | รูปแบบเดียวกัน กรองช่วงชั้นเดียว |

### Admin — Phase 3 (POST + token, ต้องเปลี่ยนรหัสเริ่มต้นแล้วสำหรับการเขียน)

| กลุ่ม | Action | Payload หลัก | หมายเหตุ |
|---|---|---|---|
| รายการแข่งขัน | `getAdminCompetitions` | `{includeArchived?}` | รวม draft/archived, Division ทุกสถานะ, eligibility, จำนวนผู้สมัคร |
| | `createCompetition` | `{competition:{competitionCode, nameTH, nameEN, category, competitionType, minMembers, maxMembers, rules, judgingCriteria, attachmentUrl, coverImageUrl, coordinator, contactInfo, maxCompetitionsPerStudent, status, sortOrder}, divisions:[{educationLevelId, allowedGradeIds[], maxEntries, maxEntriesPerClassroom, registrationStart/End, competitionStart/End, location, rulesOverride, status, allowMixedGrades, allowMixedClassrooms, minMembers?, maxMembers?}]}` | เลือก 2 ช่วงชั้น = 2 Division ใต้ Competition เดียว |
| | `updateCompetition` | `{competitionId, competition, divisions[] (มี divisionId = แก้, ไม่มี = เพิ่ม, status inactive = ปิด)}` | เปลี่ยนเดี่ยว/ทีมไม่ได้เมื่อมีผู้สมัคร · ลดจำนวนรับต่ำกว่าผู้สมัครไม่ได้ |
| | `archiveCompetition` | `{competitionId, archive: true|false, reason}` | ไม่ลบ |
| | `createCompetitionDivision` / `updateCompetitionDivision` | `{competitionId, division}` / `{divisionId, division}` | |
| | `updateCompetitionEligibility` | `{divisionId, allowMixedGrades, allowMixedClassrooms, minMembers?, maxMembers?}` | เปลี่ยนเงื่อนไข = สร้าง version ใหม่ (เก็บเวอร์ชันเดิม) |
| ผู้สมัคร | `getAdminRegistrations` | `{competitionId?, divisionId?, status?, gradeId?, classroomId?, search?, page, pageSize}` | รวมข้อมูลติดต่อ, `hasLockedResult`, จำนวนตามสถานะ |
| | `adminCreateRegistration` | เหมือน submitRegistration + `status` | ไม่จำกัดช่วงเวลารับสมัคร แต่ตรวจจำนวนรับ/ซ้ำ/คละชั้น |
| | `updateRegistration` | `{registrationId, divisionId?, teamName?, members?[{participantId?,...}], contact*, status?, statusNote?, acknowledgeResults?, reason}` | แก้สมาชิก/ทีม/ย้ายรายการต้องมี `reason` · `needs_fix` ต้องมี note · มีผลยืนยันแล้ว → `RESULT_EXISTS` จนกว่าจะส่ง `acknowledgeResults: true` แล้วผลถูกตั้ง `needs_review` |
| | `replaceParticipant` | `{registrationId, participantId, studentName, gradeId, classroomId, reason}` | Participant เดิม → `replaced` |
| | `bulkUpdateRegistrations` | `{registrationIds[], status, statusNote?}` | คืน `{updated, failed[]}` |
| | `getDuplicateReport` | `{competitionId?}` | ชื่อซ้ำในรายการเดียวกัน / ชื่อเดียวกันต่างระดับชั้น |
| ข่าว | `getAdminAnnouncements`, `createAnnouncement`, `updateAnnouncement` | `{announcement:{title, description, category, imageUrl, attachmentUrl, publishStart/End, eventStart/End, location, showInCalendar, calendarColor, isPinned, sortOrder, status}}` หรือ `{announcementId, status|isPinned}` | status: active/hidden/archived/deleted(soft) |
| | `reorderAnnouncements` · `archiveExpiredAnnouncements` | `{order:[ids]}` · – | |
| ปฏิทิน | `getAdminCalendar` | – | `{manual[], generated[] (มี hidden), colors}` |
| | `createCalendarEvent` · `updateCalendarEvent` | `{event:{...}}` · `{eventId, event|status}` หรือ `{sourceType, sourceId, eventType, hidden}` | ซ่อน/แสดงกิจกรรมอัตโนมัติด้วยแถว override |
| ไฟล์ | `uploadImage` | `{purpose: announcements|competitions|contestants|settings, fileName, mimeType, base64}` | ≤ 5 MB, ตรวจ magic bytes, SVG ห้ามมี script, ตั้งสิทธิ์ "ทุกคนที่มีลิงก์ดูได้" → คืน `url` |
| ผล | `getResultsOverview` · `getResultsEditor` | – · `{divisionId}` | Editor สร้างประเภทรางวัลเริ่มต้นถ้ายังไม่มี และคืนผู้สมัครที่ยืนยันแล้วเป็นตัวเลือก |
| | `saveResultDraft` | `{divisionId, awardTypes?[{awardTypeId|tempId, awardNameTH, awardNameEN, awardRank, maxRecipients, allowDuplicateRecipient}], entries:[{awardTypeId, registrationId, score?, remark?}]}` | ตรวจ: ผู้ชนะอยู่ใน Division และยืนยันแล้ว, ไม่เกินจำนวนรางวัล, ไม่ซ้ำในรางวัลที่ห้ามซ้ำ |
| | `finalizeResultsByDivision` → `enableCeremonyResults` → `publishResults` | `{divisionId}` | ต้องมีผู้ชนะเลิศ · `needs_review` ห้ามไปเวที/เผยแพร่ |
| | `reopenResults` | `{divisionId, reason}` | สร้างเวอร์ชันใหม่ (draft) เวอร์ชันเดิม → superseded และหายจากหน้าสาธารณะจนกว่าจะเผยแพร่ใหม่ |

### Fashion Show — Phase 4

**Judge API** — POST, body มี `judge: { token }` (Secure Link) หรือ `judge: { judgeId }` (Simple Mode เท่านั้น) แทน `token` ของแอดมิน

| Action | Payload | หมายเหตุ |
|---|---|---|
| `getAvailableJudges` (public GET) | – | Simple Mode คืนรายชื่อ, Secure Mode คืน `[]` |
| `validateJudgeAccess` | – | ข้อมูลกรรมการ |
| `getJudgeAssignments` | – | **ทุกอย่างใน 1 คำขอ**: judge, judging window, grades, contestants, criteria (ต่อ Division), scores (ของตนเท่านั้น), gradeProgress, globalProgress, finalSubmission · กู้คืน Final Submission ที่ค้าง |
| `getAssignedGrades` · `getContestantsByGrade {gradeId}` · `getScoringCriteria` · `getAllDraftScores` · `getJudgeDraftScores {contestantId?}` · `getJudgeGradeProgress` · `getGlobalJudgeProgress` | | มุมมองย่อยของข้อมูลเดียวกัน |
| `autoSaveScore` | `{contestantId, criteriaVersion, scores:{criterionId: number|null}, clientRevision, requestId}` | คืน `{accepted, stale, duplicate, submission}` · `clientRevision ≤ revision เดิม` → stale (ไม่ทับ) · `requestId` เดิม → duplicate · null = ยังไม่ให้คะแนน |
| `validateGlobalFinalSubmission` | – | `{ok, issues[], missing[{gradeName, contestantNumber, studentName, missingCriteria[]}], gradeProgress, global, expectedContestantCount, gradeCount}` |
| `submitAllGradeScores` | `{idempotencyKey, clientPendingCount}` | ครั้งเดียวทุกระดับชั้น · `PENDING_SYNC` / `INCOMPLETE` / `ALREADY_SUBMITTED` · คืน receipt |
| `getGlobalFinalSubmissionStatus` | – | สถานะ + ประวัติทุกเวอร์ชัน |

**Public:** `getFashionContestants` (GET) — Contestant Card ไม่มีข้อมูลติดต่อ/รหัสการสมัคร

**Admin:**

| กลุ่ม | Actions |
|---|---|
| ผู้เข้าประกวด | `getAdminFashionContestants`, `syncFashionContestants`, `updateFashionContestant {contestantId, contestant}`, `reorderRunway {order[]}` |
| กรรมการ | `getAdminJudges`, `createJudge {judgeName, judgeNumber?, status, assignedGradeIds[]}`, `updateJudge`, `updateJudgeAssignments {judgeId, gradeIds[]}`, `generateJudgeToken {judgeId, expiresHours}` (คืน token ครั้งเดียว), `revokeJudgeToken` |
| เกณฑ์ | `getAdminCriteria {divisionId}`, `createScoringCriterion`, `updateScoringCriterion` (เฉพาะร่าง; `status:'deleted'` = ลบ), `createCriteriaDraft`, `reorderScoringCriteria`, `copyCriteriaToDivision {fromDivisionId, toDivisionId}`, `publishCriteriaVersion {divisionId, confirmImpact?}` (`CRITERIA_IN_USE` / `JUDGE_SUBMITTED`), `discardCriteriaDraft` |
| คะแนนสด | `getLiveScores {divisionId?, gradeId?}`, `getLiveScoresByGrade`, `getLiveScoresByDivision`, `getGlobalJudgeSubmissionProgress`, `unlockGlobalJudgeSubmission {judgeId, reason}` |
| จัดอันดับ | `calculateProvisionalRanking`, `calculateOfficialRanking {tieBreakOrder?}`, `calculateRankingByDivision {divisionId, mode}`, `finalizeFashionRanking {divisionId, tieBreakOrder?, specialAwards?[{awardNameTH, awardNameEN, contestantId}], enableCeremony?}` (`RANKING_NOT_READY` / `TIE_UNRESOLVED` / `RESULT_LOCKED`) |

Settings ใหม่: `fashionCompetitionId`, `judgingOpen`, `judgingStart`, `judgingEnd`, `fashionHonorableCount`

Error codes เพิ่มเติม (Phase 4): `FASHION_NOT_CONFIGURED`, `JUDGE_TOKEN_INVALID`, `JUDGE_TOKEN_EXPIRED`, `JUDGE_SECURE_REQUIRED`, `JUDGE_UNAUTHORIZED`, `JUDGING_CLOSED`, `SCORES_LOCKED`, `NOT_ASSIGNED`, `CRITERIA_NOT_READY`, `CRITERIA_CHANGED`, `CRITERIA_LOCKED`, `INVALID_SCORE`, `PENDING_SYNC`, `INCOMPLETE`, `ALREADY_SUBMITTED`, `JUDGE_SUBMITTED`

### Live Award Ceremony — Phase 5

| Action | Access | Payload | หมายเหตุ |
|---|---|---|---|
| `getCeremonyResults` | public (**POST เท่านั้น**) | `{token?, divisionIds?[]}` | คืน `{access, event, loadedAt, divisions:[{divisionId, competitionNameTH/EN, educationLevelNameTH/EN, resultStatus, settings:{announcementOrder[], showScore, showPhoto, soundEnabled, animationEnabled}, awards:[{awardNameTH, awardNameEN, awardRank, group: 1/2/3/honorable/special, winners:[{teamName, members[{name, classroomName}], score?, photoUrl?, contestantNumber?, country?}]}]}]}` · เฉพาะ ceremony_ready/published ที่ไม่ needs_review · ไม่มี registrationId/ข้อมูลติดต่อ · `ceremonyAccessMode=token` ต้องส่ง token |
| `getCeremonySettings` | admin | – | ทุกช่วงชั้น + สถานะพร้อมขึ้นเวที + ค่าเวที + รายการลิงก์ |
| `updateCeremonySettings` | admin | `{divisionId, announcementOrder:'honorable,3,2,1', showScore, showPhoto, soundEnabled, animationEnabled}` | ลำดับที่ไม่ถูกต้องถูกตัดทิ้ง; รางวัลพิเศษที่ไม่ได้จัดลำดับจะประกาศก่อน |
| `generateCeremonyToken` | admin | `{label, expiresHours}` | คืน token ครั้งเดียว + `path` (`award-ceremony.html?ct=…`) · เก็บเฉพาะ SHA-256 ใน Script Properties |
| `revokeCeremonyToken` | admin | `{id?}` | ไม่ระบุ id = ยกเลิกทั้งหมด |

Error codes (Phase 5): `CEREMONY_TOKEN_REQUIRED`, `CEREMONY_TOKEN_INVALID`, `CEREMONY_TOKEN_EXPIRED`

### Reports & Certificates — Phase 6

| Action | Access | Payload | หมายเหตุ |
|---|---|---|---|
| `getReportCatalog` | admin | – | 15 ประเภท: registrations, byDivision, byClassroom, teams, signin, summary, judges, judgeForm, scoresByJudge, scoresByCriterion, scoreTotals, scoresByGrade, ranking, winners, full |
| `exportReport` | admin | `{reportType, filters:{competitionId, divisionId, educationLevelId, gradeId, classroomId, competitionType, mixedGrades, mixedClassrooms, status, awardGroup, judgeId, finalStatus, includeContact, includeUnpublished, provisional}, format?: 'pdf'}` | คืน `{title, subtitle, header, generatedAtText, sections:[{name, columns, rows, note?, signature?}], signatures}` · `format:'pdf'` คืน `{fileName, mimeType, base64}` (Google Docs → PDF, ลบไฟล์ชั่วคราว) |
| `getCertificateAdmin` | admin | `{divisionId?, type?}` | เทมเพลต + ช่วงชั้น + ผู้มีสิทธิ์ (พร้อมเลขที่ที่ออกแล้ว) |
| `saveCertificateTemplate` | admin | `{template:{fileId, title, issueDateText, signers[], fields:{name/award/competition/level/date/number:{x,y,size,color,align,weight,show}}}}` | ค่านอกช่วงถูกปรับให้อยู่ในขอบเขต |
| `getCertificateTemplateImage` | admin | – | `{dataUrl}` (เลี่ยง CORS ตอนวาด canvas) |
| `generateCertificate` | admin | `{divisionId, type:'award'|'participation', participantIds?[]}` | ออกเลขที่ (ซ้ำได้เลขเดิม) คืนข้อมูลสำหรับวาด PDF · รางวัลต้อง published |
| `revokeCertificate` | admin | `{certificateNumber, reason}` | |
| `verifyCertificate` | public GET | `{certificateNumber}` | `{valid, name, competitionNameTH, educationLevelNameTH, awardNameTH, issuedAt, message}` |

Error codes (Phase 6): `RESULT_NOT_PUBLISHED`

Error codes เพิ่มเติม: `RESULT_EXISTS`, `RESULT_LOCKED`, `INVALID_STATE`, `NEEDS_REVIEW`, `UNSUPPORTED_FILE`, `FILE_TOO_LARGE`, `STORAGE_NOT_READY`

---

## Action ที่เพิ่มนอกเหนือ Spec (เพื่อลดจำนวน Request / ใช้ในแอดมิน): `getSystemStatus`, `getHomeData`, `getSchoolStructure`, `getAdminSession`, `getAdminSettings`, `getAdminStructure`, `getAdminCompetitions`, `getAdminRegistrations`, `adminCreateRegistration`, `bulkUpdateRegistrations`, `getDuplicateReport`, `getAdminAnnouncements`, `reorderAnnouncements`, `archiveExpiredAnnouncements`, `getAdminCalendar`, `getResultsOverview`, `getResultsEditor`, `reopenResults`
