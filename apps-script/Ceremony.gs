/**
 * PK Christmas 2026 — Ceremony.gs
 * เวทีประกาศรางวัลออนไลน์ (ข้อ 15)
 * - ไม่ต้อง Login: ผู้ดำเนินรายการควบคุมการแสดงผลบนอุปกรณ์ของตนเองเท่านั้น (API นี้อ่านอย่างเดียว แก้ผลไม่ได้)
 * - ส่งเฉพาะผลที่ ceremony_ready หรือ published และไม่ได้ถูกทำเครื่องหมาย needs_review
 * - Settings.ceremonyAccessMode = token → ต้องมีลิงก์เฉพาะกิจ (Token อายุจำกัด เก็บเฉพาะ Hash ใน Script Properties)
 * - ส่งผลทั้งหมดที่อนุญาตใน 1 Request เพื่อให้ประกาศต่อได้แม้อินเทอร์เน็ตขัดข้องหลังโหลดแล้ว
 * - เป็น POST เท่านั้น (Token ไม่อยู่ใน URL ของ API)
 */

const CEREMONY_TOKENS_KEY = 'CEREMONY_TOKENS';
const CEREMONY_ORDER_TOKENS = ['special', 'honorable', '3', '2', '1'];

function ceremonyTokens_() {
  return safeJsonParse_(PropertiesService.getScriptProperties().getProperty(CEREMONY_TOKENS_KEY), []) || [];
}

function requireCeremonyAccess_(token) {
  var s = getSettingsMap_();
  if (!toBool_(s.module_ceremony)) fail_('MODULE_DISABLED', 'เวทีประกาศรางวัลยังไม่เปิดใช้งาน');
  if ((s.ceremonyAccessMode || 'public') !== 'token') return { mode: 'public' };
  if (!token) fail_('CEREMONY_TOKEN_REQUIRED', 'เวทีประกาศรางวัลต้องเปิดผ่านลิงก์เฉพาะกิจจากผู้ดูแลระบบ');
  if (!rateLimit_('ceremony_token', 120, 60)) fail_('RATE_LIMITED', 'เรียกใช้งานถี่เกินไป');
  var h = sha256Hex_(String(token));
  var t = ceremonyTokens_().filter(function (x) { return safeEqual_(x.hash, h); })[0];
  if (!t) fail_('CEREMONY_TOKEN_INVALID', 'ลิงก์เวทีประกาศรางวัลไม่ถูกต้องหรือถูกยกเลิก');
  if (new Date(t.expiresAt) < new Date()) fail_('CEREMONY_TOKEN_EXPIRED', 'ลิงก์เวทีประกาศรางวัลหมดอายุ');
  return { mode: 'token', label: t.label, expiresAt: t.expiresAt };
}

function normalizeOrder_(order) {
  var list = String(order || '').split(',').map(function (x) { return x.trim(); }).filter(function (x) { return CEREMONY_ORDER_TOKENS.indexOf(x) >= 0; });
  list = unique_(list);
  if (!list.length) list = String(getSetting_('ceremonyDefaultOrder') || 'honorable,3,2,1').split(',').map(function (x) { return x.trim(); })
    .filter(function (x) { return CEREMONY_ORDER_TOKENS.indexOf(x) >= 0; });
  // รางวัลพิเศษที่ไม่ได้ระบุลำดับ → ประกาศก่อน
  if (list.indexOf('special') < 0) list.unshift('special');
  return list;
}

/** ค่าตั้งเวทีของ Division (ถ้าไม่มีแถวใน CeremonySettings ใช้ค่าเริ่มต้นจาก Settings) */
function ceremonySettingsFor_(divisionId) {
  var s = getSettingsMap_();
  var row = rowsOf_('CeremonySettings').filter(function (r) { return r.divisionId === divisionId && r.status !== 'inactive'; })[0];
  return {
    announcementOrder: normalizeOrder_(row ? row.announcementOrder : ''),
    showScore: row ? toBool_(row.showScore) : false,
    showPhoto: row ? toBool_(row.showPhoto) : true,
    soundEnabled: row ? toBool_(row.soundEnabled) : toBool_(s.soundEnabled),
    animationEnabled: row ? toBool_(row.animationEnabled) : toBool_(s.animationEnabled)
  };
}

function ceremonyReadyDivisions_() {
  var comps = {};
  rowsOf_('Competitions').forEach(function (c) { if (c.status !== 'archived') comps[c.competitionId] = c; });
  var levels = {};
  rowsOf_('EducationLevels').forEach(function (l) { levels[l.educationLevelId] = l; });
  return rowsOf_('CompetitionDivisions').filter(function (d) { return comps[d.competitionId] && d.status !== 'inactive'; }).map(function (d) {
    var st = divisionResultState_(d.divisionId);
    return { div: d, comp: comps[d.competitionId], level: levels[d.educationLevelId] || {}, state: st };
  }).filter(function (x) { return (x.state.status === 'ceremony_ready' || x.state.status === 'published') && !x.state.needsReview && x.state.rows.length; })
    .sort(function (a, b) { return (toNum_(a.comp.sortOrder, 0) - toNum_(b.comp.sortOrder, 0)) || (toNum_(a.level.sortOrder, 0) - toNum_(b.level.sortOrder, 0)); });
}

/**
 * ผลสำหรับเวที — payload: { token?, divisionIds?:[] }
 * คืน { access, divisions:[{ divisionId, competitionId, competitionNameTH/EN, educationLevelNameTH/EN, settings, awards:[{ awardTypeId, awardNameTH, awardNameEN, awardRank, group, winners:[{ teamName, members:[{name, classroomName}], score?, photoUrl? }] }] }] }
 */
function api_getCeremonyResults(payload) {
  payload = payload || {};
  var access = requireCeremonyAccess_(payload.token);
  var settings = getSettingsMap_();
  var mode = settings.participantDisclosure === 'hidden' ? 'initial' : 'full';
  var maps = structureMaps_();
  var regs = {};
  rowsOf_('Registrations').forEach(function (r) { regs[r.registrationId] = r; });
  var parts = {};
  rowsOf_('Participants').forEach(function (p) { if (p.status === 'active') (parts[p.registrationId] = parts[p.registrationId] || []).push(p); });
  var photos = {};
  rowsOf_('FashionContestants').forEach(function (f) { if (f.photoUrl && f.status !== 'withdrawn') photos[f.registrationId] = { photoUrl: f.photoUrl, contestantNumber: toNum_(f.contestantNumber), country: f.country }; });
  var wanted = Array.isArray(payload.divisionIds) && payload.divisionIds.length ? payload.divisionIds : null;

  var divisions = ceremonyReadyDivisions_().filter(function (x) { return !wanted || wanted.indexOf(x.div.divisionId) >= 0; }).map(function (x) {
    var cs = ceremonySettingsFor_(x.div.divisionId);
    var awards = awardTypesFor_(x.div.divisionId).map(function (t) {
      var winners = x.state.rows.filter(function (r) { return r.awardTypeId === t.awardTypeId; }).map(function (r) {
        var reg = regs[r.registrationId] || {};
        var ph = photos[r.registrationId];
        var w = {
          teamName: reg.teamName || '',
          members: (parts[r.registrationId] || []).sort(function (a, b) { return toNum_(a.memberOrder, 0) - toNum_(b.memberOrder, 0); })
            .map(function (p) { return { name: displayName_(p.studentName, mode), classroomName: (maps.rooms[p.classroomId] || {}).classroomName || '' }; })
        };
        if (cs.showScore && r.score !== '' && r.score !== null) w.score = toNum_(r.score);
        if (cs.showPhoto && ph) { w.photoUrl = ph.photoUrl; }
        if (ph) { w.contestantNumber = ph.contestantNumber; w.country = ph.country || ''; }
        return w;
      });
      var group = t.awardRank >= 90 ? 'special' : t.awardRank === 4 ? 'honorable' : String(t.awardRank);
      return { awardTypeId: t.awardTypeId, awardNameTH: t.awardNameTH, awardNameEN: t.awardNameEN, awardRank: t.awardRank, group: group, winners: winners };
    }).filter(function (a) { return a.winners.length; });
    return {
      divisionId: x.div.divisionId, competitionId: x.comp.competitionId,
      competitionNameTH: x.comp.nameTH, competitionNameEN: x.comp.nameEN || '',
      educationLevelNameTH: x.level.nameTH || '', educationLevelNameEN: x.level.nameEN || '',
      resultStatus: x.state.status, settings: cs, awards: awards
    };
  });
  return {
    access: access,
    event: { eventName: settings.eventName, slogan: settings.slogan, schoolName: settings.schoolName, logoUrl: settings.logoUrl },
    loadedAt: nowIso_(),
    divisions: divisions
  };
}

/* ============================== Admin ============================== */

function api_getCeremonySettings() {
  var levels = {};
  rowsOf_('EducationLevels').forEach(function (l) { levels[l.educationLevelId] = l; });
  var list = [];
  sortBy_(rowsOf_('Competitions').filter(function (c) { return c.status !== 'archived'; }), 'sortOrder').forEach(function (c) {
    rowsOf_('CompetitionDivisions').filter(function (d) { return d.competitionId === c.competitionId && d.status !== 'inactive'; }).forEach(function (d) {
      var st = divisionResultState_(d.divisionId);
      list.push({ divisionId: d.divisionId, competitionId: c.competitionId, competitionNameTH: c.nameTH, educationLevelNameTH: (levels[d.educationLevelId] || {}).nameTH || '',
        levelSortOrder: toNum_((levels[d.educationLevelId] || {}).sortOrder, 0), resultStatus: st.status, resultStatusLabel: st.statusLabel, needsReview: st.needsReview,
        winners: st.rows.length, ready: (st.status === 'ceremony_ready' || st.status === 'published') && !st.needsReview && st.rows.length > 0,
        settings: ceremonySettingsFor_(d.divisionId) });
    });
  });
  var now = new Date();
  return {
    accessMode: getSetting_('ceremonyAccessMode') || 'public',
    defaultOrder: normalizeOrder_(''),
    divisions: list,
    tokens: ceremonyTokens_().map(function (t) { return { id: t.id, label: t.label, createdAt: t.createdAt, expiresAt: t.expiresAt, valid: new Date(t.expiresAt) > now }; })
  };
}

/** payload: { divisionId, announcementOrder:'honorable,3,2,1', showScore, showPhoto, soundEnabled, animationEnabled } */
function api_updateCeremonySettings(payload, ctx) {
  var d = findById_('CompetitionDivisions', payload.divisionId);
  if (!d) fail_('NOT_FOUND', 'ไม่พบช่วงชั้น');
  var order = normalizeOrder_(Array.isArray(payload.announcementOrder) ? payload.announcementOrder.join(',') : payload.announcementOrder);
  var data = { competitionId: d.competitionId, divisionId: d.divisionId, educationLevelId: d.educationLevelId, announcementOrder: order.join(','),
    divisionAnnouncementOrder: toNum_(payload.divisionAnnouncementOrder, ''), showScore: toBool_(payload.showScore), showPhoto: toBool_(payload.showPhoto),
    soundEnabled: toBool_(payload.soundEnabled), animationEnabled: toBool_(payload.animationEnabled), accessMode: getSetting_('ceremonyAccessMode') || 'public',
    status: 'active', updatedAt: nowIso_() };
  var cur = rowsOf_('CeremonySettings').filter(function (r) { return r.divisionId === d.divisionId; })[0];
  var res;
  if (cur) res = updateById_('CeremonySettings', cur.ceremonyId, data);
  else { data.ceremonyId = uuid_(); insertRow_('CeremonySettings', data); res = { before: '', after: data }; }
  logAudit_(ctx, 'UPDATE_CEREMONY_SETTINGS', 'CeremonySettings', d.divisionId, res.before, res.after, '');
  return ceremonySettingsFor_(d.divisionId);
}

/** ลิงก์เฉพาะกิจสำหรับเวที (แสดง Token ครั้งเดียว) — payload: { label, expiresHours } */
function api_generateCeremonyToken(payload, ctx) {
  var hours = Math.min(24 * 14, Math.max(1, toNum_(payload.expiresHours, 24)));
  var token = randomToken_();
  var t = { id: uuid_(), hash: sha256Hex_(token), label: cleanText_(payload.label, 80) || 'เวทีประกาศรางวัล', createdAt: nowIso_(), expiresAt: toIso_(new Date(Date.now() + hours * 3600000)) };
  var list = ceremonyTokens_().filter(function (x) { return new Date(x.expiresAt) > new Date(); });   // ล้างที่หมดอายุ
  list.push(t);
  PropertiesService.getScriptProperties().setProperty(CEREMONY_TOKENS_KEY, JSON.stringify(list.slice(-20)));
  logAudit_(ctx, 'GENERATE_CEREMONY_TOKEN', 'Ceremony', t.id, '', { label: t.label, expiresAt: t.expiresAt }, '');
  return { id: t.id, token: token, expiresAt: t.expiresAt, path: 'award-ceremony.html?ct=' + token };
}

/** payload: { id? } — ไม่ระบุ id = ยกเลิกทั้งหมด */
function api_revokeCeremonyToken(payload, ctx) {
  var list = ceremonyTokens_();
  var keep = payload && payload.id ? list.filter(function (t) { return t.id !== payload.id; }) : [];
  PropertiesService.getScriptProperties().setProperty(CEREMONY_TOKENS_KEY, JSON.stringify(keep));
  logAudit_(ctx, 'REVOKE_CEREMONY_TOKEN', 'Ceremony', payload && payload.id || 'all', '', { remaining: keep.length }, '');
  return { revoked: list.length - keep.length };
}
