/**
 * PK Christmas 2026 — Auth.gs
 * ระบบยืนยันตัวตนแอดมิน
 * - รหัสผ่านเก็บเป็น Hash (HMAC-SHA256 วนซ้ำ) + Salt ใน Script Properties (ไม่เก็บในชีต ไม่อยู่ใน Frontend)
 * - Session Token เก็บใน CacheService เป็น Hash ของ Token มีวันหมดอายุ
 * - จำกัดจำนวนครั้ง Login ผิด
 */

const PASSWORD_ITERATIONS = 1000;
const SESSION_TTL_SECONDS = 6 * 60 * 60;   // 6 ชั่วโมง (สูงสุดของ CacheService)
const LOGIN_MAX_FAILS = 5;
const LOGIN_LOCK_SECONDS = 15 * 60;
const DEFAULT_ADMIN_USERNAME = 'admin';
const DEFAULT_ADMIN_PASSWORD = '1234';      // ใช้ครั้งแรกเท่านั้น ระบบบังคับให้เปลี่ยน

function hashPassword_(password, salt, iterations) {
  var h = String(password);
  for (var i = 0; i < iterations; i++) {
    h = bytesToHex_(Utilities.computeHmacSha256Signature(h + ':' + i, salt, Utilities.Charset.UTF_8));
  }
  return h;
}

function credKey_(adminId) {
  return 'ADMIN_CRED_' + adminId;
}

function setAdminPassword_(adminId, password, mustChange) {
  var salt = randomToken_();
  var cred = {
    salt: salt,
    hash: hashPassword_(password, salt, PASSWORD_ITERATIONS),
    iterations: PASSWORD_ITERATIONS,
    mustChange: !!mustChange,
    changedAt: nowIso_()
  };
  PropertiesService.getScriptProperties().setProperty(credKey_(adminId), JSON.stringify(cred));
}

function getAdminCred_(adminId) {
  return safeJsonParse_(PropertiesService.getScriptProperties().getProperty(credKey_(adminId)), null);
}

/** สร้างบัญชี admin เริ่มต้นถ้ายังไม่มีแอดมินเลย (เรียกจาก initializeDatabase) */
function ensureDefaultAdmin_() {
  var admins = readTable_('Admins').rows;
  if (admins.length > 0) {
    // มีแอดมินในชีตแต่รหัสผ่านยังไม่ถูกตั้ง (เช่น ย้าย Script ใหม่) → ตั้งรหัสเริ่มต้นและบังคับเปลี่ยน
    var out = [];
    admins.forEach(function (a) {
      if (!getAdminCred_(a.adminId)) {
        setAdminPassword_(a.adminId, DEFAULT_ADMIN_PASSWORD, true);
        out.push('ตั้งรหัสผ่านเริ่มต้นให้ ' + a.username);
      }
    });
    return out;
  }
  var ts = nowIso_();
  var admin = { adminId: uuid_(), username: DEFAULT_ADMIN_USERNAME, role: 'superadmin', status: 'active', createdAt: ts, updatedAt: ts };
  insertRow_('Admins', admin);
  setAdminPassword_(admin.adminId, DEFAULT_ADMIN_PASSWORD, true);
  return ['Admins +1 (admin / รหัสเริ่มต้น ต้องเปลี่ยนก่อนใช้งานจริง)'];
}

function sessionKey_(token) {
  return 'sess_' + sha256Hex_(token);
}

/* ---------------------------- API ---------------------------- */

function api_adminLogin(payload, ctx) {
  var username = cleanText_(payload.username, 100).toLowerCase();
  var password = String(payload.password || '');
  if (!username || !password) fail_('VALIDATION_ERROR', 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน');

  var cache = CacheService.getScriptCache();
  var failKey = 'loginfail_' + sha256Hex_(username);
  var fails = Number(cache.get(failKey) || 0);
  if (fails >= LOGIN_MAX_FAILS) {
    fail_('LOGIN_LOCKED', 'เข้าสู่ระบบผิดหลายครั้ง บัญชีถูกล็อกชั่วคราว 15 นาที');
  }
  if (!rateLimit_('login_global', 40, 600)) {
    fail_('RATE_LIMITED', 'มีการพยายามเข้าสู่ระบบมากเกินไป กรุณารอสักครู่');
  }

  var admin = rowsOf_('Admins').filter(function (a) {
    return String(a.username).toLowerCase() === username && a.status === 'active';
  })[0];
  var cred = admin ? getAdminCred_(admin.adminId) : null;
  var ok = false;
  if (admin && cred) {
    ok = safeEqual_(hashPassword_(password, cred.salt, cred.iterations || PASSWORD_ITERATIONS), cred.hash);
  } else {
    hashPassword_(password, 'dummy-salt', PASSWORD_ITERATIONS); // ลดการเดาจากเวลาตอบสนอง
  }

  if (!ok) {
    cache.put(failKey, String(fails + 1), LOGIN_LOCK_SECONDS);
    logAudit_({ actorId: username, actorType: 'anonymous' }, 'ADMIN_LOGIN_FAILED', 'Admin', admin ? admin.adminId : '', '', '', '');
    var left = LOGIN_MAX_FAILS - fails - 1;
    fail_('INVALID_CREDENTIALS', 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' + (left > 0 ? ' (เหลืออีก ' + left + ' ครั้ง)' : ''));
  }

  cache.remove(failKey);
  var token = randomToken_();
  var expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  var session = { adminId: admin.adminId, username: admin.username, role: admin.role, expiresAt: expiresAt.getTime() };
  cache.put(sessionKey_(token), JSON.stringify(session), SESSION_TTL_SECONDS);
  logAudit_({ actorId: admin.adminId, actorType: 'admin' }, 'ADMIN_LOGIN', 'Admin', admin.adminId, '', '', '');

  return {
    token: token,
    expiresAt: toIso_(expiresAt),
    admin: { adminId: admin.adminId, username: admin.username, role: admin.role },
    mustChangePassword: !!cred.mustChange
  };
}

/** ตรวจสอบ Token — เรียกจาก Router สำหรับทุก Admin API */
function requireAdmin_(token) {
  if (!token) fail_('UNAUTHORIZED', 'กรุณาเข้าสู่ระบบแอดมิน');
  var session = safeJsonParse_(CacheService.getScriptCache().get(sessionKey_(String(token))), null);
  if (!session || session.expiresAt < Date.now()) fail_('SESSION_EXPIRED', 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
  var admin = findById_('Admins', session.adminId);
  if (!admin || admin.status !== 'active') fail_('UNAUTHORIZED', 'บัญชีแอดมินถูกปิดการใช้งาน');
  return session;
}

function api_adminLogout(payload, ctx) {
  if (ctx.token) CacheService.getScriptCache().remove(sessionKey_(ctx.token));
  logAudit_(ctx, 'ADMIN_LOGOUT', 'Admin', ctx.actorId, '', '', '');
  return { loggedOut: true };
}

function api_getAdminSession(payload, ctx) {
  var cred = getAdminCred_(ctx.admin.adminId) || {};
  return {
    admin: { adminId: ctx.admin.adminId, username: ctx.admin.username, role: ctx.admin.role },
    expiresAt: toIso_(new Date(ctx.admin.expiresAt)),
    mustChangePassword: !!cred.mustChange
  };
}

function api_changeAdminPassword(payload, ctx) {
  var current = String(payload.currentPassword || '');
  var next = String(payload.newPassword || '');
  var cred = getAdminCred_(ctx.admin.adminId);
  if (!cred || !safeEqual_(hashPassword_(current, cred.salt, cred.iterations || PASSWORD_ITERATIONS), cred.hash)) {
    fail_('INVALID_CREDENTIALS', 'รหัสผ่านปัจจุบันไม่ถูกต้อง');
  }
  if (next.length < 8) fail_('WEAK_PASSWORD', 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
  if (!/[A-Za-z]/.test(next) || !/[0-9]/.test(next)) fail_('WEAK_PASSWORD', 'รหัสผ่านใหม่ต้องมีทั้งตัวอักษรและตัวเลข');
  if (next === current) fail_('WEAK_PASSWORD', 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม');
  setAdminPassword_(ctx.admin.adminId, next, false);
  logAudit_(ctx, 'ADMIN_PASSWORD_CHANGED', 'Admin', ctx.admin.adminId, '', '', '');
  return { changed: true };
}

/**
 * กู้คืนรหัสผ่าน: รันด้วยตนเองจาก Apps Script Editor เท่านั้น (ไม่มีใน API)
 * จะตั้งรหัสของ username ที่ระบุกลับเป็น 1234 และบังคับเปลี่ยนเมื่อเข้าสู่ระบบ
 */
function resetAdminPassword(username) {
  username = String(username || DEFAULT_ADMIN_USERNAME).toLowerCase();
  resetTableCache_();
  var admin = rowsOf_('Admins').filter(function (a) { return String(a.username).toLowerCase() === username; })[0];
  if (!admin) throw new Error('ไม่พบแอดมิน ' + username);
  setAdminPassword_(admin.adminId, DEFAULT_ADMIN_PASSWORD, true);
  logAudit_({ actorId: 'script-editor', actorType: 'system' }, 'ADMIN_PASSWORD_RESET', 'Admin', admin.adminId, '', '', '');
  Logger.log('รีเซ็ตรหัสผ่านของ ' + username + ' แล้ว กรุณาเข้าสู่ระบบและเปลี่ยนรหัสทันที');
}
