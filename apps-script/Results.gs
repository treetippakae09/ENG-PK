/**
 * PK Christmas 2026 — Results.gs
 * ประกาศผลแยกตาม Competition Division (ม.ต้น / ม.ปลาย) — ไม่แยก ม.1–ม.6
 *
 * สถานะต่อ Division (เก็บใน Results.publishStatus ของทุกแถวในเวอร์ชันปัจจุบัน):
 *   draft → finalized → ceremony_ready → published
 *   แถวที่ถูกแทนในร่างเดียวกัน = void · เวอร์ชันเก่าหลังเปิดแก้ไข = superseded (เก็บเป็นประวัติ)
 * ceremonyStatus: '' | ready | needs_review (มีการแก้ใบสมัคร/คะแนนหลังยืนยันผล — ห้ามนำไปประกาศจนกว่าจะตรวจใหม่)
 * ผู้ได้รับรางวัลเลือกจาก Registration ID ที่ยืนยันแล้วเท่านั้น (ไม่พิมพ์ชื่อใหม่)
 */

const RESULT_FLOW = ['draft', 'finalized', 'ceremony_ready', 'published'];
const RESULT_STATUS_LABEL = { none: 'ยังไม่มีผล', draft: 'ฉบับร่าง', finalized: 'ยืนยันผลแล้ว', ceremony_ready: 'พร้อมประกาศบนเวที', published: 'เผยแพร่แล้ว' };
const DEFAULT_AWARD_TYPES = [
  { awardNameTH: 'ชนะเลิศ', awardNameEN: 'Champion', awardRank: 1, maxRecipients: 1, allowDuplicateRecipient: false },
  { awardNameTH: 'รองชนะเลิศอันดับ 1', awardNameEN: '1st Runner-up', awardRank: 2, maxRecipients: 1, allowDuplicateRecipient: false },
  { awardNameTH: 'รองชนะเลิศอันดับ 2', awardNameEN: '2nd Runner-up', awardRank: 3, maxRecipients: 1, allowDuplicateRecipient: false },
  { awardNameTH: 'รางวัลชมเชย', awardNameEN: 'Honorable Mention', awardRank: 4, maxRecipients: 2, allowDuplicateRecipient: false },
  { awardNameTH: 'รางวัลพิเศษ', awardNameEN: 'Special Award', awardRank: 90, maxRecipients: 1, allowDuplicateRecipient: true }
];

function awardTypesFor_(divisionId) {
  return rowsOf_('AwardTypes').filter(function (a) { return a.divisionId === divisionId && a.status !== 'inactive'; })
    .sort(function (a, b) { return (toNum_(a.sortOrder, 0) - toNum_(b.sortOrder, 0)) || (toNum_(a.awardRank, 0) - toNum_(b.awardRank, 0)); })
    .map(function (a) {
      return { awardTypeId: a.awardTypeId, awardNameTH: a.awardNameTH, awardNameEN: a.awardNameEN, awardRank: toNum_(a.awardRank, 0),
        maxRecipients: toNum_(a.maxRecipients, 1), allowDuplicateRecipient: toBool_(a.allowDuplicateRecipient), sortOrder: toNum_(a.sortOrder, 0) };
    });
}

/** สร้างประเภทรางวัลเริ่มต้นเมื่อเปิดหน้ากรอกผลครั้งแรก (ต้องเรียกภายใต้ Lock) */
function ensureAwardTypes_(div) {
  if (rowsOf_('AwardTypes').some(function (a) { return a.divisionId === div.divisionId; })) return;
  insertRows_('AwardTypes', DEFAULT_AWARD_TYPES.map(function (t, i) {
    return { awardTypeId: uuid_(), competitionId: div.competitionId, divisionId: div.divisionId, awardNameTH: t.awardNameTH,
      awardNameEN: t.awardNameEN, awardRank: t.awardRank, maxRecipients: t.maxRecipients, allowDuplicateRecipient: t.allowDuplicateRecipient,
      sortOrder: i + 1, status: 'active' };
  }));
}

/** สถานะผลของ Division: เวอร์ชันล่าสุด + แถวที่ใช้งาน */
function divisionResultState_(divisionId) {
  var rows = rowsOf_('Results').filter(function (r) { return r.divisionId === divisionId; });
  var version = rows.reduce(function (m, r) { return Math.max(m, toNum_(r.resultVersion, 1)); }, 0);
  var cur = rows.filter(function (r) { return toNum_(r.resultVersion, 1) === version && r.publishStatus !== 'void' && r.publishStatus !== 'superseded'; });
  var status = cur.length ? cur[0].publishStatus : (version > 0 && rows.some(function (r) { return toNum_(r.resultVersion, 1) === version && r.publishStatus === 'void'; }) ? 'draft' : 'none');
  return {
    version: version || 1,
    status: status,
    statusLabel: RESULT_STATUS_LABEL[status] || status,
    needsReview: cur.some(function (r) { return r.ceremonyStatus === 'needs_review'; }),
    rows: cur,
    finalizedAt: cur.length ? cur[0].finalizedAt : '',
    publishedAt: cur.length ? cur[0].publishedAt : '',
    versions: unique_(rows.map(function (r) { return String(toNum_(r.resultVersion, 1)); })).length
  };
}

function setDivisionStatus_(rows, patch) {
  rows.forEach(function (r) { updateById_('Results', r.resultId, patch); });
}

/** เรียกจาก Registrations/Scoring เมื่อมีการแก้ไขหลังยืนยันผล */
function markResultsNeedReview_(ctx, rows, reason) {
  var divs = unique_(rows.map(function (r) { return r.divisionId; }));
  divs.forEach(function (divisionId) {
    var st = divisionResultState_(divisionId);
    setDivisionStatus_(st.rows, { ceremonyStatus: 'needs_review', updatedAt: nowIso_() });
    logAudit_(ctx, 'RESULTS_NEED_REVIEW', 'Division', divisionId, '', { version: st.version }, reason);
  });
}

function candidatesFor_(div) {
  var maps = structureMaps_();
  var parts = {};
  rowsOf_('Participants').forEach(function (p) { if (p.status === 'active') (parts[p.registrationId] = parts[p.registrationId] || []).push(p); });
  return rowsOf_('Registrations').filter(function (r) { return r.divisionId === div.divisionId && r.status === 'confirmed'; })
    .sort(function (a, b) { return String(a.submittedAt).localeCompare(String(b.submittedAt)); })
    .map(function (r) {
      var ms = (parts[r.registrationId] || []).sort(function (a, b) { return toNum_(a.memberOrder, 0) - toNum_(b.memberOrder, 0); })
        .map(function (p) { return { studentName: p.studentName, classroomName: (maps.rooms[p.classroomId] || {}).classroomName || '' }; });
      return { registrationId: r.registrationId, registrationCode: r.registrationCode, teamName: r.teamName, members: ms,
        label: (r.teamName ? r.teamName + ' — ' : '') + ms.map(function (m) { return m.studentName + ' (' + m.classroomName + ')'; }).join(', ') };
    });
}

/* ============================== Admin API ============================== */

/** ภาพรวมสถานะผลทุกรายการ/ทุกช่วงชั้น */
function api_getResultsOverview() {
  var levels = {};
  rowsOf_('EducationLevels').forEach(function (l) { levels[l.educationLevelId] = l; });
  var regs = {};
  rowsOf_('Registrations').forEach(function (r) { if (r.status === 'confirmed') regs[r.divisionId] = (regs[r.divisionId] || 0) + 1; });
  return sortBy_(rowsOf_('Competitions').filter(function (c) { return c.status !== 'archived'; }), 'sortOrder').map(function (c) {
    return {
      competitionId: c.competitionId, nameTH: c.nameTH, competitionType: c.competitionType, status: c.status,
      divisions: rowsOf_('CompetitionDivisions').filter(function (d) { return d.competitionId === c.competitionId && d.status !== 'inactive'; })
        .sort(function (a, b) { return toNum_((levels[a.educationLevelId] || {}).sortOrder, 0) - toNum_((levels[b.educationLevelId] || {}).sortOrder, 0); })
        .map(function (d) {
          var st = divisionResultState_(d.divisionId);
          return { divisionId: d.divisionId, educationLevelNameTH: (levels[d.educationLevelId] || {}).nameTH || '', confirmedEntries: regs[d.divisionId] || 0,
            status: st.status, statusLabel: st.statusLabel, needsReview: st.needsReview, version: st.version, winners: st.rows.length };
        })
    };
  });
}

/** payload: { divisionId } — ข้อมูลหน้ากรอกผล (สร้างประเภทรางวัลเริ่มต้นถ้ายังไม่มี) */
function api_getResultsEditor(payload, ctx) {
  var div = findById_('CompetitionDivisions', payload.divisionId);
  if (!div) fail_('NOT_FOUND', 'ไม่พบช่วงชั้นของรายการ');
  var comp = findById_('Competitions', div.competitionId);
  if (!rowsOf_('AwardTypes').some(function (a) { return a.divisionId === div.divisionId; })) {
    withScriptLock_(function () { ensureAwardTypes_(div); });
  }
  var level = findById_('EducationLevels', div.educationLevelId) || {};
  var st = divisionResultState_(div.divisionId);
  var history = rowsOf_('Results').filter(function (r) { return r.divisionId === div.divisionId && r.publishStatus === 'superseded'; });
  return {
    competition: { competitionId: comp.competitionId, nameTH: comp.nameTH, competitionType: comp.competitionType },
    division: { divisionId: div.divisionId, educationLevelNameTH: level.nameTH || '' },
    awardTypes: awardTypesFor_(div.divisionId),
    candidates: candidatesFor_(div),
    state: { version: st.version, status: st.status, statusLabel: st.statusLabel, needsReview: st.needsReview, finalizedAt: st.finalizedAt, publishedAt: st.publishedAt },
    entries: st.rows.map(function (r) { return { resultId: r.resultId, awardTypeId: r.awardTypeId, registrationId: r.registrationId, score: r.score, remark: r.remark }; }),
    historyVersions: unique_(history.map(function (r) { return String(r.resultVersion); })).length
  };
}

/**
 * บันทึกฉบับร่าง
 * payload: { divisionId, awardTypes?:[{awardTypeId|tempId, awardNameTH, awardNameEN, awardRank, maxRecipients, allowDuplicateRecipient, sortOrder, status}],
 *            entries:[{awardTypeId, registrationId, score?, remark?}] }
 */
function api_saveResultDraft(payload, ctx) {
  var div = findById_('CompetitionDivisions', payload.divisionId);
  if (!div) fail_('NOT_FOUND', 'ไม่พบช่วงชั้นของรายการ');
  ensureAwardTypes_(div);
  var st = divisionResultState_(div.divisionId);
  if (st.status !== 'none' && st.status !== 'draft') fail_('RESULT_LOCKED', 'ผลถูกยืนยันแล้ว ต้อง "เปิดแก้ไขผล" ก่อน (ระบบจะสร้างเวอร์ชันใหม่)');

  // 1) ประเภทรางวัล (เพิ่มรางวัลชมเชย/พิเศษ หรือเปลี่ยนจำนวน)
  var idMap = {};
  (payload.awardTypes || []).forEach(function (t, i) {
    var name = cleanText_(t.awardNameTH, 150);
    if (!name) fail_('VALIDATION_ERROR', 'กรุณาระบุชื่อรางวัล');
    var rank = toNum_(t.awardRank, 90);
    var max = Math.min(50, Math.max(1, toNum_(t.maxRecipients, 1)));
    if (rank <= 3 && max !== 1) fail_('VALIDATION_ERROR', name + ': อันดับ 1–3 รับได้ 1 รายการ');
    var data = { competitionId: div.competitionId, divisionId: div.divisionId, awardNameTH: name, awardNameEN: cleanText_(t.awardNameEN, 150),
      awardRank: rank, maxRecipients: max, allowDuplicateRecipient: rank >= 90 && toBool_(t.allowDuplicateRecipient),
      sortOrder: toNum_(t.sortOrder, i + 1), status: t.status === 'inactive' ? 'inactive' : 'active' };
    var existing = t.awardTypeId && findById_('AwardTypes', t.awardTypeId);
    if (existing) {
      if (existing.divisionId !== div.divisionId) fail_('VALIDATION_ERROR', 'ประเภทรางวัลไม่ตรงกับช่วงชั้น');
      if (toNum_(existing.awardRank) <= 3) { data.awardRank = toNum_(existing.awardRank); data.maxRecipients = 1; data.allowDuplicateRecipient = false; }
      updateById_('AwardTypes', existing.awardTypeId, data);
      idMap[existing.awardTypeId] = existing.awardTypeId;
    } else {
      if (rank <= 3) fail_('VALIDATION_ERROR', 'เพิ่มได้เฉพาะรางวัลชมเชย (4) หรือรางวัลพิเศษ (90+)');
      data.awardTypeId = uuid_();
      insertRow_('AwardTypes', data);
      if (t.tempId) idMap[t.tempId] = data.awardTypeId;
    }
  });

  // 2) ตรวจผู้ได้รับรางวัล
  var types = {};
  awardTypesFor_(div.divisionId).forEach(function (t) { types[t.awardTypeId] = t; });
  var regs = {};
  rowsOf_('Registrations').forEach(function (r) { regs[r.registrationId] = r; });
  var perType = {}, exclusive = {}, errors = [];
  var entries = (payload.entries || []).filter(function (e) { return e && e.registrationId; }).map(function (e) {
    var tid = idMap[e.awardTypeId] || e.awardTypeId;
    var t = types[tid], r = regs[e.registrationId];
    if (!t) { errors.push('ไม่พบประเภทรางวัลที่เลือก'); return null; }
    if (!r || r.divisionId !== div.divisionId) { errors.push(t.awardNameTH + ': ผู้ได้รับรางวัลไม่ได้สมัครในรายการ/ช่วงชั้นนี้'); return null; }
    if (r.status !== 'confirmed') { errors.push(t.awardNameTH + ': ใบสมัคร ' + r.registrationCode + ' ยังไม่ได้ยืนยัน'); return null; }
    perType[tid] = (perType[tid] || 0) + 1;
    if (perType[tid] > t.maxRecipients) errors.push(t.awardNameTH + ': เลือกได้ไม่เกิน ' + t.maxRecipients + ' รายการ');
    if (!t.allowDuplicateRecipient) {
      if (exclusive[r.registrationId]) errors.push('เลือก ' + (r.teamName || r.registrationCode) + ' ซ้ำในรางวัล "' + exclusive[r.registrationId] + '" และ "' + t.awardNameTH + '"');
      exclusive[r.registrationId] = t.awardNameTH;
    }
    var score = e.score === '' || e.score === null || e.score === undefined ? '' : toNum_(e.score);
    if (score === null) errors.push(t.awardNameTH + ': คะแนนต้องเป็นตัวเลข');
    return { awardTypeId: tid, awardRank: t.awardRank, registrationId: r.registrationId, educationLevelId: r.educationLevelId, score: score, remark: cleanText_(e.remark, 500) };
  }).filter(Boolean);
  if (errors.length) fail_('VALIDATION_ERROR', errors[0], { errors: errors });

  // 3) แทนร่างเดิมด้วยร่างใหม่ (แถวเก่า = void ไม่ลบ)
  var ts = nowIso_();
  setDivisionStatus_(st.rows, { publishStatus: 'void', updatedAt: ts });
  insertRows_('Results', entries.map(function (e) {
    return { resultId: uuid_(), competitionId: div.competitionId, divisionId: div.divisionId, educationLevelId: e.educationLevelId,
      registrationId: e.registrationId, awardTypeId: e.awardTypeId, awardRank: e.awardRank, score: e.score, remark: e.remark,
      sourceType: cleanText_(payload.sourceType, 20) || 'manual', sourceRankingId: cleanText_(payload.sourceRankingId, 80),
      publishStatus: 'draft', ceremonyStatus: '', resultVersion: st.version, finalizedAt: '', publishedAt: '', updatedAt: ts };
  }));
  logAudit_(ctx, 'RESULT_DRAFT_SAVED', 'Division', div.divisionId, '', { version: st.version, entries: entries.length }, '');
  return api_getResultsEditor({ divisionId: div.divisionId }, ctx);
}

function transition_(ctx, divisionId, from, to, extra, action) {
  var st = divisionResultState_(divisionId);
  if (from.indexOf(st.status) < 0) fail_('INVALID_STATE', 'สถานะปัจจุบัน "' + st.statusLabel + '" ไม่สามารถเปลี่ยนเป็น "' + RESULT_STATUS_LABEL[to] + '" ได้');
  var patch = { publishStatus: to, updatedAt: nowIso_() };
  Object.keys(extra || {}).forEach(function (k) { patch[k] = extra[k]; });
  setDivisionStatus_(st.rows, patch);
  logAudit_(ctx, action, 'Division', divisionId, { status: st.status, version: st.version }, { status: to, version: st.version }, '');
  return api_getResultsEditor({ divisionId: divisionId }, ctx);
}

/** draft → finalized (ต้องมีผู้ชนะเลิศ และผู้ได้รับรางวัลยังเป็นใบสมัครที่ยืนยันอยู่) */
function api_finalizeResultsByDivision(payload, ctx) {
  var st = divisionResultState_(payload.divisionId);
  var types = {};
  awardTypesFor_(payload.divisionId).forEach(function (t) { types[t.awardTypeId] = t; });
  if (!st.rows.some(function (r) { return (types[r.awardTypeId] || {}).awardRank === 1; })) fail_('VALIDATION_ERROR', 'ต้องเลือกผู้ได้รับรางวัลชนะเลิศก่อนยืนยันผล');
  var bad = st.rows.filter(function (r) { var g = findById_('Registrations', r.registrationId); return !g || g.status !== 'confirmed'; });
  if (bad.length) fail_('VALIDATION_ERROR', 'มีผู้ได้รับรางวัลที่ใบสมัครไม่อยู่ในสถานะยืนยันแล้ว ' + bad.length + ' รายการ');
  return transition_(ctx, payload.divisionId, ['draft'], 'finalized', { finalizedAt: nowIso_(), ceremonyStatus: '' }, 'RESULT_FINALIZED');
}

/** finalized → ceremony_ready (เปิดให้เวทีประกาศรางวัลใช้) */
function api_enableCeremonyResults(payload, ctx) {
  if (divisionResultState_(payload.divisionId).needsReview) fail_('NEEDS_REVIEW', 'ผลนี้ต้องตรวจสอบใหม่ กรุณาเปิดแก้ไขผลและยืนยันอีกครั้ง');
  return transition_(ctx, payload.divisionId, ['finalized'], 'ceremony_ready', { ceremonyStatus: 'ready' }, 'RESULT_CEREMONY_READY');
}

/** finalized | ceremony_ready → published (แสดงบนเว็บไซต์สาธารณะ) */
function api_publishResults(payload, ctx) {
  if (divisionResultState_(payload.divisionId).needsReview) fail_('NEEDS_REVIEW', 'ผลนี้ต้องตรวจสอบใหม่ กรุณาเปิดแก้ไขผลและยืนยันอีกครั้ง');
  return transition_(ctx, payload.divisionId, ['finalized', 'ceremony_ready'], 'published', { publishedAt: nowIso_() }, 'RESULT_PUBLISHED');
}

/** เปิดแก้ไขผล: คัดลอกเป็นเวอร์ชันใหม่ (draft) และเก็บเวอร์ชันเดิมเป็น superseded — payload: { divisionId, reason } */
function api_reopenResults(payload, ctx) {
  var reason = cleanText_(payload.reason, 500);
  if (!reason) fail_('VALIDATION_ERROR', 'กรุณาระบุเหตุผลในการเปิดแก้ไขผล');
  var st = divisionResultState_(payload.divisionId);
  if (['finalized', 'ceremony_ready', 'published'].indexOf(st.status) < 0) fail_('INVALID_STATE', 'ผลยังเป็นฉบับร่าง แก้ไขได้ทันที');
  var ts = nowIso_();
  setDivisionStatus_(st.rows, { publishStatus: 'superseded', updatedAt: ts });
  insertRows_('Results', st.rows.map(function (r) {
    return { resultId: uuid_(), competitionId: r.competitionId, divisionId: r.divisionId, educationLevelId: r.educationLevelId,
      registrationId: r.registrationId, awardTypeId: r.awardTypeId, awardRank: r.awardRank, score: r.score, remark: r.remark,
      sourceType: r.sourceType, sourceRankingId: r.sourceRankingId, publishStatus: 'draft', ceremonyStatus: '',
      resultVersion: st.version + 1, finalizedAt: '', publishedAt: '', updatedAt: ts };
  }));
  logAudit_(ctx, 'RESULT_REOPENED', 'Division', payload.divisionId, { version: st.version, status: st.status }, { version: st.version + 1, status: 'draft' }, reason);
  return api_getResultsEditor({ divisionId: payload.divisionId }, ctx);
}

/* ============================== Public API ============================== */

function publishedResultData_(filter) {
  var settings = getSettingsMap_();
  if (!toBool_(settings.module_results)) fail_('MODULE_DISABLED', 'ยังไม่เปิดหน้าประกาศผล');
  var mode = settings.participantDisclosure === 'full' ? 'full' : 'initial';
  var showScore = toBool_(settings.showScoresPublic);
  var maps = structureMaps_();
  var parts = {};
  rowsOf_('Participants').forEach(function (p) { if (p.status === 'active') (parts[p.registrationId] = parts[p.registrationId] || []).push(p); });
  var regs = {};
  rowsOf_('Registrations').forEach(function (r) { regs[r.registrationId] = r; });
  var comps = publicCompetitionRows_().filter(function (c) { return !filter.competitionId || c.competitionId === filter.competitionId; });
  var out = [];
  comps.forEach(function (c) {
    var divs = rowsOf_('CompetitionDivisions').filter(function (d) {
      return d.competitionId === c.competitionId && d.status !== 'inactive' && (!filter.divisionId || d.divisionId === filter.divisionId);
    }).map(function (d) {
      var st = divisionResultState_(d.divisionId);
      if (st.status !== 'published') return null;
      var lv = maps.levels[d.educationLevelId] || {};
      var types = awardTypesFor_(d.divisionId);
      var awards = types.map(function (t) {
        var winners = st.rows.filter(function (r) { return r.awardTypeId === t.awardTypeId; }).map(function (r) {
          var reg = regs[r.registrationId] || {};
          return {
            teamName: reg.teamName || '',
            score: showScore && r.score !== '' ? toNum_(r.score) : null,
            members: (parts[r.registrationId] || []).sort(function (a, b) { return toNum_(a.memberOrder, 0) - toNum_(b.memberOrder, 0); })
              .map(function (p) { return { name: displayName_(p.studentName, mode), gradeName: (maps.grades[p.gradeId] || {}).gradeName || '', classroomName: (maps.rooms[p.classroomId] || {}).classroomName || '' }; })
          };
        });
        return { awardTypeId: t.awardTypeId, awardNameTH: t.awardNameTH, awardNameEN: t.awardNameEN, awardRank: t.awardRank, winners: winners };
      }).filter(function (a) { return a.winners.length; });
      return { divisionId: d.divisionId, educationLevelId: d.educationLevelId, educationLevelNameTH: lv.nameTH || '', levelSortOrder: toNum_(lv.sortOrder, 0),
        publishedAt: st.publishedAt, awards: awards };
    }).filter(Boolean).sort(function (a, b) { return a.levelSortOrder - b.levelSortOrder; });
    if (divs.length) out.push({ competitionId: c.competitionId, nameTH: c.nameTH, nameEN: c.nameEN, category: c.category, competitionType: c.competitionType, divisions: divs });
  });
  return { showScore: showScore, competitions: out };
}

/** payload: { competitionId? } — เฉพาะผลที่ Published */
function api_getPublishedResults(payload) {
  return publishedResultData_({ competitionId: payload && payload.competitionId });
}

/** payload: { divisionId } */
function api_getResultsByDivision(payload) {
  if (!payload || !payload.divisionId) fail_('VALIDATION_ERROR', 'ต้องระบุ divisionId');
  return publishedResultData_({ divisionId: payload.divisionId });
}
