// Phase 5: Live Award Ceremony — รันต่อจาก phase 4 (ผล Fashion Show ม.ต้น needs_review, ม.ปลาย finalized, ผลทั่วไป S1-L published, lower(C-10) published v2)
print('--- Phase 5 ---');
resetTableCache_();
var AT5 = call('adminLogin', { username: 'admin', password: 'Xmas2026pk' }).data.token;
var A5 = function (action, payload) { return call(action, payload || {}, AT5); };
var setS5 = function (k, v) { upsertByField_('Settings', 'key', k, { key: k, value: v }); resetTableCache_(); };
var P = function (payload) { return call('getCeremonyResults', payload || {}); };

assert(call('getCeremonyResults', {}, null, 'GET').errorCode === 'METHOD_NOT_ALLOWED', 'ceremony results POST only');
var r0 = P();
assert(r0.success, 'ceremony results load without login: ' + (r0.message || ''));
var ids = r0.data.divisions.map(function (d) { return d.divisionId; });
assert(ids.indexOf(FU) < 0, 'finalized-but-not-ceremony-ready division excluded');
assert(ids.indexOf(FL) < 0, 'needs_review division excluded (stale results never reach the stage)');
assert(ids.indexOf(lower.divisionId) >= 0, 'published division included');
// FU ถูกทำเครื่องหมาย needs_review ตอนปลดล็อกกรรมการใน phase 4 → เปิดแก้ไขแล้วยืนยันผลใหม่
A5('reopenResults', { divisionId: FU, reason: 'ตรวจใหม่หลังกรรมการส่งใหม่' });
var refin = A5('finalizeFashionRanking', { divisionId: FU, enableCeremony: true });
assert(refin.success && refin.data.results.status === 'ceremony_ready', 'upper re-finalized after review → ceremony ready: ' + (refin.message || ''));
var r1 = P();
var fu = r1.data.divisions.filter(function (d) { return d.divisionId === FU; })[0];
assert(fu && fu.resultStatus === 'ceremony_ready', 'ceremony_ready division appears (not yet public on website)');
assert(!call('getPublishedResults', {}, null, 'GET').data.competitions.some(function (c) { return c.divisions.some(function (d) { return d.divisionId === FU; }); }), 'ceremony-ready results still hidden from public results page');
assert(fu.awards[0].group === '1' || fu.awards.some(function (a) { return a.group === '1'; }), 'award groups provided (1/2/3/honorable/special)');
var w = fu.awards.filter(function (a) { return a.group === '1'; })[0].winners[0];
assert(w.members.length === 1 && w.score === undefined && JSON.stringify(r1.data).indexOf('registrationId') < 0 && JSON.stringify(r1.data).indexOf('contact') < 0, 'winners without ids/contact; score hidden by default');
assert(JSON.stringify(fu.settings.announcementOrder) === JSON.stringify(['special', 'honorable', '3', '2', '1']), 'default order: special, honorable → 3 → 2 → 1');

// settings per division
assert(call('updateCeremonySettings', { divisionId: FU }).errorCode === 'UNAUTHORIZED', 'ceremony settings admin only');
var cs = A5('updateCeremonySettings', { divisionId: FU, announcementOrder: '1,2,3,honorable,bogus', showScore: true, showPhoto: true, soundEnabled: false, animationEnabled: true });
assert(unique_(['3', '1', '3', '2']).join() === '3,1,2', 'unique_ keeps original order for numeric strings');
assert(cs.success && JSON.stringify(cs.data.announcementOrder) === JSON.stringify(['special', '1', '2', '3', 'honorable']) && cs.data.soundEnabled === false, 'custom order normalized (invalid tokens dropped, specials first)');
var fu2 = P({ divisionIds: [FU] }).data.divisions;
assert(fu2.length === 1 && typeof fu2[0].awards.filter(function (a) { return a.group === '1'; })[0].winners[0].score === 'number', 'score shown when enabled; divisionIds filter works');
// fashion photo
var hok = C['นายแฟชั่น หก'];
updateById_('FashionContestants', hok.contestantId, { photoUrl: 'https://example.org/p.jpg' }); resetTableCache_();
var withPhoto = P({ divisionIds: [FU] }).data.divisions[0].awards.some(function (a) { return a.winners.some(function (x) { return x.photoUrl === 'https://example.org/p.jpg' && x.contestantNumber; }); });
assert(withPhoto, 'fashion contestant photo + number delivered to stage when showPhoto');
A5('updateCeremonySettings', { divisionId: FU, announcementOrder: 'honorable,3,2,1', showScore: false, showPhoto: false, soundEnabled: true, animationEnabled: true });
assert(!JSON.stringify(P({ divisionIds: [FU] }).data).match(/example\.org/), 'photo hidden when showPhoto off');

// token mode
setS5('ceremonyAccessMode', 'token');
assert(P().errorCode === 'CEREMONY_TOKEN_REQUIRED', 'token mode: no token rejected');
assert(P({ token: 'nope' }).errorCode === 'CEREMONY_TOKEN_INVALID', 'token mode: forged token rejected');
var gt = A5('generateCeremonyToken', { label: 'จอหลัก', expiresHours: 3 });
assert(gt.success && gt.data.path.indexOf('award-ceremony.html?ct=') === 0, 'ceremony link generated');
assert(_props.CEREMONY_TOKENS.indexOf(gt.data.token) < 0, 'only token hash stored');
var withTok = P({ token: gt.data.token });
assert(withTok.success && withTok.data.access.mode === 'token' && withTok.data.divisions.length >= 2, 'valid token loads ceremony results');
var list = JSON.parse(_props.CEREMONY_TOKENS); list[list.length - 1].expiresAt = toIso_(new Date(Date.now() - 1000)); _props.CEREMONY_TOKENS = JSON.stringify(list);
assert(P({ token: gt.data.token }).errorCode === 'CEREMONY_TOKEN_EXPIRED', 'expired ceremony token rejected');
var gt2 = A5('generateCeremonyToken', { label: 'สำรอง' }).data;
assert(A5('revokeCeremonyToken', { id: gt2.id }).data.revoked === 1 && P({ token: gt2.token }).errorCode === 'CEREMONY_TOKEN_INVALID', 'revoked token rejected');
var adm = A5('getCeremonySettings').data;
assert(adm.accessMode === 'token' && adm.divisions.some(function (d) { return d.divisionId === FL && d.needsReview && !d.ready; }), 'admin overview flags needs-review divisions as not ready');
setS5('ceremonyAccessMode', 'public');
setS5('module_ceremony', 'FALSE');
assert(P().errorCode === 'MODULE_DISABLED', 'ceremony module can be disabled');
setS5('module_ceremony', 'TRUE');
assert(call('getCeremonyResults', { token: 'x' }, null, 'POST').success, 'public mode ignores token');
print(FAILS ? FAILS + ' FAILURES' : 'ALL PASSED (incl. Phase 5)');
