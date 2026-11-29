/**
 * PK Christmas 2026 — Scoring.gs
 * ระบบกรรมการให้คะแนน + Auto-save (ข้อ 19–20)
 *
 * - Upsert ตาม Unique Key: competitionId + judgeId + contestantId + criteriaVersion (ไม่สร้างแถวใหม่ทุกครั้งที่แก้)
 * - revision = clientRevision ที่เพิ่มขึ้นเสมอจากอุปกรณ์ (ms × 1000 + ลำดับ) → คำขอเก่าที่มาถึงทีหลังจะไม่ทับคะแนนล่าสุด
 * - requestId → คำขอซ้ำ (retry) ได้ผลเดิม (idempotent)
 * - ช่องว่าง = ยังไม่ให้คะแนน (null) ห้ามแปลงเป็น 0 · คะแนน 0 = ให้คะแนนแล้ว
 * - Backend คำนวณคะแนนรวมใหม่เสมอ ไม่เชื่อค่าจาก Frontend
 * - กรรมการเห็นเฉพาะคะแนนของตนเอง ไม่เห็นอันดับหรือคะแนนกรรมการคนอื่น
 */

/** ช่วงเวลาประเมิน */
function judgingWindow_() {
  var s = getSettingsMap_();
  var now = new Date();
  var start = parseDate_(s.judgingStart), end = parseDate_(s.judgingEnd);
  var open = toBool_(s.judgingOpen);
  var msg = '';
  if (!open) msg = 'ผู้ดูแลระบบยังไม่เปิดระบบให้คะแนน';
  else if (start && now < start) msg = 'ยังไม่ถึงเวลาเริ่มประเมิน';
  else if (end && now > end) msg = 'หมดเวลาการประเมินแล้ว';
  return { open: open, start: s.judgingStart || '', end: s.judgingEnd || '', isOpenNow: !msg, message: msg };
}

/** ขอบเขตงานของกรรมการ: ระดับชั้น ผู้เข้าประกวด เกณฑ์ (ต่อ Division) */
function judgeScope_(ctx) {
  var comp = ctx.competition, judge = ctx.judge;
  var maps = structureMaps_();
  var gradeIds = judgeAssignedGrades_(judge.judgeId);
  var all = fashionContestantViews_(comp, false);
  var contestants = all.filter(function (c) { return gradeIds.indexOf(c.gradeId) >= 0; });
  var criteria = {};
  unique_(contestants.map(function (c) { return c.divisionId; }).concat(fashionDivisions_(comp).map(function (d) { return d.divisionId; })))
    .forEach(function (d) { criteria[d] = activeCriteria_(d); });
  var grades = gradeIds.map(function (g) { return maps.grades[g]; }).filter(Boolean)
    .sort(function (a, b) { return toNum_(a.sortOrder, 0) - toNum_(b.sortOrder, 0); })
    .map(function (g) {
      var lv = maps.levels[g.educationLevelId] || {};
      var div = fashionDivisions_(comp).filter(function (d) { return d.educationLevelId === g.educationLevelId; })[0];
      return { gradeId: g.gradeId, gradeName: g.gradeName, educationLevelId: g.educationLevelId, educationLevelNameTH: lv.nameTH || '',
        divisionId: div ? div.divisionId : '', contestantCount: contestants.filter(function (c) { return c.gradeId === g.gradeId; }).length };
    });
  return { comp: comp, judge: judge, grades: grades, contestants: contestants, criteria: criteria };
}

/** คะแนนของกรรมการ (เฉพาะเวอร์ชันเกณฑ์ปัจจุบันของแต่ละ Division) */
function judgeSubmissions_(judgeId, compId) {
  var subs = rowsOf_('ScoreSubmissions').filter(function (s) { return s.judgeId === judgeId && s.competitionId === compId; });
  var ids = {};
  subs.forEach(function (s) { ids[s.submissionId] = true; });
  var details = {};
  rowsOf_('ScoreDetails').forEach(function (d) { if (ids[d.submissionId]) (details[d.submissionId] = details[d.submissionId] || []).push(d); });
  return { subs: subs, details: details };
}

/** สถานะคะแนนของผู้เข้าประกวด 1 คน */
function scoreState_(sub, details, crit) {
  var scores = {};
  crit.criteria.forEach(function (c) { scores[c.criterionId] = null; });
  (details || []).forEach(function (d) {
    if (scores.hasOwnProperty(d.criterionId) && d.score !== '' && d.score !== null) scores[d.criterionId] = toNum_(d.score);
  });
  var filled = crit.criteria.filter(function (c) { return scores[c.criterionId] !== null; });
  var total = filled.reduce(function (s, c) { return s + scores[c.criterionId]; }, 0);
  return {
    scores: scores,
    totalScore: Math.round(total * 100) / 100,
    maxTotalScore: crit.maxTotal,
    filledCount: filled.length,
    criteriaCount: crit.criteria.length,
    complete: crit.criteria.length > 0 && filled.length === crit.criteria.length,
    status: sub ? sub.submissionStatus : 'none',
    revision: sub ? toNum_(sub.revision, 0) : 0,
    criteriaVersion: crit.version,
    lastAutoSavedAt: sub ? sub.lastAutoSavedAt : ''
  };
}

function findSubmission_(subs, contestantId, version) {
  return subs.filter(function (s) { return s.contestantId === contestantId && toNum_(s.criteriaVersion) === version; })[0] || null;
}

/** คะแนนทั้งหมดของกรรมการ: { contestantId: state } */
function judgeScoreMap_(scope) {
  var js = judgeSubmissions_(scope.judge.judgeId, scope.comp.competitionId);
  var out = {};
  scope.contestants.forEach(function (c) {
    var crit = scope.criteria[c.divisionId];
    if (!crit) return;
    var sub = findSubmission_(js.subs, c.contestantId, crit.version);
    out[c.contestantId] = scoreState_(sub, sub ? js.details[sub.submissionId] : [], crit);
  });
  return out;
}

function gradeProgress_(scope, scoreMap) {
  return scope.grades.map(function (g) {
    var list = scope.contestants.filter(function (c) { return c.gradeId === g.gradeId; });
    var complete = list.filter(function (c) { return scoreMap[c.contestantId] && scoreMap[c.contestantId].complete; }).length;
    var partial = list.filter(function (c) { var s = scoreMap[c.contestantId]; return s && !s.complete && s.filledCount > 0; }).length;
    return { gradeId: g.gradeId, gradeName: g.gradeName, total: list.length, complete: complete, partial: partial,
      state: !list.length ? 'empty' : complete === list.length ? 'complete' : (complete || partial) ? 'partial' : 'none' };
  });
}

function globalProgress_(gp) {
  var total = gp.reduce(function (s, g) { return s + g.total; }, 0);
  var done = gp.reduce(function (s, g) { return s + g.complete; }, 0);
  return { total: total, complete: done, percent: total ? Math.round(done / total * 100) : 0 };
}

function finalStatusFor_(judgeId) {
  var rows = rowsOf_('GlobalJudgeFinalSubmissions').filter(function (g) { return g.judgeId === judgeId; })
    .sort(function (a, b) { return toNum_(b.submissionVersion, 0) - toNum_(a.submissionVersion, 0); });
  var cur = rows[0];
  return {
    status: cur ? cur.finalStatus : 'none',
    submittedAt: cur && cur.finalStatus === 'committed' ? cur.submittedAt : '',
    version: cur ? toNum_(cur.submissionVersion, 1) : 0,
    globalFinalSubmissionId: cur ? cur.globalFinalSubmissionId : '',
    unlockReason: cur && cur.finalStatus === 'unlocked' ? cur.unlockReason : '',
    history: rows.map(function (r) { return { version: toNum_(r.submissionVersion), status: r.finalStatus, submittedAt: r.submittedAt, unlockedAt: r.unlockedAt, unlockReason: r.unlockReason }; })
  };
}

/* ============================== Judge API ============================== */

/** ข้อมูลทั้งหมดของหน้ากรรมการใน 1 Request */
function api_getJudgeAssignments(payload, ctx) {
  recoverStaleFinalSubmissions_(ctx.judge.judgeId);
  var scope = judgeScope_(ctx);
  var scoreMap = judgeScoreMap_(scope);
  var gp = gradeProgress_(scope, scoreMap);
  return {
    judge: { judgeId: scope.judge.judgeId, judgeName: scope.judge.judgeName, judgeNumber: toNum_(scope.judge.judgeNumber) },
    competition: { competitionId: scope.comp.competitionId, nameTH: scope.comp.nameTH },
    judging: judgingWindow_(),
    grades: scope.grades,
    contestants: scope.contestants.map(function (c) {
      return { contestantId: c.contestantId, contestantNumber: c.contestantNumber, runwayOrder: c.runwayOrder, studentName: c.studentName,
        gradeId: c.gradeId, gradeName: c.gradeName, classroomName: c.classroomName, divisionId: c.divisionId,
        country: c.country, cultureName: c.cultureName, costumeName: c.costumeName, photoUrl: c.photoUrl };
    }),
    criteria: scope.criteria,
    scores: scoreMap,
    gradeProgress: gp,
    globalProgress: globalProgress_(gp),
    finalSubmission: finalStatusFor_(scope.judge.judgeId),
    serverTime: nowIso_()
  };
}

function api_getAssignedGrades(payload, ctx) { return judgeScope_(ctx).grades; }

function api_getContestantsByGrade(payload, ctx) {
  return api_getJudgeAssignments(payload, ctx).contestants.filter(function (c) { return !payload.gradeId || c.gradeId === payload.gradeId; });
}

function api_getScoringCriteria(payload, ctx) { return judgeScope_(ctx).criteria; }

function api_getAllDraftScores(payload, ctx) { return judgeScoreMap_(judgeScope_(ctx)); }

function api_getJudgeDraftScores(payload, ctx) {
  var m = judgeScoreMap_(judgeScope_(ctx));
  if (payload && payload.contestantId) return m[payload.contestantId] || null;
  return m;
}

function api_getJudgeGradeProgress(payload, ctx) {
  var scope = judgeScope_(ctx);
  return gradeProgress_(scope, judgeScoreMap_(scope));
}

function api_getGlobalJudgeProgress(payload, ctx) {
  var scope = judgeScope_(ctx);
  var gp = gradeProgress_(scope, judgeScoreMap_(scope));
  return { grades: gp, global: globalProgress_(gp), finalSubmission: finalStatusFor_(scope.judge.judgeId) };
}

/** ตรวจค่า 1 คะแนนตามเกณฑ์ — คืน null เมื่อเว้นว่าง */
function validateScoreValue_(c, v) {
  if (v === null || v === undefined || v === '') return null;
  var n = typeof v === 'number' ? v : Number(String(v).trim());
  if (isNaN(n)) fail_('INVALID_SCORE', c.criterionName + ': คะแนนต้องเป็นตัวเลข');
  if (n < c.minScore) fail_('INVALID_SCORE', c.criterionName + ': คะแนนต้องไม่ต่ำกว่า ' + c.minScore);
  if (n > c.maxScore) fail_('INVALID_SCORE', c.criterionName + ': คะแนนต้องไม่เกิน ' + c.maxScore);
  var f = Math.pow(10, c.decimalPlaces);
  if (Math.abs(Math.round(n * f) - n * f) > 1e-6) fail_('INVALID_SCORE', c.criterionName + ': ทศนิยมได้ไม่เกิน ' + c.decimalPlaces + ' ตำแหน่ง');
  return Math.round(n * f) / f;
}

/**
 * บันทึกคะแนนอัตโนมัติ
 * payload: { contestantId, criteriaVersion, scores:{criterionId: number|null}, clientRevision, requestId }
 * คืน { accepted, stale, duplicate, submission: state }
 */
function api_autoSaveScore(payload, ctx) {
  var win = judgingWindow_();
  if (!win.isOpenNow) fail_('JUDGING_CLOSED', win.message);
  var fs = finalStatusFor_(ctx.judge.judgeId);
  if (fs.status === 'committed') fail_('SCORES_LOCKED', 'ส่งคะแนนครั้งสุดท้ายแล้ว ไม่สามารถแก้ไขได้ เว้นแต่ผู้ดูแลระบบปลดล็อก');
  if (fs.status === 'preparing') fail_('SERVER_BUSY', 'กำลังบันทึกการส่งคะแนน กรุณารอสักครู่');

  var scope = judgeScope_(ctx);
  var c = scope.contestants.filter(function (x) { return x.contestantId === payload.contestantId; })[0];
  if (!c) fail_('NOT_ASSIGNED', 'ผู้เข้าประกวดนี้ไม่อยู่ในระดับชั้นที่ได้รับมอบหมาย');
  var crit = scope.criteria[c.divisionId];
  if (!crit) fail_('CRITERIA_NOT_READY', 'ยังไม่มีเกณฑ์การให้คะแนนสำหรับช่วงชั้นนี้');
  if (toNum_(payload.criteriaVersion) !== crit.version) fail_('CRITERIA_CHANGED', 'เกณฑ์การให้คะแนนถูกปรับเป็นเวอร์ชันใหม่ กรุณาโหลดหน้าใหม่', { criteriaVersion: crit.version });

  var clientRevision = toNum_(payload.clientRevision);
  if (!clientRevision || clientRevision < 0) fail_('VALIDATION_ERROR', 'ไม่มีเลข revision ของคำขอ');
  var requestId = cleanText_(payload.requestId, 80);

  var input = payload.scores || {};
  var byId = {};
  crit.criteria.forEach(function (x) { byId[x.criterionId] = x; });
  var clean = {};
  Object.keys(input).forEach(function (cid) {
    if (!byId[cid]) fail_('INVALID_SCORE', 'พบเกณฑ์ที่ไม่อยู่ในเวอร์ชันปัจจุบัน');
    clean[cid] = validateScoreValue_(byId[cid], input[cid]);
  });

  var js = judgeSubmissions_(scope.judge.judgeId, scope.comp.competitionId);
  var sub = findSubmission_(js.subs, c.contestantId, crit.version);
  if (sub && requestId && sub.requestId === requestId) {
    return { accepted: true, duplicate: true, stale: false, contestantId: c.contestantId, submission: scoreState_(sub, js.details[sub.submissionId], crit) };
  }
  if (sub && clientRevision <= toNum_(sub.revision, 0)) {
    return { accepted: false, duplicate: false, stale: true, contestantId: c.contestantId, submission: scoreState_(sub, js.details[sub.submissionId], crit) };
  }

  var ts = nowIso_();
  var details = sub ? (js.details[sub.submissionId] || []) : [];
  var merged = {};
  details.forEach(function (d) { if (byId[d.criterionId]) merged[d.criterionId] = d.score === '' ? null : toNum_(d.score); });
  Object.keys(clean).forEach(function (cid) { merged[cid] = clean[cid]; });
  var total = Object.keys(merged).reduce(function (s, k) { return s + (merged[k] === null || merged[k] === undefined ? 0 : merged[k]); }, 0);
  total = Math.round(total * 100) / 100;

  var submissionId;
  if (sub) {
    submissionId = sub.submissionId;
    updateById_('ScoreSubmissions', submissionId, { totalScore: total, maxTotalScore: crit.maxTotal, submissionStatus: 'draft', revision: clientRevision,
      requestId: requestId, lastAutoSavedAt: ts, updatedAt: ts });
  } else {
    submissionId = uuid_();
    insertRow_('ScoreSubmissions', { submissionId: submissionId, competitionId: scope.comp.competitionId, divisionId: c.divisionId, gradeId: c.gradeId,
      contestantId: c.contestantId, judgeId: scope.judge.judgeId, criteriaVersion: crit.version, totalScore: total, maxTotalScore: crit.maxTotal,
      submissionStatus: 'draft', globalFinalSubmissionId: '', revision: clientRevision, requestId: requestId, lastAutoSavedAt: ts, confirmedAt: '', updatedAt: ts });
  }
  var inserts = [];
  Object.keys(clean).forEach(function (cid) {
    var d = details.filter(function (x) { return x.criterionId === cid; })[0];
    var val = clean[cid] === null ? '' : clean[cid];
    if (d) {
      if (String(d.score) !== String(val)) updateById_('ScoreDetails', d.scoreDetailId, { score: val, maxScore: byId[cid].maxScore, revision: clientRevision, updatedAt: ts });
    } else {
      inserts.push({ scoreDetailId: uuid_(), submissionId: submissionId, criterionId: cid, score: val, maxScore: byId[cid].maxScore, revision: clientRevision, updatedAt: ts });
    }
  });
  if (inserts.length) insertRows_('ScoreDetails', inserts);
  resetTableCache_();
  var js2 = judgeSubmissions_(scope.judge.judgeId, scope.comp.competitionId);
  var sub2 = findSubmission_(js2.subs, c.contestantId, crit.version);
  // ไม่บันทึก Audit ทุกครั้งที่พิมพ์ (ลดภาระ) — ประวัติอยู่ใน revision และ Final Snapshot
  return { accepted: true, duplicate: false, stale: false, contestantId: c.contestantId, submission: scoreState_(sub2, js2.details[sub2.submissionId], crit) };
}
