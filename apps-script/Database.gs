/**
 * PK Christmas 2026 — Database.gs
 * โครงสร้างฐานข้อมูล Google Sheets, initializeDatabase(), migrateDatabase(), setupStorage()
 * และชั้นอ่าน/เขียนข้อมูล (Repository) แบบ Batch
 *
 * ข้อกำหนด: ใช้ Spreadsheet เดิมเท่านั้น ห้ามลบ/เขียนทับข้อมูลเดิม เพิ่มเฉพาะชีตและคอลัมน์ที่ขาด
 */

const SPREADSHEET_ID = '13dvCcgFGYNBkveHeg-hy9PudP1qKhmoW9ScnhLk6VII';
const TIMEZONE = 'Asia/Bangkok';
const CURRENT_SCHEMA_VERSION = 4;

function getDatabase() {
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

/** โครงสร้างชีตทั้งหมด (ชื่อชีต → หัวคอลัมน์) ตามข้อ 30 ของ Requirement */
const SCHEMA = {
  Settings: ['key', 'value', 'description', 'updatedAt'],
  Admins: ['adminId', 'username', 'role', 'status', 'createdAt', 'updatedAt'],
  EducationLevels: ['educationLevelId', 'nameTH', 'nameEN', 'sortOrder', 'status'],
  GradeLevels: ['gradeId', 'educationLevelId', 'gradeName', 'sortOrder', 'status'],
  Classrooms: ['classroomId', 'gradeId', 'classroomName', 'roomNumber', 'sortOrder', 'status'],
  Competitions: ['competitionId', 'nameTH', 'nameEN', 'category', 'competitionType', 'minMembers', 'maxMembers',
    'rules', 'attachmentUrl', 'coverImageUrl', 'coordinator', 'contactInfo', 'maxCompetitionsPerStudent',
    'status', 'sortOrder', 'createdAt', 'updatedAt',
    // v3: รหัสรายการที่แอดมินกำหนดเอง (เช่น C01) แยกจาก competitionId (UUID) + เกณฑ์การตัดสินแยกจากกติกา
    'competitionCode', 'judgingCriteria',
    // v4: รูปแบบข้อมูลผู้สมัคร grade = ต้องกรอกระดับชั้น/ห้อง (ค่าเริ่มต้น) | free = แข่งแบบอิสระ ไม่ต้องกรอกระดับชั้น
    'participantInfoMode'],
  CompetitionDivisions: ['divisionId', 'competitionId', 'educationLevelId', 'allowedGradeIds', 'maxEntries',
    'maxEntriesPerClassroom', 'registrationStart', 'registrationEnd', 'competitionStart', 'competitionEnd',
    'location', 'rulesOverride', 'status'],
  CompetitionEligibility: ['eligibilityId', 'competitionId', 'divisionId', 'allowMixedGrades', 'allowMixedClassrooms',
    'allowMixedEducationLevels', 'minMembers', 'maxMembers', 'version', 'updatedAt'],
  Registrations: ['registrationId', 'competitionId', 'divisionId', 'educationLevelId', 'teamName', 'contactName',
    'contactPhone', 'contactEmail', 'eligibilityVersion', 'status', 'submittedAt', 'updatedAt',
    // v2: รหัสการสมัครแบบอ่านง่าย (แสดงให้ผู้สมัคร) + หมายเหตุจากแอดมินเมื่อสถานะ "ต้องแก้ไข"
    'registrationCode', 'statusNote'],
  Participants: ['participantId', 'registrationId', 'studentName', 'educationLevelId', 'gradeId', 'classroomId',
    'memberOrder', 'status', 'createdAt', 'updatedAt'],
  Announcements: ['announcementId', 'title', 'description', 'category', 'imageUrl', 'attachmentUrl', 'publishStart',
    'publishEnd', 'eventStart', 'eventEnd', 'location', 'showInCalendar', 'calendarColor', 'isPinned', 'sortOrder',
    'status', 'createdAt', 'updatedAt'],
  Calendar: ['eventId', 'sourceType', 'sourceId', 'title', 'description', 'eventStart', 'eventEnd', 'location',
    'eventType', 'color', 'status'],
  AwardTypes: ['awardTypeId', 'competitionId', 'divisionId', 'awardNameTH', 'awardNameEN', 'awardRank',
    'maxRecipients', 'allowDuplicateRecipient', 'sortOrder', 'status'],
  Results: ['resultId', 'competitionId', 'divisionId', 'educationLevelId', 'registrationId', 'awardTypeId',
    'awardRank', 'score', 'remark', 'sourceType', 'sourceRankingId', 'publishStatus', 'ceremonyStatus',
    'resultVersion', 'finalizedAt', 'publishedAt', 'updatedAt'],
  FashionContestants: ['contestantId', 'registrationId', 'competitionId', 'divisionId', 'educationLevelId', 'gradeId',
    'classroomId', 'contestantNumber', 'country', 'cultureName', 'costumeName', 'inspiration', 'photoUrl',
    'runwayOrder', 'status', 'createdAt', 'updatedAt'],
  Judges: ['judgeId', 'competitionId', 'judgeName', 'judgeNumber', 'tokenHash', 'tokenExpiry', 'status',
    'createdAt', 'updatedAt'],
  JudgeAssignments: ['assignmentId', 'judgeId', 'competitionId', 'divisionId', 'educationLevelId', 'gradeId',
    'contestantId', 'assignmentGroupId', 'status'],
  ScoringCriteria: ['criterionId', 'competitionId', 'divisionId', 'criterionName', 'description', 'minScore',
    'maxScore', 'scoreStep', 'decimalPlaces', 'sortOrder', 'tieBreakPriority', 'version', 'status',
    'createdAt', 'updatedAt'],
  ScoreSubmissions: ['submissionId', 'competitionId', 'divisionId', 'gradeId', 'contestantId', 'judgeId',
    'criteriaVersion', 'totalScore', 'maxTotalScore', 'submissionStatus', 'globalFinalSubmissionId', 'revision',
    'requestId', 'lastAutoSavedAt', 'confirmedAt', 'updatedAt'],
  ScoreDetails: ['scoreDetailId', 'submissionId', 'criterionId', 'score', 'maxScore', 'revision', 'updatedAt'],
  GlobalJudgeFinalSubmissions: ['globalFinalSubmissionId', 'judgeId', 'competitionId', 'assignmentGroupId',
    'assignedGradeIds', 'expectedContestantCount', 'completedContestantCount', 'finalStatus', 'submissionVersion',
    'idempotencyKey', 'submittedAt', 'unlockedAt', 'unlockedBy', 'unlockReason', 'updatedAt'],
  FinalScoreSnapshots: ['snapshotId', 'globalFinalSubmissionId', 'submissionId', 'contestantId', 'divisionId',
    'gradeId', 'criteriaVersion', 'scoreRevision', 'totalScore', 'maxScore', 'snapshotData', 'createdAt'],
  RankingSnapshots: ['rankingId', 'competitionId', 'divisionId', 'educationLevelId', 'contestantId', 'totalScore',
    'averageScore', 'maxScore', 'requiredJudgeCount', 'completedJudgeCount', 'rank', 'awardTypeId',
    'rankingStatus', 'resultVersion', 'finalizedAt'],
  CeremonySettings: ['ceremonyId', 'competitionId', 'divisionId', 'educationLevelId', 'announcementOrder',
    'divisionAnnouncementOrder', 'showScore', 'showPhoto', 'soundEnabled', 'animationEnabled', 'accessMode',
    'status', 'updatedAt'],
  Certificates: ['certificateId', 'participantId', 'resultId', 'certificateNumber', 'certificateType', 'fileUrl',
    'issuedAt', 'status'],
  AuditLogs: ['logId', 'actorId', 'actorType', 'action', 'targetType', 'targetId', 'oldValue', 'newValue',
    'reason', 'timestamp']
};

/** ID field ของแต่ละชีต (คอลัมน์แรก) */
function idFieldOf_(sheetName) {
  return SCHEMA[sheetName][0];
}

/** ข้อมูลโครงสร้างโรงเรียนเริ่มต้น (ข้อ 5) — สร้างเพียงครั้งแรกเท่านั้น */
const DEFAULT_SCHOOL_STRUCTURE = [
  {
    nameTH: 'มัธยมศึกษาตอนต้น', nameEN: 'Lower Secondary', sortOrder: 1,
    grades: [{ name: 'ม.1', rooms: 2 }, { name: 'ม.2', rooms: 2 }, { name: 'ม.3', rooms: 2 }]
  },
  {
    nameTH: 'มัธยมศึกษาตอนปลาย', nameEN: 'Upper Secondary', sortOrder: 2,
    grades: [{ name: 'ม.4', rooms: 3 }, { name: 'ม.5', rooms: 3 }, { name: 'ม.6', rooms: 3 }]
  }
];

/* ========================================================================
 * initializeDatabase — เรียกซ้ำได้อย่างปลอดภัย (Idempotent)
 * ====================================================================== */

/**
 * ตรวจสอบและสร้างชีต/หัวคอลัมน์ที่จำเป็น + ข้อมูลเริ่มต้น
 * - ชีตที่ไม่มี → สร้างใหม่พร้อมหัวคอลัมน์
 * - ชีตที่มีแล้ว → เพิ่มเฉพาะคอลัมน์ที่ขาดไว้ท้ายสุด ไม่ย้าย/ลบ/เขียนทับคอลัมน์เดิม
 * - ชีตที่มีข้อมูลอื่นที่ไม่ตรงโครงสร้างเลย → ไม่แตะต้อง และรายงานเป็นคำเตือน
 */
function initializeDatabase() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    resetTableCache_();
    var ss = getDatabase();
    var report = { created: [], columnsAdded: {}, unchanged: [], warnings: [], seeded: [] };

    Object.keys(SCHEMA).forEach(function (name) {
      var headers = SCHEMA[name];
      var sh = ss.getSheetByName(name);

      if (!sh) {
        sh = ss.insertSheet(name);
        ensureColumns_(sh, headers.length);
        sh.getRange(1, 1, 1, headers.length).setValues([headers]);
        formatHeader_(sh, 1, headers.length);
        setPlainText_(sh, 1, headers.length);
        report.created.push(name);
        return;
      }

      var lastCol = sh.getLastColumn();
      var lastRow = sh.getLastRow();
      var existing = lastCol > 0
        ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); })
        : [];
      var nonEmpty = existing.filter(function (h) { return h !== ''; });

      if (nonEmpty.length === 0 && lastRow <= 1) {
        ensureColumns_(sh, headers.length);
        sh.getRange(1, 1, 1, headers.length).setValues([headers]);
        formatHeader_(sh, 1, headers.length);
        setPlainText_(sh, 1, headers.length);
        report.created.push(name + ' (เติมหัวคอลัมน์ในชีตว่าง)');
        return;
      }

      var overlap = headers.filter(function (h) { return existing.indexOf(h) >= 0; });
      if (overlap.length === 0) {
        report.warnings.push('ชีต "' + name + '" มีข้อมูลอยู่แล้วแต่ไม่ตรงโครงสร้างระบบ — ไม่ได้แก้ไข กรุณาตรวจสอบด้วยตนเอง');
        return;
      }

      var missing = headers.filter(function (h) { return existing.indexOf(h) < 0; });
      if (missing.length) {
        var startCol = lastCol + 1;
        ensureColumns_(sh, lastCol + missing.length);
        sh.getRange(1, startCol, 1, missing.length).setValues([missing]);
        formatHeader_(sh, startCol, missing.length);
        setPlainText_(sh, startCol, missing.length);
        report.columnsAdded[name] = missing;
      } else {
        report.unchanged.push(name);
      }
    });

    SpreadsheetApp.flush();
    resetTableCache_();

    report.seeded = report.seeded
      .concat(seedSchoolStructure_())
      .concat(seedDefaultSettings_())
      .concat(ensureDefaultAdmin_());

    var props = PropertiesService.getScriptProperties();
    var current = Number(props.getProperty('DB_SCHEMA_VERSION') || 0);
    if (current < 1) props.setProperty('DB_SCHEMA_VERSION', '1');
    props.setProperty('DB_INITIALIZED_AT', nowIso_());

    Logger.log(JSON.stringify(report, null, 2));
    return report;
  } finally {
    lock.releaseLock();
  }
}

/**
 * migrateDatabase — ปรับโครงสร้างฐานข้อมูลตามเวอร์ชัน
 * เพิ่ม migration ใหม่ต่อท้าย MIGRATIONS โดยห้ามแก้ของเดิม
 * แต่ละ migration ต้องเรียกซ้ำได้อย่างปลอดภัยและไม่ลบข้อมูล
 */
const MIGRATIONS = [
  { version: 1, description: 'สร้างโครงสร้างเริ่มต้นทั้งหมด', up: function () { /* ทำโดย initializeDatabase() */ } },
  { version: 2, description: 'Registrations: เพิ่ม registrationCode, statusNote (Phase 2)', up: function () {
    addColumnIfMissing_('Registrations', 'registrationCode');
    addColumnIfMissing_('Registrations', 'statusNote');
  } },
  { version: 3, description: 'Competitions: เพิ่ม competitionCode, judgingCriteria (Phase 3)', up: function () {
    addColumnIfMissing_('Competitions', 'competitionCode');
    addColumnIfMissing_('Competitions', 'judgingCriteria');
  } },
  { version: 4, description: 'Competitions: เพิ่ม participantInfoMode (แข่งแบบอิสระ ไม่ต้องกรอกระดับชั้น)', up: function () {
    addColumnIfMissing_('Competitions', 'participantInfoMode');
  } }
  // ตัวอย่างอนาคต:
  // { version: 2, description: 'เพิ่มคอลัมน์ isSample ใน Registrations', up: function () { addColumnIfMissing_('Registrations', 'isSample'); } }
];

function migrateDatabase() {
  initializeDatabase(); // ตรวจชีต/คอลัมน์ตาม SCHEMA ล่าสุดก่อนเสมอ
  var props = PropertiesService.getScriptProperties();
  var current = Number(props.getProperty('DB_SCHEMA_VERSION') || 0);
  var applied = [];
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    MIGRATIONS.forEach(function (m) {
      if (m.version > current) {
        m.up();
        props.setProperty('DB_SCHEMA_VERSION', String(m.version));
        current = m.version;
        applied.push(m.version + ': ' + m.description);
      }
    });
  } finally {
    lock.releaseLock();
  }
  Logger.log('Schema version: ' + current + ' | applied: ' + JSON.stringify(applied));
  return { schemaVersion: current, applied: applied };
}

/** เพิ่มคอลัมน์ท้ายชีตถ้ายังไม่มี (ใช้ใน migration) */
function addColumnIfMissing_(sheetName, header) {
  var sh = getDatabase().getSheetByName(sheetName);
  if (!sh) return false;
  var lastCol = sh.getLastColumn();
  var existing = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  if (existing.indexOf(header) >= 0) return false;
  ensureColumns_(sh, lastCol + 1);
  sh.getRange(1, lastCol + 1).setValue(header);
  formatHeader_(sh, lastCol + 1, 1);
  setPlainText_(sh, lastCol + 1, 1);
  resetTableCache_();
  return true;
}

function ensureColumns_(sh, needed) {
  var max = sh.getMaxColumns();
  if (max < needed) sh.insertColumnsAfter(max, needed - max);
}

function formatHeader_(sh, startCol, count) {
  sh.getRange(1, startCol, 1, count)
    .setFontWeight('bold')
    .setBackground('#790D20')
    .setFontColor('#FFF8ED');
  sh.setFrozenRows(1);
}

/** ตั้งรูปแบบคอลัมน์เป็น Plain text เพื่อกัน Sheets แปลงวันที่/เบอร์โทร (ใช้กับคอลัมน์ใหม่เท่านั้น) */
function setPlainText_(sh, startCol, count) {
  sh.getRange(1, startCol, sh.getMaxRows(), count).setNumberFormat('@');
}

/* ========================================================================
 * Seed data — ทำเพียงครั้งแรก ไม่เขียนทับเมื่อแอดมินแก้ไขภายหลัง
 * ====================================================================== */

function seedSchoolStructure_() {
  var props = PropertiesService.getScriptProperties();
  if (props.getProperty('STRUCTURE_SEEDED') === 'true') return [];
  var out = [];
  var levels = readTable_('EducationLevels').rows;
  var grades = readTable_('GradeLevels').rows;
  var rooms = readTable_('Classrooms').rows;
  var newLevels = [], newGrades = [], newRooms = [];

  DEFAULT_SCHOOL_STRUCTURE.forEach(function (lv) {
    var level = levels.filter(function (r) { return r.nameEN === lv.nameEN || r.nameTH === lv.nameTH; })[0];
    if (!level) {
      level = { educationLevelId: uuid_(), nameTH: lv.nameTH, nameEN: lv.nameEN, sortOrder: lv.sortOrder, status: 'active' };
      newLevels.push(level);
    }
    lv.grades.forEach(function (g, gi) {
      var grade = grades.filter(function (r) { return r.educationLevelId === level.educationLevelId && r.gradeName === g.name; })[0];
      if (!grade) {
        grade = { gradeId: uuid_(), educationLevelId: level.educationLevelId, gradeName: g.name,
          sortOrder: (lv.sortOrder - 1) * 3 + gi + 1, status: 'active' };
        newGrades.push(grade);
      }
      for (var n = 1; n <= g.rooms; n++) {
        var roomName = g.name + '/' + n;
        var exists = rooms.some(function (r) { return r.gradeId === grade.gradeId && r.classroomName === roomName; });
        if (!exists) {
          newRooms.push({ classroomId: uuid_(), gradeId: grade.gradeId, classroomName: roomName,
            roomNumber: n, sortOrder: n, status: 'active' });
        }
      }
    });
  });

  if (newLevels.length) { insertRows_('EducationLevels', newLevels); out.push('EducationLevels +' + newLevels.length); }
  if (newGrades.length) { insertRows_('GradeLevels', newGrades); out.push('GradeLevels +' + newGrades.length); }
  if (newRooms.length) { insertRows_('Classrooms', newRooms); out.push('Classrooms +' + newRooms.length); }
  props.setProperty('STRUCTURE_SEEDED', 'true');
  return out;
}

function seedDefaultSettings_() {
  var existing = readTable_('Settings').rows.map(function (r) { return r.key; });
  var ts = nowIso_();
  var missing = DEFAULT_SETTINGS.filter(function (s) { return existing.indexOf(s.key) < 0; })
    .map(function (s) { return { key: s.key, value: s.value, description: s.description, updatedAt: ts }; });
  if (missing.length) insertRows_('Settings', missing);
  return missing.length ? ['Settings +' + missing.length] : [];
}

/* ========================================================================
 * Google Drive storage
 * ====================================================================== */

const STORAGE_FOLDERS = {
  STORAGE_ROOT: 'PK Christmas 2026 — Storage',
  FOLDER_ANNOUNCEMENTS: 'Announcements (ภาพประชาสัมพันธ์)',
  FOLDER_CONTESTANTS: 'Contestants (ภาพผู้เข้าประกวด)',
  FOLDER_COMPETITIONS: 'Competitions (ภาพปกและเอกสาร)',
  FOLDER_DOCUMENTS: 'Documents (เอกสารส่งออก)',
  FOLDER_CERTIFICATES: 'Certificates (เกียรติบัตร)',
  FOLDER_CERT_TEMPLATES: 'Certificate Templates (เทมเพลต)',
  FOLDER_BACKUPS: 'Backups (สำรองข้อมูล)'
};

/**
 * สร้างโฟลเดอร์ Google Drive และบันทึก Folder ID ใน Script Properties
 * เรียกซ้ำได้: ถ้าโฟลเดอร์เดิมยังอยู่จะใช้ของเดิม
 */
function setupStorage() {
  var props = PropertiesService.getScriptProperties();
  var root = getFolderByProp_('STORAGE_ROOT');
  if (!root) {
    root = DriveApp.createFolder(STORAGE_FOLDERS.STORAGE_ROOT);
    props.setProperty('STORAGE_ROOT', root.getId());
  }
  var result = { STORAGE_ROOT: root.getId() };
  Object.keys(STORAGE_FOLDERS).forEach(function (key) {
    if (key === 'STORAGE_ROOT') return;
    var f = getFolderByProp_(key);
    if (!f) {
      var it = root.getFoldersByName(STORAGE_FOLDERS[key]);
      f = it.hasNext() ? it.next() : root.createFolder(STORAGE_FOLDERS[key]);
      props.setProperty(key, f.getId());
    }
    result[key] = f.getId();
  });
  Logger.log(JSON.stringify(result, null, 2));
  return result;
}

function getFolderByProp_(key) {
  var id = PropertiesService.getScriptProperties().getProperty(key);
  if (!id) return null;
  try {
    var f = DriveApp.getFolderById(id);
    return f.isTrashed() ? null : f;
  } catch (e) {
    return null;
  }
}

/** ฟังก์ชันรวมสำหรับติดตั้งครั้งแรก: รันจาก Apps Script Editor */
function setup() {
  var db = migrateDatabase(); // = initializeDatabase() + migration ที่ค้างอยู่
  var storage = setupStorage();
  return { database: db, storage: storage };
}

/** สำรองข้อมูล: คัดลอกไฟล์ Spreadsheet ไปไว้ในโฟลเดอร์ Backups (ตั้ง Trigger รายวันได้) */
function backupDatabase() {
  var folder = getFolderByProp_('FOLDER_BACKUPS') || DriveApp.getFolderById(setupStorage().FOLDER_BACKUPS);
  var name = 'PK Christmas 2026 Backup ' + Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd HHmm');
  var copy = DriveApp.getFileById(SPREADSHEET_ID).makeCopy(name, folder);
  return copy.getId();
}

/* ========================================================================
 * Repository — อ่าน/เขียนแบบ Batch พร้อม Cache ภายใน 1 Request
 * ====================================================================== */

var TABLE_CACHE_ = {};

function resetTableCache_() {
  TABLE_CACHE_ = {};
}

function getSheet_(name) {
  var sh = getDatabase().getSheetByName(name);
  if (!sh) fail_('DB_NOT_INITIALIZED', 'ไม่พบชีต "' + name + '" กรุณารัน initializeDatabase() ใน Apps Script Editor');
  return sh;
}

function normalizeCell_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return toIso_(v);
  return v;
}

/**
 * อ่านทั้งชีตครั้งเดียว คืน { headers, rows } โดย rows เป็น Object ตามหัวคอลัมน์
 * (มี _row = หมายเลขแถวจริง ใช้ภายในเท่านั้น ห้ามใช้เป็นรหัสหลัก)
 */
function readTable_(name) {
  if (TABLE_CACHE_[name]) return TABLE_CACHE_[name];
  var sh = getSheet_(name);
  var lastRow = sh.getLastRow();
  var lastCol = sh.getLastColumn();
  var headers = lastCol ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim(); }) : [];
  var rows = [];
  if (lastRow > 1 && lastCol > 0) {
    var values = sh.getRange(2, 1, lastRow - 1, lastCol).getValues();
    for (var i = 0; i < values.length; i++) {
      var r = values[i];
      var empty = true;
      for (var c = 0; c < r.length; c++) { if (r[c] !== '' && r[c] !== null) { empty = false; break; } }
      if (empty) continue;
      var obj = {};
      for (var j = 0; j < headers.length; j++) {
        if (headers[j]) obj[headers[j]] = normalizeCell_(r[j]);
      }
      Object.defineProperty(obj, '_row', { value: i + 2, enumerable: false });
      rows.push(obj);
    }
  }
  TABLE_CACHE_[name] = { headers: headers, rows: rows };
  return TABLE_CACHE_[name];
}

function rowsOf_(name) {
  return readTable_(name).rows;
}

function findById_(name, id) {
  var idField = idFieldOf_(name);
  var rows = readTable_(name).rows;
  for (var i = 0; i < rows.length; i++) if (String(rows[i][idField]) === String(id)) return rows[i];
  return null;
}

function rowToArray_(headers, obj) {
  return headers.map(function (h) { return h ? sanitizeCell_(obj[h]) : ''; });
}

/** เพิ่มหลายแถวในครั้งเดียว (ต้องเรียกภายใต้ Lock สำหรับงานที่มีการแข่งขัน) */
function insertRows_(name, objs) {
  if (!objs || !objs.length) return [];
  var table = readTable_(name);
  var sh = getSheet_(name);
  var data = objs.map(function (o) { return rowToArray_(table.headers, o); });
  var start = sh.getLastRow() + 1;
  if (sh.getMaxRows() < start + data.length - 1) sh.insertRowsAfter(sh.getMaxRows(), data.length + 50);
  var range = sh.getRange(start, 1, data.length, table.headers.length);
  range.setNumberFormat('@');
  range.setValues(data);
  delete TABLE_CACHE_[name];
  return objs;
}

function insertRow_(name, obj) {
  insertRows_(name, [obj]);
  return obj;
}

/** อัปเดตแถวตาม ID (ไม่ลบคอลัมน์อื่น) คืนค่า { before, after } */
function updateById_(name, id, patch) {
  var table = readTable_(name);
  var row = findById_(name, id);
  if (!row) fail_('NOT_FOUND', 'ไม่พบข้อมูลที่ต้องการแก้ไข');
  var before = JSON.parse(JSON.stringify(row));
  var after = JSON.parse(JSON.stringify(row));
  Object.keys(patch).forEach(function (k) {
    if (table.headers.indexOf(k) >= 0 && k !== idFieldOf_(name)) after[k] = patch[k];
  });
  var sh = getSheet_(name);
  var range = sh.getRange(row._row, 1, 1, table.headers.length);
  range.setNumberFormat('@');
  range.setValues([rowToArray_(table.headers, after)]);
  delete TABLE_CACHE_[name];
  return { before: before, after: after };
}

/** สำหรับชีตที่ใช้ key แทน ID เช่น Settings */
function upsertByField_(name, field, value, obj) {
  var table = readTable_(name);
  var rows = table.rows;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][field]) === String(value)) {
      var merged = {};
      table.headers.forEach(function (h) { merged[h] = rows[i][h]; });
      Object.keys(obj).forEach(function (k) { merged[k] = obj[k]; });
      var range = getSheet_(name).getRange(rows[i]._row, 1, 1, table.headers.length);
      range.setNumberFormat('@');
      range.setValues([rowToArray_(table.headers, merged)]);
      delete TABLE_CACHE_[name];
      return { created: false, before: rows[i], after: merged };
    }
  }
  insertRow_(name, obj);
  return { created: true, before: null, after: obj };
}

/** บันทึก Audit Log (ไม่ throw เพื่อไม่ให้งานหลักล้ม) */
function logAudit_(ctx, action, targetType, targetId, oldValue, newValue, reason) {
  try {
    var trim = function (v) {
      if (v === null || v === undefined || v === '') return '';
      var s = typeof v === 'string' ? v : JSON.stringify(v);
      return s.length > 45000 ? s.substring(0, 45000) + '…' : s;
    };
    insertRow_('AuditLogs', {
      logId: uuid_(),
      actorId: (ctx && ctx.actorId) || 'system',
      actorType: (ctx && ctx.actorType) || 'system',
      action: action,
      targetType: targetType || '',
      targetId: targetId || '',
      oldValue: trim(oldValue),
      newValue: trim(newValue),
      reason: cleanText_(reason, 1000),
      timestamp: nowIso_()
    });
  } catch (e) {
    console.error('Audit log failed: ' + e);
  }
}
