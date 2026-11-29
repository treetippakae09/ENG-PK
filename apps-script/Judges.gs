/**
 * PK Christmas 2026 — Judges.gs
 * กรรมการ: ไม่ต้อง Login / ไม่มีรหัสผ่าน (ข้อ 6.2, 22)
 *  - Simple Mode: เลือกชื่อแล้วใช้ judgeId (ไม่สามารถยืนยันตัวบุคคลได้จริง — ใช้เมื่อครูควบคุมอุปกรณ์)
 *  - Secure Link Mode: ลิงก์/QR เฉพาะบุคคลที่มี Token อายุจำกัด (เก็บเฉพาะ SHA-256 ของ Token)
 * Judge ID เป็น UUID (ไม่ใช้ชื่อเป็น Primary Key)
 * JudgeAssignments: 1 แถวต่อกรรมการต่อระดับชั้น (contestantId ว่าง = ผู้เข้าประกวดทุกคนในระดับชั้นนั้น)
 */

const JUDGE_TOKEN_DEFAULT_HOURS = 72;

function judgeAssignedGrades_(judgeId) {
  return unique_(rowsOf_('JudgeAssignments').filter(function (a) { return a.judgeId === judgeId && a.status !== 'inactive'; })
    .map(function (a) { return a.gradeId; }));
}

function judgeView_(j, maps) {
  var grades = judgeAssignedGrades_(j.judgeId);
  return {
    judgeId: j.judgeId, judgeName: j.judgeName, judgeNumber: toNum_(j.judgeNumber), status: j.status,
    assignedGradeIds: grades,
    assignedGradeNames: grades.map(function (g) { return (maps.grades[g] || {}).gradeName; }).filter(Boolean),
    hasToken: !!j.tokenHash, tokenExpiry: j.tokenExpiry,
    tokenValid: !!(j.tokenHash && parseDate_(j.tokenExpiry) && parseDate_(j.tokenExpiry) > new Date())
  };
}

function competitionJudges_(comp, includeInactive) {
  return sortBy_(rowsOf_('Judges').filter(function (j) {
    return j.competitionId === comp.competitionId && (includeInactive || j.status === 'active');
  }), 'judgeNumber');
}

/* ============================== Admin ============================== */

function api_getAdminJudges() {
  var comp = fashionCompetition_(false);
  if (!comp) return { configured: false, judges: [] };
  var maps = structureMaps_();
  return { configured: true, judgeMode: getSetting_('judgeMode') || 'secure',
    judges: competitionJudges_(comp, true).map(function (j) { return judgeView_(j, maps); }) };
}

function validateGrades_(gradeIds) {
  var ids = unique_((Array.isArray(gradeIds) ? gradeIds : []).filter(Boolean));
  ids.forEach(function (id) { if (!findById_('GradeLevels', id)) fail_('VALIDATION_ERROR', 'ไม่พบระดับชั้นที่เลือก'); });
  return ids;
}

/** payload: { judgeName, judgeNumber?, status?, assignedGradeIds:[] } */
function api_createJudge(payload, ctx) {
  var comp = fashionCompetition_(true);
  var name = requireText_(payload.judgeName, 'ชื่อกรรมการ', 150);
  var grades = validateGrades_(payload.assignedGradeIds);
  var list = competitionJudges_(comp, true);
  var num = toNum_(payload.judgeNumber) || (list.reduce(function (m, j) { return Math.max(m, toNum_(j.judgeNumber, 0)); }, 0) + 1);
  var ts = nowIso_();
  var j = { judgeId: uuid_(), competitionId: comp.competitionId, judgeName: name, judgeNumber: num, tokenHash: '', tokenExpiry: '',
    status: payload.status === 'inactive' ? 'inactive' : 'active', createdAt: ts, updatedAt: ts };
  insertRow_('Judges', j);
  saveAssignments_(ctx, j, grades, comp);
  logAudit_(ctx, 'CREATE_JUDGE', 'Judge', j.judgeId, '', { judgeName: name, grades: grades }, '');
  return judgeView_(findById_('Judges', j.judgeId), structureMaps_());
}

/** payload: { judgeId, judgeName?, judgeNumber?, status?, assignedGradeIds? } */
function api_updateJudge(payload, ctx) {
  var j = findById_('Judges', payload.judgeId);
  if (!j) fail_('NOT_FOUND', 'ไม่พบกรรมการ');
  var patch = { updatedAt: nowIso_() };
  if (payload.judgeName !== undefined) patch.judgeName = requireText_(payload.judgeName, 'ชื่อกรรมการ', 150);
  if (payload.judgeNumber !== undefined) patch.judgeNumber = toNum_(payload.judgeNumber, j.judgeNumber);
  if (payload.status !== undefined) patch.status = payload.status === 'inactive' ? 'inactive' : 'active';
  var res = updateById_('Judges', j.judgeId, patch);
  logAudit_(ctx, 'UPDATE_JUDGE', 'Judge', j.judgeId, pick_(res.before, ['judgeName', 'judgeNumber', 'status']), pick_(res.after, ['judgeName', 'judgeNumber', 'status']), payload.reason);
  if (payload.assignedGradeIds !== undefined) saveAssignments_(ctx, res.after, validateGrades_(payload.assignedGradeIds), findById_('Competitions', j.competitionId));
  return judgeView_(findById_('Judges', j.judgeId), structureMaps_());
}

/** payload: { judgeId, gradeIds:[] } */
function api_updateJudgeAssignments(payload, ctx) {
  var j = findById_('Judges', payload.judgeId);
  if (!j) fail_('NOT_FOUND', 'ไม่พบกรรมการ');
  saveAssignments_(ctx, j, validateGrades_(payload.gradeIds), findById_('Competitions', j.competitionId));
  return judgeView_(findById_('Judges', j.judgeId), structureMaps_());
}

function saveAssignments_(ctx, judge, gradeIds, comp) {
  var current = rowsOf_('JudgeAssignments').filter(function (a) { return a.judgeId === judge.judgeId; });
  var active = current.filter(function (a) { return a.status !== 'inactive'; }).map(function (a) { return a.gradeId; });
  var changed = gradeIds.length !== active.length || gradeIds.some(function (g) { return active.indexOf(g) < 0; });
  if (!changed) return;
  if (activeFinalSubmission_(judge.judgeId)) fail_('JUDGE_SUBMITTED', 'กรรมการส่งคะแนนครั้งสุดท้ายแล้ว ต้องปลดล็อกก่อนเปลี่ยนระดับชั้นที่รับผิดชอบ');
  var maps = structureMaps_();
  var inserts = [];
  current.forEach(function (a) {
    var want = gradeIds.indexOf(a.gradeId) >= 0;
    if (want && a.status === 'inactive') updateById_('JudgeAssignments', a.assignmentId, { status: 'active' });
    if (!want && a.status !== 'inactive') updateById_('JudgeAssignments', a.assignmentId, { status: 'inactive' });
  });
  gradeIds.forEach(function (g) {
    if (current.some(function (a) { return a.gradeId === g; })) return;
    var grade = maps.grades[g];
    var div = rowsOf_('CompetitionDivisions').filter(function (d) { return d.competitionId === comp.competitionId && d.educationLevelId === grade.educationLevelId && d.status !== 'inactive'; })[0];
    inserts.push({ assignmentId: uuid_(), judgeId: judge.judgeId, competitionId: comp.competitionId, divisionId: div ? div.divisionId : '',
      educationLevelId: grade.educationLevelId, gradeId: g, contestantId: '', assignmentGroupId: judge.judgeId, status: 'active' });
  });
  if (inserts.length) insertRows_('JudgeAssignments', inserts);
  logAudit_(ctx, 'UPDATE_JUDGE_ASSIGNMENTS', 'Judge', judge.judgeId, active, gradeIds, '');
}

/** สร้างลิงก์เฉพาะกรรมการ (Token แสดงครั้งเดียว) — payload: { judgeId, expiresHours? } */
function api_generateJudgeToken(payload, ctx) {
  var j = findById_('Judges', payload.judgeId);
  if (!j) fail_('NOT_FOUND', 'ไม่พบกรรมการ');
  var hours = Math.min(24 * 30, Math.max(1, toNum_(payload.expiresHours, JUDGE_TOKEN_DEFAULT_HOURS)));
  var token = randomToken_();
  var expiry = toIso_(new Date(Date.now() + hours * 3600000));
  updateById_('Judges', j.judgeId, { tokenHash: sha256Hex_(token), tokenExpiry: expiry, updatedAt: nowIso_() });
  logAudit_(ctx, 'GENERATE_JUDGE_TOKEN', 'Judge', j.judgeId, '', { expiresAt: expiry }, '');
  return { judgeId: j.judgeId, token: token, expiresAt: expiry, path: 'judge-scoring.html?t=' + token };
}

function api_revokeJudgeToken(payload, ctx) {
  var j = findById_('Judges', payload.judgeId);
  if (!j) fail_('NOT_FOUND', 'ไม่พบกรรมการ');
  updateById_('Judges', j.judgeId, { tokenHash: '', tokenExpiry: '', updatedAt: nowIso_() });
  logAudit_(ctx, 'REVOKE_JUDGE_TOKEN', 'Judge', j.judgeId, '', '', '');
  return { revoked: true };
}

/* ============================== Judge auth ============================== */

/**
 * ตรวจสิทธิ์กรรมการจาก body.judge = { token } หรือ { judgeId } (Simple Mode เท่านั้น)
 * เรียกจาก Router สำหรับทุก Judge API
 */
function requireJudge_(auth) {
  auth = auth || {};
  var comp = fashionCompetition_(true);
  var mode = getSetting_('judgeMode') || 'secure';
  var judge = null;
  if (auth.token) {
    if (!rateLimit_('judge_token_global', 600, 60)) fail_('RATE_LIMITED', 'มีการเรียกใช้งานมากเกินไป');
    var h = sha256Hex_(String(auth.token));
    judge = rowsOf_('Judges').filter(function (j) { return j.tokenHash && safeEqual_(j.tokenHash, h); })[0];
    if (!judge) fail_('JUDGE_TOKEN_INVALID', 'ลิงก์กรรมการไม่ถูกต้องหรือถูกยกเลิก กรุณาขอลิงก์ใหม่จากผู้ดูแลระบบ');
    if (!parseDate_(judge.tokenExpiry) || parseDate_(judge.tokenExpiry) < new Date()) fail_('JUDGE_TOKEN_EXPIRED', 'ลิงก์กรรมการหมดอายุ กรุณาขอลิงก์ใหม่จากผู้ดูแลระบบ');
  } else if (auth.judgeId) {
    if (mode !== 'simple') fail_('JUDGE_SECURE_REQUIRED', 'ระบบกำหนดให้เข้าใช้งานผ่านลิงก์หรือ QR Code เฉพาะกรรมการ');
    judge = findById_('Judges', auth.judgeId);
  }
  if (!judge || judge.status !== 'active' || judge.competitionId !== comp.competitionId) fail_('JUDGE_UNAUTHORIZED', 'ไม่พบกรรมการ หรือกรรมการถูกปิดการใช้งาน');
  return { judge: judge, competition: comp, mode: mode };
}

/** รายชื่อกรรมการให้เลือก (Simple Mode เท่านั้น) */
function api_getAvailableJudges() {
  if (!toBool_(getSetting_('module_judges'))) fail_('MODULE_DISABLED', 'ระบบกรรมการปิดอยู่');
  var comp = fashionCompetition_(false);
  var mode = getSetting_('judgeMode') || 'secure';
  if (!comp) return { configured: false, mode: mode, judges: [] };
  return { configured: true, mode: mode, competitionNameTH: comp.nameTH,
    judges: mode === 'simple' ? competitionJudges_(comp, false).map(function (j) { return { judgeId: j.judgeId, judgeName: j.judgeName, judgeNumber: toNum_(j.judgeNumber) }; }) : [] };
}

function api_validateJudgeAccess(payload, ctx) {
  var j = ctx.judge;
  return { judgeId: j.judgeId, judgeName: j.judgeName, judgeNumber: toNum_(j.judgeNumber), mode: ctx.judgeMode,
    competitionNameTH: ctx.competition.nameTH, tokenExpiry: j.tokenExpiry || '' };
}
