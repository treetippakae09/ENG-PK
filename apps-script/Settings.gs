/**
 * PK Christmas 2026 — Settings.gs
 * ค่าตั้งค่าเว็บไซต์ (ชีต Settings) — ค่าเริ่มต้นจะถูกเพิ่มเฉพาะ key ที่ยังไม่มี ไม่เขียนทับค่าที่แอดมินแก้ไข
 * วันจัดงานเว้นว่างไว้โดยตั้งใจ ให้แอดมินกำหนดเอง (ไม่สมมติข้อมูลจริงของโรงเรียน)
 */

const DEFAULT_SETTINGS = [
  { key: 'eventName', value: 'PK Christmas 2026', description: 'ชื่องาน', type: 'text' },
  { key: 'slogan', value: 'Give love on Christmas Day', description: 'คำขวัญ', type: 'text' },
  { key: 'schoolName', value: 'โรงเรียนพิทยาลงกรณ์พิทยาคม', description: 'ชื่อโรงเรียน', type: 'text' },
  { key: 'schoolNameEN', value: '', description: 'ชื่อโรงเรียนภาษาอังกฤษ', type: 'text' },
  { key: 'logoUrl', value: '', description: 'โลโก้โรงเรียน (อัปโหลดหรือวางลิงก์ · ว่าง = ใช้โลโก้เริ่มต้น assets/images/school-logo.png)', type: 'url' },
  { key: 'heroImageUrl', value: '', description: 'แบนเนอร์หน้าแรก (อัปโหลดหรือวางลิงก์ · ว่าง = ใช้แบนเนอร์เริ่มต้น assets/images/hero-banner.webp)', type: 'url' },
  { key: 'showHeroBanner', value: 'TRUE', description: 'แสดงแบนเนอร์บนหน้าแรก (ปิด = ใช้กราฟิกคริสต์มาสแบบเดิม)', type: 'bool' },
  { key: 'eventStart', value: '', description: 'วันเวลาเริ่มงาน (ใช้กับ Countdown)', type: 'datetime' },
  { key: 'eventEnd', value: '', description: 'วันเวลาสิ้นสุดงาน', type: 'datetime' },
  { key: 'eventVenue', value: '', description: 'สถานที่จัดงาน', type: 'text' },
  { key: 'welcomeMessage', value: '', description: 'ข้อความต้อนรับบนหน้าแรก', type: 'textarea' },
  { key: 'contactPhone', value: '', description: 'เบอร์โทรติดต่อ', type: 'text' },
  { key: 'contactEmail', value: '', description: 'อีเมลติดต่อ', type: 'text' },
  { key: 'contactFacebook', value: '', description: 'Facebook (URL)', type: 'url' },
  { key: 'contactLine', value: '', description: 'LINE ID / LINE OA', type: 'text' },
  { key: 'contactAddress', value: '', description: 'ที่อยู่โรงเรียน', type: 'textarea' },
  { key: 'schoolWebsite', value: '', description: 'เว็บไซต์โรงเรียน (URL)', type: 'url' },
  { key: 'statusOverride', value: '', description: 'บังคับข้อความสถานะงาน (ว่าง = คำนวณอัตโนมัติจากกำหนดการ)', type: 'text' },
  { key: 'module_news', value: 'TRUE', description: 'เปิดโมดูลประชาสัมพันธ์', type: 'bool' },
  { key: 'module_calendar', value: 'TRUE', description: 'เปิดโมดูลปฏิทิน', type: 'bool' },
  { key: 'module_competitions', value: 'TRUE', description: 'เปิดโมดูลรายการแข่งขัน', type: 'bool' },
  { key: 'module_registration', value: 'TRUE', description: 'เปิดระบบรับสมัคร', type: 'bool' },
  { key: 'module_participants', value: 'TRUE', description: 'เปิดหน้ารายชื่อผู้สมัคร', type: 'bool' },
  { key: 'module_results', value: 'TRUE', description: 'เปิดหน้าประกาศผล', type: 'bool' },
  { key: 'module_ceremony', value: 'TRUE', description: 'เปิดเวทีประกาศรางวัล', type: 'bool' },
  { key: 'module_fashionShow', value: 'TRUE', description: 'เปิด World Culture Fashion Show', type: 'bool' },
  { key: 'module_judges', value: 'TRUE', description: 'เปิดระบบกรรมการ', type: 'bool' },
  { key: 'module_certificates', value: 'FALSE', description: 'เปิดระบบเกียรติบัตร', type: 'bool' },
  { key: 'animationEnabled', value: 'TRUE', description: 'เปิด Animation (หิมะ ดาว)', type: 'bool' },
  { key: 'soundEnabled', value: 'TRUE', description: 'เปิดเสียง (เวทีประกาศรางวัล)', type: 'bool' },
  { key: 'showStatistics', value: 'TRUE', description: 'แสดงสถิติบนหน้าแรก', type: 'bool' },
  { key: 'participantDisclosure', value: 'full', description: 'การเปิดเผยรายชื่อ: full | initial (ชื่อ + อักษรย่อนามสกุล) | hidden', type: 'select:full,initial,hidden' },
  { key: 'showScoresPublic', value: 'FALSE', description: 'แสดงคะแนนในหน้าผลสาธารณะ', type: 'bool' },
  { key: 'registrationAutoConfirm', value: 'FALSE', description: 'ยืนยันการสมัครอัตโนมัติ (FALSE = รอแอดมินตรวจสอบ)', type: 'bool' },
  { key: 'judgeMode', value: 'secure', description: 'โหมดกรรมการ: secure (ลิงก์/QR มี Token) | simple (เลือกชื่ออย่างเดียว)', type: 'select:secure,simple' },
  { key: 'ceremonyAccessMode', value: 'public', description: 'เวทีประกาศรางวัล: public (ผล Ceremony Ready) | token (ต้องใช้ลิงก์เฉพาะกิจ)', type: 'select:public,token' },
  { key: 'ceremonyDefaultOrder', value: 'honorable,3,2,1', description: 'ลำดับประกาศเริ่มต้น', type: 'text' },
  { key: 'fashionCompetitionId', value: '', description: 'รายการแข่งขันที่ใช้เป็น World Culture Fashion Show', type: 'text' },
  { key: 'judgingOpen', value: 'FALSE', description: 'เปิดระบบให้คะแนนของกรรมการ', type: 'bool' },
  { key: 'judgingStart', value: '', description: 'เริ่มช่วงเวลาประเมิน (ว่าง = ไม่จำกัด)', type: 'datetime' },
  { key: 'judgingEnd', value: '', description: 'สิ้นสุดช่วงเวลาประเมิน (ว่าง = ไม่จำกัด)', type: 'datetime' },
  { key: 'fashionHonorableCount', value: '2', description: 'จำนวนรางวัลชมเชยที่เสนออัตโนมัติต่อช่วงชั้น (Fashion Show)', type: 'number' },
  { key: 'certificateTemplate', value: '', description: 'เทมเพลตเกียรติบัตร (JSON — แก้ที่เมนูจัดการเกียรติบัตร)', type: 'json' }
];

/** key ที่ไม่ส่งออกทาง Public API */
const PRIVATE_SETTING_KEYS = ['registrationAutoConfirm', 'certificateTemplate'];

function getSettingsMap_() {
  var map = {};
  DEFAULT_SETTINGS.forEach(function (s) { map[s.key] = s.value; });
  rowsOf_('Settings').forEach(function (r) { if (r.key) map[r.key] = r.value; });
  return map;
}

function getSetting_(key) {
  return getSettingsMap_()[key];
}

function typedSettings_(map) {
  var out = {};
  Object.keys(map).forEach(function (k) {
    var def = DEFAULT_SETTINGS.filter(function (s) { return s.key === k; })[0];
    out[k] = def && def.type === 'bool' ? toBool_(map[k]) : map[k];
  });
  return out;
}

function api_getPublicSettings() {
  var map = getSettingsMap_();
  PRIVATE_SETTING_KEYS.forEach(function (k) { delete map[k]; });
  return typedSettings_(map);
}

function api_getAdminSettings() {
  var map = getSettingsMap_();
  return {
    values: typedSettings_(map),
    definitions: DEFAULT_SETTINGS.map(function (s) { return { key: s.key, description: s.description, type: s.type }; })
  };
}

function api_updateSettings(payload, ctx) {
  var input = payload.settings || {};
  var allowed = {};
  DEFAULT_SETTINGS.forEach(function (s) { allowed[s.key] = s; });
  var changed = [];
  var ts = nowIso_();
  Object.keys(input).forEach(function (key) {
    var def = allowed[key];
    if (!def) fail_('VALIDATION_ERROR', 'ไม่รู้จักการตั้งค่า: ' + key);
    var v = input[key];
    if (def.type === 'json') fail_('VALIDATION_ERROR', 'แก้ไข ' + def.description);
    if (def.type === 'bool') v = toBool_(v) ? 'TRUE' : 'FALSE';
    else if (def.type === 'datetime') v = normalizeDateInput_(v);
    else if (def.type === 'url') {
      v = cleanText_(v, 1000);
      if (v && !/^https:\/\//i.test(v) && !/^assets\//.test(v)) fail_('VALIDATION_ERROR', def.description + ' ต้องเป็นลิงก์ https://');
    } else if (def.type === 'number') {
      v = toNum_(v);
      if (v === null || v < 0 || v > 50 || Math.floor(v) !== v) fail_('VALIDATION_ERROR', def.description + ' ต้องเป็นจำนวนเต็ม 0–50');
      v = String(v);
    } else if (def.type.indexOf('select:') === 0) {
      var opts = def.type.substring(7).split(',');
      if (opts.indexOf(String(v)) < 0) fail_('VALIDATION_ERROR', def.description + ' ไม่ถูกต้อง');
    } else v = cleanText_(v, def.type === 'textarea' ? 3000 : 300);

    var res = upsertByField_('Settings', 'key', key, { key: key, value: v, description: def.description, updatedAt: ts });
    var oldV = res.before ? res.before.value : '';
    if (String(oldV) !== String(v)) changed.push({ key: key, oldValue: oldV, newValue: v });
  });
  if (changed.length) logAudit_(ctx, 'SETTINGS_UPDATED', 'Settings', '', changed.map(function (c) { return { key: c.key, value: c.oldValue }; }), changed.map(function (c) { return { key: c.key, value: c.newValue }; }), payload.reason);
  return { changed: changed.length, settings: api_getAdminSettings().values };
}
