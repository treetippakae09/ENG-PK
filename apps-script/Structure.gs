/**
 * PK Christmas 2026 — Structure.gs
 * โครงสร้างโรงเรียน 3 ระดับ: EducationLevels (ช่วงชั้น) → GradeLevels (ระดับชั้น) → Classrooms (ห้องเรียน)
 * ทุก Dropdown/Filter ในเว็บไซต์ดึงจาก API นี้ ไม่ Hardcode ใน Frontend
 * ไม่มีการลบ: ใช้ status = inactive เพื่อปิดการใช้งาน (เก็บความสัมพันธ์กับผู้สมัคร/คะแนนเดิม)
 */

function activeOnly_(rows) {
  return rows.filter(function (r) { return r.status !== 'inactive'; });
}

function api_getEducationLevels() {
  return sortBy_(activeOnly_(rowsOf_('EducationLevels')), 'sortOrder');
}

function api_getGradeLevels(payload) {
  var rows = activeOnly_(rowsOf_('GradeLevels'));
  if (payload && payload.educationLevelId) rows = rows.filter(function (r) { return r.educationLevelId === payload.educationLevelId; });
  return sortBy_(rows, 'sortOrder');
}

function api_getClassrooms(payload) {
  var rows = activeOnly_(rowsOf_('Classrooms'));
  if (payload && payload.gradeId) rows = rows.filter(function (r) { return r.gradeId === payload.gradeId; });
  return sortBy_(rows, 'sortOrder');
}

/** โครงสร้างทั้งหมดแบบซ้อนกัน (ใช้ครั้งเดียวต่อหน้าเพื่อลดจำนวน Request) */
function api_getSchoolStructure(payload, ctx) {
  var includeInactive = !!(ctx && ctx.admin && payload && payload.includeInactive);
  var filter = includeInactive ? function (r) { return r; } : activeOnly_;
  var levels = sortBy_(filter(rowsOf_('EducationLevels')), 'sortOrder');
  var grades = sortBy_(filter(rowsOf_('GradeLevels')), 'sortOrder');
  var rooms = sortBy_(filter(rowsOf_('Classrooms')), 'sortOrder');
  return levels.map(function (lv) {
    return {
      educationLevelId: lv.educationLevelId, nameTH: lv.nameTH, nameEN: lv.nameEN,
      sortOrder: toNum_(lv.sortOrder, 0), status: lv.status,
      grades: grades.filter(function (g) { return g.educationLevelId === lv.educationLevelId; }).map(function (g) {
        return {
          gradeId: g.gradeId, educationLevelId: g.educationLevelId, gradeName: g.gradeName,
          sortOrder: toNum_(g.sortOrder, 0), status: g.status,
          classrooms: rooms.filter(function (c) { return c.gradeId === g.gradeId; }).map(function (c) {
            return { classroomId: c.classroomId, gradeId: c.gradeId, classroomName: c.classroomName,
              roomNumber: c.roomNumber, sortOrder: toNum_(c.sortOrder, 0), status: c.status };
          })
        };
      })
    };
  });
}

function api_getAdminStructure(payload, ctx) {
  return api_getSchoolStructure({ includeInactive: true }, ctx);
}

function normStatus_(s) {
  return s === 'inactive' ? 'inactive' : 'active';
}

/** payload.items: [{ educationLevelId?, nameTH, nameEN, sortOrder, status }] */
function api_updateEducationLevels(payload, ctx) {
  var items = payload.items || [];
  var saved = [];
  items.forEach(function (it) {
    var data = {
      nameTH: requireText_(it.nameTH, 'ชื่อช่วงชั้นภาษาไทย', 100),
      nameEN: cleanText_(it.nameEN, 100),
      sortOrder: toNum_(it.sortOrder, 0),
      status: normStatus_(it.status)
    };
    var dup = rowsOf_('EducationLevels').some(function (r) { return r.nameTH === data.nameTH && r.educationLevelId !== it.educationLevelId; });
    if (dup) fail_('DUPLICATE', 'มีช่วงชั้นชื่อ "' + data.nameTH + '" อยู่แล้ว');
    saved.push(upsertEntity_(ctx, 'EducationLevels', it.educationLevelId, data));
  });
  return saved;
}

/** payload.items: [{ gradeId?, educationLevelId, gradeName, sortOrder, status }] */
function api_updateGradeLevels(payload, ctx) {
  var items = payload.items || [];
  var saved = [];
  items.forEach(function (it) {
    if (!findById_('EducationLevels', it.educationLevelId)) fail_('VALIDATION_ERROR', 'ไม่พบช่วงชั้นที่เลือก');
    var data = {
      educationLevelId: it.educationLevelId,
      gradeName: requireText_(it.gradeName, 'ชื่อระดับชั้น', 50),
      sortOrder: toNum_(it.sortOrder, 0),
      status: normStatus_(it.status)
    };
    if (it.gradeId) {
      var cur = findById_('GradeLevels', it.gradeId);
      if (cur && cur.educationLevelId !== data.educationLevelId && hasParticipantsInGrade_(it.gradeId)) {
        fail_('IN_USE', 'ไม่สามารถย้ายช่วงชั้นของระดับชั้นที่มีผู้สมัครแล้ว');
      }
    }
    var dup = rowsOf_('GradeLevels').some(function (r) { return r.gradeName === data.gradeName && r.gradeId !== it.gradeId; });
    if (dup) fail_('DUPLICATE', 'มีระดับชั้น "' + data.gradeName + '" อยู่แล้ว');
    saved.push(upsertEntity_(ctx, 'GradeLevels', it.gradeId, data));
  });
  return saved;
}

/** payload.items: [{ classroomId?, gradeId, classroomName, roomNumber, sortOrder, status }] */
function api_updateClassrooms(payload, ctx) {
  var items = payload.items || [];
  var saved = [];
  items.forEach(function (it) {
    if (!findById_('GradeLevels', it.gradeId)) fail_('VALIDATION_ERROR', 'ไม่พบระดับชั้นที่เลือก');
    var data = {
      gradeId: it.gradeId,
      classroomName: requireText_(it.classroomName, 'ชื่อห้องเรียน', 50),
      roomNumber: cleanText_(it.roomNumber, 20),
      sortOrder: toNum_(it.sortOrder, 0),
      status: normStatus_(it.status)
    };
    var dup = rowsOf_('Classrooms').some(function (r) {
      return r.gradeId === data.gradeId && r.classroomName === data.classroomName && r.classroomId !== it.classroomId;
    });
    if (dup) fail_('DUPLICATE', 'มีห้อง "' + data.classroomName + '" ในระดับชั้นนี้อยู่แล้ว');
    saved.push(upsertEntity_(ctx, 'Classrooms', it.classroomId, data));
  });
  return saved;
}

function hasParticipantsInGrade_(gradeId) {
  return rowsOf_('Participants').some(function (p) { return p.gradeId === gradeId && p.status !== 'cancelled'; });
}

/** เพิ่มหรือแก้ไข 1 รายการ + Audit Log */
function upsertEntity_(ctx, sheet, id, data) {
  var idField = idFieldOf_(sheet);
  if (id) {
    var res = updateById_(sheet, id, data);
    logAudit_(ctx, 'UPDATE_' + sheet, sheet, id, res.before, res.after, '');
    return res.after;
  }
  var obj = {};
  obj[idField] = uuid_();
  Object.keys(data).forEach(function (k) { obj[k] = data[k]; });
  insertRow_(sheet, obj);
  logAudit_(ctx, 'CREATE_' + sheet, sheet, obj[idField], '', obj, '');
  return obj;
}
