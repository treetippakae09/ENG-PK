/**
 * PK Christmas 2026 — Uploads.gs
 * อัปโหลดภาพ/เอกสารไป Google Drive (โฟลเดอร์จาก setupStorage) — Admin เท่านั้น
 * Frontend ส่ง base64 (ไม่มี multipart เพราะ Apps Script รับแบบ Simple Request)
 * ไฟล์ที่อัปโหลดตั้งสิทธิ์ "ทุกคนที่มีลิงก์ดูได้" เพื่อแสดงบนเว็บสาธารณะ — ห้ามอัปโหลดเอกสารที่มีข้อมูลส่วนบุคคล
 */

const UPLOAD_RULES = {
  announcements: { prop: 'FOLDER_ANNOUNCEMENTS', types: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'] },
  competitions: { prop: 'FOLDER_COMPETITIONS', types: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] },
  contestants: { prop: 'FOLDER_CONTESTANTS', types: ['image/jpeg', 'image/png', 'image/webp'] },
  certificates: { prop: 'FOLDER_CERT_TEMPLATES', types: ['image/jpeg', 'image/png'] },
  settings: { prop: 'STORAGE_ROOT', types: ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'] }
};
const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

/** ตรวจ magic bytes ให้ตรงกับชนิดไฟล์ที่ประกาศ (กันเปลี่ยนนามสกุล) */
function sniffMime_(bytes) {
  var b = function (i) { return bytes[i] < 0 ? bytes[i] + 256 : bytes[i]; };
  if (b(0) === 0xFF && b(1) === 0xD8 && b(2) === 0xFF) return 'image/jpeg';
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4E && b(3) === 0x47) return 'image/png';
  if (b(0) === 0x47 && b(1) === 0x49 && b(2) === 0x46) return 'image/gif';
  if (b(0) === 0x52 && b(1) === 0x49 && b(2) === 0x46 && b(3) === 0x46 && b(8) === 0x57 && b(9) === 0x45) return 'image/webp';
  if (b(0) === 0x25 && b(1) === 0x50 && b(2) === 0x44 && b(3) === 0x46) return 'application/pdf';
  if (b(0) === 0x3C) return 'image/svg+xml';
  return '';
}

/** payload: { purpose: announcements|competitions|contestants|settings, fileName, mimeType, base64 } */
function api_uploadImage(payload, ctx) {
  var rule = UPLOAD_RULES[payload.purpose];
  if (!rule) fail_('VALIDATION_ERROR', 'ไม่รู้จักประเภทการอัปโหลด');
  var mime = String(payload.mimeType || '');
  if (rule.types.indexOf(mime) < 0) fail_('UNSUPPORTED_FILE', 'ชนิดไฟล์ไม่รองรับ (' + mime + ')');
  var b64 = String(payload.base64 || '').replace(/^data:[^,]*,/, '');
  if (b64.length > Math.ceil(UPLOAD_MAX_BYTES * 4 / 3) + 8) fail_('FILE_TOO_LARGE', 'ไฟล์ต้องมีขนาดไม่เกิน 5 MB');
  var bytes;
  try { bytes = Utilities.base64Decode(b64); } catch (e) { fail_('VALIDATION_ERROR', 'ข้อมูลไฟล์ไม่ถูกต้อง'); }
  if (!bytes.length || bytes.length > UPLOAD_MAX_BYTES) fail_('FILE_TOO_LARGE', 'ไฟล์ต้องมีขนาดไม่เกิน 5 MB');
  var real = sniffMime_(bytes);
  if (real !== mime) fail_('UNSUPPORTED_FILE', 'เนื้อไฟล์ไม่ตรงกับชนิดไฟล์ที่ระบุ');
  if (mime === 'image/svg+xml') {
    var txt = Utilities.newBlob(bytes).getDataAsString();
    if (/<script|on\w+\s*=|javascript:/i.test(txt)) fail_('UNSUPPORTED_FILE', 'ไฟล์ SVG มีโค้ดที่ไม่อนุญาต');
  }
  var folder = getFolderByProp_(rule.prop);
  if (!folder) fail_('STORAGE_NOT_READY', 'ยังไม่ได้ตั้งค่า Google Drive กรุณารัน setupStorage()');
  var name = cleanText_(payload.fileName, 120).replace(/[\\\/:*?"<>|]/g, '_') || 'upload';
  var file = folder.createFile(Utilities.newBlob(bytes, mime, Utilities.formatDate(new Date(), TIMEZONE, 'yyyyMMdd-HHmmss') + '-' + name));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var id = file.getId();
  var url = mime === 'application/pdf' ? 'https://drive.google.com/file/d/' + id + '/view' : 'https://lh3.googleusercontent.com/d/' + id;
  logAudit_(ctx, 'UPLOAD_FILE', 'DriveFile', id, '', { purpose: payload.purpose, name: name, mime: mime, size: bytes.length }, '');
  return { fileId: id, url: url, mimeType: mime, size: bytes.length };
}
