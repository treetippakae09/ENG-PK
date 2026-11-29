/**
 * PK Christmas 2026 — ScoringCriteria.gs
 * เกณฑ์การให้คะแนนแบบ Dynamic ต่อ Competition Division (ม.ต้น / ม.ปลาย) — ไม่จำกัดจำนวนเกณฑ์ คะแนนเต็มรวมไม่จำเป็นต้องเป็น 100
 *
 * Versioning (ข้อ 18 "ล็อก Criteria Version เมื่อเริ่มให้คะแนน"):
 *   status: draft (แก้ไขได้) → active (กรรมการใช้ให้คะแนน, แก้ไม่ได้) → archived
 *   ทุกการแก้ไขทำบนฉบับร่าง แล้ว "เผยแพร่เวอร์ชัน" — ถ้าเวอร์ชันเดิมมีคะแนนแล้วต้องยืนยันผลกระทบ (คะแนนเดิมต้องให้ใหม่)
 *   แต่ละเวอร์ชันมี criterionId ใหม่ คะแนนเดิมจึงยังอ้างอิงเกณฑ์เดิมได้ครบ
 */

function criteriaRows_(divisionId, status) {
  return rowsOf_('ScoringCriteria').filter(function (c) { return c.divisionId === divisionId && c.status === status; })
    .sort(function (a, b) { return toNum_(a.sortOrder, 0) - toNum_(b.sortOrder, 0); });
}

function criterionView_(c) {
  return { criterionId: c.criterionId, criterionName: c.criterionName, description: c.description,
    minScore: toNum_(c.minScore, 0), maxScore: toNum_(c.maxScore, 0), scoreStep: toNum_(c.scoreStep, 1), decimalPlaces: toNum_(c.decimalPlaces, 0),
    sortOrder: toNum_(c.sortOrder, 0), tieBreakPriority: toNum_(c.tieBreakPriority), version: toNum_(c.version, 1), status: c.status };
}

/** เกณฑ์ที่ใช้งานอยู่ของ Division: { version, criteria[], maxTotal } หรือ null */
function activeCriteria_(divisionId) {
  var rows = criteriaRows_(divisionId, 'active');
  if (!rows.length) return null;
  var list = rows.map(criterionView_);
  return { version: list[0].version, criteria: list, maxTotal: list.reduce(function (s, c) { return s + c.maxScore; }, 0) };
}

function criteriaInUse_(divisionId, version) {
  return rowsOf_('ScoreSubmissions').filter(function (s) { return s.divisionId === divisionId && toNum_(s.criteriaVersion) === version; }).length;
}

function fashionDivisions_(comp) {
  var levels = {};
  rowsOf_('EducationLevels').forEach(function (l) { levels[l.educationLevelId] = l; });
  return rowsOf_('CompetitionDivisions').filter(function (d) { return d.competitionId === comp.competitionId && d.status !== 'inactive'; })
    .map(function (d) { return { divisionId: d.divisionId, educationLevelId: d.educationLevelId, educationLevelNameTH: (levels[d.educationLevelId] || {}).nameTH || '', sortOrder: toNum_((levels[d.educationLevelId] || {}).sortOrder, 0) }; })
    .sort(function (a, b) { return a.sortOrder - b.sortOrder; });
}

function divisionOfFashion_(divisionId) {
  var comp = fashionCompetition_(true);
  var d = findById_('CompetitionDivisions', divisionId);
  if (!d || d.competitionId !== comp.competitionId) fail_('NOT_FOUND', 'ไม่พบช่วงชั้นของ Fashion Show');
  return { comp: comp, div: d };
}

/** สร้างฉบับร่างจากเวอร์ชันที่ใช้งาน (ถ้ายังไม่มีร่าง) */
function ensureDraft_(comp, divisionId) {
  var draft = criteriaRows_(divisionId, 'draft');
  if (draft.length) return toNum_(draft[0].version, 1);
  var all = rowsOf_('ScoringCriteria').filter(function (c) { return c.divisionId === divisionId; });
  var maxV = all.reduce(function (m, c) { return Math.max(m, toNum_(c.version, 0)); }, 0);
  var v = maxV + 1;
  var ts = nowIso_();
  var active = criteriaRows_(divisionId, 'active');
  if (active.length) {
    insertRows_('ScoringCriteria', active.map(function (c) {
      return { criterionId: uuid_(), competitionId: comp.competitionId, divisionId: divisionId, criterionName: c.criterionName, description: c.description,
        minScore: c.minScore, maxScore: c.maxScore, scoreStep: c.scoreStep, decimalPlaces: c.decimalPlaces, sortOrder: c.sortOrder,
        tieBreakPriority: c.tieBreakPriority, version: v, status: 'draft', createdAt: ts, updatedAt: ts };
    }));
  } else {
    // ฉบับร่างว่าง: ใส่แถว marker ไม่ได้ จึงคืนเวอร์ชันไว้ใช้กับเกณฑ์แรกที่จะเพิ่ม
    PropertiesService.getScriptProperties().setProperty('CRITERIA_DRAFT_V_' + divisionId, String(v));
  }
  return v;
}

function draftVersion_(divisionId) {
  var d = criteriaRows_(divisionId, 'draft');
  if (d.length) return toNum_(d[0].version, 1);
  var p = PropertiesService.getScriptProperties().getProperty('CRITERIA_DRAFT_V_' + divisionId);
  return p ? Number(p) : null;
}

function cleanCriterion_(p) {
  var errors = [];
  var d = {
    criterionName: cleanText_(p.criterionName, 200), description: cleanText_(p.description, 2000),
    minScore: toNum_(p.minScore, 0), maxScore: toNum_(p.maxScore), scoreStep: toNum_(p.scoreStep, 1), decimalPlaces: toNum_(p.decimalPlaces, 0),
    tieBreakPriority: toNum_(p.tieBreakPriority) || ''
  };
  if (!d.criterionName) errors.push('กรุณากรอกชื่อเกณฑ์');
  if (d.maxScore === null || d.maxScore <= 0) errors.push('คะแนนเต็มต้องมากกว่า 0');
  if (d.maxScore > 1000) errors.push('คะแนนเต็มต่อเกณฑ์ต้องไม่เกิน 1000');
  if (d.minScore < 0 || d.minScore >= d.maxScore) errors.push('คะแนนขั้นต่ำต้องไม่ติดลบ และน้อยกว่าคะแนนเต็ม');
  if ([0, 1, 2].indexOf(d.decimalPlaces) < 0) errors.push('จำนวนทศนิยมต้องเป็น 0, 1 หรือ 2');
  if (!(d.scoreStep > 0)) errors.push('ช่วงการเพิ่ม/ลดคะแนนต้องมากกว่า 0');
  if (d.tieBreakPriority !== '' && (d.tieBreakPriority < 1 || Math.floor(d.tieBreakPriority) !== d.tieBreakPriority)) errors.push('ลำดับตัดสินคะแนนเท่ากันต้องเป็นจำนวนเต็มบวก');
  if (errors.length) fail_('VALIDATION_ERROR', errors[0], { errors: errors });
  return d;
}

/* ============================== Admin ============================== */

/** payload: { divisionId? } — ไม่ระบุ = ช่วงชั้นแรกของ Fashion Show */
function api_getAdminCriteria(payload) {
  var comp = fashionCompetition_(false);
  if (!comp) return { configured: false, divisions: [] };
  var divs = fashionDivisions_(comp);
  var divisionId = (payload && payload.divisionId) || (divs[0] && divs[0].divisionId);
  var active = divisionId ? activeCriteria_(divisionId) : null;
  var draft = divisionId ? criteriaRows_(divisionId, 'draft').map(criterionView_) : [];
  var committed = rowsOf_('GlobalJudgeFinalSubmissions').filter(function (g) { return g.competitionId === comp.competitionId && g.finalStatus === 'committed'; }).length;
  return {
    configured: true, divisions: divs, divisionId: divisionId,
    active: active ? { version: active.version, criteria: active.criteria, maxTotal: active.maxTotal, scoreCount: criteriaInUse_(divisionId, active.version) } : null,
    draft: { version: draftVersion_(divisionId), criteria: draft, maxTotal: draft.reduce(function (s, c) { return s + c.maxScore; }, 0) },
    committedSubmissions: committed
  };
}

function api_createScoringCriterion(payload, ctx) {
  var x = divisionOfFashion_(payload.divisionId);
  var d = cleanCriterion_(payload);
  var v = ensureDraft_(x.comp, x.div.divisionId);
  var draft = criteriaRows_(x.div.divisionId, 'draft');
  var ts = nowIso_();
  var row = { criterionId: uuid_(), competitionId: x.comp.competitionId, divisionId: x.div.divisionId, criterionName: d.criterionName, description: d.description,
    minScore: d.minScore, maxScore: d.maxScore, scoreStep: d.scoreStep, decimalPlaces: d.decimalPlaces, sortOrder: draft.length + 1,
    tieBreakPriority: d.tieBreakPriority, version: v, status: 'draft', createdAt: ts, updatedAt: ts };
  insertRow_('ScoringCriteria', row);
  logAudit_(ctx, 'CREATE_CRITERION', 'ScoringCriteria', row.criterionId, '', row, '');
  return api_getAdminCriteria({ divisionId: x.div.divisionId });
}

/** payload: { criterionId, ...fields } หรือ { criterionId, status:'deleted' } — แก้ได้เฉพาะฉบับร่าง */
function api_updateScoringCriterion(payload, ctx) {
  var c = findById_('ScoringCriteria', payload.criterionId);
  if (!c) fail_('NOT_FOUND', 'ไม่พบเกณฑ์');
  if (c.status !== 'draft') fail_('CRITERIA_LOCKED', 'เกณฑ์เวอร์ชันที่ใช้งานแล้วแก้ไขไม่ได้ — แก้ในฉบับร่างแล้วเผยแพร่เวอร์ชันใหม่');
  var patch = payload.status === 'deleted' ? { status: 'deleted' } : cleanCriterion_(payload);
  patch.updatedAt = nowIso_();
  var res = updateById_('ScoringCriteria', c.criterionId, patch);
  logAudit_(ctx, payload.status === 'deleted' ? 'DELETE_CRITERION' : 'UPDATE_CRITERION', 'ScoringCriteria', c.criterionId, res.before, res.after, '');
  return api_getAdminCriteria({ divisionId: c.divisionId });
}

/** สร้างฉบับร่างจากเวอร์ชันปัจจุบัน (เพื่อเริ่มแก้ไข) — payload: { divisionId } */
function api_createCriteriaDraft(payload, ctx) {
  var x = divisionOfFashion_(payload.divisionId);
  ensureDraft_(x.comp, x.div.divisionId);
  return api_getAdminCriteria({ divisionId: x.div.divisionId });
}

/** payload: { divisionId, order:[criterionId...] } */
function api_reorderScoringCriteria(payload, ctx) {
  var draft = criteriaRows_(payload.divisionId, 'draft');
  var ids = Array.isArray(payload.order) ? payload.order : [];
  ids.forEach(function (id, i) {
    if (draft.some(function (c) { return c.criterionId === id; })) updateById_('ScoringCriteria', id, { sortOrder: i + 1, updatedAt: nowIso_() });
  });
  logAudit_(ctx, 'REORDER_CRITERIA', 'ScoringCriteria', payload.divisionId, '', ids, '');
  return api_getAdminCriteria({ divisionId: payload.divisionId });
}

/** คัดลอกเกณฑ์ที่ใช้งาน/ร่างจากช่วงชั้นหนึ่งไปเป็นร่างของอีกช่วงชั้น — payload: { fromDivisionId, toDivisionId } */
function api_copyCriteriaToDivision(payload, ctx) {
  var to = divisionOfFashion_(payload.toDivisionId);
  var src = criteriaRows_(payload.fromDivisionId, 'draft');
  if (!src.length) src = criteriaRows_(payload.fromDivisionId, 'active');
  if (!src.length) fail_('VALIDATION_ERROR', 'ช่วงชั้นต้นทางยังไม่มีเกณฑ์');
  criteriaRows_(to.div.divisionId, 'draft').forEach(function (c) { updateById_('ScoringCriteria', c.criterionId, { status: 'deleted' }); });
  resetTableCache_();
  var all = rowsOf_('ScoringCriteria').filter(function (c) { return c.divisionId === to.div.divisionId; });
  var v = all.reduce(function (m, c) { return Math.max(m, toNum_(c.version, 0)); }, 0) + 1;
  var ts = nowIso_();
  insertRows_('ScoringCriteria', src.map(function (c) {
    return { criterionId: uuid_(), competitionId: to.comp.competitionId, divisionId: to.div.divisionId, criterionName: c.criterionName, description: c.description,
      minScore: c.minScore, maxScore: c.maxScore, scoreStep: c.scoreStep, decimalPlaces: c.decimalPlaces, sortOrder: c.sortOrder,
      tieBreakPriority: c.tieBreakPriority, version: v, status: 'draft', createdAt: ts, updatedAt: ts };
  }));
  logAudit_(ctx, 'COPY_CRITERIA', 'ScoringCriteria', to.div.divisionId, payload.fromDivisionId, { version: v, count: src.length }, '');
  return api_getAdminCriteria({ divisionId: to.div.divisionId });
}

/**
 * เผยแพร่ฉบับร่างเป็นเวอร์ชันที่ใช้งาน — payload: { divisionId, confirmImpact?: true }
 * - เวอร์ชันเดิมมีคะแนนแล้ว → ต้อง confirmImpact (คะแนนเดิมไม่นับ กรรมการต้องให้ใหม่ตามเกณฑ์ใหม่)
 * - มีกรรมการส่งคะแนนครั้งสุดท้ายแล้ว → ต้องปลดล็อกก่อน
 */
function api_publishCriteriaVersion(payload, ctx) {
  var x = divisionOfFashion_(payload.divisionId);
  var draft = criteriaRows_(x.div.divisionId, 'draft');
  if (!draft.length) fail_('VALIDATION_ERROR', 'ฉบับร่างยังไม่มีเกณฑ์');
  var prios = draft.map(function (c) { return toNum_(c.tieBreakPriority); }).filter(function (p) { return p !== null; });
  if (unique_(prios.map(String)).length !== prios.length) fail_('VALIDATION_ERROR', 'ลำดับตัดสินคะแนนเท่ากันต้องไม่ซ้ำกัน');
  var active = activeCriteria_(x.div.divisionId);
  var committed = rowsOf_('GlobalJudgeFinalSubmissions').filter(function (g) {
    return g.competitionId === x.comp.competitionId && g.finalStatus === 'committed';
  });
  if (active && committed.some(function (g) { return safeJsonParse_(g.assignedGradeIds, []).some(function (gid) { var gr = findById_('GradeLevels', gid); return gr && gr.educationLevelId === x.div.educationLevelId; }); })) {
    fail_('JUDGE_SUBMITTED', 'มีกรรมการส่งคะแนนครั้งสุดท้ายของช่วงชั้นนี้แล้ว ต้องปลดล็อกการส่งคะแนนก่อนเปลี่ยนเกณฑ์');
  }
  var inUse = active ? criteriaInUse_(x.div.divisionId, active.version) : 0;
  if (inUse && !payload.confirmImpact) {
    fail_('CRITERIA_IN_USE', 'เกณฑ์เวอร์ชัน ' + active.version + ' มีคะแนนแล้ว ' + inUse + ' รายการ — หากเผยแพร่เวอร์ชันใหม่ กรรมการต้องให้คะแนนใหม่ทั้งหมดของช่วงชั้นนี้', { scoreCount: inUse });
  }
  var ts = nowIso_();
  if (active) criteriaRows_(x.div.divisionId, 'active').forEach(function (c) { updateById_('ScoringCriteria', c.criterionId, { status: 'archived', updatedAt: ts }); });
  draft.forEach(function (c) { updateById_('ScoringCriteria', c.criterionId, { status: 'active', updatedAt: ts }); });
  PropertiesService.getScriptProperties().deleteProperty('CRITERIA_DRAFT_V_' + x.div.divisionId);
  logAudit_(ctx, 'PUBLISH_CRITERIA', 'ScoringCriteria', x.div.divisionId, active ? { version: active.version, scores: inUse } : '', { version: toNum_(draft[0].version) }, payload.reason);
  return api_getAdminCriteria({ divisionId: x.div.divisionId });
}

/** ยกเลิกฉบับร่าง — payload: { divisionId } */
function api_discardCriteriaDraft(payload, ctx) {
  criteriaRows_(payload.divisionId, 'draft').forEach(function (c) { updateById_('ScoringCriteria', c.criterionId, { status: 'deleted', updatedAt: nowIso_() }); });
  PropertiesService.getScriptProperties().deleteProperty('CRITERIA_DRAFT_V_' + payload.divisionId);
  logAudit_(ctx, 'DISCARD_CRITERIA_DRAFT', 'ScoringCriteria', payload.divisionId, '', '', '');
  return api_getAdminCriteria({ divisionId: payload.divisionId });
}
