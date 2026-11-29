/**
 * PK Christmas 2026 — Certificates.gs
 * ระบบเกียรติบัตร (ข้อ 27) — โมดูลเสริม เปิด/ปิดด้วย Settings.module_certificates
 * - ใช้ข้อมูลจาก Participants และ Results โดยตรง (ไม่พิมพ์ชื่อใหม่)
 * - เกียรติบัตรรางวัลออกได้เฉพาะผลที่ "เผยแพร่แล้ว" · เกียรติบัตรผู้เข้าร่วมออกได้เฉพาะใบสมัครที่ยืนยันแล้ว
 * - เลขที่ไม่ซ้ำ: PK26-A-000001 (รางวัล) / PK26-P-000001 (ผู้เข้าร่วม) — ออกซ้ำได้ผลเดิม (ไม่สร้างเลขใหม่)
 * - PDF สร้างในเบราว์เซอร์จากเทมเพลต (ภาพพื้นหลัง + ข้อความ) จึงแสดงภาษาไทยถูกต้อง
 * - ตรวจสอบความถูกต้องด้วยเลขที่เกียรติบัตร (verifyCertificate) แบบสาธารณะ
 */

const CERT_FIELDS = ['name', 'competition', 'award', 'level', 'number', 'date'];
const DEFAULT_CERT_TEMPLATE = {
  fileId: '', title: 'เกียรติบัตรฉบับนี้ให้ไว้เพื่อแสดงว่า', issueDateText: '', signers: [{ name: '', position: 'ผู้อำนวยการโรงเรียน' }],
  fields: {
    name: { x: 50, y: 44, size: 4.6, color: '#790D20', align: 'center', weight: 700, show: true },
    award: { x: 50, y: 55, size: 3.0, color: '#B8912A', align: 'center', weight: 700, show: true },
    competition: { x: 50, y: 62, size: 2.3, color: '#2B1A1D', align: 'center', weight: 600, show: true },
    level: { x: 50, y: 67.5, size: 1.9, color: '#2B1A1D', align: 'center', weight: 400, show: true },
    date: { x: 50, y: 74, size: 1.6, color: '#2B1A1D', align: 'center', weight: 400, show: true },
    number: { x: 92, y: 95, size: 1.1, color: '#555555', align: 'right', weight: 400, show: true }
  }
};

function certModule_() {
  if (!toBool_(getSetting_('module_certificates'))) fail_('MODULE_DISABLED', 'ระบบเกียรติบัตรปิดอยู่ (เปิดได้ที่ ตั้งค่าเว็บไซต์ → เปิด/ปิดโมดูล)');
}

function certTemplate_() {
  var t = safeJsonParse_(getSetting_('certificateTemplate'), null) || {};
  var out = JSON.parse(JSON.stringify(DEFAULT_CERT_TEMPLATE));
  Object.keys(t).forEach(function (k) { if (k !== 'fields') out[k] = t[k]; });
  CERT_FIELDS.forEach(function (f) { if (t.fields && t.fields[f]) Object.keys(t.fields[f]).forEach(function (k) { out.fields[f][k] = t.fields[f][k]; }); });
  return out;
}

/* ============================== Admin ============================== */

/** payload: { divisionId?, type?: 'award'|'participation' } — รายชื่อที่ออกเกียรติบัตรได้ + เลขที่ที่ออกแล้ว */
function api_getCertificateAdmin(payload) {
  payload = payload || {};
  var maps = structureMaps_();
  var comps = {}; rowsOf_('Competitions').forEach(function (c) { if (c.status !== 'archived') comps[c.competitionId] = c; });
  var issued = {};
  rowsOf_('Certificates').forEach(function (c) { if (c.status === 'issued') issued[c.participantId + '|' + (c.resultId ? 'A' : 'P') + '|' + (c.resultId || '')] = c; });
  var divisions = rowsOf_('CompetitionDivisions').filter(function (d) { return comps[d.competitionId] && d.status !== 'inactive'; }).map(function (d) {
    var st = divisionResultState_(d.divisionId);
    return { divisionId: d.divisionId, competitionNameTH: comps[d.competitionId].nameTH, educationLevelNameTH: (maps.levels[d.educationLevelId] || {}).nameTH || '',
      resultStatus: st.status, resultStatusLabel: st.statusLabel, awardReady: st.status === 'published' && !st.needsReview };
  });
  var list = [];
  if (payload.divisionId) {
    var d = findById_('CompetitionDivisions', payload.divisionId);
    if (!d) fail_('NOT_FOUND', 'ไม่พบช่วงชั้น');
    list = certificateCandidates_(d, payload.type === 'participation' ? 'participation' : 'award', maps).map(function (x) {
      var ex = issued[x.participantId + '|' + (x.resultId ? 'A' : 'P') + '|' + (x.resultId || '')];
      x.certificateNumber = ex ? ex.certificateNumber : ''; x.issuedAt = ex ? ex.issuedAt : '';
      return x;
    });
  }
  return { enabled: toBool_(getSetting_('module_certificates')), template: certTemplate_(), divisions: divisions, candidates: list };
}

/** ผู้มีสิทธิ์รับเกียรติบัตร 1 แถวต่อคน (ทีม = ทุกสมาชิก) */
function certificateCandidates_(d, type, maps) {
  var comp = findById_('Competitions', d.competitionId);
  var level = maps.levels[d.educationLevelId] || {};
  var parts = {};
  rowsOf_('Participants').forEach(function (p) { if (p.status === 'active') (parts[p.registrationId] = parts[p.registrationId] || []).push(p); });
  var regs = {}; rowsOf_('Registrations').forEach(function (r) { regs[r.registrationId] = r; });
  var base = function (p, reg) {
    return { participantId: p.participantId, registrationId: reg.registrationId, name: p.studentName, classroomName: (maps.rooms[p.classroomId] || {}).classroomName || '',
      teamName: reg.teamName || '', competitionNameTH: comp.nameTH, competitionNameEN: comp.nameEN || '', educationLevelNameTH: level.nameTH || '', divisionId: d.divisionId };
  };
  var out = [];
  if (type === 'award') {
    var st = divisionResultState_(d.divisionId);
    if (st.status !== 'published' || st.needsReview) return [];
    var types = {}; awardTypesFor_(d.divisionId).forEach(function (t) { types[t.awardTypeId] = t; });
    st.rows.slice().sort(function (a, b) { return toNum_((types[a.awardTypeId] || {}).sortOrder, 0) - toNum_((types[b.awardTypeId] || {}).sortOrder, 0); }).forEach(function (r) {
      var reg = regs[r.registrationId]; if (!reg) return;
      (parts[r.registrationId] || []).sort(function (a, b) { return toNum_(a.memberOrder, 0) - toNum_(b.memberOrder, 0); }).forEach(function (p) {
        var x = base(p, reg); var t = types[r.awardTypeId] || {};
        x.resultId = r.resultId; x.awardNameTH = t.awardNameTH || ''; x.awardNameEN = t.awardNameEN || ''; x.awardRank = toNum_(t.awardRank); x.type = 'award';
        out.push(x);
      });
    });
  } else {
    rowsOf_('Registrations').filter(function (r) { return r.divisionId === d.divisionId && r.status === 'confirmed'; })
      .sort(function (a, b) { return String(a.submittedAt).localeCompare(String(b.submittedAt)); }).forEach(function (reg) {
        (parts[reg.registrationId] || []).sort(function (a, b) { return toNum_(a.memberOrder, 0) - toNum_(b.memberOrder, 0); }).forEach(function (p) {
          var x = base(p, reg); x.resultId = ''; x.awardNameTH = 'เข้าร่วมการแข่งขัน'; x.awardNameEN = 'Certificate of Participation'; x.type = 'participation';
          out.push(x);
        });
      });
  }
  return out;
}

/** payload: { template:{...} } */
function api_saveCertificateTemplate(payload, ctx) {
  var t = payload.template || {};
  var clean = { fileId: cleanText_(t.fileId, 100), title: cleanText_(t.title, 200), issueDateText: cleanText_(t.issueDateText, 200),
    signers: (Array.isArray(t.signers) ? t.signers : []).slice(0, 3).map(function (s) { return { name: cleanText_(s.name, 120), position: cleanText_(s.position, 120) }; }), fields: {} };
  if (clean.fileId && !/^[A-Za-z0-9_-]{10,}$/.test(clean.fileId)) fail_('VALIDATION_ERROR', 'รหัสไฟล์เทมเพลตไม่ถูกต้อง');
  CERT_FIELDS.forEach(function (f) {
    var x = (t.fields || {})[f] || {};
    var num = function (v, min, max, def) { var n = toNum_(v, def); return Math.min(max, Math.max(min, n)); };
    clean.fields[f] = { x: num(x.x, 0, 100, DEFAULT_CERT_TEMPLATE.fields[f].x), y: num(x.y, 0, 100, DEFAULT_CERT_TEMPLATE.fields[f].y), size: num(x.size, 0.5, 12, DEFAULT_CERT_TEMPLATE.fields[f].size),
      color: /^#[0-9A-Fa-f]{6}$/.test(x.color || '') ? x.color : DEFAULT_CERT_TEMPLATE.fields[f].color,
      align: ['left', 'center', 'right'].indexOf(x.align) >= 0 ? x.align : 'center', weight: [400, 600, 700].indexOf(toNum_(x.weight)) >= 0 ? toNum_(x.weight) : 400, show: x.show !== false };
  });
  var json = JSON.stringify(clean);
  var res = upsertByField_('Settings', 'key', 'certificateTemplate', { key: 'certificateTemplate', value: json, description: 'เทมเพลตเกียรติบัตร (JSON)', updatedAt: nowIso_() });
  logAudit_(ctx, 'SAVE_CERTIFICATE_TEMPLATE', 'Settings', 'certificateTemplate', res.before ? res.before.value : '', json, '');
  return certTemplate_();
}

/** ภาพเทมเพลตเป็น data URL (เลี่ยงปัญหา CORS เมื่อวาดลง canvas) */
function api_getCertificateTemplateImage() {
  var t = certTemplate_();
  if (!t.fileId) return { dataUrl: '' };
  var blob = DriveApp.getFileById(t.fileId).getBlob();
  var mime = blob.getContentType();
  if (['image/png', 'image/jpeg'].indexOf(mime) < 0) fail_('UNSUPPORTED_FILE', 'เทมเพลตต้องเป็น PNG หรือ JPG');
  return { dataUrl: 'data:' + mime + ';base64,' + Utilities.base64Encode(blob.getBytes()) };
}

function nextCertNumber_(type) {
  var prefix = 'PK26-' + (type === 'award' ? 'A' : 'P') + '-';
  var max = 0;
  rowsOf_('Certificates').forEach(function (c) { if (String(c.certificateNumber).indexOf(prefix) === 0) max = Math.max(max, toNum_(String(c.certificateNumber).slice(prefix.length), 0)); });
  return function () { max++; return prefix + ('000000' + max).slice(-6); };
}

/**
 * ออกเกียรติบัตร (เรียกซ้ำได้ — คนที่ออกแล้วได้เลขเดิม)
 * payload: { divisionId, type:'award'|'participation', participantIds?:[] }
 * คืน { template, certificates:[{certificateNumber, name, classroomName, teamName, competitionNameTH, educationLevelNameTH, awardNameTH, type, issuedAt}] }
 */
function api_generateCertificate(payload, ctx) {
  certModule_();
  var d = findById_('CompetitionDivisions', payload.divisionId);
  if (!d) fail_('NOT_FOUND', 'ไม่พบช่วงชั้น');
  var type = payload.type === 'participation' ? 'participation' : 'award';
  var maps = structureMaps_();
  if (type === 'award') {
    var st = divisionResultState_(d.divisionId);
    if (st.status !== 'published' || st.needsReview) fail_('RESULT_NOT_PUBLISHED', 'ออกเกียรติบัตรรางวัลได้เมื่อผลได้รับการยืนยันและเผยแพร่แล้วเท่านั้น');
  }
  var cand = certificateCandidates_(d, type, maps);
  if (Array.isArray(payload.participantIds) && payload.participantIds.length) cand = cand.filter(function (x) { return payload.participantIds.indexOf(x.participantId) >= 0; });
  if (!cand.length) fail_('VALIDATION_ERROR', 'ไม่มีผู้มีสิทธิ์รับเกียรติบัตร');
  var existing = {};
  rowsOf_('Certificates').forEach(function (c) { if (c.status === 'issued') existing[c.participantId + '|' + (c.resultId || '') + '|' + c.certificateType] = c; });
  var next = nextCertNumber_(type);
  var ts = nowIso_(), inserts = [];
  var out = cand.map(function (x) {
    var key = x.participantId + '|' + (x.resultId || '') + '|' + type;
    var c = existing[key];
    if (!c) {
      c = { certificateId: uuid_(), participantId: x.participantId, resultId: x.resultId || '', certificateNumber: next(), certificateType: type, fileUrl: '', issuedAt: ts, status: 'issued' };
      inserts.push(c); existing[key] = c;
    }
    return { certificateNumber: c.certificateNumber, issuedAt: c.issuedAt, name: x.name, classroomName: x.classroomName, teamName: x.teamName,
      competitionNameTH: x.competitionNameTH, competitionNameEN: x.competitionNameEN, educationLevelNameTH: x.educationLevelNameTH,
      awardNameTH: x.awardNameTH, awardNameEN: x.awardNameEN, awardRank: x.awardRank || null, type: type };
  });
  if (inserts.length) insertRows_('Certificates', inserts);
  logAudit_(ctx, 'GENERATE_CERTIFICATES', 'Division', d.divisionId, '', { type: type, total: out.length, newlyIssued: inserts.length }, '');
  return { template: certTemplate_(), certificates: out, newlyIssued: inserts.length };
}

/** payload: { certificateNumber, reason } — ยกเลิกเกียรติบัตร (ไม่ลบ) */
function api_revokeCertificate(payload, ctx) {
  var reason = cleanText_(payload.reason, 300);
  if (!reason) fail_('VALIDATION_ERROR', 'กรุณาระบุเหตุผล');
  var c = rowsOf_('Certificates').filter(function (x) { return x.certificateNumber === cleanText_(payload.certificateNumber, 30).toUpperCase(); })[0];
  if (!c) fail_('NOT_FOUND', 'ไม่พบเลขที่เกียรติบัตร');
  updateById_('Certificates', c.certificateId, { status: 'revoked' });
  logAudit_(ctx, 'REVOKE_CERTIFICATE', 'Certificate', c.certificateId, { status: c.status }, { status: 'revoked' }, reason);
  return { revoked: true };
}

/* ============================== Public ============================== */

/** ตรวจสอบเกียรติบัตร — payload: { certificateNumber } */
function api_verifyCertificate(payload) {
  certModule_();
  var no = cleanText_(payload && payload.certificateNumber, 30).toUpperCase().replace(/\s+/g, '');
  if (!/^PK26-[AP]-\d{6}$/.test(no)) fail_('VALIDATION_ERROR', 'รูปแบบเลขที่ไม่ถูกต้อง (ตัวอย่าง PK26-A-000123)');
  if (!rateLimit_('certverify', 300, 60)) fail_('RATE_LIMITED', 'ตรวจสอบถี่เกินไป กรุณารอสักครู่');
  var c = rowsOf_('Certificates').filter(function (x) { return x.certificateNumber === no; })[0];
  if (!c) return { valid: false, message: 'ไม่พบเกียรติบัตรเลขที่นี้ในระบบ' };
  if (c.status !== 'issued') return { valid: false, certificateNumber: no, message: 'เกียรติบัตรฉบับนี้ถูกยกเลิกแล้ว' };
  var p = findById_('Participants', c.participantId);
  var reg = p ? findById_('Registrations', p.registrationId) : null;
  if (!p || !reg) return { valid: false, certificateNumber: no, message: 'ข้อมูลผู้รับไม่ถูกต้อง' };
  var maps = structureMaps_();
  var comp = findById_('Competitions', reg.competitionId) || {};
  var award = 'เข้าร่วมการแข่งขัน';
  if (c.certificateType === 'award') {
    var r = findById_('Results', c.resultId);
    var cur = r && (r.publishStatus === 'published' ? r : rowsOf_('Results').filter(function (x) {
      return x.registrationId === r.registrationId && x.awardTypeId === r.awardTypeId && x.publishStatus === 'published';
    })[0]);
    if (!cur) return { valid: false, certificateNumber: no, message: 'ผลรางวัลที่อ้างอิงถูกแก้ไขหรือยังไม่เผยแพร่ เกียรติบัตรฉบับนี้ไม่มีผล' };
    award = (findById_('AwardTypes', cur.awardTypeId) || {}).awardNameTH || '';
  }
  var mode = getSetting_('participantDisclosure') === 'full' ? 'full' : 'initial';
  return { valid: true, certificateNumber: no, certificateType: c.certificateType, name: displayName_(p.studentName, mode),
    competitionNameTH: comp.nameTH || '', educationLevelNameTH: (maps.levels[reg.educationLevelId] || {}).nameTH || '', awardNameTH: award,
    issuedAt: c.issuedAt, message: 'เกียรติบัตรถูกต้อง ออกโดยระบบ PK Christmas 2026' };
}
