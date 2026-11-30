/**
 * PK Christmas 2026 — Registrations.gs
 * Phase 2: รับสมัคร (submitRegistration), ตรวจสอบสถานะ (checkRegistrationStatus),
 *          ประกาศรายชื่อ (getPublicParticipants, getParticipantsByDivision)
 *
 * Registration.status: pending (รอตรวจสอบ) | confirmed (ยืนยัน) | needs_fix (ต้องแก้ไข) | cancelled (ยกเลิก)
 * Participant.status:  active | replaced | cancelled
 *
 * เงื่อนไขคละชั้น (ข้อ 10.2):
 *   A: allowMixedGrades = TRUE  → คละระดับชั้นและห้องได้ (ภายในช่วงชั้นเดียวกัน)
 *   B: allowMixedGrades = FALSE, allowMixedClassrooms = TRUE → ระดับชั้นเดียวกัน คละห้องได้
 *   C: ทั้งคู่ FALSE (ค่าเริ่มต้น) → ห้องเรียนเดียวกันเท่านั้น
 *   ห้ามคละ ม.ต้น/ม.ปลาย เสมอ
 *   แข่งแบบอิสระ (Competitions.participantInfoMode = 'free'): ไม่ต้องกรอกระดับชั้น/ห้อง ไม่ตรวจเงื่อนไขชั้น/ห้อง
 *
 * ฟังก์ชัน validate/capacity เขียนแยกเพื่อให้ Phase 3 (แอดมินแก้ไข/เปลี่ยนตัว) ใช้เงื่อนไขเดียวกัน
 */

const REGISTRATION_STATUS = {
  pending: 'รอตรวจสอบ',
  confirmed: 'ยืนยันการสมัคร',
  needs_fix: 'ต้องแก้ไข',
  cancelled: 'ยกเลิก'
};
const REG_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** ชื่อสำหรับเทียบซ้ำ: ตัดช่องว่างซ้ำ ตัดคำนำหน้า ตัวพิมพ์เล็ก */
function normName_(s) {
  return cleanText_(s, 200)
    .replace(/^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นาย|นางสาว|นาง|น\.ส\.)\s*/, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function studentKey_(name, gradeId) {
  return normName_(name) + '|' + gradeId;
}

function structureMaps_() {
  var m = { levels: {}, grades: {}, rooms: {} };
  rowsOf_('EducationLevels').forEach(function (r) { m.levels[r.educationLevelId] = r; });
  rowsOf_('GradeLevels').forEach(function (r) { m.grades[r.gradeId] = r; });
  rowsOf_('Classrooms').forEach(function (r) { m.rooms[r.classroomId] = r; });
  return m;
}

/** รวบรวมข้อมูลที่ต้องใช้ตรวจเงื่อนไขของ Division */
function divisionContext_(divisionId) {
  var div = findById_('CompetitionDivisions', divisionId);
  if (!div || div.status === 'inactive') fail_('NOT_FOUND', 'ไม่พบรายการแข่งขันในช่วงชั้นที่เลือก');
  var comp = findById_('Competitions', div.competitionId);
  if (!comp || comp.status !== 'published') fail_('NOT_FOUND', 'รายการแข่งขันนี้ยังไม่เปิดให้สมัคร');
  var elig = eligibilityFor_(divisionId);
  var isTeam = comp.competitionType === 'team';
  var maps = structureMaps_();
  var allowed = safeJsonParse_(div.allowedGradeIds, []);
  if (!Array.isArray(allowed) || !allowed.length) {
    allowed = Object.keys(maps.grades).filter(function (id) {
      return maps.grades[id].educationLevelId === div.educationLevelId && maps.grades[id].status !== 'inactive';
    });
  }
  var minM = isTeam ? (elig.minMembers || toNum_(comp.minMembers) || 2) : 1;
  var maxM = isTeam ? (elig.maxMembers || toNum_(comp.maxMembers) || Math.max(minM, 10)) : 1;
  return { div: div, comp: comp, elig: elig, isTeam: isTeam, isFree: isFreeMode_(comp), maps: maps, allowedGradeIds: allowed,
    minMembers: minM, maxMembers: Math.max(minM, maxM) };
}

/**
 * ตรวจข้อมูลผู้สมัคร (Backend เป็นตัวตัดสินสุดท้าย)
 * input: { teamName, contactName, contactPhone, contactEmail, members:[{studentName, gradeId, classroomId}] }
 * คืนค่า data ที่ทำความสะอาดแล้ว หรือ throw VALIDATION_ERROR พร้อม details.errors
 */
function validateRegistrationInput_(dc, input) {
  var errors = [];
  var maps = dc.maps;
  var members = Array.isArray(input.members) ? input.members : [];

  var teamName = cleanText_(input.teamName, 100);
  if (dc.isTeam && !teamName) errors.push('กรุณากรอกชื่อทีม');
  if (!dc.isTeam) teamName = '';

  if (members.length < dc.minMembers || members.length > dc.maxMembers) {
    errors.push(dc.isTeam
      ? 'จำนวนสมาชิกต้องอยู่ระหว่าง ' + dc.minMembers + '–' + dc.maxMembers + ' คน'
      : 'ประเภทเดี่ยวต้องมีผู้เข้าแข่งขัน 1 คน');
  }

  var clean = [];
  var seen = {};
  members.forEach(function (m, i) {
    var label = dc.isTeam ? 'สมาชิกคนที่ ' + (i + 1) + ': ' : '';
    var name = cleanText_(m.studentName, 120).replace(/\s+/g, ' ');
    var grade = maps.grades[m.gradeId];
    var room = maps.rooms[m.classroomId];
    if (name.length < 3) errors.push(label + 'กรุณากรอกชื่อ–นามสกุล');
    else if (!/\s/.test(name)) errors.push(label + 'กรุณากรอกทั้งชื่อและนามสกุล');
    if (dc.isFree) {
      // แข่งแบบอิสระ: ไม่เก็บระดับชั้น/ห้อง (ไม่ต้องกรอก)
      var fkey = studentKey_(name, '');
      if (name && seen[fkey]) errors.push(label + 'ชื่อซ้ำกับสมาชิกคนอื่นในทีม');
      seen[fkey] = true;
      clean.push({ studentName: name, gradeId: '', classroomId: '', educationLevelId: dc.div.educationLevelId, memberOrder: i + 1, key: fkey });
      return;
    }
    if (!grade || grade.status === 'inactive') { errors.push(label + 'กรุณาเลือกระดับชั้น'); return; }
    if (grade.educationLevelId !== dc.div.educationLevelId) {
      errors.push(label + 'ระดับชั้น ' + grade.gradeName + ' ไม่อยู่ในช่วงชั้นของรายการนี้ (ไม่อนุญาตให้คละ ม.ต้น และ ม.ปลาย)');
      return;
    }
    if (dc.allowedGradeIds.indexOf(grade.gradeId) < 0) errors.push(label + 'ระดับชั้น ' + grade.gradeName + ' ไม่มีสิทธิ์สมัครรายการนี้');
    if (!room || room.status === 'inactive' || room.gradeId !== grade.gradeId) { errors.push(label + 'กรุณาเลือกห้องเรียนให้ตรงกับระดับชั้น'); return; }
    var key = studentKey_(name, grade.gradeId);
    if (name && seen[key]) errors.push(label + 'ชื่อซ้ำกับสมาชิกคนอื่นในทีม');
    seen[key] = true;
    clean.push({ studentName: name, gradeId: grade.gradeId, classroomId: room.classroomId,
      educationLevelId: grade.educationLevelId, memberOrder: i + 1, key: key });
  });

  if (clean.length > 1 && !dc.isFree) {
    var levels = unique_(clean.map(function (m) { return m.educationLevelId; }));
    var grades = unique_(clean.map(function (m) { return m.gradeId; }));
    var rooms = unique_(clean.map(function (m) { return m.classroomId; }));
    if (levels.length > 1) errors.push('ไม่อนุญาตให้คละ ม.ต้น และ ม.ปลาย ในทีมเดียวกัน');
    if (!dc.elig.allowMixedClassrooms && rooms.length > 1) errors.push('รายการนี้กำหนดให้สมาชิกทุกคนอยู่ห้องเรียนเดียวกัน');
    else if (!dc.elig.allowMixedGrades && grades.length > 1) errors.push('รายการนี้กำหนดให้สมาชิกทุกคนอยู่ระดับชั้นเดียวกัน (คละห้องได้)');
  }

  var contactName = cleanText_(input.contactName, 120);
  var contactPhone = cleanText_(input.contactPhone, 30).replace(/[^\d+]/g, '');
  var contactEmail = cleanText_(input.contactEmail, 120);
  if (!contactName) errors.push('กรุณากรอกชื่อผู้ติดต่อ / ครูผู้ควบคุม');
  if (contactPhone && !/^(\+66|0)\d{8,9}$/.test(contactPhone)) errors.push('เบอร์โทรศัพท์ไม่ถูกต้อง');
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) errors.push('อีเมลไม่ถูกต้อง');

  if (errors.length) fail_('VALIDATION_ERROR', errors[0], { errors: errors });
  return { teamName: teamName, contactName: contactName, contactPhone: contactPhone, contactEmail: contactEmail, members: clean };
}

/** ค่าไม่ซ้ำโดยคงลำดับเดิม (ไม่ใช้ Object.keys เพราะ key ที่เป็นตัวเลขจะถูกเรียงใหม่) */
function unique_(arr) {
  var seen = {}, out = [];
  arr.forEach(function (x) { var k = String(x); if (!seen.hasOwnProperty(k)) { seen[k] = true; out.push(k); } });
  return out;
}

/**
 * ตรวจจำนวนรับ/ซ้ำ/โควตา กับข้อมูลในชีต (ต้องเรียกภายใต้ Lock)
 * excludeRegistrationId ใช้ตอนแอดมินแก้ไขใบสมัครเดิม (Phase 3)
 */
function checkCapacity_(dc, data, excludeRegistrationId) {
  var errors = [];
  var regs = rowsOf_('Registrations').filter(function (r) {
    return r.status !== 'cancelled' && r.registrationId !== excludeRegistrationId;
  });
  var regById = {};
  regs.forEach(function (r) { regById[r.registrationId] = r; });
  var parts = rowsOf_('Participants').filter(function (p) { return p.status === 'active' && regById[p.registrationId]; });

  // จำนวนรับต่อ Division
  var divRegs = regs.filter(function (r) { return r.divisionId === dc.div.divisionId; });
  var max = toNum_(dc.div.maxEntries);
  if (max !== null && max > 0 && divRegs.length >= max) {
    fail_('FULL', 'รายการนี้รับสมัครครบ ' + max + (dc.isTeam ? ' ทีม' : ' คน') + ' แล้ว');
  }

  // ชื่อทีมซ้ำใน Division
  if (dc.isTeam) {
    var tn = data.teamName.toLowerCase().replace(/\s+/g, ' ');
    if (divRegs.some(function (r) { return String(r.teamName).toLowerCase().replace(/\s+/g, ' ') === tn; })) {
      errors.push('ชื่อทีม "' + data.teamName + '" ถูกใช้แล้วในรายการนี้');
    }
  }

  // จำนวนต่อห้องเรียน: ใบสมัครนับให้ทุกห้องที่มีสมาชิกอยู่ (ทีมคละห้องนับห้องละ 1)
  var perRoom = toNum_(dc.div.maxEntriesPerClassroom);
  if (perRoom !== null && perRoom > 0 && !dc.isFree) {
    var roomCount = {};
    divRegs.forEach(function (r) {
      unique_(parts.filter(function (p) { return p.registrationId === r.registrationId; }).map(function (p) { return p.classroomId; }))
        .forEach(function (cid) { if (cid) roomCount[cid] = (roomCount[cid] || 0) + 1; });
    });
    unique_(data.members.map(function (m) { return m.classroomId; })).forEach(function (cid) {
      if (cid && (roomCount[cid] || 0) >= perRoom) {
        errors.push('ห้อง ' + ((dc.maps.rooms[cid] || {}).classroomName || '') + ' ส่งครบ ' + perRoom + (dc.isTeam ? ' ทีม' : ' คน') + ' แล้ว');
      }
    });
  }

  // นักเรียนสมัครซ้ำในรายการเดียวกัน + โควตาจำนวนรายการต่อคน
  var limit = toNum_(dc.comp.maxCompetitionsPerStudent);
  var compsByStudent = {}, compsByName = {};
  parts.forEach(function (p) {
    var r = regById[p.registrationId];
    var k = studentKey_(p.studentName, p.gradeId);
    (compsByStudent[k] = compsByStudent[k] || {})[r.competitionId] = true;
    var nk = normName_(p.studentName);
    (compsByName[nk] = compsByName[nk] || {})[r.competitionId] = true;
  });
  data.members.forEach(function (m) {
    // มีระดับชั้น: นับรายการที่ชั้นตรงกัน + รายการแบบอิสระที่ชื่อตรงกัน · ไม่มีระดับชั้น (อิสระ): นับทุกรายการที่ชื่อตรงกัน
    var comps = {};
    var src = m.gradeId ? [compsByStudent[m.key], compsByStudent[studentKey_(m.studentName, '')]] : [compsByName[normName_(m.studentName)]];
    src.forEach(function (o) { Object.keys(o || {}).forEach(function (cid) { comps[cid] = true; }); });
    if (comps[dc.comp.competitionId]) errors.push(m.studentName + ' สมัครรายการนี้แล้ว');
    else if (limit !== null && limit > 0 && Object.keys(comps).length >= limit) {
      errors.push(m.studentName + ' สมัครครบ ' + limit + ' รายการแล้ว (จำนวนสูงสุดที่กำหนด)');
    }
  });

  if (errors.length) fail_('VALIDATION_ERROR', errors[0], { errors: errors });
}

function newRegistrationCode_() {
  var existing = {};
  rowsOf_('Registrations').forEach(function (r) { if (r.registrationCode) existing[r.registrationCode] = true; });
  for (var tries = 0; tries < 20; tries++) {
    var c = 'PK';
    for (var i = 0; i < 6; i++) c += REG_CODE_ALPHABET.charAt(Math.floor(Math.random() * REG_CODE_ALPHABET.length));
    if (!existing[c]) return c;
  }
  fail_('SERVER_ERROR', 'สร้างรหัสการสมัครไม่สำเร็จ กรุณาลองใหม่');
}

function registrationSummary_(reg) {
  var maps = structureMaps_();
  var comp = findById_('Competitions', reg.competitionId) || {};
  var level = maps.levels[reg.educationLevelId] || {};
  var members = rowsOf_('Participants')
    .filter(function (p) { return p.registrationId === reg.registrationId && p.status === 'active'; })
    .sort(function (a, b) { return toNum_(a.memberOrder, 0) - toNum_(b.memberOrder, 0); })
    .map(function (p) {
      return { studentName: p.studentName, gradeName: (maps.grades[p.gradeId] || {}).gradeName || '',
        classroomName: (maps.rooms[p.classroomId] || {}).classroomName || '' };
    });
  return {
    registrationCode: reg.registrationCode,
    competitionNameTH: comp.nameTH, competitionNameEN: comp.nameEN, competitionType: comp.competitionType,
    educationLevelNameTH: level.nameTH || '',
    teamName: reg.teamName, members: members,
    status: reg.status, statusLabel: REGISTRATION_STATUS[reg.status] || reg.status,
    statusNote: reg.statusNote || '',
    submittedAt: reg.submittedAt, updatedAt: reg.updatedAt
  };
}

/* ============================== Public API ============================== */

/**
 * payload: { divisionId, teamName, contactName, contactPhone, contactEmail,
 *            members:[{studentName, gradeId, classroomId}], idempotencyKey }
 */
function api_submitRegistration(payload, ctx) {
  var settings = getSettingsMap_();
  if (!toBool_(settings.module_registration)) fail_('MODULE_DISABLED', 'ระบบรับสมัครปิดอยู่ในขณะนี้');
  if (!rateLimit_('register_global', 90, 60)) fail_('RATE_LIMITED', 'มีผู้สมัครจำนวนมาก กรุณาลองใหม่ในอีกสักครู่');

  var idem = cleanText_(payload.idempotencyKey, 80);
  var cache = CacheService.getScriptCache();
  if (idem) {
    var prev = cache.get('reg_idem_' + idem);
    if (prev) {
      var prevReg = findById_('Registrations', prev);
      if (prevReg) return { duplicateRequest: true, registration: registrationSummary_(prevReg) };
    }
  }

  var dc = divisionContext_(payload.divisionId);
  var state = registrationState_(dc.div, new Date());
  if (state === 'upcoming') fail_('REGISTRATION_NOT_OPEN', 'ยังไม่เปิดรับสมัคร (เปิด ' +
    Utilities.formatDate(parseDate_(dc.div.registrationStart), TIMEZONE, 'dd/MM/yyyy HH:mm') + ' น.)');
  if (state !== 'open') fail_('REGISTRATION_CLOSED', 'ปิดรับสมัครรายการนี้แล้ว');

  var data = validateRegistrationInput_(dc, payload);
  checkCapacity_(dc, data, null);

  var ts = nowIso_();
  var reg = {
    registrationId: uuid_(),
    registrationCode: newRegistrationCode_(),
    competitionId: dc.comp.competitionId,
    divisionId: dc.div.divisionId,
    educationLevelId: dc.div.educationLevelId,
    teamName: data.teamName,
    contactName: data.contactName,
    contactPhone: data.contactPhone,
    contactEmail: data.contactEmail,
    eligibilityVersion: dc.elig.version,
    status: toBool_(settings.registrationAutoConfirm) ? 'confirmed' : 'pending',
    statusNote: '',
    submittedAt: ts,
    updatedAt: ts
  };
  insertRow_('Registrations', reg);
  insertRows_('Participants', data.members.map(function (m) {
    return { participantId: uuid_(), registrationId: reg.registrationId, studentName: m.studentName,
      educationLevelId: m.educationLevelId, gradeId: m.gradeId, classroomId: m.classroomId,
      memberOrder: m.memberOrder, status: 'active', createdAt: ts, updatedAt: ts };
  }));
  if (idem) cache.put('reg_idem_' + idem, reg.registrationId, 21600);

  // Audit: ไม่บันทึกเบอร์โทร/อีเมลลง Log (PDPA)
  logAudit_({ actorId: 'public', actorType: 'public' }, 'REGISTRATION_SUBMITTED', 'Registration', reg.registrationId, '',
    { code: reg.registrationCode, competitionId: reg.competitionId, divisionId: reg.divisionId, teamName: reg.teamName,
      members: data.members.map(function (m) { return m.studentName; }) }, '');

  return { duplicateRequest: false, registration: registrationSummary_(reg) };
}

/** payload: { registrationCode, studentName } — ต้องรู้ทั้งรหัสและชื่อผู้เข้าแข่งขันคนใดคนหนึ่ง */
function api_checkRegistrationStatus(payload) {
  var code = cleanText_(payload.registrationCode, 20).toUpperCase().replace(/[^A-Z0-9]/g, '');
  var name = normName_(payload.studentName);
  if (!code || !name) fail_('VALIDATION_ERROR', 'กรุณากรอกรหัสการสมัครและชื่อ–นามสกุลผู้เข้าแข่งขัน');
  if (!rateLimit_('regcheck_' + code, 10, 600) || !rateLimit_('regcheck_global', 300, 60)) {
    fail_('RATE_LIMITED', 'ตรวจสอบบ่อยเกินไป กรุณารอสักครู่');
  }
  var reg = rowsOf_('Registrations').filter(function (r) { return r.registrationCode === code; })[0];
  var ok = reg && rowsOf_('Participants').some(function (p) {
    return p.registrationId === reg.registrationId && p.status !== 'cancelled' && normName_(p.studentName) === name;
  });
  if (!ok) fail_('NOT_FOUND', 'ไม่พบข้อมูลการสมัคร กรุณาตรวจสอบรหัสและชื่อ–นามสกุลอีกครั้ง');
  return registrationSummary_(reg);
}

/* ---------------------- ประกาศรายชื่อผู้สมัคร (PDPA) ---------------------- */

/** แปลงชื่อตามนโยบายการเปิดเผย: full | initial | hidden */
function displayName_(name, mode) {
  name = String(name || '').trim();
  if (mode !== 'initial') return name;
  var parts = name.split(/\s+/);
  if (parts.length < 2) return parts[0];
  var last = parts[parts.length - 1];
  var lead = /^[เแโใไ]/.test(last) ? last.substring(0, 2) : last.charAt(0); // สระหน้าในภาษาไทย
  return parts.slice(0, parts.length - 1).join(' ') + ' ' + lead + '.';
}

function participantsDisabled_() {
  if (!toBool_(getSetting_('module_participants'))) fail_('MODULE_DISABLED', 'ยังไม่เปิดเผยรายชื่อผู้สมัคร');
}

/** สรุปรายชื่อของ 1 Division (ไม่ส่งเบอร์โทร/อีเมล/รหัสการสมัครออกไป) */
function divisionParticipants_(div, comp, maps, regs, partsByReg, mode) {
  var lv = maps.levels[div.educationLevelId] || {};
  var list = regs.filter(function (r) { return r.divisionId === div.divisionId; })
    .sort(function (a, b) { return String(a.submittedAt).localeCompare(String(b.submittedAt)); });
  var entries = list.map(function (r, i) {
    var members = (partsByReg[r.registrationId] || []).map(function (p) {
      return { name: displayName_(p.studentName, mode), gradeId: p.gradeId, classroomId: p.classroomId,
        gradeName: (maps.grades[p.gradeId] || {}).gradeName || '', classroomName: (maps.rooms[p.classroomId] || {}).classroomName || '' };
    });
    return {
      entryNo: i + 1,
      teamName: r.teamName,
      status: r.status, statusLabel: REGISTRATION_STATUS[r.status] || r.status,
      members: members,
      memberCount: members.length,
      isMixedGrades: unique_(members.map(function (m) { return m.gradeId; })).length > 1,
      isMixedClassrooms: unique_(members.map(function (m) { return m.classroomId; })).length > 1
    };
  });
  var max = toNum_(div.maxEntries);
  var participantCount = entries.reduce(function (s, e) { return s + e.memberCount; }, 0);
  return {
    divisionId: div.divisionId, educationLevelId: div.educationLevelId,
    educationLevelNameTH: lv.nameTH || '', educationLevelNameEN: lv.nameEN || '',
    levelSortOrder: toNum_(lv.sortOrder, 0),
    allowedGradeIds: safeJsonParse_(div.allowedGradeIds, []),
    maxEntries: max,
    entryCount: entries.length,
    teamCount: comp.competitionType === 'team' ? entries.length : 0,
    participantCount: participantCount,
    remaining: max === null ? null : Math.max(0, max - entries.length),
    entries: mode === 'hidden' ? [] : entries
  };
}

function publicParticipantData_(competitionId) {
  participantsDisabled_();
  var mode = getSetting_('participantDisclosure') || 'full';
  var maps = structureMaps_();
  var comps = publicCompetitionRows_();
  if (competitionId) comps = comps.filter(function (c) { return c.competitionId === competitionId; });
  var compIds = {};
  comps.forEach(function (c) { compIds[c.competitionId] = c; });
  var regs = rowsOf_('Registrations').filter(function (r) { return r.status !== 'cancelled' && compIds[r.competitionId]; });
  var regIds = {};
  regs.forEach(function (r) { regIds[r.registrationId] = true; });
  var partsByReg = {};
  rowsOf_('Participants').forEach(function (p) {
    if (p.status !== 'active' || !regIds[p.registrationId]) return;
    (partsByReg[p.registrationId] = partsByReg[p.registrationId] || []).push(p);
  });
  Object.keys(partsByReg).forEach(function (k) {
    partsByReg[k].sort(function (a, b) { return toNum_(a.memberOrder, 0) - toNum_(b.memberOrder, 0); });
  });
  var divisions = rowsOf_('CompetitionDivisions').filter(function (d) { return d.status !== 'inactive'; });
  return {
    disclosure: mode,
    competitions: comps.map(function (c) {
      var divs = divisions.filter(function (d) { return d.competitionId === c.competitionId; })
        .map(function (d) { return divisionParticipants_(d, c, maps, regs, partsByReg, mode); })
        .sort(function (a, b) { return a.levelSortOrder - b.levelSortOrder; });
      return { competitionId: c.competitionId, nameTH: c.nameTH, nameEN: c.nameEN, category: c.category,
        competitionType: c.competitionType, coverImageUrl: c.coverImageUrl, divisions: divs };
    })
  };
}

/**
 * payload: { competitionId? , summary? }
 * ไม่ระบุ competitionId → ภาพรวมทุกรายการ (ไม่มีรายชื่อ เพื่อลดขนาดข้อมูล)
 */
function api_getPublicParticipants(payload) {
  payload = payload || {};
  var data = publicParticipantData_(payload.competitionId || null);
  if (!payload.competitionId) {
    data.competitions.forEach(function (c) { c.divisions.forEach(function (d) { delete d.entries; }); });
  } else if (!data.competitions.length) {
    fail_('NOT_FOUND', 'ไม่พบรายการแข่งขัน');
  }
  return data;
}

/** payload: { divisionId } */
function api_getParticipantsByDivision(payload) {
  var div = findById_('CompetitionDivisions', payload && payload.divisionId);
  if (!div) fail_('NOT_FOUND', 'ไม่พบช่วงชั้นของรายการแข่งขัน');
  var data = publicParticipantData_(div.competitionId);
  var comp = data.competitions[0];
  if (!comp) fail_('NOT_FOUND', 'ไม่พบรายการแข่งขัน');
  var d = comp.divisions.filter(function (x) { return x.divisionId === div.divisionId; })[0];
  return { disclosure: data.disclosure, competition: { competitionId: comp.competitionId, nameTH: comp.nameTH, competitionType: comp.competitionType }, division: d };
}

/* ==========================================================================
 * Phase 3 — Admin: จัดการผู้สมัคร
 * ทุกการแก้ไขใช้ validateRegistrationInput_ + checkCapacity_ ชุดเดียวกับหน้าสมัคร และบันทึก AuditLogs
 * ========================================================================== */

/** ใบสมัครที่มีผลรางวัลยืนยันแล้ว (finalized ขึ้นไป) — ต้องยืนยันก่อนแก้ไข */
function lockedResultsFor_(registrationId) {
  return rowsOf_('Results').filter(function (r) {
    return r.registrationId === registrationId && ['finalized', 'ceremony_ready', 'published'].indexOf(r.publishStatus) >= 0;
  });
}

function adminRegistrationView_(reg, maps, comps, partsByReg, levels) {
  var comp = comps[reg.competitionId] || {};
  var members = (partsByReg[reg.registrationId] || []).map(function (p) {
    return { participantId: p.participantId, studentName: p.studentName, gradeId: p.gradeId, classroomId: p.classroomId,
      gradeName: (maps.grades[p.gradeId] || {}).gradeName || '', classroomName: (maps.rooms[p.classroomId] || {}).classroomName || '',
      memberOrder: toNum_(p.memberOrder, 0) };
  });
  return {
    registrationId: reg.registrationId, registrationCode: reg.registrationCode,
    competitionId: reg.competitionId, competitionNameTH: comp.nameTH || '', competitionType: comp.competitionType || '',
    divisionId: reg.divisionId, educationLevelId: reg.educationLevelId, educationLevelNameTH: (levels[reg.educationLevelId] || {}).nameTH || '',
    teamName: reg.teamName, contactName: reg.contactName, contactPhone: reg.contactPhone, contactEmail: reg.contactEmail,
    status: reg.status, statusLabel: REGISTRATION_STATUS[reg.status] || reg.status, statusNote: reg.statusNote || '',
    submittedAt: reg.submittedAt, updatedAt: reg.updatedAt, eligibilityVersion: reg.eligibilityVersion,
    members: members,
    isMixedGrades: unique_(members.map(function (m) { return m.gradeId; })).length > 1,
    isMixedClassrooms: unique_(members.map(function (m) { return m.classroomId; })).length > 1,
    hasLockedResult: lockedResultsFor_(reg.registrationId).length > 0
  };
}

/** payload: { competitionId?, divisionId?, status?, gradeId?, classroomId?, search?, page, pageSize } */
function api_getAdminRegistrations(payload) {
  payload = payload || {};
  var maps = structureMaps_();
  var comps = {};
  rowsOf_('Competitions').forEach(function (c) { comps[c.competitionId] = c; });
  var partsByReg = {};
  rowsOf_('Participants').forEach(function (p) {
    if (p.status !== 'active') return;
    (partsByReg[p.registrationId] = partsByReg[p.registrationId] || []).push(p);
  });
  Object.keys(partsByReg).forEach(function (k) { partsByReg[k].sort(function (a, b) { return toNum_(a.memberOrder, 0) - toNum_(b.memberOrder, 0); }); });
  var q = normName_(payload.search || '');
  var list = rowsOf_('Registrations').filter(function (r) {
    if (payload.competitionId && r.competitionId !== payload.competitionId) return false;
    if (payload.divisionId && r.divisionId !== payload.divisionId) return false;
    if (payload.status && r.status !== payload.status) return false;
    var ps = partsByReg[r.registrationId] || [];
    if (payload.gradeId && !ps.some(function (p) { return p.gradeId === payload.gradeId; })) return false;
    if (payload.classroomId && !ps.some(function (p) { return p.classroomId === payload.classroomId; })) return false;
    if (q) {
      var hay = [r.registrationCode, r.teamName, r.contactName].concat(ps.map(function (p) { return p.studentName; })).join(' ');
      if (normName_(hay).indexOf(q) < 0 && String(hay).toLowerCase().indexOf(q) < 0) return false;
    }
    return true;
  }).sort(function (a, b) { return String(b.submittedAt).localeCompare(String(a.submittedAt)); });
  var counts = { all: list.length, pending: 0, confirmed: 0, needs_fix: 0, cancelled: 0 };
  list.forEach(function (r) { if (counts.hasOwnProperty(r.status)) counts[r.status]++; });
  var page = paginate_(list, payload.page, payload.pageSize || 25);
  page.items = page.items.map(function (r) { return adminRegistrationView_(r, maps, comps, partsByReg, maps.levels); });
  page.counts = counts;
  return page;
}

function setStatus_(ctx, reg, status, note, reason) {
  note = typeof note === 'string' ? note : '';
  if (!REGISTRATION_STATUS[status]) fail_('VALIDATION_ERROR', 'สถานะไม่ถูกต้อง');
  if (status === 'needs_fix' && !cleanText_(note, 1000)) fail_('VALIDATION_ERROR', 'กรุณาระบุสิ่งที่ต้องแก้ไข (ผู้สมัครจะเห็นข้อความนี้)');
  if (reg.status === 'cancelled' && status !== 'cancelled') {
    // คืนสถานะใบสมัครที่ยกเลิก ต้องตรวจจำนวนรับ/ซ้ำอีกครั้ง
    var dc = divisionContext_(reg.divisionId);
    var members = rowsOf_('Participants').filter(function (p) { return p.registrationId === reg.registrationId && p.status === 'active'; })
      .map(function (p) { return { studentName: p.studentName, gradeId: p.gradeId, classroomId: p.classroomId, key: studentKey_(p.studentName, p.gradeId) }; });
    checkCapacity_(dc, { teamName: reg.teamName, members: members }, reg.registrationId);
  }
  var res = updateById_('Registrations', reg.registrationId, { status: status, statusNote: cleanText_(note, 1000), updatedAt: nowIso_() });
  logAudit_(ctx, 'REGISTRATION_STATUS', 'Registration', reg.registrationId, { status: reg.status, statusNote: reg.statusNote }, { status: status, statusNote: res.after.statusNote }, reason);
  return res.after;
}

/**
 * แก้ไขใบสมัคร (ข้อมูลทีม/สมาชิก/ย้ายรายการ/สถานะ)
 * payload: { registrationId, divisionId?, teamName?, contactName?, contactPhone?, contactEmail?,
 *            members?:[{participantId?, studentName, gradeId, classroomId}], status?, statusNote?,
 *            acknowledgeResults?: true, reason }
 * สมาชิกที่ถูกเปลี่ยน/ลบ → Participant เดิมเป็น status = replaced (เก็บประวัติ) แล้วเพิ่มแถวใหม่
 */
function api_updateRegistration(payload, ctx) {
  var reg = findById_('Registrations', payload.registrationId);
  if (!reg) fail_('NOT_FOUND', 'ไม่พบใบสมัคร');
  var locked = lockedResultsFor_(reg.registrationId);
  var structural = payload.members || payload.divisionId || payload.teamName !== undefined;
  if (locked.length && (structural || payload.status === 'cancelled') && !payload.acknowledgeResults) {
    fail_('RESULT_EXISTS', 'ใบสมัครนี้มีผลรางวัลที่ยืนยันแล้ว ' + locked.length + ' รายการ — ยืนยันอีกครั้งเพื่อแก้ไข และตรวจสอบผลรางวัลใหม่');
  }
  if (structural) {
    if (!cleanText_(payload.reason, 500)) fail_('VALIDATION_ERROR', 'กรุณาระบุเหตุผลการแก้ไข');
    var divisionId = payload.divisionId || reg.divisionId;
    var dc = divisionContext_(divisionId);
    var curParts = rowsOf_('Participants').filter(function (p) { return p.registrationId === reg.registrationId && p.status === 'active'; })
      .sort(function (a, b) { return toNum_(a.memberOrder, 0) - toNum_(b.memberOrder, 0); });
    var membersIn = payload.members || curParts.map(function (p) { return { participantId: p.participantId, studentName: p.studentName, gradeId: p.gradeId, classroomId: p.classroomId }; });
    var data = validateRegistrationInput_(dc, {
      teamName: payload.teamName !== undefined ? payload.teamName : reg.teamName,
      contactName: payload.contactName !== undefined ? payload.contactName : reg.contactName,
      contactPhone: payload.contactPhone !== undefined ? payload.contactPhone : reg.contactPhone,
      contactEmail: payload.contactEmail !== undefined ? payload.contactEmail : reg.contactEmail,
      members: membersIn
    });
    if (reg.status !== 'cancelled') checkCapacity_(dc, data, reg.registrationId);
    var ts = nowIso_();
    var before = adminRegistrationView_(reg, structureMaps_(), (function () { var o = {}; rowsOf_('Competitions').forEach(function (c) { o[c.competitionId] = c; }); return o; })(), (function () { var o = {}; o[reg.registrationId] = curParts; return o; })(), structureMaps_().levels);
    // จับคู่สมาชิกเดิม: participantId เดิมและข้อมูลเหมือนเดิม → คงไว้
    var keep = {};
    data.members.forEach(function (m, i) {
      var pid = membersIn[i] && membersIn[i].participantId;
      var old = pid && curParts.filter(function (p) { return p.participantId === pid; })[0];
      if (old && old.studentName === m.studentName && old.gradeId === m.gradeId && old.classroomId === m.classroomId) {
        keep[pid] = true;
        if (toNum_(old.memberOrder) !== m.memberOrder) updateById_('Participants', pid, { memberOrder: m.memberOrder, updatedAt: ts });
        m.kept = true;
      }
    });
    curParts.forEach(function (p) { if (!keep[p.participantId]) updateById_('Participants', p.participantId, { status: 'replaced', updatedAt: ts }); });
    insertRows_('Participants', data.members.filter(function (m) { return !m.kept; }).map(function (m) {
      return { participantId: uuid_(), registrationId: reg.registrationId, studentName: m.studentName, educationLevelId: m.educationLevelId,
        gradeId: m.gradeId, classroomId: m.classroomId, memberOrder: m.memberOrder, status: 'active', createdAt: ts, updatedAt: ts };
    }));
    var patch = { teamName: data.teamName, contactName: data.contactName, contactPhone: data.contactPhone, contactEmail: data.contactEmail,
      competitionId: dc.comp.competitionId, divisionId: dc.div.divisionId, educationLevelId: dc.div.educationLevelId,
      eligibilityVersion: dc.elig.version, updatedAt: ts };
    var res = updateById_('Registrations', reg.registrationId, patch);
    reg = res.after;
    logAudit_(ctx, divisionId !== before.divisionId ? 'REGISTRATION_MOVED' : 'REGISTRATION_EDITED', 'Registration', reg.registrationId,
      { divisionId: before.divisionId, teamName: before.teamName, members: before.members.map(function (m) { return m.studentName + ' (' + m.classroomName + ')'; }) },
      { divisionId: reg.divisionId, teamName: reg.teamName, members: data.members.map(function (m) { return m.studentName; }) }, payload.reason);
    if (locked.length) markResultsNeedReview_(ctx, locked, 'แก้ไขใบสมัครหลังยืนยันผล');
  } else if (payload.contactName !== undefined || payload.contactPhone !== undefined || payload.contactEmail !== undefined) {
    var c = validateContactOnly_(payload);
    var r2 = updateById_('Registrations', reg.registrationId, Object.assign(c, { updatedAt: nowIso_() }));
    logAudit_(ctx, 'REGISTRATION_CONTACT', 'Registration', reg.registrationId, '', { contactName: c.contactName }, payload.reason);
    reg = r2.after;
  }
  if (payload.status && (payload.status !== reg.status || payload.statusNote !== undefined)) {
    reg = setStatus_(ctx, reg, payload.status, payload.statusNote !== undefined ? payload.statusNote : reg.statusNote, payload.reason);
    if (payload.status === 'cancelled' && locked.length) markResultsNeedReview_(ctx, locked, 'ยกเลิกใบสมัครหลังยืนยันผล');
  }
  return adminRegistrationById_(reg.registrationId);
}

function validateContactOnly_(p) {
  var name = cleanText_(p.contactName, 120), phone = cleanText_(p.contactPhone, 30).replace(/[^\d+]/g, ''), email = cleanText_(p.contactEmail, 120);
  if (!name) fail_('VALIDATION_ERROR', 'กรุณากรอกชื่อผู้ติดต่อ');
  if (phone && !/^(\+66|0)\d{8,9}$/.test(phone)) fail_('VALIDATION_ERROR', 'เบอร์โทรศัพท์ไม่ถูกต้อง');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail_('VALIDATION_ERROR', 'อีเมลไม่ถูกต้อง');
  return { contactName: name, contactPhone: phone, contactEmail: email };
}

function adminRegistrationById_(id) {
  var all = rowsOf_('Registrations').filter(function (r) { return r.registrationId === id; })[0];
  if (!all) return null;
  var maps = structureMaps_();
  var comps = {}; rowsOf_('Competitions').forEach(function (c) { comps[c.competitionId] = c; });
  var parts = {}; parts[id] = rowsOf_('Participants').filter(function (p) { return p.registrationId === id && p.status === 'active'; })
    .sort(function (a, b) { return toNum_(a.memberOrder, 0) - toNum_(b.memberOrder, 0); });
  return adminRegistrationView_(all, maps, comps, parts, maps.levels);
}

/** เปลี่ยนตัวผู้แข่งขัน 1 คน — payload: { registrationId, participantId, studentName, gradeId, classroomId, reason, acknowledgeResults? } */
function api_replaceParticipant(payload, ctx) {
  var reg = findById_('Registrations', payload.registrationId);
  if (!reg) fail_('NOT_FOUND', 'ไม่พบใบสมัคร');
  var parts = rowsOf_('Participants').filter(function (p) { return p.registrationId === reg.registrationId && p.status === 'active'; })
    .sort(function (a, b) { return toNum_(a.memberOrder, 0) - toNum_(b.memberOrder, 0); });
  if (!parts.some(function (p) { return p.participantId === payload.participantId; })) fail_('NOT_FOUND', 'ไม่พบผู้เข้าแข่งขันที่ต้องการเปลี่ยน');
  var members = parts.map(function (p) {
    return p.participantId === payload.participantId
      ? { studentName: payload.studentName, gradeId: payload.gradeId || p.gradeId, classroomId: payload.classroomId || p.classroomId }
      : { participantId: p.participantId, studentName: p.studentName, gradeId: p.gradeId, classroomId: p.classroomId };
  });
  return api_updateRegistration({ registrationId: reg.registrationId, members: members, reason: payload.reason || 'เปลี่ยนตัวผู้แข่งขัน',
    acknowledgeResults: payload.acknowledgeResults }, ctx);
}

/** แอดมินเพิ่มผู้สมัครเอง (ไม่จำกัดช่วงเวลารับสมัคร แต่ยังตรวจจำนวนรับ/ซ้ำ/เงื่อนไขคละ) */
function api_adminCreateRegistration(payload, ctx) {
  var dc = divisionContext_(payload.divisionId);
  var data = validateRegistrationInput_(dc, payload);
  checkCapacity_(dc, data, null);
  var ts = nowIso_();
  var status = REGISTRATION_STATUS[payload.status] ? payload.status : 'confirmed';
  var reg = { registrationId: uuid_(), registrationCode: newRegistrationCode_(), competitionId: dc.comp.competitionId, divisionId: dc.div.divisionId,
    educationLevelId: dc.div.educationLevelId, teamName: data.teamName, contactName: data.contactName, contactPhone: data.contactPhone,
    contactEmail: data.contactEmail, eligibilityVersion: dc.elig.version, status: status, statusNote: '', submittedAt: ts, updatedAt: ts };
  insertRow_('Registrations', reg);
  insertRows_('Participants', data.members.map(function (m) {
    return { participantId: uuid_(), registrationId: reg.registrationId, studentName: m.studentName, educationLevelId: m.educationLevelId,
      gradeId: m.gradeId, classroomId: m.classroomId, memberOrder: m.memberOrder, status: 'active', createdAt: ts, updatedAt: ts };
  }));
  logAudit_(ctx, 'REGISTRATION_ADMIN_CREATED', 'Registration', reg.registrationId, '', { code: reg.registrationCode, members: data.members.map(function (m) { return m.studentName; }) }, payload.reason);
  return adminRegistrationById_(reg.registrationId);
}

/** payload: { registrationIds:[], status, statusNote?, reason? } — จัดการหลายรายการพร้อมกัน */
function api_bulkUpdateRegistrations(payload, ctx) {
  var ids = Array.isArray(payload.registrationIds) ? payload.registrationIds.slice(0, 200) : [];
  if (!ids.length) fail_('VALIDATION_ERROR', 'กรุณาเลือกใบสมัคร');
  var ok = [], failed = [];
  ids.forEach(function (id) {
    var reg = findById_('Registrations', id);
    try {
      if (!reg) fail_('NOT_FOUND', 'ไม่พบใบสมัคร');
      if (payload.status === 'cancelled' && lockedResultsFor_(id).length) fail_('RESULT_EXISTS', 'มีผลรางวัลที่ยืนยันแล้ว');
      setStatus_(ctx, reg, payload.status, payload.statusNote || '', payload.reason || 'bulk');
      ok.push(id);
    } catch (e) {
      failed.push({ registrationId: id, code: reg ? reg.registrationCode : id, message: e.message });
    }
  });
  return { updated: ok.length, failed: failed };
}

/**
 * ตรวจผู้สมัครซ้ำ: ชื่อเดียวกัน (ไม่สนคำนำหน้า) ในรายการเดียวกันหลายใบ
 * หรือชื่อเดียวกันแต่ต่างระดับชั้น (อาจกรอกผิด)
 */
function api_getDuplicateReport(payload) {
  payload = payload || {};
  var maps = structureMaps_();
  var regs = {};
  rowsOf_('Registrations').forEach(function (r) { if (r.status !== 'cancelled') regs[r.registrationId] = r; });
  var comps = {}; rowsOf_('Competitions').forEach(function (c) { comps[c.competitionId] = c; });
  var byName = {};
  rowsOf_('Participants').forEach(function (p) {
    var r = regs[p.registrationId];
    if (p.status !== 'active' || !r) return;
    if (payload.competitionId && r.competitionId !== payload.competitionId) return;
    var n = normName_(p.studentName);
    (byName[n] = byName[n] || []).push({ studentName: p.studentName, gradeName: (maps.grades[p.gradeId] || {}).gradeName, gradeId: p.gradeId,
      classroomName: (maps.rooms[p.classroomId] || {}).classroomName, registrationId: r.registrationId, registrationCode: r.registrationCode,
      competitionId: r.competitionId, competitionNameTH: (comps[r.competitionId] || {}).nameTH, status: r.status });
  });
  var issues = [];
  Object.keys(byName).forEach(function (n) {
    var list = byName[n];
    if (list.length < 2) return;
    var sameComp = {};
    list.forEach(function (x) { (sameComp[x.competitionId] = sameComp[x.competitionId] || []).push(x); });
    Object.keys(sameComp).forEach(function (cid) {
      if (sameComp[cid].length > 1) issues.push({ type: 'same_competition', label: 'สมัครรายการเดียวกันมากกว่า 1 ใบ', entries: sameComp[cid] });
    });
    if (unique_(list.map(function (x) { return x.gradeId; }).filter(Boolean)).length > 1) issues.push({ type: 'grade_mismatch', label: 'ชื่อเดียวกันแต่ระดับชั้นต่างกัน (อาจกรอกผิด)', entries: list });
  });
  return { issues: issues, total: issues.length };
}
