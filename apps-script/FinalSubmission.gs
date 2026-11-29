/**
 * PK Christmas 2026 — FinalSubmission.gs
 * Global Final Submission (ข้อ 21): กรรมการส่งครั้งเดียวครอบคลุมทุกระดับชั้นที่ได้รับมอบหมาย
 * ไม่มีการส่งแยกรายระดับชั้นหรือแยก ม.ต้น/ม.ปลาย
 *
 * Google Sheets ไม่มี Transaction จึงใช้สถานะ:
 *   preparing → (เขียน Snapshot + เปลี่ยนสถานะคะแนนทั้งหมด) → committed
 *   ถ้าล้มกลางทาง: failed (คืนสถานะคะแนนเป็น draft) — ตรวจและกู้คืนอัตโนมัติทุกครั้งที่กรรมการเปิดหน้า/ส่งใหม่
 *   ผลอย่างเป็นทางการใช้เฉพาะ committed
 * ปลดล็อกโดยแอดมิน: committed → unlocked (ต้องระบุเหตุผล) แล้วกรรมการต้องส่งใหม่ทั้งหมด (เวอร์ชันใหม่)
 */

const PREPARING_TIMEOUT_MS = 5 * 60 * 1000;

function activeFinalSubmission_(judgeId) {
  return rowsOf_('GlobalJudgeFinalSubmissions').filter(function (g) { return g.judgeId === judgeId && g.finalStatus === 'committed'; })[0] || null;
}

/** กู้คืน Final Submission ที่ค้างสถานะ preparing (เช่น Script timeout) */
function recoverStaleFinalSubmissions_(judgeId, force, inLock) {
  var stale = rowsOf_('GlobalJudgeFinalSubmissions').filter(function (g) {
    if (g.judgeId !== judgeId || g.finalStatus !== 'preparing') return false;
    var t = parseDate_(g.updatedAt);
    return force || !t || Date.now() - t.getTime() > PREPARING_TIMEOUT_MS;
  });
  if (!stale.length) return 0;
  var run = function () { stale.forEach(function (g) { revertFinalSubmission_(g, 'failed', 'กู้คืนอัตโนมัติ: บันทึกไม่ครบ'); }); };
  if (inLock) run(); else withScriptLock_(run); // ห้ามขอ Lock ซ้อนเมื่อถูกเรียกจากคำขอที่ถือ Lock อยู่แล้ว
  return stale.length;
}

function revertFinalSubmission_(g, toStatus, reason) {
  var ts = nowIso_();
  rowsOf_('ScoreSubmissions').filter(function (s) { return s.globalFinalSubmissionId === g.globalFinalSubmissionId; }).forEach(function (s) {
    updateById_('ScoreSubmissions', s.submissionId, { submissionStatus: 'draft', globalFinalSubmissionId: '', confirmedAt: '', updatedAt: ts });
  });
  updateById_('GlobalJudgeFinalSubmissions', g.globalFinalSubmissionId, { finalStatus: toStatus, unlockReason: reason || '', updatedAt: ts });
  logAudit_({ actorId: 'system', actorType: 'system' }, 'FINAL_SUBMISSION_' + toStatus.toUpperCase(), 'GlobalJudgeFinalSubmission', g.globalFinalSubmissionId, '', '', reason);
}

/** ตรวจความพร้อมก่อนส่ง — คืนรายการที่ขาดแยกระดับชั้น/ผู้เข้าประกวด/เกณฑ์ */
function validateFinal_(ctx) {
  var scope = judgeScope_(ctx);
  var scoreMap = judgeScoreMap_(scope);
  var win = judgingWindow_();
  var issues = [];
  if (!win.isOpenNow) issues.push({ type: 'window', message: win.message });
  if (!scope.grades.length) issues.push({ type: 'assignment', message: 'ยังไม่ได้รับมอบหมายระดับชั้น' });
  var missing = [];
  var critMissing = {};
  scope.contestants.forEach(function (c) {
    var crit = scope.criteria[c.divisionId];
    if (!crit) { critMissing[c.divisionId] = true; return; }
    var st = scoreMap[c.contestantId];
    if (!st || !st.complete) {
      missing.push({ contestantId: c.contestantId, contestantNumber: c.contestantNumber, studentName: c.studentName, gradeId: c.gradeId, gradeName: c.gradeName,
        missingCriteria: crit.criteria.filter(function (k) { return !st || st.scores[k.criterionId] === null; }).map(function (k) { return k.criterionName; }) });
    }
  });
  Object.keys(critMissing).forEach(function () { issues.push({ type: 'criteria', message: 'ยังไม่มีเกณฑ์การให้คะแนนสำหรับบางช่วงชั้น' }); });
  if (missing.length) issues.push({ type: 'incomplete', message: 'ยังให้คะแนนไม่ครบ ' + missing.length + ' คน' });
  var gp = gradeProgress_(scope, scoreMap);
  return {
    ok: !issues.length,
    issues: issues,
    missing: missing,
    gradeProgress: gp,
    global: globalProgress_(gp),
    expectedContestantCount: scope.contestants.length,
    completedContestantCount: scope.contestants.length - missing.length,
    gradeCount: scope.grades.length,
    scope: scope,
    scoreMap: scoreMap
  };
}

function api_validateGlobalFinalSubmission(payload, ctx) {
  recoverStaleFinalSubmissions_(ctx.judge.judgeId);
  var fs = finalStatusFor_(ctx.judge.judgeId);
  var v = validateFinal_(ctx);
  if (fs.status === 'committed') v.issues.unshift({ type: 'submitted', message: 'ส่งคะแนนครั้งสุดท้ายแล้ว' });
  delete v.scope; delete v.scoreMap;
  v.ok = v.ok && fs.status !== 'committed';
  v.finalSubmission = fs;
  return v;
}

/**
 * ส่งคะแนนทุกระดับชั้นครั้งเดียว
 * payload: { idempotencyKey, clientPendingCount }
 */
function api_submitAllGradeScores(payload, ctx) {
  var judge = ctx.judge;
  var key = cleanText_(payload.idempotencyKey, 80);
  if (!key) fail_('VALIDATION_ERROR', 'ไม่มี idempotencyKey');
  var same = rowsOf_('GlobalJudgeFinalSubmissions').filter(function (g) { return g.judgeId === judge.judgeId && g.idempotencyKey === key && g.finalStatus === 'committed'; })[0];
  if (same) return { duplicate: true, finalSubmission: finalStatusFor_(judge.judgeId), receipt: receipt_(ctx, same) };
  if (toNum_(payload.clientPendingCount, 0) > 0) fail_('PENDING_SYNC', 'ยังมีคะแนนที่รอส่งจากอุปกรณ์ ' + payload.clientPendingCount + ' รายการ กรุณารอให้บันทึกครบก่อน');
  if (activeFinalSubmission_(judge.judgeId)) fail_('ALREADY_SUBMITTED', 'ส่งคะแนนครั้งสุดท้ายแล้ว');
  recoverStaleFinalSubmissions_(judge.judgeId, true, true);

  var v = validateFinal_(ctx);
  if (!v.ok) fail_('INCOMPLETE', v.issues[0].message, { issues: v.issues, missing: v.missing });

  var prevVersions = rowsOf_('GlobalJudgeFinalSubmissions').filter(function (g) { return g.judgeId === judge.judgeId; }).length;
  var ts = nowIso_();
  var g = {
    globalFinalSubmissionId: uuid_(), judgeId: judge.judgeId, competitionId: v.scope.comp.competitionId, assignmentGroupId: judge.judgeId,
    assignedGradeIds: JSON.stringify(v.scope.grades.map(function (x) { return x.gradeId; })),
    expectedContestantCount: v.expectedContestantCount, completedContestantCount: v.completedContestantCount,
    finalStatus: 'preparing', submissionVersion: prevVersions + 1, idempotencyKey: key, submittedAt: '', unlockedAt: '', unlockedBy: '', unlockReason: '', updatedAt: ts
  };
  insertRow_('GlobalJudgeFinalSubmissions', g);
  try {
    var js = judgeSubmissions_(judge.judgeId, v.scope.comp.competitionId);
    var snaps = [];
    v.scope.contestants.forEach(function (c) {
      var crit = v.scope.criteria[c.divisionId];
      var sub = findSubmission_(js.subs, c.contestantId, crit.version);
      var st = v.scoreMap[c.contestantId];
      snaps.push({ snapshotId: uuid_(), globalFinalSubmissionId: g.globalFinalSubmissionId, submissionId: sub.submissionId, contestantId: c.contestantId,
        divisionId: c.divisionId, gradeId: c.gradeId, criteriaVersion: crit.version, scoreRevision: sub.revision, totalScore: st.totalScore,
        maxScore: crit.maxTotal, snapshotData: JSON.stringify(st.scores), createdAt: ts });
      updateById_('ScoreSubmissions', sub.submissionId, { submissionStatus: 'submitted', globalFinalSubmissionId: g.globalFinalSubmissionId, confirmedAt: ts, updatedAt: ts });
    });
    if (snaps.length) insertRows_('FinalScoreSnapshots', snaps);
    updateById_('GlobalJudgeFinalSubmissions', g.globalFinalSubmissionId, { finalStatus: 'committed', submittedAt: ts, updatedAt: nowIso_() });
  } catch (e) {
    resetTableCache_();
    revertFinalSubmission_(findById_('GlobalJudgeFinalSubmissions', g.globalFinalSubmissionId), 'failed', 'ส่งไม่สำเร็จ: ' + e.message);
    throw e;
  }
  logAudit_({ actorId: judge.judgeId, actorType: 'judge' }, 'FINAL_SUBMISSION_COMMITTED', 'GlobalJudgeFinalSubmission', g.globalFinalSubmissionId, '',
    { version: g.submissionVersion, grades: v.gradeCount, contestants: v.expectedContestantCount }, '');
  resetTableCache_();
  return { duplicate: false, finalSubmission: finalStatusFor_(judge.judgeId), receipt: receipt_(ctx, findById_('GlobalJudgeFinalSubmissions', g.globalFinalSubmissionId)) };
}

function receipt_(ctx, g) {
  return { judgeName: ctx.judge.judgeName, gradeCount: safeJsonParse_(g.assignedGradeIds, []).length, contestantCount: toNum_(g.expectedContestantCount, 0),
    submittedAt: g.submittedAt, version: toNum_(g.submissionVersion, 1), globalFinalSubmissionId: g.globalFinalSubmissionId };
}

function api_getGlobalFinalSubmissionStatus(payload, ctx) {
  recoverStaleFinalSubmissions_(ctx.judge.judgeId);
  return finalStatusFor_(ctx.judge.judgeId);
}

/* ============================== Admin ============================== */

function api_getGlobalJudgeSubmissionProgress() {
  var comp = fashionCompetition_(true);
  return competitionJudges_(comp, false).map(function (j) {
    var fs = finalStatusFor_(j.judgeId);
    return { judgeId: j.judgeId, judgeName: j.judgeName, judgeNumber: toNum_(j.judgeNumber), status: fs.status, submittedAt: fs.submittedAt, version: fs.version, history: fs.history };
  });
}

/** payload: { judgeId, reason } */
function api_unlockGlobalJudgeSubmission(payload, ctx) {
  var reason = cleanText_(payload.reason, 500);
  if (!reason) fail_('VALIDATION_ERROR', 'กรุณาระบุเหตุผลในการปลดล็อก');
  var g = activeFinalSubmission_(payload.judgeId);
  if (!g) fail_('NOT_FOUND', 'กรรมการยังไม่ได้ส่งคะแนนครั้งสุดท้าย');
  var ts = nowIso_();
  rowsOf_('ScoreSubmissions').filter(function (s) { return s.globalFinalSubmissionId === g.globalFinalSubmissionId; }).forEach(function (s) {
    updateById_('ScoreSubmissions', s.submissionId, { submissionStatus: 'draft', confirmedAt: '', updatedAt: ts });
  });
  updateById_('GlobalJudgeFinalSubmissions', g.globalFinalSubmissionId, { finalStatus: 'unlocked', unlockedAt: ts, unlockedBy: ctx.actorId, unlockReason: reason, updatedAt: ts });
  logAudit_(ctx, 'UNLOCK_FINAL_SUBMISSION', 'GlobalJudgeFinalSubmission', g.globalFinalSubmissionId, { status: 'committed' }, { status: 'unlocked' }, reason);
  // ผลรางวัล Fashion Show ที่ยืนยันแล้ว → ต้องตรวจสอบใหม่
  var locked = rowsOf_('Results').filter(function (r) {
    return r.competitionId === g.competitionId && r.sourceType === 'fashion_ranking' && ['finalized', 'ceremony_ready', 'published'].indexOf(r.publishStatus) >= 0;
  });
  if (locked.length) markResultsNeedReview_(ctx, locked, 'ปลดล็อกคะแนนกรรมการหลังยืนยันผล');
  return { unlocked: true, resultsNeedReview: locked.length > 0 };
}
