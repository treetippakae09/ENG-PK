/**
 * PK Christmas 2026 — Competitions.gs
 * Phase 1: Public read API สำหรับรายการแข่งขัน/Competition Division/Eligibility
 * Phase 3: Admin CRUD (createCompetition, updateCompetition, ...) อยู่ท้ายไฟล์
 *
 * สถานะ Competition: draft | published | archived
 * สถานะ Division: active | inactive
 * competitionType: individual | team
 * participantInfoMode: grade (ต้องกรอกระดับชั้น/ห้อง — ค่าว่างถือเป็น grade) | free (แข่งแบบอิสระ ไม่ต้องกรอกระดับชั้น)
 */

function isFreeMode_(comp) { return !!comp && comp.participantInfoMode === 'free'; }

/** สถานะการรับสมัครของ Division ณ เวลาที่ระบุ */
function registrationState_(div, now) {
  if (div.status === 'inactive') return 'closed';
  var start = parseDate_(div.registrationStart);
  var end = parseDate_(div.registrationEnd);
  if (start && now < start) return 'upcoming';
  if (end && now > end) return 'closed';
  if (!start && !end) return 'not_scheduled';
  return 'open';
}

/** จำนวนรายการสมัคร (ไม่นับที่ยกเลิก) แยกตาม divisionId */
function entryCountsByDivision_() {
  var counts = {};
  rowsOf_('Registrations').forEach(function (r) {
    if (r.status === 'cancelled') return;
    counts[r.divisionId] = (counts[r.divisionId] || 0) + 1;
  });
  return counts;
}

function publicCompetitionRows_() {
  return sortBy_(rowsOf_('Competitions').filter(function (c) { return c.status === 'published'; }), 'sortOrder');
}

function eligibilityFor_(divisionId) {
  var rows = rowsOf_('CompetitionEligibility').filter(function (e) { return e.divisionId === divisionId; });
  rows.sort(function (a, b) { return toNum_(b.version, 0) - toNum_(a.version, 0); });
  var e = rows[0];
  if (!e) return { allowMixedGrades: false, allowMixedClassrooms: false, allowMixedEducationLevels: false, version: 0 };
  return {
    eligibilityId: e.eligibilityId,
    allowMixedGrades: toBool_(e.allowMixedGrades),
    allowMixedClassrooms: toBool_(e.allowMixedClassrooms) || toBool_(e.allowMixedGrades),
    allowMixedEducationLevels: false, // ข้อกำหนด: ห้ามคละ ม.ต้น/ม.ปลาย เสมอ
    minMembers: toNum_(e.minMembers),
    maxMembers: toNum_(e.maxMembers),
    version: toNum_(e.version, 1)
  };
}

function publicDivision_(d, levelsById, counts, now) {
  var max = toNum_(d.maxEntries);
  var count = counts[d.divisionId] || 0;
  var lv = levelsById[d.educationLevelId] || {};
  return {
    divisionId: d.divisionId,
    competitionId: d.competitionId,
    educationLevelId: d.educationLevelId,
    educationLevelNameTH: lv.nameTH || '',
    educationLevelNameEN: lv.nameEN || '',
    allowedGradeIds: safeJsonParse_(d.allowedGradeIds, []),
    maxEntries: max,
    maxEntriesPerClassroom: toNum_(d.maxEntriesPerClassroom),
    entryCount: count,
    remaining: max === null ? null : Math.max(0, max - count),
    registrationStart: d.registrationStart,
    registrationEnd: d.registrationEnd,
    competitionStart: d.competitionStart,
    competitionEnd: d.competitionEnd,
    location: d.location,
    rulesOverride: d.rulesOverride,
    registrationState: registrationState_(d, now),
    eligibility: eligibilityFor_(d.divisionId)
  };
}

function api_getPublicCompetitions(payload) {
  var now = new Date();
  var levelsById = {};
  rowsOf_('EducationLevels').forEach(function (l) { levelsById[l.educationLevelId] = l; });
  var counts = entryCountsByDivision_();
  var divisions = rowsOf_('CompetitionDivisions').filter(function (d) { return d.status !== 'inactive'; });
  var list = publicCompetitionRows_().map(function (c) {
    var divs = divisions.filter(function (d) { return d.competitionId === c.competitionId; })
      .map(function (d) { return publicDivision_(d, levelsById, counts, now); })
      .sort(function (a, b) {
        return toNum_((levelsById[a.educationLevelId] || {}).sortOrder, 0) - toNum_((levelsById[b.educationLevelId] || {}).sortOrder, 0);
      });
    return {
      competitionId: c.competitionId, competitionCode: c.competitionCode || '', nameTH: c.nameTH, nameEN: c.nameEN, category: c.category,
      judgingCriteria: c.judgingCriteria || '',
      competitionType: c.competitionType, participantInfoMode: isFreeMode_(c) ? 'free' : 'grade', minMembers: toNum_(c.minMembers), maxMembers: toNum_(c.maxMembers),
      rules: c.rules, attachmentUrl: c.attachmentUrl, coverImageUrl: c.coverImageUrl,
      coordinator: c.coordinator, contactInfo: c.contactInfo,
      maxCompetitionsPerStudent: toNum_(c.maxCompetitionsPerStudent),
      sortOrder: toNum_(c.sortOrder, 0), divisions: divs
    };
  });
  if (payload && payload.competitionId) list = list.filter(function (c) { return c.competitionId === payload.competitionId; });
  return list;
}

function api_getCompetitionDivisions(payload) {
  if (!payload || !payload.competitionId) fail_('VALIDATION_ERROR', 'ต้องระบุ competitionId');
  var comp = api_getPublicCompetitions({ competitionId: payload.competitionId })[0];
  if (!comp) fail_('NOT_FOUND', 'ไม่พบรายการแข่งขัน');
  return comp.divisions;
}

function api_getCompetitionEligibility(payload) {
  if (!payload || !payload.divisionId) fail_('VALIDATION_ERROR', 'ต้องระบุ divisionId');
  return eligibilityFor_(payload.divisionId);
}


/* ==========================================================================
 * Phase 3 — Admin: จัดการรายการแข่งขัน / Competition Division / Eligibility
 * ========================================================================== */

const COMPETITION_STATUSES = ['draft', 'published', 'archived'];

/** รายการทั้งหมดสำหรับแอดมิน (รวม draft/archived และ Division ที่ปิด) */
function api_getAdminCompetitions(payload) {
  payload = payload || {};
  var now = new Date();
  var levels = {};
  rowsOf_('EducationLevels').forEach(function (l) { levels[l.educationLevelId] = l; });
  var counts = entryCountsByDivision_();
  var divs = rowsOf_('CompetitionDivisions');
  var comps = sortBy_(rowsOf_('Competitions').filter(function (c) {
    return payload.includeArchived || c.status !== 'archived';
  }), 'sortOrder');
  return comps.map(function (c) {
    var out = JSON.parse(JSON.stringify(c));
    out.participantInfoMode = isFreeMode_(c) ? 'free' : 'grade';
    ['minMembers', 'maxMembers', 'maxCompetitionsPerStudent', 'sortOrder'].forEach(function (k) { out[k] = toNum_(c[k]); });
    out.divisions = divs.filter(function (d) { return d.competitionId === c.competitionId; })
      .map(function (d) {
        var pd = publicDivision_(d, levels, counts, now);
        pd.status = d.status || 'active';
        return pd;
      })
      .sort(function (a, b) { return toNum_((levels[a.educationLevelId] || {}).sortOrder, 0) - toNum_((levels[b.educationLevelId] || {}).sortOrder, 0); });
    out.totalEntries = out.divisions.reduce(function (s, d) { return s + d.entryCount; }, 0);
    return out;
  });
}

function cleanCompetitionInput_(c, existingId) {
  var errors = [];
  var type = c.competitionType === 'team' ? 'team' : (c.competitionType === 'individual' ? 'individual' : '');
  if (!type) errors.push('กรุณาเลือกประเภทเดี่ยวหรือทีม');
  var data = {
    competitionCode: cleanText_(c.competitionCode, 20).toUpperCase(),
    nameTH: cleanText_(c.nameTH, 200),
    nameEN: cleanText_(c.nameEN, 200),
    category: cleanText_(c.category, 100),
    competitionType: type,
    participantInfoMode: c.participantInfoMode === 'free' ? 'free' : 'grade',
    minMembers: type === 'team' ? toNum_(c.minMembers, 2) : '',
    maxMembers: type === 'team' ? toNum_(c.maxMembers, 2) : '',
    rules: cleanText_(c.rules, 20000),
    judgingCriteria: cleanText_(c.judgingCriteria, 20000),
    attachmentUrl: cleanUrl_(c.attachmentUrl, 'เอกสารประกอบ', errors),
    coverImageUrl: cleanUrl_(c.coverImageUrl, 'ภาพปก', errors),
    coordinator: cleanText_(c.coordinator, 200),
    contactInfo: cleanText_(c.contactInfo, 500),
    maxCompetitionsPerStudent: toNum_(c.maxCompetitionsPerStudent) || '',
    status: COMPETITION_STATUSES.indexOf(c.status) >= 0 ? c.status : 'draft',
    sortOrder: toNum_(c.sortOrder, 0)
  };
  if (!data.nameTH) errors.push('กรุณากรอกชื่อรายการภาษาไทย');
  if (type === 'team') {
    if (data.minMembers < 2) errors.push('ประเภททีมต้องมีสมาชิกขั้นต่ำอย่างน้อย 2 คน');
    if (data.maxMembers < data.minMembers) errors.push('จำนวนสมาชิกสูงสุดต้องไม่น้อยกว่าขั้นต่ำ');
    if (data.maxMembers > 50) errors.push('จำนวนสมาชิกสูงสุดต่อทีมต้องไม่เกิน 50 คน');
  }
  if (data.competitionCode) {
    if (!/^[A-Z0-9_-]{1,20}$/.test(data.competitionCode)) errors.push('รหัสรายการใช้ได้เฉพาะ A–Z 0–9 - _');
    var dup = rowsOf_('Competitions').some(function (x) { return x.competitionCode === data.competitionCode && x.competitionId !== existingId; });
    if (dup) errors.push('รหัสรายการ ' + data.competitionCode + ' ถูกใช้แล้ว');
  }
  return { data: data, errors: errors };
}

function cleanUrl_(v, label, errors) {
  var s = cleanText_(v, 1000);
  if (s && !/^https:\/\//i.test(s)) errors.push(label + ' ต้องเป็นลิงก์ https://');
  return s;
}

/**
 * ตรวจและทำความสะอาด Division ของรายการ
 * กติกาคละชั้น: เปิดคละระดับชั้น → เปิดคละห้องอัตโนมัติ; ปิดคละห้อง → ปิดคละระดับชั้น; ห้ามคละช่วงชั้นเสมอ
 */
function cleanDivisionInput_(d, comp, errors) {
  var level = findById_('EducationLevels', d.educationLevelId);
  if (!level) { errors.push('ไม่พบช่วงชั้นที่เลือก'); return null; }
  var label = level.nameTH + ': ';
  var gradeIds = Array.isArray(d.allowedGradeIds) ? d.allowedGradeIds : safeJsonParse_(d.allowedGradeIds, []);
  gradeIds = (gradeIds || []).filter(function (id) {
    var g = findById_('GradeLevels', id);
    if (!g) return false;
    if (g.educationLevelId !== level.educationLevelId) { errors.push(label + 'ระดับชั้น ' + g.gradeName + ' ไม่อยู่ในช่วงชั้นนี้'); return false; }
    return true;
  });
  var free = isFreeMode_(comp);
  if (free) gradeIds = [];
  var mixGrades = comp.competitionType === 'team' && (free || toBool_(d.allowMixedGrades));
  var mixRooms = comp.competitionType === 'team' && (free || toBool_(d.allowMixedClassrooms) || mixGrades);
  var out = {
    educationLevelId: level.educationLevelId,
    allowedGradeIds: JSON.stringify(gradeIds),
    maxEntries: toNum_(d.maxEntries) || '',
    maxEntriesPerClassroom: free ? '' : (toNum_(d.maxEntriesPerClassroom) || ''),
    registrationStart: normalizeDateInput_(d.registrationStart),
    registrationEnd: normalizeDateInput_(d.registrationEnd),
    competitionStart: normalizeDateInput_(d.competitionStart),
    competitionEnd: normalizeDateInput_(d.competitionEnd),
    location: cleanText_(d.location, 300),
    rulesOverride: cleanText_(d.rulesOverride, 20000),
    status: d.status === 'inactive' ? 'inactive' : 'active',
    eligibility: {
      allowMixedGrades: mixGrades,
      allowMixedClassrooms: mixRooms,
      allowMixedEducationLevels: false,
      minMembers: comp.competitionType === 'team' ? (toNum_(d.minMembers) || comp.minMembers) : 1,
      maxMembers: comp.competitionType === 'team' ? (toNum_(d.maxMembers) || comp.maxMembers) : 1
    }
  };
  var rs = parseDate_(out.registrationStart), re = parseDate_(out.registrationEnd);
  var cs = parseDate_(out.competitionStart), ce = parseDate_(out.competitionEnd);
  if (rs && re && rs >= re) errors.push(label + 'วันปิดรับสมัครต้องหลังวันเปิดรับสมัคร');
  if (cs && ce && cs > ce) errors.push(label + 'วันสิ้นสุดการแข่งขันต้องไม่ก่อนวันเริ่ม');
  if (re && cs && cs < re) errors.push(label + 'วันแข่งขันควรอยู่หลังวันปิดรับสมัคร');
  if (out.eligibility.maxMembers < out.eligibility.minMembers) errors.push(label + 'จำนวนสมาชิกสูงสุดต้องไม่น้อยกว่าขั้นต่ำ');
  var rawMax = toNum_(d.maxEntries);
  if (rawMax !== null && rawMax < 1) errors.push(label + 'จำนวนที่รับต้องมากกว่า 0 (เว้นว่าง = ไม่จำกัด)');
  return out;
}

/** บันทึก Division + Eligibility (สร้างเวอร์ชันใหม่ของ Eligibility เมื่อเงื่อนไขเปลี่ยน) */
function saveDivision_(ctx, comp, d, input) {
  var counts = entryCountsByDivision_();
  var row = {
    competitionId: comp.competitionId, educationLevelId: input.educationLevelId, allowedGradeIds: input.allowedGradeIds,
    maxEntries: input.maxEntries, maxEntriesPerClassroom: input.maxEntriesPerClassroom,
    registrationStart: input.registrationStart, registrationEnd: input.registrationEnd,
    competitionStart: input.competitionStart, competitionEnd: input.competitionEnd,
    location: input.location, rulesOverride: input.rulesOverride, status: input.status
  };
  var divisionId;
  if (d) {
    divisionId = d.divisionId;
    var entries = counts[divisionId] || 0;
    if (input.maxEntries !== '' && input.maxEntries < entries) {
      fail_('VALIDATION_ERROR', 'จำนวนที่รับ (' + input.maxEntries + ') น้อยกว่าจำนวนที่สมัครแล้ว (' + entries + ')');
    }
    var res = updateById_('CompetitionDivisions', divisionId, row);
    logAudit_(ctx, 'UPDATE_DIVISION', 'CompetitionDivision', divisionId, res.before, res.after, '');
  } else {
    divisionId = uuid_();
    row.divisionId = divisionId;
    insertRow_('CompetitionDivisions', row);
    logAudit_(ctx, 'CREATE_DIVISION', 'CompetitionDivision', divisionId, '', row, '');
  }
  saveEligibility_(ctx, comp, divisionId, input.eligibility);
  return divisionId;
}

function saveEligibility_(ctx, comp, divisionId, e) {
  var cur = rowsOf_('CompetitionEligibility').filter(function (x) { return x.divisionId === divisionId; })
    .sort(function (a, b) { return toNum_(b.version, 0) - toNum_(a.version, 0); })[0];
  var same = cur && toBool_(cur.allowMixedGrades) === e.allowMixedGrades && toBool_(cur.allowMixedClassrooms) === e.allowMixedClassrooms &&
    toNum_(cur.minMembers) === toNum_(e.minMembers) && toNum_(cur.maxMembers) === toNum_(e.maxMembers);
  if (same) return toNum_(cur.version, 1);
  var row = { eligibilityId: uuid_(), competitionId: comp.competitionId, divisionId: divisionId,
    allowMixedGrades: e.allowMixedGrades, allowMixedClassrooms: e.allowMixedClassrooms, allowMixedEducationLevels: false,
    minMembers: e.minMembers, maxMembers: e.maxMembers, version: cur ? toNum_(cur.version, 1) + 1 : 1, updatedAt: nowIso_() };
  insertRow_('CompetitionEligibility', row);
  logAudit_(ctx, 'UPDATE_ELIGIBILITY', 'CompetitionEligibility', divisionId, cur || '', row, '');
  return row.version;
}

/**
 * payload: { competition:{...}, divisions:[{divisionId?, educationLevelId, allowedGradeIds[], maxEntries, ..., allowMixedGrades, allowMixedClassrooms, minMembers, maxMembers}] }
 * ช่วงชั้นที่เลือกทั้งสองช่วง → สร้าง 2 Division ใต้ Competition เดียว
 */
function api_createCompetition(payload, ctx) {
  ensureCompetitionColumns_();
  var r = cleanCompetitionInput_(payload.competition || {}, null);
  var divInputs = Array.isArray(payload.divisions) ? payload.divisions : [];
  var cleaned = divInputs.map(function (d) { return cleanDivisionInput_(d, r.data, r.errors); }).filter(Boolean);
  if (!cleaned.length) r.errors.push('กรุณาเลือกช่วงชั้นที่เปิดรับสมัครอย่างน้อย 1 ช่วงชั้น');
  checkUniqueLevels_(cleaned, r.errors);
  if (r.errors.length) fail_('VALIDATION_ERROR', r.errors[0], { errors: r.errors });
  var ts = nowIso_();
  var comp = r.data;
  comp.competitionId = uuid_();
  comp.createdAt = ts; comp.updatedAt = ts;
  if (!comp.sortOrder) comp.sortOrder = rowsOf_('Competitions').length + 1;
  insertRow_('Competitions', comp);
  logAudit_(ctx, 'CREATE_COMPETITION', 'Competition', comp.competitionId, '', comp, '');
  cleaned.forEach(function (d) { saveDivision_(ctx, comp, null, d); });
  return api_getAdminCompetitions({ includeArchived: true }).filter(function (c) { return c.competitionId === comp.competitionId; })[0];
}

/** payload: { competitionId, competition:{...}, divisions:[...] (ส่งทั้งหมด; Division ที่ไม่ได้ส่งจะไม่ถูกแตะ) } */
function api_updateCompetition(payload, ctx) {
  ensureCompetitionColumns_();
  var existing = findById_('Competitions', payload.competitionId);
  if (!existing) fail_('NOT_FOUND', 'ไม่พบรายการแข่งขัน');
  var r = cleanCompetitionInput_(payload.competition || {}, existing.competitionId);
  var hasEntries = rowsOf_('Registrations').some(function (x) { return x.competitionId === existing.competitionId && x.status !== 'cancelled'; });
  if (hasEntries && existing.competitionType && r.data.competitionType !== existing.competitionType) {
    r.errors.push('ไม่สามารถเปลี่ยนประเภทเดี่ยว/ทีม เมื่อมีผู้สมัครแล้ว');
  }
  if (hasEntries && isFreeMode_(existing) && r.data.participantInfoMode !== 'free') {
    r.errors.push('รายการนี้มีผู้สมัครแบบอิสระ (ไม่มีข้อมูลระดับชั้น) แล้ว จึงเปลี่ยนเป็นแบบต้องกรอกระดับชั้นไม่ได้');
  }
  var divInputs = Array.isArray(payload.divisions) ? payload.divisions : [];
  var allDivs = rowsOf_('CompetitionDivisions').filter(function (d) { return d.competitionId === existing.competitionId; });
  var pairs = divInputs.map(function (d) {
    var cur = d.divisionId ? allDivs.filter(function (x) { return x.divisionId === d.divisionId; })[0] : null;
    if (d.divisionId && !cur) r.errors.push('ไม่พบ Division ที่ต้องการแก้ไข');
    if (cur && cur.educationLevelId !== d.educationLevelId && (entryCountsByDivision_()[cur.divisionId] || 0) > 0) {
      r.errors.push('ไม่สามารถเปลี่ยนช่วงชั้นของ Division ที่มีผู้สมัครแล้ว');
    }
    return { cur: cur, input: cleanDivisionInput_(d, r.data, r.errors) };
  }).filter(function (p) { return p.input; });
  var activeAfter = allDivs.filter(function (x) { return !pairs.some(function (p) { return p.cur && p.cur.divisionId === x.divisionId; }) && x.status !== 'inactive'; })
    .map(function (x) { return { educationLevelId: x.educationLevelId, status: 'active' }; })
    .concat(pairs.map(function (p) { return p.input; }));
  checkUniqueLevels_(activeAfter, r.errors);
  if (r.errors.length) fail_('VALIDATION_ERROR', r.errors[0], { errors: r.errors });

  var data = r.data;
  data.updatedAt = nowIso_();
  var res = updateById_('Competitions', existing.competitionId, data);
  logAudit_(ctx, 'UPDATE_COMPETITION', 'Competition', existing.competitionId, res.before, res.after, payload.reason);
  var comp = res.after;
  pairs.forEach(function (p) { saveDivision_(ctx, comp, p.cur, p.input); });
  return api_getAdminCompetitions({ includeArchived: true }).filter(function (c) { return c.competitionId === comp.competitionId; })[0];
}

/** เพิ่มคอลัมน์ participantInfoMode ถ้ายังไม่มี (กรณีวางโค้ดใหม่แต่ยังไม่ได้รัน migrateDatabase) — เพิ่มหัวคอลัมน์ท้ายสุดเท่านั้น */
function ensureCompetitionColumns_() {
  if (readTable_('Competitions').headers.indexOf('participantInfoMode') < 0) addColumnIfMissing_('Competitions', 'participantInfoMode');
}

function checkUniqueLevels_(divs, errors) {
  var seen = {};
  divs.filter(function (d) { return d.status !== 'inactive'; }).forEach(function (d) {
    if (seen[d.educationLevelId]) errors.push('มีช่วงชั้นซ้ำในรายการเดียวกัน');
    seen[d.educationLevelId] = true;
  });
}

/** payload: { competitionId, archive: true|false, reason } — Archive (ไม่ลบ) */
function api_archiveCompetition(payload, ctx) {
  var c = findById_('Competitions', payload.competitionId);
  if (!c) fail_('NOT_FOUND', 'ไม่พบรายการแข่งขัน');
  var to = payload.archive === false ? 'draft' : 'archived';
  var res = updateById_('Competitions', c.competitionId, { status: to, updatedAt: nowIso_() });
  logAudit_(ctx, to === 'archived' ? 'ARCHIVE_COMPETITION' : 'RESTORE_COMPETITION', 'Competition', c.competitionId, res.before, res.after, payload.reason);
  return { competitionId: c.competitionId, status: to };
}

/** สร้าง Division เพิ่มในรายการเดิม — payload: { competitionId, division:{...} } */
function api_createCompetitionDivision(payload, ctx) {
  var c = findById_('Competitions', payload.competitionId);
  if (!c) fail_('NOT_FOUND', 'ไม่พบรายการแข่งขัน');
  var d = payload.division || {};
  delete d.divisionId;
  return api_updateCompetition({ competitionId: c.competitionId, competition: c, divisions: [d] }, ctx);
}

/** payload: { divisionId, division:{...} } */
function api_updateCompetitionDivision(payload, ctx) {
  var d = findById_('CompetitionDivisions', payload.divisionId);
  if (!d) fail_('NOT_FOUND', 'ไม่พบ Division');
  var c = findById_('Competitions', d.competitionId);
  var input = payload.division || {};
  input.divisionId = d.divisionId;
  return api_updateCompetition({ competitionId: c.competitionId, competition: c, divisions: [input] }, ctx);
}

/** payload: { divisionId, allowMixedGrades, allowMixedClassrooms, minMembers?, maxMembers? } */
function api_updateCompetitionEligibility(payload, ctx) {
  var d = findById_('CompetitionDivisions', payload.divisionId);
  if (!d) fail_('NOT_FOUND', 'ไม่พบ Division');
  var c = findById_('Competitions', d.competitionId);
  if (c.competitionType !== 'team') fail_('VALIDATION_ERROR', 'การคละชั้นใช้กับประเภททีมเท่านั้น');
  var mixG = toBool_(payload.allowMixedGrades);
  var version = saveEligibility_(ctx, c, d.divisionId, {
    allowMixedGrades: mixG, allowMixedClassrooms: mixG || toBool_(payload.allowMixedClassrooms), allowMixedEducationLevels: false,
    minMembers: toNum_(payload.minMembers) || toNum_(c.minMembers), maxMembers: toNum_(payload.maxMembers) || toNum_(c.maxMembers)
  });
  return { divisionId: d.divisionId, eligibility: eligibilityFor_(d.divisionId), version: version };
}
