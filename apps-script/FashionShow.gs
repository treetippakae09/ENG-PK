/**
 * PK Christmas 2026 — FashionShow.gs
 * World Culture Fashion Show: ผู้เข้าประกวดมาจากใบสมัคร (ยืนยันแล้ว) ของรายการที่ตั้งใน Settings.fashionCompetitionId
 * ไม่ต้องกรอกข้อมูลผู้เข้าประกวดซ้ำ — แอดมินเติมเฉพาะหมายเลข ลำดับขึ้นเวที ประเทศ/วัฒนธรรม ชื่อชุด แนวคิด ภาพ
 *
 * FashionContestants.status: active | withdrawn
 */

function fashionCompetition_(required) {
  var id = getSetting_('fashionCompetitionId');
  var c = id ? findById_('Competitions', id) : null;
  if (!c && required) fail_('FASHION_NOT_CONFIGURED', 'ยังไม่ได้เลือกรายการ World Culture Fashion Show (เมนู World Culture Fashion Show)');
  return c;
}

/** ผู้เข้าประกวดพร้อมข้อมูลระดับชั้น/ช่วงชั้น (ใช้ร่วมกับระบบกรรมการและการจัดอันดับ) */
function fashionContestantViews_(comp, includeWithdrawn) {
  var maps = structureMaps_();
  var regs = {};
  rowsOf_('Registrations').forEach(function (r) { regs[r.registrationId] = r; });
  var parts = {};
  rowsOf_('Participants').forEach(function (p) { if (p.status === 'active') (parts[p.registrationId] = parts[p.registrationId] || []).push(p); });
  return rowsOf_('FashionContestants').filter(function (f) {
    return f.competitionId === comp.competitionId && (includeWithdrawn || f.status !== 'withdrawn');
  }).map(function (f) {
    var reg = regs[f.registrationId] || {};
    var p = (parts[f.registrationId] || [])[0] || {};
    var grade = maps.grades[f.gradeId] || {};
    return {
      contestantId: f.contestantId, registrationId: f.registrationId, registrationCode: reg.registrationCode || '',
      contestantNumber: toNum_(f.contestantNumber), runwayOrder: toNum_(f.runwayOrder),
      studentName: p.studentName || '', teamName: reg.teamName || '',
      divisionId: f.divisionId, educationLevelId: f.educationLevelId, educationLevelNameTH: (maps.levels[f.educationLevelId] || {}).nameTH || '',
      gradeId: f.gradeId, gradeName: grade.gradeName || '', gradeSortOrder: toNum_(grade.sortOrder, 0),
      classroomId: f.classroomId, classroomName: (maps.rooms[f.classroomId] || {}).classroomName || '',
      country: f.country, cultureName: f.cultureName, costumeName: f.costumeName, inspiration: f.inspiration, photoUrl: f.photoUrl,
      status: f.status, registrationStatus: reg.status || ''
    };
  }).sort(function (a, b) {
    return (a.gradeSortOrder - b.gradeSortOrder) || ((a.runwayOrder || 9999) - (b.runwayOrder || 9999)) || ((a.contestantNumber || 9999) - (b.contestantNumber || 9999));
  });
}

/* ============================== Admin ============================== */

function api_getAdminFashionContestants() {
  var comp = fashionCompetition_(false);
  if (!comp) return { configured: false, competition: null, contestants: [], pendingSync: 0 };
  var list = fashionContestantViews_(comp, true);
  var have = {};
  rowsOf_('FashionContestants').forEach(function (f) { have[f.registrationId] = f; });
  var pending = rowsOf_('Registrations').filter(function (r) {
    return r.competitionId === comp.competitionId && ((r.status === 'confirmed' && !have[r.registrationId]) || (r.status === 'cancelled' && have[r.registrationId] && have[r.registrationId].status !== 'withdrawn'));
  }).length;
  return { configured: true, competition: { competitionId: comp.competitionId, nameTH: comp.nameTH, competitionType: comp.competitionType }, contestants: list, pendingSync: pending };
}

/**
 * ดึงผู้เข้าประกวดจากใบสมัครที่ยืนยันแล้ว (เรียกซ้ำได้)
 * - ใบสมัครยืนยันใหม่ → เพิ่มผู้เข้าประกวด (หมายเลข/ลำดับต่อท้าย)
 * - เปลี่ยนตัว/ย้ายห้อง → อัปเดตระดับชั้น/ห้อง
 * - ใบสมัครถูกยกเลิก → withdrawn (ไม่ลบ คะแนนเดิมยังอยู่)
 */
function api_syncFashionContestants(payload, ctx) {
  var comp = fashionCompetition_(true);
  if (comp.competitionType !== 'individual') fail_('VALIDATION_ERROR', 'Fashion Show ต้องเป็นรายการประเภทเดี่ยว');
  var existing = {};
  rowsOf_('FashionContestants').forEach(function (f) { if (f.competitionId === comp.competitionId) existing[f.registrationId] = f; });
  var maxNo = 0, maxOrder = 0;
  Object.keys(existing).forEach(function (k) { maxNo = Math.max(maxNo, toNum_(existing[k].contestantNumber, 0)); maxOrder = Math.max(maxOrder, toNum_(existing[k].runwayOrder, 0)); });
  var parts = {};
  rowsOf_('Participants').forEach(function (p) { if (p.status === 'active') parts[p.registrationId] = p; });
  var ts = nowIso_(), added = 0, updated = 0, withdrawn = 0;
  var regs = rowsOf_('Registrations').filter(function (r) { return r.competitionId === comp.competitionId; })
    .sort(function (a, b) { return String(a.submittedAt).localeCompare(String(b.submittedAt)); });
  var inserts = [];
  regs.forEach(function (r) {
    var f = existing[r.registrationId];
    var p = parts[r.registrationId];
    if (r.status === 'confirmed' && p) {
      if (!f) {
        inserts.push({ contestantId: uuid_(), registrationId: r.registrationId, competitionId: comp.competitionId, divisionId: r.divisionId,
          educationLevelId: r.educationLevelId, gradeId: p.gradeId, classroomId: p.classroomId, contestantNumber: ++maxNo, country: '', cultureName: '',
          costumeName: '', inspiration: '', photoUrl: '', runwayOrder: ++maxOrder, status: 'active', createdAt: ts, updatedAt: ts });
        added++;
      } else if (f.gradeId !== p.gradeId || f.classroomId !== p.classroomId || f.divisionId !== r.divisionId || f.status === 'withdrawn') {
        updateById_('FashionContestants', f.contestantId, { gradeId: p.gradeId, classroomId: p.classroomId, divisionId: r.divisionId,
          educationLevelId: r.educationLevelId, status: 'active', updatedAt: ts });
        updated++;
      }
    } else if (f && f.status !== 'withdrawn' && (r.status === 'cancelled' || !p)) {
      updateById_('FashionContestants', f.contestantId, { status: 'withdrawn', updatedAt: ts });
      withdrawn++;
    }
  });
  if (inserts.length) insertRows_('FashionContestants', inserts);
  logAudit_(ctx, 'FASHION_SYNC', 'FashionContestants', comp.competitionId, '', { added: added, updated: updated, withdrawn: withdrawn }, '');
  return { added: added, updated: updated, withdrawn: withdrawn, data: api_getAdminFashionContestants() };
}

/** payload: { contestantId, contestant:{ contestantNumber, runwayOrder, country, cultureName, costumeName, inspiration, photoUrl, status } } */
function api_updateFashionContestant(payload, ctx) {
  var f = findById_('FashionContestants', payload.contestantId);
  if (!f) fail_('NOT_FOUND', 'ไม่พบผู้เข้าประกวด');
  var c = payload.contestant || {};
  var errors = [];
  var num = toNum_(c.contestantNumber);
  if (num === null || num < 1 || Math.floor(num) !== num) errors.push('หมายเลขผู้เข้าประกวดต้องเป็นจำนวนเต็มบวก');
  if (rowsOf_('FashionContestants').some(function (x) { return x.competitionId === f.competitionId && x.contestantId !== f.contestantId && x.status !== 'withdrawn' && toNum_(x.contestantNumber) === num; })) {
    errors.push('หมายเลข ' + num + ' ถูกใช้แล้ว');
  }
  var patch = {
    contestantNumber: num, runwayOrder: toNum_(c.runwayOrder, ''),
    country: cleanText_(c.country, 100), cultureName: cleanText_(c.cultureName, 200), costumeName: cleanText_(c.costumeName, 200),
    inspiration: cleanText_(c.inspiration, 3000), photoUrl: cleanUrl_(c.photoUrl, 'ภาพผู้เข้าประกวด', errors),
    status: c.status === 'withdrawn' ? 'withdrawn' : 'active', updatedAt: nowIso_()
  };
  if (errors.length) fail_('VALIDATION_ERROR', errors[0], { errors: errors });
  var res = updateById_('FashionContestants', f.contestantId, patch);
  logAudit_(ctx, 'UPDATE_FASHION_CONTESTANT', 'FashionContestant', f.contestantId, res.before, res.after, payload.reason);
  return res.after;
}

/** payload: { order:[contestantId,...] } — จัดลำดับการขึ้นเวที */
function api_reorderRunway(payload, ctx) {
  var ids = Array.isArray(payload.order) ? payload.order : [];
  ids.forEach(function (id, i) { if (findById_('FashionContestants', id)) updateById_('FashionContestants', id, { runwayOrder: i + 1, updatedAt: nowIso_() }); });
  logAudit_(ctx, 'REORDER_RUNWAY', 'FashionContestants', '', '', { count: ids.length }, '');
  return { reordered: ids.length };
}

/* ============================== Public ============================== */

/** ผู้เข้าประกวดสำหรับหน้า World Culture Fashion Show (ไม่มีข้อมูลติดต่อ/รหัสการสมัคร) */
function api_getFashionContestants() {
  var settings = getSettingsMap_();
  if (!toBool_(settings.module_fashionShow)) fail_('MODULE_DISABLED', 'ยังไม่เปิดหน้า Fashion Show');
  var comp = fashionCompetition_(false);
  if (!comp || comp.status !== 'published') return { configured: false, contestants: [] };
  var mode = settings.participantDisclosure === 'hidden' ? 'initial' : (settings.participantDisclosure || 'full');
  return {
    configured: true,
    competition: { competitionId: comp.competitionId, nameTH: comp.nameTH, nameEN: comp.nameEN },
    contestants: fashionContestantViews_(comp, false).map(function (c) {
      return { contestantNumber: c.contestantNumber, runwayOrder: c.runwayOrder, name: displayName_(c.studentName, mode),
        educationLevelId: c.educationLevelId, educationLevelNameTH: c.educationLevelNameTH, gradeName: c.gradeName, classroomName: c.classroomName,
        country: c.country, cultureName: c.cultureName, costumeName: c.costumeName, inspiration: c.inspiration, photoUrl: c.photoUrl };
    })
  };
}
