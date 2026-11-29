/**
 * PK Christmas 2026 — Ranking.gs
 * ประมวลผลคะแนน / จัดอันดับ Fashion Show (ข้อ 23–25)
 *
 * สูตร: คะแนนกรรมการ = ผลรวมทุกเกณฑ์ · คะแนนรวม = ผลรวมของกรรมการที่ให้ครบ · คะแนนเฉลี่ย = คะแนนรวม ÷ จำนวนกรรมการที่ให้ครบ
 *       คะแนนเต็มรวม = คะแนนเต็มทุกเกณฑ์ × จำนวนกรรมการที่ได้รับมอบหมาย · เปอร์เซ็นต์ = คะแนนรวม ÷ (คะแนนเต็ม × กรรมการที่ให้ครบ) × 100
 * จัดอันดับแยก 2 ช่วงชั้น (ม.ต้น = ม.1–3, ม.ปลาย = ม.4–6) — ไม่แยก 6 ระดับชั้น ไม่รวม ม.ต้นกับ ม.ปลาย
 * Provisional: ใช้คะแนนที่กรอกครบ (รวม Draft) — ห้ามนำไปประกาศ · ช่องว่างไม่ถูกนับเป็น 0
 * Official: ใช้เฉพาะคะแนนใน Global Final Submission ที่ committed และกรรมการที่ได้รับมอบหมายต้องส่งครบทุกคน
 * คะแนนเท่ากัน: ใช้เกณฑ์ตามลำดับ tieBreakPriority (เทียบค่าเฉลี่ยของเกณฑ์นั้น) ถ้ายังเท่า → Tie รอการตัดสิน (ไม่สุ่ม)
 */

/** กรรมการที่รับผิดชอบระดับชั้นนี้ */
function requiredJudgesForGrade_(comp, gradeId) {
  var judges = {};
  competitionJudges_(comp, false).forEach(function (j) { judges[j.judgeId] = j; });
  return unique_(rowsOf_('JudgeAssignments').filter(function (a) { return a.gradeId === gradeId && a.status !== 'inactive' && judges[a.judgeId]; })
    .map(function (a) { return a.judgeId; })).map(function (id) { return judges[id]; });
}

function computeRanking_(comp, divisionId, mode, tieBreakOrder) {
  var crit = activeCriteria_(divisionId);
  var div = findById_('CompetitionDivisions', divisionId);
  var level = findById_('EducationLevels', div.educationLevelId) || {};
  var contestants = fashionContestantViews_(comp, false).filter(function (c) { return c.divisionId === divisionId; });
  var out = { divisionId: divisionId, educationLevelNameTH: level.nameTH || '', mode: mode, criteria: crit ? crit.criteria : [], maxTotal: crit ? crit.maxTotal : 0,
    criteriaVersion: crit ? crit.version : null, rows: [], ready: false, issues: [], warnings: [], ties: [] };
  if (!crit) { out.issues.push('ยังไม่มีเกณฑ์การให้คะแนนที่ใช้งานสำหรับช่วงชั้นนี้'); return out; }
  if (!contestants.length) { out.issues.push('ยังไม่มีผู้เข้าประกวดในช่วงชั้นนี้'); return out; }

  var committed = {};
  rowsOf_('GlobalJudgeFinalSubmissions').forEach(function (g) { if (g.finalStatus === 'committed') committed[g.globalFinalSubmissionId] = g; });
  var subs = rowsOf_('ScoreSubmissions').filter(function (s) { return s.divisionId === divisionId && toNum_(s.criteriaVersion) === crit.version; });
  var subIds = {};
  subs.forEach(function (s) { subIds[s.submissionId] = true; });
  var details = {};
  rowsOf_('ScoreDetails').forEach(function (d) { if (subIds[d.submissionId]) (details[d.submissionId] = details[d.submissionId] || []).push(d); });
  var requiredCounts = {};

  contestants.forEach(function (c) {
    var req = requiredJudgesForGrade_(comp, c.gradeId);
    requiredCounts[req.length] = true;
    var counted = [];
    var critSums = {};
    crit.criteria.forEach(function (k) { critSums[k.criterionId] = 0; });
    req.forEach(function (j) {
      var sub = subs.filter(function (s) { return s.judgeId === j.judgeId && s.contestantId === c.contestantId; })[0];
      if (!sub) return;
      if (mode === 'official' && !(sub.submissionStatus === 'submitted' && committed[sub.globalFinalSubmissionId])) return;
      var st = scoreState_(sub, details[sub.submissionId], crit);
      if (!st.complete) return;
      counted.push({ judgeId: j.judgeId, total: st.totalScore });
      crit.criteria.forEach(function (k) { critSums[k.criterionId] += st.scores[k.criterionId]; });
    });
    var total = counted.reduce(function (s, x) { return s + x.total; }, 0);
    var n = counted.length;
    var critAvg = {};
    crit.criteria.forEach(function (k) { critAvg[k.criterionId] = n ? Math.round(critSums[k.criterionId] / n * 1000) / 1000 : null; });
    out.rows.push({
      contestantId: c.contestantId, registrationId: c.registrationId, contestantNumber: c.contestantNumber, studentName: c.studentName,
      gradeId: c.gradeId, gradeName: c.gradeName, classroomName: c.classroomName, country: c.country,
      requiredJudgeCount: req.length, completedJudgeCount: n,
      totalScore: Math.round(total * 100) / 100,
      averageScore: n ? Math.round(total / n * 1000) / 1000 : null,
      maxScore: crit.maxTotal * req.length,
      percent: n ? Math.round(total / (crit.maxTotal * n) * 10000) / 100 : null,
      criteriaAverages: critAvg, rank: null, tie: false
    });
    if (!req.length) out.issues.push('หมายเลข ' + c.contestantNumber + ' (' + c.gradeName + ') ยังไม่มีกรรมการรับผิดชอบ');
    else if (mode === 'official' && n < req.length) out.issues.push('หมายเลข ' + c.contestantNumber + ': กรรมการส่งคะแนนครั้งสุดท้ายแล้ว ' + n + '/' + req.length + ' คน');
  });
  if (Object.keys(requiredCounts).length > 1) out.warnings.push('จำนวนกรรมการต่อผู้เข้าประกวดไม่เท่ากันในช่วงชั้นนี้ — ใช้คะแนนเฉลี่ยในการจัดอันดับ แต่ควรตรวจสอบความเท่าเทียมของการประเมิน');

  // เรียงลำดับ: คะแนนเฉลี่ย → เกณฑ์ตัดสินตามลำดับ → (ถ้ากำหนด) ลำดับที่แอดมินตัดสิน
  var tieCrit = crit.criteria.filter(function (k) { return k.tieBreakPriority; }).sort(function (a, b) { return a.tieBreakPriority - b.tieBreakPriority; });
  var manual = Array.isArray(tieBreakOrder) ? tieBreakOrder : [];
  var cmp = function (a, b, useManual) {
    if (a.averageScore === null && b.averageScore === null) return 0;
    if (a.averageScore === null) return 1;
    if (b.averageScore === null) return -1;
    if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
    for (var i = 0; i < tieCrit.length; i++) {
      var k = tieCrit[i].criterionId;
      if ((b.criteriaAverages[k] || 0) !== (a.criteriaAverages[k] || 0)) return (b.criteriaAverages[k] || 0) - (a.criteriaAverages[k] || 0);
    }
    if (useManual) {
      var ia = manual.indexOf(a.contestantId), ib = manual.indexOf(b.contestantId);
      if (ia >= 0 && ib >= 0 && ia !== ib) return ia - ib;
    }
    return 0;
  };
  out.rows.sort(function (a, b) { return cmp(a, b, true) || ((a.contestantNumber || 0) - (b.contestantNumber || 0)); });
  var rank = 0;
  out.rows.forEach(function (r, i) {
    if (r.averageScore === null) { r.rank = null; return; }
    var prev = out.rows[i - 1];
    if (prev && prev.averageScore !== null && cmp(prev, r, true) === 0) { r.rank = prev.rank; r.tie = true; prev.tie = true; }
    else rank = i + 1, r.rank = rank;
    r.resolvedManually = !!(prev && prev.averageScore === r.averageScore && cmp(prev, r, false) === 0 && cmp(prev, r, true) !== 0);
  });
  var tieGroups = {};
  out.rows.filter(function (r) { return r.tie; }).forEach(function (r) { (tieGroups[r.rank] = tieGroups[r.rank] || []).push(r.contestantId); });
  out.ties = Object.keys(tieGroups).map(function (k) { return { rank: Number(k), contestantIds: tieGroups[k] }; });
  out.ready = mode === 'official' && !out.issues.length;
  return out;
}

/** เสนอรางวัล: อันดับ 1–3 + ชมเชยตามจำนวนที่ตั้ง — ถ้ามี Tie ที่คร่อมขอบรางวัล ต้องให้แอดมินตัดสินก่อน */
function proposeAwards_(ranking) {
  var honorable = toNum_(getSetting_('fashionHonorableCount'), 2);
  var slots = 3 + honorable;
  var proposal = [];
  var unresolved = [];
  ranking.rows.forEach(function (r) {
    if (r.rank === null || r.rank > slots) return;
    var awardRank = r.rank <= 3 ? r.rank : 4;
    proposal.push({ contestantId: r.contestantId, registrationId: r.registrationId, contestantNumber: r.contestantNumber, studentName: r.studentName,
      rank: r.rank, awardRank: awardRank, averageScore: r.averageScore, tie: r.tie });
  });
  ranking.ties.forEach(function (t) {
    var members = ranking.rows.filter(function (r) { return t.contestantIds.indexOf(r.contestantId) >= 0; });
    var lastPos = t.rank + members.length - 1;
    var crossesPodium = t.rank <= 3;                        // เท่ากันในอันดับ 1–3 ต้องตัดสินเสมอ
    var crossesCut = t.rank <= slots && lastPos > slots;    // เท่ากันคร่อมจำนวนรางวัลชมเชย
    if (crossesPodium || crossesCut) unresolved.push({ rank: t.rank, contestantIds: t.contestantIds, label: 'Tie — รอการตัดสิน (อันดับ ' + t.rank + ')' });
  });
  return { honorableCount: honorable, awards: proposal, unresolvedTies: unresolved };
}

function rankingsFor_(mode, divisionId, tieBreakOrder) {
  var comp = fashionCompetition_(true);
  return fashionDivisions_(comp).filter(function (d) { return !divisionId || d.divisionId === divisionId; }).map(function (d) {
    var r = computeRanking_(comp, d.divisionId, mode, tieBreakOrder);
    r.proposal = proposeAwards_(r);
    r.resultState = divisionResultState_(d.divisionId);
    delete r.resultState.rows;
    return r;
  });
}

function api_calculateProvisionalRanking(payload) {
  return { label: 'Provisional Ranking — อันดับชั่วคราว ห้ามนำไปประกาศรางวัล', divisions: rankingsFor_('provisional', payload && payload.divisionId) };
}

function api_calculateOfficialRanking(payload) {
  return { label: 'Official Ranking — ใช้เฉพาะคะแนนที่กรรมการส่งครั้งสุดท้ายแล้ว', divisions: rankingsFor_('official', payload && payload.divisionId, payload && payload.tieBreakOrder) };
}

/** payload: { divisionId, mode: provisional|official, tieBreakOrder? } */
function api_calculateRankingByDivision(payload) {
  if (!payload || !payload.divisionId) fail_('VALIDATION_ERROR', 'ต้องระบุ divisionId');
  return rankingsFor_(payload.mode === 'official' ? 'official' : 'provisional', payload.divisionId, payload.tieBreakOrder)[0];
}

/**
 * ยืนยันผล Fashion Show ของช่วงชั้น → RankingSnapshots + Results (finalized) โดยไม่กรอกชื่อ/คะแนนซ้ำ
 * payload: { divisionId, tieBreakOrder?:[contestantId], specialAwards?:[{awardNameTH, awardNameEN, contestantId}], enableCeremony?: bool }
 * กดซ้ำได้: ถ้าผลถูกยืนยันแล้วจะได้ RESULT_LOCKED (ไม่สร้างรางวัลซ้ำ) ต้อง "เปิดแก้ไขผล" ก่อน
 */
function api_finalizeFashionRanking(payload, ctx) {
  var comp = fashionCompetition_(true);
  var st = divisionResultState_(payload.divisionId);
  if (['finalized', 'ceremony_ready', 'published'].indexOf(st.status) >= 0) fail_('RESULT_LOCKED', 'ผลของช่วงชั้นนี้ยืนยันแล้ว — หากต้องคำนวณใหม่ ให้ "เปิดแก้ไขผล" ที่เมนูจัดการผลการแข่งขันก่อน');
  var ranking = computeRanking_(comp, payload.divisionId, 'official', payload.tieBreakOrder);
  if (!ranking.ready) fail_('RANKING_NOT_READY', ranking.issues[0] || 'ยังจัดอันดับอย่างเป็นทางการไม่ได้', { issues: ranking.issues });
  var prop = proposeAwards_(ranking);
  if (prop.unresolvedTies.length) fail_('TIE_UNRESOLVED', prop.unresolvedTies[0].label + ' — กรุณาเลือกลำดับของผู้ที่คะแนนเท่ากัน', { ties: prop.unresolvedTies });

  // 1) Ranking Snapshot (resultVersion = เวอร์ชันผลที่จะสร้าง)
  var ts = nowIso_();
  var div = findById_('CompetitionDivisions', payload.divisionId);
  var batchId = uuid_();
  var awardByContestant = {};
  prop.awards.forEach(function (a) { awardByContestant[a.contestantId] = a.awardRank; });
  insertRows_('RankingSnapshots', ranking.rows.map(function (r, i) {
    return { rankingId: i === 0 ? batchId : uuid_(), competitionId: comp.competitionId, divisionId: payload.divisionId, educationLevelId: div.educationLevelId,
      contestantId: r.contestantId, totalScore: r.totalScore, averageScore: r.averageScore === null ? '' : r.averageScore, maxScore: r.maxScore,
      requiredJudgeCount: r.requiredJudgeCount, completedJudgeCount: r.completedJudgeCount, rank: r.rank === null ? '' : r.rank,
      awardTypeId: awardByContestant[r.contestantId] || '', rankingStatus: 'official', resultVersion: st.version, finalizedAt: ts };
  }));

  // 2) ส่งเข้า Results ผ่านเส้นทางเดียวกับการกรอกผล (ตรวจซ้ำ/จำนวนรางวัลครบ)
  ensureAwardTypes_(div);
  var types = awardTypesFor_(payload.divisionId);
  var typeByRank = {};
  types.forEach(function (t) { if (!typeByRank[t.awardRank]) typeByRank[t.awardRank] = t; });
  var honorableCount = prop.awards.filter(function (a) { return a.awardRank === 4; }).length;
  var awardTypes = [];
  if (typeByRank[4] && honorableCount > typeByRank[4].maxRecipients) {
    awardTypes.push(Object.assign({}, typeByRank[4], { maxRecipients: honorableCount }));
  }
  var specials = (payload.specialAwards || []).filter(function (s) { return s && s.awardNameTH && s.contestantId; });
  specials.forEach(function (s, i) {
    awardTypes.push({ tempId: 'sp' + i, awardNameTH: s.awardNameTH, awardNameEN: s.awardNameEN || '', awardRank: 91 + i, maxRecipients: 1, allowDuplicateRecipient: true });
  });
  var regOf = {};
  ranking.rows.forEach(function (r) { regOf[r.contestantId] = r; });
  var entries = prop.awards.map(function (a) { return { awardTypeId: typeByRank[a.awardRank].awardTypeId, registrationId: a.registrationId, score: a.averageScore }; });
  specials.forEach(function (s, i) {
    var r = regOf[s.contestantId];
    if (!r) fail_('VALIDATION_ERROR', 'ผู้ได้รับรางวัลพิเศษไม่อยู่ในช่วงชั้นนี้');
    entries.push({ awardTypeId: 'sp' + i, registrationId: r.registrationId, score: r.averageScore });
  });
  api_saveResultDraft({ divisionId: payload.divisionId, awardTypes: awardTypes, entries: entries, sourceType: 'fashion_ranking', sourceRankingId: batchId }, ctx);
  var res = api_finalizeResultsByDivision({ divisionId: payload.divisionId }, ctx);
  if (payload.enableCeremony) res = api_enableCeremonyResults({ divisionId: payload.divisionId }, ctx);
  logAudit_(ctx, 'FASHION_RANKING_FINALIZED', 'Division', payload.divisionId, '', { rankingId: batchId, awards: prop.awards.length, specials: specials.length }, payload.reason);
  return { rankingId: batchId, results: res.state };
}

/* ============================== Live scoring ============================== */

/** payload: { divisionId?, gradeId? } — ข้อมูลติดตามคะแนนสด (Polling) */
function api_getLiveScores(payload) {
  payload = payload || {};
  var comp = fashionCompetition_(true);
  var maps = structureMaps_();
  var judges = competitionJudges_(comp, false);
  var divisions = fashionDivisions_(comp);
  var contestants = fashionContestantViews_(comp, false).filter(function (c) {
    return (!payload.divisionId || c.divisionId === payload.divisionId) && (!payload.gradeId || c.gradeId === payload.gradeId);
  });
  var crits = {};
  divisions.forEach(function (d) { crits[d.divisionId] = activeCriteria_(d.divisionId); });
  var subs = rowsOf_('ScoreSubmissions').filter(function (s) { return s.competitionId === comp.competitionId; });
  var subIds = {};
  subs.forEach(function (s) { subIds[s.submissionId] = true; });
  var details = {};
  rowsOf_('ScoreDetails').forEach(function (d) { if (subIds[d.submissionId]) (details[d.submissionId] = details[d.submissionId] || []).push(d); });
  var assigned = {};
  judges.forEach(function (j) { assigned[j.judgeId] = judgeAssignedGrades_(j.judgeId); });
  var finals = {};
  judges.forEach(function (j) { finals[j.judgeId] = finalStatusFor_(j.judgeId); });
  var gradeIds = unique_(contestants.map(function (c) { return c.gradeId; }).concat([].concat.apply([], judges.map(function (j) { return assigned[j.judgeId]; }))))
    .filter(function (g) { var gr = maps.grades[g]; return gr && (!payload.divisionId || divisions.some(function (d) { return d.divisionId === payload.divisionId && d.educationLevelId === gr.educationLevelId; })); })
    .sort(function (a, b) { return toNum_(maps.grades[a].sortOrder, 0) - toNum_(maps.grades[b].sortOrder, 0); });

  var cellOf = function (j, c) {
    if (assigned[j.judgeId].indexOf(c.gradeId) < 0) return { status: 'na' };
    var crit = crits[c.divisionId];
    if (!crit) return { status: 'none' };
    var all = subs.filter(function (s) { return s.judgeId === j.judgeId && s.contestantId === c.contestantId; });
    var sub = all.filter(function (s) { return toNum_(s.criteriaVersion) === crit.version; })[0];
    if (!sub) return { status: all.length ? 'anomaly' : 'none', note: all.length ? 'คะแนนเป็นเกณฑ์เวอร์ชันเก่า' : '' };
    var st = scoreState_(sub, details[sub.submissionId], crit);
    var status = sub.submissionStatus === 'submitted' ? 'submitted' : st.complete ? 'complete' : st.filledCount ? 'draft' : 'none';
    var anomaly = st.totalScore > crit.maxTotal || (sub.submissionStatus === 'submitted' && !st.complete) || Math.abs(toNum_(sub.totalScore, 0) - st.totalScore) > 0.001;
    var named = {};
    crit.criteria.forEach(function (k) { named[k.criterionName] = st.scores[k.criterionId]; });
    return { status: anomaly ? 'anomaly' : status, total: st.totalScore, max: crit.maxTotal, details: named, lastSavedAt: sub.lastAutoSavedAt };
  };

  var rows = contestants.map(function (c) {
    var cells = {};
    judges.forEach(function (j) { cells[j.judgeId] = cellOf(j, c); });
    return { contestantId: c.contestantId, contestantNumber: c.contestantNumber, studentName: c.studentName, gradeId: c.gradeId, gradeName: c.gradeName,
      divisionId: c.divisionId, classroomName: c.classroomName, cells: cells };
  });
  var judgeMatrix = judges.map(function (j) {
    var perGrade = {}, done = 0, total = 0, started = false, last = '';
    gradeIds.forEach(function (g) {
      if (assigned[j.judgeId].indexOf(g) < 0) { perGrade[g] = null; return; }
      var list = rows.filter(function (r) { return r.gradeId === g; });
      var d = list.filter(function (r) { var s = r.cells[j.judgeId].status; return s === 'complete' || s === 'submitted'; }).length;
      perGrade[g] = { done: d, total: list.length };
      done += d; total += list.length;
    });
    rows.forEach(function (r) { var cell = r.cells[j.judgeId]; if (cell.status && cell.status !== 'none' && cell.status !== 'na') started = true; if (cell.lastSavedAt && cell.lastSavedAt > last) last = cell.lastSavedAt; });
    return { judgeId: j.judgeId, judgeName: j.judgeName, judgeNumber: toNum_(j.judgeNumber), grades: perGrade, done: done, total: total,
      percent: total ? Math.round(done / total * 100) : 0, started: started, lastSavedAt: last, finalStatus: finals[j.judgeId].status, submittedAt: finals[j.judgeId].submittedAt };
  });
  var totalCells = judgeMatrix.reduce(function (s, j) { return s + j.total; }, 0);
  var doneCells = judgeMatrix.reduce(function (s, j) { return s + j.done; }, 0);
  return {
    serverTime: nowIso_(),
    judging: judgingWindow_(),
    counts: {
      judges: judges.length, contestants: contestants.length,
      started: judgeMatrix.filter(function (j) { return j.started; }).length,
      notStarted: judgeMatrix.filter(function (j) { return !j.started; }).length,
      submitted: judgeMatrix.filter(function (j) { return j.finalStatus === 'committed'; }).length,
      notSubmitted: judgeMatrix.filter(function (j) { return j.finalStatus !== 'committed'; }).length,
      progressPercent: totalCells ? Math.round(doneCells / totalCells * 100) : 0
    },
    grades: gradeIds.map(function (g) { return { gradeId: g, gradeName: maps.grades[g].gradeName }; }),
    judges: judges.map(function (j) { return { judgeId: j.judgeId, judgeName: j.judgeName, judgeNumber: toNum_(j.judgeNumber) }; }),
    judgeMatrix: judgeMatrix,
    scoringMatrix: rows,
    rankings: divisions.filter(function (d) { return !payload.divisionId || d.divisionId === payload.divisionId; }).map(function (d) {
      var p = computeRanking_(comp, d.divisionId, 'provisional');
      var o = computeRanking_(comp, d.divisionId, 'official');
      return { divisionId: d.divisionId, educationLevelNameTH: d.educationLevelNameTH, maxTotal: p.maxTotal,
        provisional: p.rows.map(function (r) { return pick_(r, ['contestantId', 'contestantNumber', 'studentName', 'gradeName', 'rank', 'tie', 'averageScore', 'totalScore', 'percent', 'completedJudgeCount', 'requiredJudgeCount']); }),
        officialReady: o.ready, officialIssues: o.issues.slice(0, 5) };
    })
  };
}

function api_getLiveScoresByGrade(payload) { return api_getLiveScores({ gradeId: payload && payload.gradeId }); }
function api_getLiveScoresByDivision(payload) { return api_getLiveScores({ divisionId: payload && payload.divisionId }); }
