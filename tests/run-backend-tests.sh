#!/bin/sh
# รัน unit test ของ Apps Script backend ด้วย JavaScriptCore (macOS) + mock ของ SpreadsheetApp ในหน่วยความจำ
# ไม่ได้เชื่อมต่อ Google จริง — ใช้ตรวจตรรกะเท่านั้น ต้องทดสอบกับ Deployment จริงอีกครั้ง
cd "$(dirname "$0")/../apps-script" || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
"$JSC" ../tests/gas-mock.js Utilities.gs Database.gs Auth.gs Settings.gs Structure.gs Competitions.gs Announcements.gs Calendar.gs Registrations.gs Results.gs Uploads.gs FashionShow.gs Judges.gs ScoringCriteria.gs Scoring.gs FinalSubmission.gs Ranking.gs Ceremony.gs Reports.gs Certificates.gs Code.gs ../tests/sample-data.js ../tests/backend.test.js ../tests/backend.phase2.test.js ../tests/backend.phase3.test.js ../tests/backend.phase4.test.js ../tests/backend.phase5.test.js ../tests/backend.phase6.test.js ../tests/backend.flexmode.test.js
