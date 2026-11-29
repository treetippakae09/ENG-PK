/**
 * PK Christmas 2026 — Code.gs
 * Web App entry (doGet/doPost) + Action Router
 *
 * การเชื่อมต่อจาก GitHub Pages:
 *  - GET  ?action=<name>&payload=<JSON>          → เฉพาะ Public API ที่อ่านอย่างเดียว
 *  - POST body (Content-Type: text/plain;charset=UTF-8) = JSON { action, payload, token, requestId }
 *    ใช้ text/plain เพื่อให้เป็น "Simple Request" ไม่เกิด CORS preflight (Apps Script ตอบ OPTIONS ไม่ได้)
 *  - Token แอดมิน/กรรมการส่งใน body ไม่ใช้ Header (Header แบบกำหนดเองจะทำให้เกิด preflight)
 */

/**
 * access: public | judge | admin  |  write: true = แก้ไขข้อมูล (ต้อง POST และใช้ Lock)
 * ใช้ชื่อฟังก์ชันเป็น string แล้ว resolve ตอนเรียก เพราะ Apps Script โหลดไฟล์ .gs ตามลำดับ
 * การอ้างถึงฟังก์ชันจากไฟล์อื่นที่ top-level อาจเกิด ReferenceError
 */
const ACTIONS = {
  // ---------- System ----------
  getSystemStatus: { access: 'public', fn: 'api_getSystemStatus' },

  // ---------- Public API (Phase 1–2) ----------
  getHomeData: { access: 'public', fn: 'api_getHomeData' },
  getPublicSettings: { access: 'public', fn: 'api_getPublicSettings' },
  getPublicCompetitions: { access: 'public', fn: 'api_getPublicCompetitions' },
  getPublicAnnouncements: { access: 'public', fn: 'api_getPublicAnnouncements' },
  getPublicCalendar: { access: 'public', fn: 'api_getPublicCalendar' },
  getPublicStatistics: { access: 'public', fn: 'api_getPublicStatistics' },
  getEducationLevels: { access: 'public', fn: 'api_getEducationLevels' },
  getGradeLevels: { access: 'public', fn: 'api_getGradeLevels' },
  getClassrooms: { access: 'public', fn: 'api_getClassrooms' },
  getSchoolStructure: { access: 'public', fn: 'api_getSchoolStructure' },
  getCompetitionDivisions: { access: 'public', fn: 'api_getCompetitionDivisions' },
  getCompetitionEligibility: { access: 'public', fn: 'api_getCompetitionEligibility' },

  // ---------- Public API (Phase 2) ----------
  submitRegistration: { access: 'public', write: true, fn: 'api_submitRegistration' },
  checkRegistrationStatus: { access: 'public', postOnly: true, fn: 'api_checkRegistrationStatus' },
  getPublicParticipants: { access: 'public', fn: 'api_getPublicParticipants' },
  getParticipantsByDivision: { access: 'public', fn: 'api_getParticipantsByDivision' },

  // ---------- Reports & Certificates (Phase 6) ----------
  getReportCatalog: { access: 'admin', fn: 'api_getReportCatalog' },
  exportReport: { access: 'admin', fn: 'api_exportReport' },
  getCertificateAdmin: { access: 'admin', fn: 'api_getCertificateAdmin' },
  saveCertificateTemplate: { access: 'admin', write: true, fn: 'api_saveCertificateTemplate' },
  getCertificateTemplateImage: { access: 'admin', fn: 'api_getCertificateTemplateImage' },
  generateCertificate: { access: 'admin', write: true, fn: 'api_generateCertificate' },
  revokeCertificate: { access: 'admin', write: true, fn: 'api_revokeCertificate' },
  verifyCertificate: { access: 'public', fn: 'api_verifyCertificate' },

  // ---------- Live Award Ceremony (Phase 5) — ไม่ต้อง Login, POST เพื่อไม่ให้ Token อยู่ใน URL ----------
  getCeremonyResults: { access: 'public', postOnly: true, fn: 'api_getCeremonyResults' },
  getCeremonySettings: { access: 'admin', fn: 'api_getCeremonySettings' },
  updateCeremonySettings: { access: 'admin', write: true, fn: 'api_updateCeremonySettings' },
  generateCeremonyToken: { access: 'admin', write: true, fn: 'api_generateCeremonyToken' },
  revokeCeremonyToken: { access: 'admin', write: true, fn: 'api_revokeCeremonyToken' },

  // ---------- Public API (Phase 4) ----------
  getFashionContestants: { access: 'public', fn: 'api_getFashionContestants' },
  getAvailableJudges: { access: 'public', fn: 'api_getAvailableJudges' },

  // ---------- Judge API (Phase 4) — body.judge = { token } หรือ { judgeId } ----------
  validateJudgeAccess: { access: 'judge', fn: 'api_validateJudgeAccess' },
  getJudgeAssignments: { access: 'judge', fn: 'api_getJudgeAssignments' },
  getAssignedGrades: { access: 'judge', fn: 'api_getAssignedGrades' },
  getContestantsByGrade: { access: 'judge', fn: 'api_getContestantsByGrade' },
  getScoringCriteria: { access: 'judge', fn: 'api_getScoringCriteria' },
  getAllDraftScores: { access: 'judge', fn: 'api_getAllDraftScores' },
  getJudgeDraftScores: { access: 'judge', fn: 'api_getJudgeDraftScores' },
  autoSaveScore: { access: 'judge', write: true, fn: 'api_autoSaveScore' },
  getJudgeGradeProgress: { access: 'judge', fn: 'api_getJudgeGradeProgress' },
  getGlobalJudgeProgress: { access: 'judge', fn: 'api_getGlobalJudgeProgress' },
  validateGlobalFinalSubmission: { access: 'judge', fn: 'api_validateGlobalFinalSubmission' },
  submitAllGradeScores: { access: 'judge', write: true, fn: 'api_submitAllGradeScores' },
  getGlobalFinalSubmissionStatus: { access: 'judge', fn: 'api_getGlobalFinalSubmissionStatus' },

  // ---------- Protected Admin API (Phase 4) ----------
  getAdminFashionContestants: { access: 'admin', fn: 'api_getAdminFashionContestants' },
  syncFashionContestants: { access: 'admin', write: true, fn: 'api_syncFashionContestants' },
  updateFashionContestant: { access: 'admin', write: true, fn: 'api_updateFashionContestant' },
  reorderRunway: { access: 'admin', write: true, fn: 'api_reorderRunway' },
  getAdminJudges: { access: 'admin', fn: 'api_getAdminJudges' },
  createJudge: { access: 'admin', write: true, fn: 'api_createJudge' },
  updateJudge: { access: 'admin', write: true, fn: 'api_updateJudge' },
  updateJudgeAssignments: { access: 'admin', write: true, fn: 'api_updateJudgeAssignments' },
  generateJudgeToken: { access: 'admin', write: true, fn: 'api_generateJudgeToken' },
  revokeJudgeToken: { access: 'admin', write: true, fn: 'api_revokeJudgeToken' },
  getAdminCriteria: { access: 'admin', fn: 'api_getAdminCriteria' },
  createScoringCriterion: { access: 'admin', write: true, fn: 'api_createScoringCriterion' },
  updateScoringCriterion: { access: 'admin', write: true, fn: 'api_updateScoringCriterion' },
  createCriteriaDraft: { access: 'admin', write: true, fn: 'api_createCriteriaDraft' },
  reorderScoringCriteria: { access: 'admin', write: true, fn: 'api_reorderScoringCriteria' },
  copyCriteriaToDivision: { access: 'admin', write: true, fn: 'api_copyCriteriaToDivision' },
  publishCriteriaVersion: { access: 'admin', write: true, fn: 'api_publishCriteriaVersion' },
  discardCriteriaDraft: { access: 'admin', write: true, fn: 'api_discardCriteriaDraft' },
  getLiveScores: { access: 'admin', fn: 'api_getLiveScores' },
  getLiveScoresByGrade: { access: 'admin', fn: 'api_getLiveScoresByGrade' },
  getLiveScoresByDivision: { access: 'admin', fn: 'api_getLiveScoresByDivision' },
  getGlobalJudgeSubmissionProgress: { access: 'admin', fn: 'api_getGlobalJudgeSubmissionProgress' },
  unlockGlobalJudgeSubmission: { access: 'admin', write: true, fn: 'api_unlockGlobalJudgeSubmission' },
  calculateProvisionalRanking: { access: 'admin', fn: 'api_calculateProvisionalRanking' },
  calculateOfficialRanking: { access: 'admin', fn: 'api_calculateOfficialRanking' },
  calculateRankingByDivision: { access: 'admin', fn: 'api_calculateRankingByDivision' },
  finalizeFashionRanking: { access: 'admin', write: true, fn: 'api_finalizeFashionRanking' },

  // ---------- Public API (Phase 3) ----------
  getPublishedResults: { access: 'public', fn: 'api_getPublishedResults' },
  getResultsByDivision: { access: 'public', fn: 'api_getResultsByDivision' },

  // ---------- Protected Admin API (Phase 3) ----------
  getAdminCompetitions: { access: 'admin', fn: 'api_getAdminCompetitions' },
  createCompetition: { access: 'admin', write: true, fn: 'api_createCompetition' },
  updateCompetition: { access: 'admin', write: true, fn: 'api_updateCompetition' },
  archiveCompetition: { access: 'admin', write: true, fn: 'api_archiveCompetition' },
  createCompetitionDivision: { access: 'admin', write: true, fn: 'api_createCompetitionDivision' },
  updateCompetitionDivision: { access: 'admin', write: true, fn: 'api_updateCompetitionDivision' },
  updateCompetitionEligibility: { access: 'admin', write: true, fn: 'api_updateCompetitionEligibility' },
  getAdminRegistrations: { access: 'admin', fn: 'api_getAdminRegistrations' },
  adminCreateRegistration: { access: 'admin', write: true, fn: 'api_adminCreateRegistration' },
  updateRegistration: { access: 'admin', write: true, fn: 'api_updateRegistration' },
  replaceParticipant: { access: 'admin', write: true, fn: 'api_replaceParticipant' },
  bulkUpdateRegistrations: { access: 'admin', write: true, fn: 'api_bulkUpdateRegistrations' },
  getDuplicateReport: { access: 'admin', fn: 'api_getDuplicateReport' },
  getAdminAnnouncements: { access: 'admin', fn: 'api_getAdminAnnouncements' },
  createAnnouncement: { access: 'admin', write: true, fn: 'api_createAnnouncement' },
  updateAnnouncement: { access: 'admin', write: true, fn: 'api_updateAnnouncement' },
  reorderAnnouncements: { access: 'admin', write: true, fn: 'api_reorderAnnouncements' },
  archiveExpiredAnnouncements: { access: 'admin', write: true, fn: 'api_archiveExpiredAnnouncements' },
  getAdminCalendar: { access: 'admin', fn: 'api_getAdminCalendar' },
  createCalendarEvent: { access: 'admin', write: true, fn: 'api_createCalendarEvent' },
  updateCalendarEvent: { access: 'admin', write: true, fn: 'api_updateCalendarEvent' },
  uploadImage: { access: 'admin', write: true, fn: 'api_uploadImage' },
  getResultsOverview: { access: 'admin', fn: 'api_getResultsOverview' },
  getResultsEditor: { access: 'admin', fn: 'api_getResultsEditor' },
  saveResultDraft: { access: 'admin', write: true, fn: 'api_saveResultDraft' },
  finalizeResultsByDivision: { access: 'admin', write: true, fn: 'api_finalizeResultsByDivision' },
  enableCeremonyResults: { access: 'admin', write: true, fn: 'api_enableCeremonyResults' },
  publishResults: { access: 'admin', write: true, fn: 'api_publishResults' },
  reopenResults: { access: 'admin', write: true, fn: 'api_reopenResults' },

  // ---------- Protected Admin API (Phase 1) ----------
  adminLogin: { access: 'public', write: true, fn: 'api_adminLogin' },
  adminLogout: { access: 'admin', write: true, fn: 'api_adminLogout' },
  getAdminSession: { access: 'admin', fn: 'api_getAdminSession' },
  changeAdminPassword: { access: 'admin', write: true, fn: 'api_changeAdminPassword', allowMustChange: true },
  getAdminDashboard: { access: 'admin', fn: 'api_getAdminDashboard' },
  getAdminSettings: { access: 'admin', fn: 'api_getAdminSettings' },
  updateSettings: { access: 'admin', write: true, fn: 'api_updateSettings' },
  getAdminStructure: { access: 'admin', fn: 'api_getAdminStructure' },
  updateEducationLevels: { access: 'admin', write: true, fn: 'api_updateEducationLevels' },
  updateGradeLevels: { access: 'admin', write: true, fn: 'api_updateGradeLevels' },
  updateClassrooms: { access: 'admin', write: true, fn: 'api_updateClassrooms' },
  getAuditLogs: { access: 'admin', fn: 'api_getAuditLogs' }
};

/**
 * Action ที่กำหนดชื่อไว้แล้วตาม API Specification แต่จะพัฒนาใน Phase ถัดไป
 * เรียกแล้วได้ errorCode = NOT_IMPLEMENTED (ไม่แกล้งตอบสำเร็จ)
 */
const PLANNED_ACTIONS = {
};

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (!params.action) {
    return jsonOutput_({ success: true, message: 'PK Christmas 2026 API พร้อมใช้งาน', data: { version: CURRENT_SCHEMA_VERSION },
      errorCode: null, requestId: '', serverTime: nowIso_() });
  }
  return jsonOutput_(handleRequest_({
    action: params.action,
    payload: safeJsonParse_(params.payload, {}),
    requestId: params.requestId
  }, 'GET'));
}

function doPost(e) {
  var body;
  try {
    if (!e || !e.postData || !e.postData.contents) throw new Error('empty');
    if (e.postData.contents.length > 8 * 1024 * 1024) {
      return jsonOutput_(errorResponse_('PAYLOAD_TOO_LARGE', 'ข้อมูลมีขนาดใหญ่เกินไป', ''));
    }
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return jsonOutput_(errorResponse_('BAD_REQUEST', 'รูปแบบคำขอไม่ถูกต้อง', ''));
  }
  return jsonOutput_(handleRequest_(body, 'POST'));
}

function handleRequest_(req, method) {
  var requestId = cleanText_(req.requestId, 80) || uuid_();
  var actionName = cleanText_(req.action, 80);
  resetTableCache_();
  try {
    var def = ACTIONS[actionName];
    if (!def) {
      var phase = plannedPhaseOf_(actionName);
      if (phase) fail_('NOT_IMPLEMENTED', 'ฟังก์ชัน ' + actionName + ' อยู่ระหว่างพัฒนา (' + phase + ')');
      fail_('UNKNOWN_ACTION', 'ไม่รู้จักคำสั่ง ' + actionName);
    }
    if (method === 'GET' && (def.write || def.postOnly || def.access !== 'public')) {
      fail_('METHOD_NOT_ALLOWED', 'คำสั่งนี้ต้องส่งแบบ POST');
    }

    var ctx = { requestId: requestId, method: method, actorId: 'public', actorType: 'public' };
    if (def.access === 'admin') {
      var session = requireAdmin_(req.token);
      ctx.admin = session;
      ctx.token = String(req.token);
      ctx.actorId = session.adminId;
      ctx.actorType = 'admin';
      if (def.write && !def.allowMustChange) {
        var cred = getAdminCred_(session.adminId);
        if (cred && cred.mustChange) fail_('PASSWORD_CHANGE_REQUIRED', 'กรุณาเปลี่ยนรหัสผ่านเริ่มต้นก่อนแก้ไขข้อมูล');
      }
    }

    if (def.access === 'judge') {
      if (!toBool_(getSetting_('module_judges'))) fail_('MODULE_DISABLED', 'ระบบกรรมการปิดอยู่');
      var ja = requireJudge_(req.judge);
      ctx.judge = ja.judge;
      ctx.competition = ja.competition;
      ctx.judgeMode = ja.mode;
      ctx.actorId = ja.judge.judgeId;
      ctx.actorType = 'judge';
      if (def.write && !rateLimit_('judge_write_' + ja.judge.judgeId, 240, 60)) fail_('RATE_LIMITED', 'บันทึกถี่เกินไป ระบบจะลองใหม่อัตโนมัติ');
    }

    var fn = globalThis[def.fn];
    if (typeof fn !== 'function') fail_('SERVER_ERROR', 'ไม่พบฟังก์ชัน ' + def.fn);
    var payload = (req.payload && typeof req.payload === 'object') ? req.payload : {};
    var data = def.write
      ? withScriptLock_(function () { return fn(payload, ctx); })
      : fn(payload, ctx);

    return { success: true, message: '', data: data === undefined ? null : data, errorCode: null,
      requestId: requestId, serverTime: nowIso_() };
  } catch (err) {
    if (err instanceof AppError || (err && err.name === 'AppError')) {
      var r = errorResponse_(err.code, err.message, requestId);
      if (err.details) r.data = err.details;
      return r;
    }
    console.error('[' + requestId + '] ' + actionName + ': ' + (err && err.stack ? err.stack : err));
    return errorResponse_('SERVER_ERROR', 'เกิดข้อผิดพลาดในระบบ กรุณาลองใหม่ (รหัสอ้างอิง ' + requestId.substring(0, 8) + ')', requestId);
  }
}

function plannedPhaseOf_(name) {
  var found = null;
  Object.keys(PLANNED_ACTIONS).forEach(function (p) { if (PLANNED_ACTIONS[p].indexOf(name) >= 0) found = p; });
  return found;
}

function errorResponse_(code, message, requestId) {
  return { success: false, message: message, data: null, errorCode: code, requestId: requestId || '', serverTime: nowIso_() };
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ========================================================================
 * System / Home / Statistics / Dashboard
 * ====================================================================== */

function api_getSystemStatus() {
  var props = PropertiesService.getScriptProperties();
  var ss = getDatabase();
  var missing = Object.keys(SCHEMA).filter(function (n) { return !ss.getSheetByName(n); });
  return {
    initialized: missing.length === 0,
    missingSheets: missing,
    schemaVersion: Number(props.getProperty('DB_SCHEMA_VERSION') || 0),
    storageReady: !!props.getProperty('STORAGE_ROOT'),
    timezone: TIMEZONE
  };
}

function api_getPublicStatistics() {
  var compsById = {};
  publicCompetitionRows_().forEach(function (c) { compsById[c.competitionId] = c; });
  var now = new Date();
  var openComps = {};
  rowsOf_('CompetitionDivisions').forEach(function (d) {
    if (compsById[d.competitionId] && registrationState_(d, now) === 'open') openComps[d.competitionId] = true;
  });
  var regs = rowsOf_('Registrations').filter(function (r) { return r.status !== 'cancelled' && compsById[r.competitionId]; });
  var regType = {};
  var teamCount = 0, individualRegs = 0;
  regs.forEach(function (r) {
    var t = compsById[r.competitionId].competitionType;
    regType[r.registrationId] = t;
    if (t === 'team') teamCount++; else individualRegs++;
  });
  var individualParticipants = 0, teamMembers = 0;
  rowsOf_('Participants').forEach(function (p) {
    if (p.status === 'cancelled' || !regType[p.registrationId]) return;
    if (regType[p.registrationId] === 'team') teamMembers++; else individualParticipants++;
  });
  var publishedDivisions = {};
  rowsOf_('Results').forEach(function (r) {
    if (r.publishStatus === 'published') publishedDivisions[r.competitionId + ':' + r.divisionId] = true;
  });
  var publishedComps = {};
  Object.keys(publishedDivisions).forEach(function (k) { publishedComps[k.split(':')[0]] = true; });
  return {
    totalCompetitions: Object.keys(compsById).length,
    openCompetitions: Object.keys(openComps).length,
    individualParticipants: individualParticipants,
    individualRegistrations: individualRegs,
    teamCount: teamCount,
    teamMembers: teamMembers,
    totalParticipants: individualParticipants + teamMembers,
    publishedResultCompetitions: Object.keys(publishedComps).length,
    publishedResultDivisions: Object.keys(publishedDivisions).length
  };
}

const PHASE_LABELS = {
  preparing: { th: 'เตรียมเปิดรับสมัคร', en: 'Coming Soon' },
  registration: { th: 'กำลังเปิดรับสมัคร', en: 'Registration Open' },
  registration_closed: { th: 'ปิดรับสมัครแล้ว', en: 'Registration Closed' },
  participants: { th: 'ประกาศรายชื่อผู้แข่งขัน', en: 'Participants Announced' },
  competition: { th: 'กำลังแข่งขัน', en: 'Competition In Progress' },
  award: { th: 'กำลังประกาศรางวัล', en: 'Award Ceremony' },
  ended: { th: 'สิ้นสุดกิจกรรม', en: 'Event Ended' }
};

function computeCurrentStatus_(events, settings) {
  var ongoing = events.filter(function (e) { return e.status === 'ongoing'; });
  var phase;
  var priority = ['award', 'competition', 'participants', 'registration'];
  for (var i = 0; i < priority.length && !phase; i++) {
    if (ongoing.some(function (e) { return e.eventType === priority[i]; })) phase = priority[i];
  }
  if (!phase) {
    var regEvents = events.filter(function (e) { return e.eventType === 'registration'; });
    var eventEnd = parseDate_(settings.eventEnd);
    if (events.length && events.every(function (e) { return e.status === 'ended'; }) && (!eventEnd || new Date() > eventEnd)) phase = 'ended';
    else if (regEvents.length && regEvents.every(function (e) { return e.status === 'ended'; })) phase = 'registration_closed';
    else phase = 'preparing';
  }
  var label = PHASE_LABELS[phase];
  return {
    phase: phase,
    labelTH: settings.statusOverride || label.th,
    labelEN: settings.statusOverride ? '' : label.en,
    isOverride: !!settings.statusOverride,
    happeningNow: ongoing
  };
}

/** ข้อมูลหน้าแรกทั้งหมดใน 1 Request (ประหยัด Quota) */
function api_getHomeData() {
  var settings = api_getPublicSettings();
  var events = buildCalendarEvents_();
  var upcoming = events.filter(function (e) { return e.status === 'upcoming'; }).slice(0, 6);
  return {
    settings: settings,
    statistics: settings.showStatistics ? api_getPublicStatistics() : null,
    announcements: settings.module_news ? api_getPublicAnnouncements({ limit: 6 }) : [],
    currentStatus: computeCurrentStatus_(events, settings),
    upcomingEvents: upcoming,
    eventColors: EVENT_TYPE_COLORS
  };
}

function api_getAdminDashboard() {
  var stats = api_getPublicStatistics();
  var regs = rowsOf_('Registrations');
  var byStatus = { pending: 0, confirmed: 0, needs_fix: 0, cancelled: 0 };
  regs.forEach(function (r) { if (byStatus.hasOwnProperty(r.status)) byStatus[r.status]++; });
  var logs = rowsOf_('AuditLogs').slice(-10).reverse().map(function (l) {
    return pick_(l, ['logId', 'actorType', 'action', 'targetType', 'targetId', 'timestamp']);
  });
  return {
    statistics: stats,
    counts: {
      competitionsAll: rowsOf_('Competitions').filter(function (c) { return c.status !== 'archived'; }).length,
      competitionsDraft: rowsOf_('Competitions').filter(function (c) { return c.status === 'draft'; }).length,
      announcements: rowsOf_('Announcements').filter(function (a) { return a.status === 'active'; }).length,
      registrations: regs.length,
      registrationsByStatus: byStatus,
      judges: rowsOf_('Judges').filter(function (j) { return j.status === 'active'; }).length,
      fashionContestants: rowsOf_('FashionContestants').filter(function (f) { return f.status !== 'withdrawn'; }).length,
      classrooms: activeOnly_(rowsOf_('Classrooms')).length,
      grades: activeOnly_(rowsOf_('GradeLevels')).length
    },
    system: api_getSystemStatus(),
    recentLogs: logs
  };
}

/** payload: { page, pageSize, action?, actorType?, search? } */
function api_getAuditLogs(payload) {
  payload = payload || {};
  var rows = rowsOf_('AuditLogs').slice().reverse();
  if (payload.action) rows = rows.filter(function (r) { return r.action === payload.action; });
  if (payload.actorType) rows = rows.filter(function (r) { return r.actorType === payload.actorType; });
  if (payload.search) {
    var q = String(payload.search).toLowerCase();
    rows = rows.filter(function (r) {
      return [r.action, r.targetType, r.targetId, r.actorId, r.reason].join(' ').toLowerCase().indexOf(q) >= 0;
    });
  }
  var actions = {};
  rowsOf_('AuditLogs').forEach(function (r) { actions[r.action] = true; });
  var page = paginate_(rows, payload.page, payload.pageSize || 25);
  page.actions = Object.keys(actions).sort();
  return page;
}
