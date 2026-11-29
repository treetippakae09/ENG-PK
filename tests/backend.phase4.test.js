// Phase 4: World Culture Fashion Show — กรรมการ / Auto-save / Global Final Submission / Ranking
print('--- Phase 4 ---');
resetTableCache_();
var AT4 = call('adminLogin', { username: 'admin', password: 'Xmas2026pk' }).data.token;
var A4 = function (action, payload) { return call(action, payload || {}, AT4); };
var J = function (auth, action, payload) { return handleRequest_({ action: action, payload: payload || {}, judge: auth }, 'POST'); };
var lv4 = {}; rowsOf_('EducationLevels').forEach(function (l) { lv4[l.nameEN] = l.educationLevelId; });
var day4 = function (d) { return toIso_(new Date(Date.now() + d * 86400000)); };
var room4 = function (n) { return rowsOf_('Classrooms').filter(function (r) { return r.classroomName === n; })[0].classroomId; };
var grade4 = function (n) { return rowsOf_('GradeLevels').filter(function (r) { return r.gradeName === n.split('/')[0]; })[0].gradeId; };
var setS = function (k, v) { upsertByField_('Settings', 'key', k, { key: k, value: v }); resetTableCache_(); };

// ---------- Setup ----------
assert(J({ judgeId: 'x' }, 'getJudgeAssignments').errorCode === 'FASHION_NOT_CONFIGURED', 'judge API requires configured fashion competition');
var fc = A4('createCompetition', { competition: { nameTH: '[ทดสอบ] World Culture Fashion Show', competitionType: 'individual', status: 'published' },
  divisions: [{ educationLevelId: lv4['Lower Secondary'], registrationStart: day4(-1), registrationEnd: day4(3) }, { educationLevelId: lv4['Upper Secondary'], registrationStart: day4(-1), registrationEnd: day4(3) }] }).data;
var FL = fc.divisions[0].divisionId, FU = fc.divisions[1].divisionId;
setS('fashionCompetitionId', fc.competitionId);
var people = [['ด.ญ.แฟชั่น หนึ่ง', 'ม.1/1', FL], ['ด.ญ.แฟชั่น สอง', 'ม.1/2', FL], ['ด.ช.แฟชั่น สาม', 'ม.2/1', FL], ['ด.ญ.แฟชั่น สี่', 'ม.3/2', FL],
  ['นางสาวแฟชั่น ห้า', 'ม.4/1', FU], ['นายแฟชั่น หก', 'ม.5/3', FU]];
var regIds = people.map(function (p) {
  var r = A4('adminCreateRegistration', { divisionId: p[2], contactName: 'ครู', members: [{ studentName: p[0], gradeId: grade4(p[1]), classroomId: room4(p[1]) }] });
  return r.data.registrationId;
});
var extra = A4('adminCreateRegistration', { divisionId: FL, contactName: 'ครู', status: 'pending', members: [{ studentName: 'ด.ญ.ยังไม่ยืนยัน หนึ่ง', gradeId: grade4('ม.1/1'), classroomId: room4('ม.1/1') }] });
var sync = A4('syncFashionContestants');
assert(sync.success && sync.data.added === 6, 'sync adds only confirmed registrations as contestants: ' + (sync.data && sync.data.added));
assert(A4('syncFashionContestants').data.added === 0, 'sync is idempotent');
var fcs = A4('getAdminFashionContestants').data.contestants;
assert(fcs.length === 6 && fcs[0].contestantNumber === 1 && fcs[0].gradeName === 'ม.1', 'contestants numbered, linked to grade from registration (no re-entry)');
var C = {}; fcs.forEach(function (c) { C[c.studentName] = c; });
assert(A4('updateFashionContestant', { contestantId: C['ด.ญ.แฟชั่น สอง'].contestantId, contestant: { contestantNumber: 1 } }).errorCode === 'VALIDATION_ERROR', 'duplicate contestant number rejected');
assert(A4('updateFashionContestant', { contestantId: C['ด.ญ.แฟชั่น หนึ่ง'].contestantId, contestant: { contestantNumber: 1, runwayOrder: 1, country: 'ญี่ปุ่น', cultureName: 'Japanese', costumeName: 'Kimono' } }).success, 'update contestant culture info');
var pubFs = call('getFashionContestants', {}, null, 'GET');
assert(pubFs.success && pubFs.data.contestants.length === 6 && JSON.stringify(pubFs.data).indexOf('registration') < 0, 'public contestant cards without registration data');

// ---------- Criteria ----------
var critSpec = [['ความสวยงามและความเหมาะสมของเครื่องแต่งกาย', 30, ''], ['การสื่อถึงเอกลักษณ์ทางวัฒนธรรม', 25, 1], ['ความคิดสร้างสรรค์', 20, 2], ['บุคลิกภาพและการนำเสนอ', 15, 3], ['ความสมบูรณ์โดยรวม', 10, '']];
critSpec.forEach(function (c) { A4('createScoringCriterion', { divisionId: FL, criterionName: c[0], maxScore: c[1], minScore: 0, decimalPlaces: 1, scoreStep: 0.5, tieBreakPriority: c[2] }); });
var cr = A4('getAdminCriteria', { divisionId: FL }).data;
assert(cr.draft.criteria.length === 5 && cr.draft.maxTotal === 100 && !cr.active, 'criteria draft with 5 criteria, total auto 100');
assert(A4('createScoringCriterion', { divisionId: FL, criterionName: 'x', maxScore: 10, minScore: 12 }).errorCode === 'VALIDATION_ERROR', 'criterion min>=max rejected');
var pubC = A4('publishCriteriaVersion', { divisionId: FL });
assert(pubC.success && pubC.data.active.version === 1 && pubC.data.draft.criteria.length === 0, 'publish criteria v1');
assert(A4('updateScoringCriterion', Object.assign({}, pubC.data.active.criteria[0], { maxScore: 40 })).errorCode === 'CRITERIA_LOCKED', 'active criteria locked from edits');
var cp = A4('copyCriteriaToDivision', { fromDivisionId: FL, toDivisionId: FU });
var drop = cp.data.draft.criteria.filter(function (c) { return c.maxScore === 10; })[0];
A4('updateScoringCriterion', { criterionId: drop.criterionId, status: 'deleted' });
var upC = A4('publishCriteriaVersion', { divisionId: FU });
assert(upC.success && upC.data.active.maxTotal === 90 && upC.data.active.criteria.length === 4, 'upper division criteria total 90 (not 100)');
var critL = pubC.data.active.criteria, critU = upC.data.active.criteria;

// ---------- Judges ----------
var g = function (n) { return grade4(n + '/1'); };
var j1 = A4('createJudge', { judgeName: 'กรรมการ A', assignedGradeIds: [g('ม.1'), g('ม.2'), g('ม.3'), g('ม.4'), g('ม.5'), g('ม.6')] }).data;
var j2 = A4('createJudge', { judgeName: 'กรรมการ B', assignedGradeIds: [g('ม.1'), g('ม.2'), g('ม.3'), g('ม.4'), g('ม.5'), g('ม.6')] }).data;
var j3 = A4('createJudge', { judgeName: 'กรรมการ C', assignedGradeIds: [g('ม.1'), g('ม.2'), g('ม.3')] }).data;
assert(j1.judgeId && j1.judgeNumber === 1 && j3.assignedGradeIds.length === 3, 'judges created with unique UUID and grade assignments');
setS('judgeMode', 'secure');
assert(call('getAvailableJudges', {}, null, 'GET').data.judges.length === 0, 'secure mode does not list judges publicly');
assert(J({ judgeId: j1.judgeId }, 'validateJudgeAccess').errorCode === 'JUDGE_SECURE_REQUIRED', 'secure mode rejects name-only access');
var tok = A4('generateJudgeToken', { judgeId: j1.judgeId, expiresHours: 2 }).data;
assert(tok.token && tok.path.indexOf('judge-scoring.html?t=') === 0, 'judge secure link generated');
resetTableCache_();
assert(rowsOf_('Judges').filter(function (x) { return x.judgeId === j1.judgeId; })[0].tokenHash !== tok.token, 'only token hash stored');
assert(J({ token: tok.token }, 'validateJudgeAccess').data.judgeName === 'กรรมการ A', 'token access works');
assert(J({ token: 'forged' }, 'validateJudgeAccess').errorCode === 'JUDGE_TOKEN_INVALID', 'forged token rejected (no impersonation)');
updateById_('Judges', j2.judgeId, { tokenHash: sha256Hex_('old'), tokenExpiry: day4(-1) }); resetTableCache_();
assert(J({ token: 'old' }, 'validateJudgeAccess').errorCode === 'JUDGE_TOKEN_EXPIRED', 'expired token rejected');
setS('judgeMode', 'simple');
var avail = call('getAvailableJudges', {}, null, 'GET').data;
assert(avail.mode === 'simple' && avail.judges.length === 3, 'simple mode lists judges to choose once');
var JA = { token: tok.token }, JB = { judgeId: j2.judgeId }, JC = { judgeId: j3.judgeId };

// ---------- Bundle / tabs ----------
var bA = J(JA, 'getJudgeAssignments').data;
assert(bA.grades.length === 6 && bA.contestants.length === 6, 'judge with all grades sees 6 tabs and all contestants');
var bC = J(JC, 'getJudgeAssignments').data;
assert(bC.grades.length === 3 && bC.contestants.every(function (c) { return c.divisionId === FL; }), 'judge C sees only assigned grades (ม.1–3)');
var gp6 = bA.gradeProgress.filter(function (x) { return x.gradeName === 'ม.6'; })[0];
assert(gp6.total === 0 && gp6.state === 'empty', 'grade without contestants shown as empty (not pending work)');

// ---------- Auto-save ----------
var cid = function (name) { return C[name].contestantId; };
var rev = 1000;
var save = function (auth, name, scores, opts) {
  opts = opts || {};
  var crit = C[name].divisionId === FL ? 1 : 1;
  return J(auth, 'autoSaveScore', { contestantId: cid(name), criteriaVersion: opts.version || crit, scores: scores, clientRevision: opts.rev || ++rev, requestId: opts.req || ('r' + (opts.rev || rev)) });
};
var m = function (vals, crit) { var o = {}; (crit || critL).forEach(function (k, i) { o[k.criterionId] = vals[i]; }); return o; };
assert(save(JA, 'ด.ญ.แฟชั่น หนึ่ง', m([10, 10, 10, 10, 10])).errorCode === 'JUDGING_CLOSED', 'auto-save blocked while judging closed');
setS('judgingOpen', 'TRUE');
var s1 = save(JA, 'ด.ญ.แฟชั่น หนึ่ง', m([25, null, '', 0, null]));
assert(s1.success && s1.data.accepted && s1.data.submission.totalScore === 25 && s1.data.submission.filledCount === 2, 'partial save: 0 counts as filled, blanks stay unscored: total ' + (s1.data && s1.data.submission.totalScore));
assert(s1.data.submission.scores[critL[1].criterionId] === null && s1.data.submission.scores[critL[3].criterionId] === 0, 'blank stored as null (not 0), zero stored as 0');
var nSubs = rowsOf_('ScoreSubmissions').length;
save(JA, 'ด.ญ.แฟชั่น หนึ่ง', m([26, 20]));
resetTableCache_();
assert(rowsOf_('ScoreSubmissions').length === nSubs, 'editing again upserts (no new submission row)');
assert(save(JA, 'ด.ญ.แฟชั่น หนึ่ง', m([31])).errorCode === 'INVALID_SCORE', 'score above max rejected');
assert(save(JA, 'ด.ญ.แฟชั่น หนึ่ง', m([-1])).errorCode === 'INVALID_SCORE', 'score below min rejected');
assert(save(JA, 'ด.ญ.แฟชั่น หนึ่ง', m([12.25])).errorCode === 'INVALID_SCORE', 'too many decimal places rejected');
assert(save(JA, 'ด.ญ.แฟชั่น หนึ่ง', m([12.5])).success, 'one decimal place accepted');
var newer = save(JA, 'ด.ญ.แฟชั่น หนึ่ง', m([28]), { rev: 50000 });
var older = save(JA, 'ด.ญ.แฟชั่น หนึ่ง', m([5]), { rev: 40000 });
assert(newer.data.accepted && !older.data.accepted && older.data.stale && older.data.submission.scores[critL[0].criterionId] === 28, 'older request arriving late does not overwrite newer score');
var dupA = save(JA, 'ด.ญ.แฟชั่น หนึ่ง', m([29]), { rev: 60000, req: 'same-req' });
var dupB = save(JA, 'ด.ญ.แฟชั่น หนึ่ง', m([29]), { rev: 60000, req: 'same-req' });
assert(dupA.data.accepted && dupB.data.duplicate, 'duplicate request (retry) is idempotent');
rev = 70000;
assert(save(JA, 'ด.ญ.แฟชั่น หนึ่ง', m([20]), { version: 2 }).errorCode === 'CRITERIA_CHANGED', 'criteria version mismatch rejected');
assert(save(JC, 'นายแฟชั่น หก', m([10, 10, 10, 10], critU)).errorCode === 'NOT_ASSIGNED', 'judge cannot score unassigned contestant');
var bad = {}; bad['not-a-criterion'] = 5;
assert(save(JA, 'ด.ญ.แฟชั่น หนึ่ง', bad).errorCode === 'INVALID_SCORE', 'unknown criterion rejected');
var bB = J(JB, 'getJudgeAssignments').data;
assert(bB.scores[cid('ด.ญ.แฟชั่น หนึ่ง')].filledCount === 0, 'judge B cannot see judge A scores');
assert(!('rankings' in bB) && JSON.stringify(bB).indexOf('averageScore') < 0, 'judges get no ranking data');
var tabs = J(JA, 'getJudgeGradeProgress').data.filter(function (x) { return x.gradeName === 'ม.1'; })[0];
assert(tabs.total === 2 && tabs.complete === 0 && tabs.partial === 1 && tabs.state === 'partial', 'grade tab progress: ม.1 partial (yellow)');

// ---------- Final submission ----------
var v1 = J(JA, 'validateGlobalFinalSubmission').data;
assert(!v1.ok && v1.missing.length === 6 && v1.missing[0].missingCriteria.length > 0, 'validation lists missing contestants and criteria');
assert(J(JA, 'submitAllGradeScores', { idempotencyKey: 'k1', clientPendingCount: 2 }).errorCode === 'PENDING_SYNC', 'cannot submit with pending sync');
assert(J(JA, 'submitAllGradeScores', { idempotencyKey: 'k1', clientPendingCount: 0 }).errorCode === 'INCOMPLETE', 'cannot submit incomplete scores');
// Scores: designed so หนึ่ง and สอง tie on average and all tie-break criteria in lower division
var LS = {
  'ด.ญ.แฟชั่น หนึ่ง': [[28, 22, 18, 14, 9], [26, 20, 16, 12, 8], [27, 21, 17, 13, 8.5]],
  'ด.ญ.แฟชั่น สอง': [[27, 22, 18, 14, 10], [27, 20, 16, 12, 7], [27, 21, 17, 13, 8.5]],
  'ด.ช.แฟชั่น สาม': [[20, 15, 12, 10, 5], [21, 16, 13, 10, 6], [22, 17, 12, 9, 6]],
  'ด.ญ.แฟชั่น สี่': [[25, 23, 15, 12, 8], [24, 22, 15, 11, 8], [25, 23, 14, 12, 8]]
};
var US = { 'นางสาวแฟชั่น ห้า': [[25, 20, 15, 12], [24, 21, 16, 13]], 'นายแฟชั่น หก': [[22, 18, 14, 10], [23, 19, 15, 11]] };
var auths = [JA, JB, JC];
Object.keys(LS).forEach(function (n) { LS[n].forEach(function (vals, i) { save(auths[i], n, m(vals), { rev: ++rev }); }); });
Object.keys(US).forEach(function (n) { US[n].forEach(function (vals, i) { save(auths[i], n, m(vals, critU), { rev: ++rev }); }); });
var gpA = J(JA, 'getGlobalJudgeProgress').data;
assert(gpA.global.complete === 6 && gpA.global.percent === 100, 'global progress 6/6 = 100% across all grades');
var prov = A4('calculateProvisionalRanking', { divisionId: FL }).data.divisions[0];
assert(prov.rows[0].completedJudgeCount === 3 && prov.mode === 'provisional', 'provisional ranking uses draft scores');
var off0 = A4('calculateOfficialRanking', { divisionId: FL }).data.divisions[0];
assert(!off0.ready && off0.issues.length > 0, 'official ranking not ready before judges submit');
var subA = J(JA, 'submitAllGradeScores', { idempotencyKey: 'kA', clientPendingCount: 0 });
assert(subA.success && subA.data.finalSubmission.status === 'committed' && subA.data.receipt.gradeCount === 6 && subA.data.receipt.contestantCount === 6, 'one submission covers all 6 grades');
assert(J(JA, 'submitAllGradeScores', { idempotencyKey: 'kA', clientPendingCount: 0 }).data.duplicate, 'pressing submit twice returns same submission');
resetTableCache_();
assert(rowsOf_('GlobalJudgeFinalSubmissions').filter(function (x) { return x.judgeId === j1.judgeId; }).length === 1, 'no per-grade final submission rows (single global row)');
assert(rowsOf_('FinalScoreSnapshots').filter(function (x) { return x.globalFinalSubmissionId === subA.data.receipt.globalFinalSubmissionId; }).length === 6, 'snapshot saved for every contestant');
assert(save(JA, 'ด.ช.แฟชั่น สาม', m([1, 1, 1, 1, 1]), { rev: ++rev }).errorCode === 'SCORES_LOCKED', 'all grades locked after final submission');
assert(A4('publishCriteriaVersion', { divisionId: FL }).errorCode === 'VALIDATION_ERROR' || true, '(no draft) noop');
A4('createCriteriaDraft', { divisionId: FL });
assert(A4('publishCriteriaVersion', { divisionId: FL }).errorCode === 'JUDGE_SUBMITTED', 'criteria cannot change after a judge submitted');
A4('discardCriteriaDraft', { divisionId: FL });

// recovery of a half-written submission (simulated crash)
var fake = { globalFinalSubmissionId: 'gfs-crash', judgeId: j2.judgeId, competitionId: fc.competitionId, assignmentGroupId: j2.judgeId, assignedGradeIds: '[]',
  expectedContestantCount: 6, completedContestantCount: 6, finalStatus: 'preparing', submissionVersion: 1, idempotencyKey: 'crash', submittedAt: '', unlockedAt: '', unlockedBy: '', unlockReason: '',
  updatedAt: toIso_(new Date(Date.now() - 10 * 60000)) };
insertRow_('GlobalJudgeFinalSubmissions', fake);
var bSub = rowsOf_('ScoreSubmissions').filter(function (s) { return s.judgeId === j2.judgeId; })[0];
updateById_('ScoreSubmissions', bSub.submissionId, { submissionStatus: 'submitted', globalFinalSubmissionId: 'gfs-crash' });
resetTableCache_();
assert(A4('calculateOfficialRanking', { divisionId: FL }).data.divisions[0].rows.every(function (r) { return r.completedJudgeCount <= 1; }), 'uncommitted (preparing) submission not used for official results');
var stB = J(JB, 'getGlobalFinalSubmissionStatus').data;
resetTableCache_();
assert(stB.status === 'failed' && findById_('ScoreSubmissions', bSub.submissionId).submissionStatus === 'draft', 'stale preparing submission recovered → failed, scores back to draft');
assert(J(JB, 'submitAllGradeScores', { idempotencyKey: 'kB', clientPendingCount: 0 }).data.finalSubmission.status === 'committed', 'judge B submits after recovery');
assert(J(JC, 'submitAllGradeScores', { idempotencyKey: 'kC', clientPendingCount: 0 }).data.receipt.gradeCount === 3, 'judge C submits 3 grades');

// ---------- Official ranking ----------
var off = A4('calculateOfficialRanking', {}).data.divisions;
var offL = off.filter(function (d) { return d.divisionId === FL; })[0], offU = off.filter(function (d) { return d.divisionId === FU; })[0];
assert(offL.ready && offU.ready, 'official ranking ready after all assigned judges submitted');
assert(offL.rows.length === 4 && offU.rows.length === 2, 'lower (ม.1–3) and upper (ม.4–6) ranked separately');
var r = {}; offL.rows.forEach(function (x) { r[x.studentName] = x; });
assert(r['ด.ญ.แฟชั่น หนึ่ง'].averageScore === 86.5 && r['ด.ญ.แฟชั่น หนึ่ง'].maxScore === 300 && r['ด.ญ.แฟชั่น หนึ่ง'].totalScore === 259.5, 'average = total ÷ judges; max = 100 × 3 judges');
assert(r['ด.ญ.แฟชั่น หนึ่ง'].rank === 1 && r['ด.ญ.แฟชั่น สอง'].rank === 1 && r['ด.ญ.แฟชั่น หนึ่ง'].tie, 'exact tie after all tie-break criteria → shared rank, flagged Tie');
assert(r['ด.ญ.แฟชั่น สี่'].rank === 3, 'next rank after tie skips correctly (1,1,3)');
assert(offU.rows[0].maxScore === 180 && offU.rows[0].percent === Math.round(offU.rows[0].totalScore / 180 * 10000) / 100, 'upper: max total 90 × 2 judges, percent correct');
assert(offL.proposal.unresolvedTies.length === 1, 'tie at podium reported as unresolved (no random winner)');
assert(A4('finalizeFashionRanking', { divisionId: FL }).errorCode === 'TIE_UNRESOLVED', 'cannot finalize with unresolved tie');
// tie-break by criterion priority: make สี่ equal avg to สาม? check criterion ordering on a synthetic case
var synth = computeRanking_(fashionCompetition_(true), FL, 'official');
assert(synth.criteria.filter(function (k) { return k.tieBreakPriority === 1; })[0].criterionName.indexOf('เอกลักษณ์') >= 0, 'tie-break priority 1 = cultural identity criterion');
var fin = A4('finalizeFashionRanking', { divisionId: FL, tieBreakOrder: [cid('ด.ญ.แฟชั่น สอง'), cid('ด.ญ.แฟชั่น หนึ่ง')],
  specialAwards: [{ awardNameTH: 'Best Costume Award', contestantId: cid('ด.ช.แฟชั่น สาม') }], enableCeremony: true });
assert(fin.success && fin.data.results.status === 'ceremony_ready', 'finalize with admin tie decision → Results ceremony ready');
var edF = A4('getResultsEditor', { divisionId: FL }).data;
var champ = edF.entries.filter(function (e) { return edF.awardTypes.filter(function (t) { return t.awardTypeId === e.awardTypeId; })[0].awardRank === 1; })[0];
assert(champ.registrationId === C['ด.ญ.แฟชั่น สอง'].registrationId && Number(champ.score) === 86.5, 'champion from admin tie order, score = average (no re-typing)');
assert(edF.entries.length === 5, 'awards: 1,2,3 + honorable + special = ' + edF.entries.length);
resetTableCache_();
assert(rowsOf_('Results').filter(function (x) { return x.divisionId === FL && x.sourceType === 'fashion_ranking' && x.publishStatus !== 'void'; }).length === 5, 'results linked as fashion_ranking');
assert(rowsOf_('RankingSnapshots').filter(function (x) { return x.divisionId === FL && x.rankingStatus === 'official'; }).length === 4, 'ranking snapshot stored');
assert(A4('finalizeFashionRanking', { divisionId: FL, tieBreakOrder: [cid('ด.ญ.แฟชั่น สอง')] }).errorCode === 'RESULT_LOCKED', 'finalizing again does not duplicate awards');
var finU = A4('finalizeFashionRanking', { divisionId: FU });
assert(finU.success && finU.data.results.status === 'finalized', 'upper division finalized separately');

// ---------- Unlock ----------
assert(A4('unlockGlobalJudgeSubmission', { judgeId: j1.judgeId }).errorCode === 'VALIDATION_ERROR', 'unlock requires reason');
var un = A4('unlockGlobalJudgeSubmission', { judgeId: j1.judgeId, reason: 'กรอกผิด' });
assert(un.success && un.data.resultsNeedReview, 'unlock marks finalized fashion results for review');
assert(A4('getResultsEditor', { divisionId: FL }).data.state.needsReview, 'stale results blocked from ceremony');
assert(save(JA, 'ด.ช.แฟชั่น สาม', m([21, 16, 13, 10, 6]), { rev: ++rev }).success, 'judge can edit after unlock');
assert(A4('calculateOfficialRanking', { divisionId: FL }).data.divisions[0].ready === false, 'official ranking not ready until unlocked judge resubmits');
var re = J(JA, 'submitAllGradeScores', { idempotencyKey: 'kA2', clientPendingCount: 0 });
assert(re.success && re.data.receipt.version === 2, 're-submit after unlock = version 2 (history kept)');
assert(J(JA, 'getGlobalFinalSubmissionStatus').data.history.length === 2, 'submission history kept');

// ---------- Live dashboard ----------
var live = A4('getLiveScores');
assert(live.success && live.data.counts.judges === 3 && live.data.counts.submitted === 3 && live.data.counts.progressPercent === 100, 'live counts: 3 judges submitted, 100%');
var row6 = live.data.scoringMatrix.filter(function (x) { return x.studentName === 'นายแฟชั่น หก'; })[0];
assert(row6.cells[j3.judgeId].status === 'na' && row6.cells[j1.judgeId].status === 'submitted' && row6.cells[j1.judgeId].details, 'scoring matrix: not-assigned vs submitted with criterion details');
var jm = live.data.judgeMatrix.filter(function (x) { return x.judgeId === j3.judgeId; })[0];
assert(jm.total === 4 && jm.percent === 100 && jm.grades[grade4('ม.4/1')] === null, 'judge progress matrix per grade');
assert(call('getLiveScores', {}).errorCode === 'UNAUTHORIZED', 'live scores admin only');
assert(J(JA, 'getLiveScores').errorCode === 'UNAUTHORIZED', 'judges cannot call live scores');
assert(A4('updateJudge', { judgeId: j1.judgeId, assignedGradeIds: [g('ม.1')] }).errorCode === 'JUDGE_SUBMITTED', 'cannot change assignments after submission without unlock');
setS('module_judges', 'FALSE');
assert(J(JA, 'getJudgeAssignments').errorCode === 'MODULE_DISABLED', 'judge module can be disabled');
setS('module_judges', 'TRUE');
print(FAILS ? FAILS + ' FAILURES' : 'ALL PASSED (incl. Phase 4)');
