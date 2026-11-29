/**
 * PK Christmas 2026 — Calendar.gs
 * รวมกิจกรรมจาก 3 แหล่งโดยอัตโนมัติ ไม่ต้องกรอกซ้ำ:
 *   1) ชีต Calendar (กิจกรรมที่แอดมินเพิ่มเอง sourceType = manual หรือแก้ไขทับรายการอัตโนมัติ)
 *   2) Announcements ที่ showInCalendar = TRUE และมี eventStart
 *   3) CompetitionDivisions (ช่วงรับสมัคร + วันแข่งขัน) ของรายการที่เผยแพร่แล้ว
 * กันซ้ำด้วยคีย์ sourceType + sourceId + eventType
 * การปิดข่าว (status = hidden/archived) ไม่ลบประวัติกิจกรรมในปฏิทิน (ยกเว้น soft delete)
 *
 * eventType: registration | participants | competition | award | special
 */

const EVENT_TYPE_COLORS = {
  registration: '#2F80ED',  // ฟ้า — เปิดรับสมัคร
  participants: '#8E44AD',  // ม่วง — ประกาศรายชื่อ
  competition: '#C41E3A',   // แดง — การแข่งขัน
  award: '#D4AF37',         // ทอง — ประกาศรางวัล
  special: '#174D3B',       // เขียว — กิจกรรมพิเศษ
  ended: '#8A8A8A'          // เทา — สิ้นสุดแล้ว
};

const CATEGORY_TO_EVENT_TYPE = {
  general: 'special', registration: 'registration', participants: 'participants',
  schedule: 'competition', results: 'award', special: 'special'
};

function eventStatus_(start, end, now) {
  var s = parseDate_(start);
  var e = parseDate_(end) || s;
  if (!s) return 'unscheduled';
  if (now < s) return 'upcoming';
  if (e && now > e) return 'ended';
  return 'ongoing';
}

function buildCalendarEvents_() {
  var now = new Date();
  var map = {};
  var add = function (ev) {
    var key = ev.sourceType + ':' + ev.sourceId + ':' + ev.eventType;
    if (ev.sourceType === 'manual') key = 'manual:' + ev.eventId;
    map[key] = ev;
  };

  // 2) ข่าวประชาสัมพันธ์
  rowsOf_('Announcements').forEach(function (a) {
    if (!toBool_(a.showInCalendar) || !a.eventStart || a.status === 'deleted') return;
    var type = CATEGORY_TO_EVENT_TYPE[a.category] || 'special';
    add({ eventId: 'ann-' + a.announcementId, sourceType: 'announcement', sourceId: a.announcementId,
      title: a.title, description: a.description, eventStart: a.eventStart, eventEnd: a.eventEnd || a.eventStart,
      location: a.location, eventType: type, color: a.calendarColor || EVENT_TYPE_COLORS[type] });
  });

  // 3) Competition Divisions
  var comps = {};
  publicCompetitionRows_().forEach(function (c) { comps[c.competitionId] = c; });
  var levels = {};
  rowsOf_('EducationLevels').forEach(function (l) { levels[l.educationLevelId] = l; });
  rowsOf_('CompetitionDivisions').forEach(function (d) {
    var c = comps[d.competitionId];
    if (!c || d.status === 'inactive') return;
    var lvName = (levels[d.educationLevelId] || {}).nameTH || '';
    if (d.registrationStart) {
      add({ eventId: 'reg-' + d.divisionId, sourceType: 'division', sourceId: d.divisionId,
        title: 'เปิดรับสมัคร: ' + c.nameTH + (lvName ? ' (' + lvName + ')' : ''),
        description: c.nameEN || '', eventStart: d.registrationStart, eventEnd: d.registrationEnd || d.registrationStart,
        location: '', eventType: 'registration', color: EVENT_TYPE_COLORS.registration, competitionId: c.competitionId });
    }
    if (d.competitionStart) {
      add({ eventId: 'comp-' + d.divisionId, sourceType: 'division', sourceId: d.divisionId,
        title: 'แข่งขัน: ' + c.nameTH + (lvName ? ' (' + lvName + ')' : ''),
        description: c.nameEN || '', eventStart: d.competitionStart, eventEnd: d.competitionEnd || d.competitionStart,
        location: d.location, eventType: 'competition', color: EVENT_TYPE_COLORS.competition, competitionId: c.competitionId });
    }
  });

  // 1) ชีต Calendar (เพิ่มเองหรือแก้ทับ) — ใส่สุดท้ายเพื่อให้มีลำดับความสำคัญสูงสุด
  rowsOf_('Calendar').forEach(function (r) {
    var key = r.sourceType && r.sourceType !== 'manual' ? r.sourceType + ':' + r.sourceId + ':' + r.eventType : null;
    if (r.status === 'hidden' || r.status === 'deleted') { if (key) delete map[key]; return; }
    if (key && !r.title) return; // แถว override ที่เปิดแสดงกลับ (ไม่มีข้อมูลแทน) → ใช้กิจกรรมอัตโนมัติตามเดิม
    add({ eventId: r.eventId, sourceType: r.sourceType || 'manual', sourceId: r.sourceId, title: r.title,
      description: r.description, eventStart: r.eventStart, eventEnd: r.eventEnd || r.eventStart,
      location: r.location, eventType: r.eventType || 'special', color: r.color || EVENT_TYPE_COLORS[r.eventType] || EVENT_TYPE_COLORS.special });
  });

  return Object.keys(map).map(function (k) {
    var ev = map[k];
    ev.status = eventStatus_(ev.eventStart, ev.eventEnd, now);
    return ev;
  }).filter(function (ev) { return ev.status !== 'unscheduled'; })
    .sort(function (a, b) { return String(a.eventStart).localeCompare(String(b.eventStart)); });
}

/** payload: { from?, to?, upcomingLimit? } */
function api_getPublicCalendar(payload) {
  payload = payload || {};
  var events = buildCalendarEvents_();
  var from = parseDate_(payload.from), to = parseDate_(payload.to);
  if (from) events = events.filter(function (e) { return parseDate_(e.eventEnd || e.eventStart) >= from; });
  if (to) events = events.filter(function (e) { return parseDate_(e.eventStart) <= to; });
  return { events: events, colors: EVENT_TYPE_COLORS };
}

/* ==========================================================================
 * Phase 3 — Admin: จัดการปฏิทิน
 * - กิจกรรมที่เพิ่มเอง (sourceType = manual)
 * - ซ่อน/แก้ไขทับกิจกรรมอัตโนมัติ (จากข่าว/Division) ด้วยแถว override ที่มี sourceType+sourceId+eventType เดียวกัน
 * ========================================================================== */

const CALENDAR_EVENT_TYPES = ['registration', 'participants', 'competition', 'award', 'special'];

function api_getAdminCalendar() {
  var manual = rowsOf_('Calendar').filter(function (r) { return (r.sourceType || 'manual') === 'manual' && r.status !== 'deleted'; });
  var overrides = rowsOf_('Calendar').filter(function (r) { return r.sourceType && r.sourceType !== 'manual'; });
  var hiddenKeys = {};
  overrides.forEach(function (o) { if (o.status === 'hidden') hiddenKeys[o.sourceType + ':' + o.sourceId + ':' + o.eventType] = o.eventId; });
  var now = new Date();
  // สร้างรายการอัตโนมัติทั้งหมด (รวมที่ถูกซ่อน) เพื่อให้แอดมินเปิดกลับได้
  var generated = [];
  var saved = TABLE_CACHE_['Calendar'];
  TABLE_CACHE_['Calendar'] = { headers: SCHEMA.Calendar, rows: [] };
  try { generated = buildCalendarEvents_().filter(function (e) { return e.sourceType !== 'manual'; }); }
  finally { if (saved) TABLE_CACHE_['Calendar'] = saved; else delete TABLE_CACHE_['Calendar']; }
  return {
    manual: manual.map(function (r) {
      var o = JSON.parse(JSON.stringify(r)); o.computedStatus = eventStatus_(r.eventStart, r.eventEnd, now); return o;
    }).sort(function (a, b) { return String(a.eventStart).localeCompare(String(b.eventStart)); }),
    generated: generated.map(function (e) {
      var k = e.sourceType + ':' + e.sourceId + ':' + e.eventType;
      e.hidden = !!hiddenKeys[k];
      e.overrideId = hiddenKeys[k] || '';
      return e;
    }),
    colors: EVENT_TYPE_COLORS
  };
}

function cleanCalendarEvent_(p) {
  var errors = [];
  var d = {
    title: cleanText_(p.title, 300), description: cleanText_(p.description, 5000),
    eventStart: normalizeDateInput_(p.eventStart), eventEnd: normalizeDateInput_(p.eventEnd),
    location: cleanText_(p.location, 300),
    eventType: CALENDAR_EVENT_TYPES.indexOf(p.eventType) >= 0 ? p.eventType : 'special',
    color: /^#[0-9A-Fa-f]{6}$/.test(p.color || '') ? p.color : '',
    status: ['active', 'hidden', 'deleted'].indexOf(p.status) >= 0 ? p.status : 'active'
  };
  if (!d.title) errors.push('กรุณากรอกชื่อกิจกรรม');
  if (!d.eventStart) errors.push('กรุณาระบุวันเวลาเริ่ม');
  if (d.eventEnd && parseDate_(d.eventEnd) < parseDate_(d.eventStart)) errors.push('เวลาสิ้นสุดต้องไม่ก่อนเวลาเริ่ม');
  if (errors.length) fail_('VALIDATION_ERROR', errors[0], { errors: errors });
  return d;
}

function api_createCalendarEvent(payload, ctx) {
  var d = cleanCalendarEvent_(payload.event || payload);
  d.eventId = uuid_(); d.sourceType = 'manual'; d.sourceId = '';
  insertRow_('Calendar', d);
  logAudit_(ctx, 'CREATE_CALENDAR_EVENT', 'Calendar', d.eventId, '', d, '');
  return d;
}

/**
 * payload แบบที่ 1: { eventId, event:{...} } แก้ไขกิจกรรมที่เพิ่มเอง (status: deleted = ลบแบบ soft)
 * payload แบบที่ 2: { sourceType, sourceId, eventType, hidden: true|false } ซ่อน/แสดงกิจกรรมอัตโนมัติ
 */
function api_updateCalendarEvent(payload, ctx) {
  if (payload.sourceType && payload.sourceType !== 'manual') {
    var key = function (r) { return r.sourceType === payload.sourceType && r.sourceId === payload.sourceId && r.eventType === payload.eventType; };
    var cur = rowsOf_('Calendar').filter(key)[0];
    var status = payload.hidden ? 'hidden' : 'active';
    if (cur) {
      var res = updateById_('Calendar', cur.eventId, { status: status });
      logAudit_(ctx, 'CALENDAR_OVERRIDE', 'Calendar', cur.eventId, res.before, res.after, '');
      return res.after;
    }
    // override ใหม่: เก็บไว้เพื่อซ่อนเท่านั้น (แถว active ที่มีข้อมูลว่างจะไม่ถูกใช้แทน)
    var row = { eventId: uuid_(), sourceType: payload.sourceType, sourceId: payload.sourceId, eventType: payload.eventType,
      title: cleanText_(payload.title, 300), description: '', eventStart: normalizeDateInput_(payload.eventStart), eventEnd: normalizeDateInput_(payload.eventEnd),
      location: '', color: '', status: status };
    insertRow_('Calendar', row);
    logAudit_(ctx, 'CALENDAR_OVERRIDE', 'Calendar', row.eventId, '', row, '');
    return row;
  }
  var ev = findById_('Calendar', payload.eventId);
  if (!ev) fail_('NOT_FOUND', 'ไม่พบกิจกรรม');
  var patch = payload.event ? cleanCalendarEvent_(payload.event) : { status: payload.status };
  if (patch.status && ['active', 'hidden', 'deleted'].indexOf(patch.status) < 0) fail_('VALIDATION_ERROR', 'สถานะไม่ถูกต้อง');
  var r2 = updateById_('Calendar', ev.eventId, patch);
  logAudit_(ctx, patch.status === 'deleted' ? 'DELETE_CALENDAR_EVENT' : 'UPDATE_CALENDAR_EVENT', 'Calendar', ev.eventId, r2.before, r2.after, '');
  return r2.after;
}
