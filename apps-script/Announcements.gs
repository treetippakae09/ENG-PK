/**
 * PK Christmas 2026 — Announcements.gs
 * Phase 1: Public read API | Phase 3: Admin CRUD
 *
 * category: general | registration | participants | schedule | results | special
 * status: active | hidden | archived | deleted(soft)
 * วันเผยแพร่ (publishStart/publishEnd) แยกจากวันจัดกิจกรรม (eventStart/eventEnd)
 */

const ANNOUNCEMENT_CATEGORIES = {
  general: 'ข่าวทั่วไป',
  registration: 'เปิดรับสมัคร',
  participants: 'ประกาศรายชื่อ',
  schedule: 'กำหนดการแข่งขัน',
  results: 'ประกาศผล',
  special: 'กิจกรรมพิเศษ'
};

function isAnnouncementVisible_(a, now) {
  if (a.status !== 'active') return false;
  var ps = parseDate_(a.publishStart);
  var pe = parseDate_(a.publishEnd);
  if (ps && now < ps) return false;
  if (pe && now > pe) return false;
  return true;
}

function publicAnnouncement_(a) {
  return {
    announcementId: a.announcementId, title: a.title, description: a.description,
    category: a.category, categoryLabel: ANNOUNCEMENT_CATEGORIES[a.category] || 'ข่าวทั่วไป',
    imageUrl: a.imageUrl, attachmentUrl: a.attachmentUrl,
    publishStart: a.publishStart, publishEnd: a.publishEnd,
    eventStart: a.eventStart, eventEnd: a.eventEnd, location: a.location,
    isPinned: toBool_(a.isPinned), sortOrder: toNum_(a.sortOrder, 0)
  };
}

/** payload: { limit?, category?, announcementId? } */
function api_getPublicAnnouncements(payload) {
  payload = payload || {};
  var now = new Date();
  var list = rowsOf_('Announcements').filter(function (a) { return isAnnouncementVisible_(a, now); }).map(publicAnnouncement_);
  if (payload.category) list = list.filter(function (a) { return a.category === payload.category; });
  if (payload.announcementId) list = list.filter(function (a) { return a.announcementId === payload.announcementId; });
  list.sort(function (a, b) {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return String(b.publishStart || '').localeCompare(String(a.publishStart || ''));
  });
  if (payload.limit) list = list.slice(0, Math.min(50, toNum_(payload.limit, 10)));
  return list;
}

/* ==========================================================================
 * Phase 3 — Admin: จัดการข่าวประชาสัมพันธ์
 * ไม่มีการลบจริง: status = deleted (soft delete) — ปิดข่าว (hidden) ไม่ลบประวัติในปฏิทิน
 * ========================================================================== */

const ANNOUNCEMENT_STATUSES = ['active', 'hidden', 'archived', 'deleted'];

function api_getAdminAnnouncements(payload) {
  payload = payload || {};
  var now = new Date();
  var list = rowsOf_('Announcements').filter(function (a) { return payload.includeDeleted || a.status !== 'deleted'; })
    .map(function (a) {
      var o = publicAnnouncement_(a);
      o.status = a.status; o.showInCalendar = toBool_(a.showInCalendar); o.calendarColor = a.calendarColor;
      o.createdAt = a.createdAt; o.updatedAt = a.updatedAt;
      o.isVisibleNow = isAnnouncementVisible_(a, now);
      var pe = parseDate_(a.publishEnd);
      o.isExpired = !!(pe && now > pe);
      return o;
    });
  list.sort(function (a, b) {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
  return list;
}

function cleanAnnouncement_(p) {
  var errors = [];
  var d = {
    title: cleanText_(p.title, 300),
    description: cleanText_(p.description, 20000),
    category: ANNOUNCEMENT_CATEGORIES[p.category] ? p.category : 'general',
    imageUrl: cleanUrl_(p.imageUrl, 'ภาพประชาสัมพันธ์', errors),
    attachmentUrl: cleanUrl_(p.attachmentUrl, 'ไฟล์แนบ/ลิงก์', errors),
    publishStart: normalizeDateInput_(p.publishStart),
    publishEnd: normalizeDateInput_(p.publishEnd),
    eventStart: normalizeDateInput_(p.eventStart),
    eventEnd: normalizeDateInput_(p.eventEnd),
    location: cleanText_(p.location, 300),
    showInCalendar: toBool_(p.showInCalendar),
    calendarColor: /^#[0-9A-Fa-f]{6}$/.test(p.calendarColor || '') ? p.calendarColor : '',
    isPinned: toBool_(p.isPinned),
    sortOrder: toNum_(p.sortOrder, 0),
    status: ANNOUNCEMENT_STATUSES.indexOf(p.status) >= 0 ? p.status : 'active'
  };
  if (!d.title) errors.push('กรุณากรอกหัวข้อข่าว');
  var ps = parseDate_(d.publishStart), pe = parseDate_(d.publishEnd), es = parseDate_(d.eventStart), ee = parseDate_(d.eventEnd);
  if (ps && pe && pe <= ps) errors.push('วันสิ้นสุดการเผยแพร่ต้องหลังวันเริ่มเผยแพร่');
  if (es && ee && ee < es) errors.push('วันสิ้นสุดกิจกรรมต้องไม่ก่อนวันเริ่มกิจกรรม');
  if (d.showInCalendar && !es) errors.push('ต้องระบุวันเริ่มกิจกรรม หากต้องการแสดงในปฏิทิน');
  if (errors.length) fail_('VALIDATION_ERROR', errors[0], { errors: errors });
  return d;
}

function api_createAnnouncement(payload, ctx) {
  var d = cleanAnnouncement_(payload.announcement || payload);
  var ts = nowIso_();
  d.announcementId = uuid_();
  if (!d.publishStart) d.publishStart = ts;
  d.createdAt = ts; d.updatedAt = ts;
  insertRow_('Announcements', d);
  logAudit_(ctx, 'CREATE_ANNOUNCEMENT', 'Announcement', d.announcementId, '', d, '');
  return d;
}

/** payload: { announcementId, announcement:{...} } หรือ { announcementId, status } เพื่อเปลี่ยนสถานะอย่างเดียว */
function api_updateAnnouncement(payload, ctx) {
  var cur = findById_('Announcements', payload.announcementId);
  if (!cur) fail_('NOT_FOUND', 'ไม่พบข่าว');
  var patch;
  if (payload.announcement) patch = cleanAnnouncement_(payload.announcement);
  else {
    patch = {};
    if (payload.status) {
      if (ANNOUNCEMENT_STATUSES.indexOf(payload.status) < 0) fail_('VALIDATION_ERROR', 'สถานะไม่ถูกต้อง');
      patch.status = payload.status;
    }
    if (payload.isPinned !== undefined) patch.isPinned = toBool_(payload.isPinned);
    if (payload.sortOrder !== undefined) patch.sortOrder = toNum_(payload.sortOrder, 0);
  }
  patch.updatedAt = nowIso_();
  var res = updateById_('Announcements', cur.announcementId, patch);
  logAudit_(ctx, payload.status === 'deleted' ? 'DELETE_ANNOUNCEMENT' : 'UPDATE_ANNOUNCEMENT', 'Announcement', cur.announcementId, res.before, res.after, payload.reason);
  return res.after;
}

/** payload: { order:[announcementId,...] } — จัดลำดับข่าว */
function api_reorderAnnouncements(payload, ctx) {
  var ids = Array.isArray(payload.order) ? payload.order : [];
  ids.forEach(function (id, i) { if (findById_('Announcements', id)) updateById_('Announcements', id, { sortOrder: i + 1 }); });
  logAudit_(ctx, 'REORDER_ANNOUNCEMENTS', 'Announcement', '', '', ids, '');
  return { reordered: ids.length };
}

/** เก็บข่าวที่หมดอายุเข้า Archive (เรียกเองหรือผ่าน Trigger) */
function api_archiveExpiredAnnouncements(payload, ctx) {
  var now = new Date(), n = 0;
  rowsOf_('Announcements').forEach(function (a) {
    var pe = parseDate_(a.publishEnd);
    if (a.status === 'active' && pe && now > pe) { updateById_('Announcements', a.announcementId, { status: 'archived', updatedAt: nowIso_() }); n++; }
  });
  if (n) logAudit_(ctx, 'ARCHIVE_EXPIRED_ANNOUNCEMENTS', 'Announcement', '', '', { count: n }, '');
  return { archived: n };
}
