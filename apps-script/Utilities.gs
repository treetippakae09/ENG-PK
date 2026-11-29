/**
 * PK Christmas 2026 — Utilities.gs
 * ฟังก์ชันช่วยเหลือทั่วไป: Error, UUID, เวลา, Sanitize, Hash, Rate limit
 */

/** Error ที่ตั้งใจส่งกลับไปให้ Frontend (มี errorCode ชัดเจน) */
function AppError(code, message, details) {
  this.name = 'AppError';
  this.code = code;
  this.message = message;
  this.details = details || null;
}
AppError.prototype = Object.create(Error.prototype);

function fail_(code, message, details) {
  throw new AppError(code, message, details);
}

function uuid_() {
  return Utilities.getUuid();
}

/** เวลาปัจจุบันรูปแบบ ISO 8601 พร้อม offset +07:00 */
function nowIso_() {
  return toIso_(new Date());
}

function toIso_(date) {
  return Utilities.formatDate(date, TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX");
}

/**
 * รับค่าวันเวลาจาก Frontend แล้วแปลงเป็น ISO +07:00
 * รองรับ "2026-12-24T09:00", "2026-12-24T09:00:00", "2026-12-24" และ ISO ที่มี offset แล้ว
 */
function normalizeDateInput_(value) {
  if (value === null || value === undefined || value === '') return '';
  if (Object.prototype.toString.call(value) === '[object Date]') return toIso_(value);
  var s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += 'T00:00:00+07:00';
  else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) s += ':00+07:00';
  else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(s)) s += '+07:00';
  var d = new Date(s);
  if (isNaN(d.getTime())) fail_('INVALID_DATE', 'รูปแบบวันเวลาไม่ถูกต้อง: ' + value);
  return toIso_(d);
}

/** แปลงค่าที่เก็บในชีตเป็น Date (หรือ null) */
function parseDate_(value) {
  if (!value) return null;
  if (Object.prototype.toString.call(value) === '[object Date]') return value;
  var d = new Date(String(value));
  return isNaN(d.getTime()) ? null : d;
}

function toBool_(value) {
  if (value === true) return true;
  var s = String(value).trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'yes';
}

function toNum_(value, fallback) {
  if (value === '' || value === null || value === undefined) return fallback === undefined ? null : fallback;
  var n = Number(value);
  return isNaN(n) ? (fallback === undefined ? null : fallback) : n;
}

/** ตัดช่องว่าง จำกัดความยาว และกันค่าที่ไม่ใช่ string */
function cleanText_(value, maxLen) {
  if (value === null || value === undefined) return '';
  var s = String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (maxLen && s.length > maxLen) s = s.substring(0, maxLen);
  return s;
}

function requireText_(value, label, maxLen) {
  var s = cleanText_(value, maxLen || 500);
  if (!s) fail_('VALIDATION_ERROR', 'กรุณากรอก' + label);
  return s;
}

/**
 * ป้องกัน Spreadsheet Formula Injection
 * ข้อความที่ขึ้นต้นด้วย = + - @ หรือ Tab/CR จะถูกเติม ' นำหน้า
 * (Google Sheets จะเก็บเป็นข้อความ และ getValues() คืนค่าโดยไม่มี ')
 */
function sanitizeCell_(value) {
  if (value === null || value === undefined) return '';
  if (value === true) return 'TRUE';
  if (value === false) return 'FALSE';
  if (typeof value === 'number') return value;
  if (Object.prototype.toString.call(value) === '[object Date]') return toIso_(value);
  if (typeof value === 'object') value = JSON.stringify(value);
  var s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return s;
}

function safeJsonParse_(text, fallback) {
  if (text === null || text === undefined || text === '') return fallback;
  if (typeof text === 'object') return text;
  try { return JSON.parse(text); } catch (e) { return fallback; }
}

function bytesToHex_(bytes) {
  var out = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
    out.push((b < 16 ? '0' : '') + b.toString(16));
  }
  return out.join('');
}

function sha256Hex_(text) {
  return bytesToHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8));
}

function randomToken_() {
  return (uuid_() + uuid_()).replace(/-/g, '');
}

/** เปรียบเทียบ string แบบใช้เวลาคงที่ */
function safeEqual_(a, b) {
  a = String(a); b = String(b);
  var diff = a.length ^ b.length;
  var len = Math.max(a.length, b.length);
  for (var i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/**
 * จำกัดความถี่ (fixed window) ด้วย CacheService
 * @return {boolean} true ถ้ายังไม่เกิน
 */
function rateLimit_(key, max, windowSeconds) {
  var cache = CacheService.getScriptCache();
  var bucket = Math.floor(Date.now() / 1000 / windowSeconds);
  var k = 'rl_' + key + '_' + bucket;
  var count = Number(cache.get(k) || 0) + 1;
  cache.put(k, String(count), windowSeconds + 5);
  return count <= max;
}

function withScriptLock_(fn, timeoutMs) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(timeoutMs || 20000)) {
    fail_('SERVER_BUSY', 'มีผู้ใช้งานจำนวนมาก กรุณาลองใหม่อีกครั้ง');
  }
  try {
    resetTableCache_();
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function paginate_(items, page, pageSize) {
  page = Math.max(1, toNum_(page, 1));
  pageSize = Math.min(200, Math.max(1, toNum_(pageSize, 20)));
  var total = items.length;
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    page: page,
    pageSize: pageSize,
    total: total,
    totalPages: Math.max(1, Math.ceil(total / pageSize))
  };
}

function pick_(obj, keys) {
  var out = {};
  keys.forEach(function (k) { if (obj.hasOwnProperty(k)) out[k] = obj[k]; });
  return out;
}

function sortBy_(items, field) {
  return items.slice().sort(function (a, b) {
    return toNum_(a[field], 0) - toNum_(b[field], 0);
  });
}
