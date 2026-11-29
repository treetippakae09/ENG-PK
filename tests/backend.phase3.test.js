// Phase 3: Admin management — รันต่อจาก backend.phase2.test.js
print('--- Phase 3 ---');
// เปิดโมดูลกลับ (phase 2 test ปิดไว้) และกลับเป็นรอตรวจสอบ
['module_registration', 'module_participants'].forEach(function (k) { upsertByField_('Settings', 'key', k, { key: k, value: 'TRUE' }); });
upsertByField_('Settings', 'key', 'registrationAutoConfirm', { key: 'registrationAutoConfirm', value: 'FALSE' });
upsertByField_('Settings', 'key', 'participantDisclosure', { key: 'participantDisclosure', value: 'full' });
resetTableCache_();
var AT = call('adminLogin', { username: 'admin', password: 'Xmas2026pk' }).data.token;
var A = function (action, payload) { return call(action, payload || {}, AT); };
var lvl = {}; rowsOf_('EducationLevels').forEach(function (l) { lvl[l.nameEN] = l.educationLevelId; });
var day = function (d) { return toIso_(new Date(Date.now() + d * 86400000)); };

// ---------- Competitions ----------
assert(call('createCompetition', { competition: { nameTH: 'x' } }).errorCode === 'UNAUTHORIZED', 'createCompetition requires admin');
var bad = A('createCompetition', { competition: { nameTH: '', competitionType: 'team', minMembers: 3, maxMembers: 2 }, divisions: [] });
assert(bad.errorCode === 'VALIDATION_ERROR' && bad.data.errors.length >= 3, 'competition validation collects errors: ' + (bad.data && bad.data.errors.join(' | ')));
var both = A('createCompetition', {
  competition: { competitionCode: 'c-10', nameTH: '[ทดสอบ] วาดภาพทีม', competitionType: 'team', minMembers: 2, maxMembers: 4, status: 'published', category: 'ศิลปะ' },
  divisions: [
    { educationLevelId: lvl['Lower Secondary'], maxEntries: 3, registrationStart: day(-1), registrationEnd: day(5), competitionStart: day(6), allowMixedGrades: true, allowMixedClassrooms: false },
    { educationLevelId: lvl['Upper Secondary'], maxEntries: 2, registrationStart: day(-1), registrationEnd: day(5), allowMixedGrades: false, allowMixedClassrooms: false }
  ]
});
assert(both.success && both.data.divisions.length === 2 && both.data.competitionCode === 'C-10', 'one competition with two divisions (ม.ต้น + ม.ปลาย), code upper-cased');
var lower = both.data.divisions.filter(function (d) { return d.educationLevelId === lvl['Lower Secondary']; })[0];
var upper = both.data.divisions.filter(function (d) { return d.educationLevelId === lvl['Upper Secondary']; })[0];
assert(lower.eligibility.allowMixedGrades && lower.eligibility.allowMixedClassrooms, 'mixed grades forces mixed classrooms ON');
assert(!upper.eligibility.allowMixedGrades && !upper.eligibility.allowMixedClassrooms && upper.eligibility.allowMixedEducationLevels === false, 'default mode C, never mixed education levels');
assert(A('createCompetition', { competition: { competitionCode: 'C-10', nameTH: 'ซ้ำ', competitionType: 'individual' }, divisions: [{ educationLevelId: lvl['Lower Secondary'] }] }).errorCode === 'VALIDATION_ERROR', 'duplicate competition code rejected');
assert(A('createCompetition', { competition: { nameTH: 'ซ้ำช่วงชั้น', competitionType: 'individual' }, divisions: [{ educationLevelId: lvl['Lower Secondary'] }, { educationLevelId: lvl['Lower Secondary'] }] }).errorCode === 'VALIDATION_ERROR', 'duplicate education level in one competition rejected');
assert(A('createCompetition', { competition: { nameTH: 'วันผิด', competitionType: 'individual' }, divisions: [{ educationLevelId: lvl['Lower Secondary'], registrationStart: day(5), registrationEnd: day(1) }] }).errorCode === 'VALIDATION_ERROR', 'registration end before start rejected');
var ind = A('createCompetition', { competition: { nameTH: '[ทดสอบ] เดี่ยว', competitionType: 'individual', allowMixedGrades: true }, divisions: [{ educationLevelId: lvl['Lower Secondary'], allowMixedGrades: true }] });
assert(ind.success && ind.data.competitionType === 'individual' && !ind.data.divisions[0].eligibility.allowMixedGrades, 'mix settings ignored for individual competitions');
assert(ind.data.status === 'draft' && !call('getPublicCompetitions', {}, null, 'GET').data.some(function (c) { return c.competitionId === ind.data.competitionId; }), 'draft competitions hidden from public');

// register into the new competition then try edits
resetTableCache_();
var room = function (n) { return rowsOf_('Classrooms').filter(function (r) { return r.classroomName === n; })[0].classroomId; };
var grade = function (n) { return rowsOf_('GradeLevels').filter(function (r) { return r.gradeName === n.split('/')[0]; })[0].gradeId; };
var M = function (name, cls) { return { studentName: name, gradeId: grade(cls), classroomId: room(cls) }; };
var reg1 = call('submitRegistration', { divisionId: lower.divisionId, teamName: 'Painters', contactName: 'ครู', members: [M('ด.ญ.ศิลป์ หนึ่ง', 'ม.1/1'), M('ด.ญ.ศิลป์ สอง', 'ม.3/2')] });
assert(reg1.success, 'public registration into admin-created competition (mode A)');
assert(A('updateCompetition', { competitionId: both.data.competitionId, competition: Object.assign({}, both.data, { competitionType: 'individual' }), divisions: [] }).errorCode === 'VALIDATION_ERROR', 'cannot change team→individual after registrations');
assert(A('updateCompetition', { competitionId: both.data.competitionId, competition: both.data, divisions: [Object.assign({}, lower, { maxEntries: 0 })] }).errorCode === 'VALIDATION_ERROR', 'cannot set capacity below 1 / below current entries');
var upd = A('updateCompetitionEligibility', { divisionId: upper.divisionId, allowMixedGrades: false, allowMixedClassrooms: true });
assert(upd.success && upd.data.version === 2 && upd.data.eligibility.allowMixedClassrooms, 'eligibility change creates version 2');
assert(rowsOf_('CompetitionEligibility').filter(function (e) { return e.divisionId === upper.divisionId; }).length === 2, 'old eligibility version kept');
var arch = A('archiveCompetition', { competitionId: ind.data.competitionId, reason: 'test' });
assert(arch.success && A('getAdminCompetitions').data.every(function (c) { return c.competitionId !== ind.data.competitionId; }) &&
  A('getAdminCompetitions', { includeArchived: true }).data.some(function (c) { return c.competitionId === ind.data.competitionId; }), 'archive hides but keeps competition');

// ---------- Registrations admin ----------
var list = A('getAdminRegistrations', { competitionId: both.data.competitionId });
assert(list.success && list.data.items.length === 1 && list.data.items[0].contactName === 'ครู', 'admin sees registrations incl. contact info');
var rid = reg1.data.registration && list.data.items[0].registrationId;
var item = list.data.items[0];
assert(A('updateRegistration', { registrationId: rid, status: 'needs_fix' }).errorCode === 'VALIDATION_ERROR', 'needs_fix requires a note');
var nf = A('updateRegistration', { registrationId: rid, status: 'needs_fix', statusNote: 'กรุณาแก้ชื่อทีม' });
assert(nf.success && nf.data.status === 'needs_fix', 'set needs_fix with note');
var st = call('checkRegistrationStatus', { registrationCode: item.registrationCode, studentName: 'ศิลป์ หนึ่ง' });
assert(st.success && st.data.statusNote === 'กรุณาแก้ชื่อทีม', 'applicant sees admin note');
assert(A('updateRegistration', { registrationId: rid, teamName: 'New' }).errorCode === 'VALIDATION_ERROR', 'structural edit requires reason');
var rp = A('replaceParticipant', { registrationId: rid, participantId: item.members[1].participantId, studentName: 'ด.ช.ตัวแทน ใหม่', gradeId: grade('ม.2/1'), classroomId: room('ม.2/1'), reason: 'ป่วย' });
if (!rp.success) print('   replace error: ' + rp.message);
assert(rp.success && rp.data.members[1].studentName === 'ด.ช.ตัวแทน ใหม่' && rp.data.members[0].participantId === item.members[0].participantId, 'replace participant keeps other member');
resetTableCache_();
assert(rowsOf_('Participants').some(function (p) { return p.participantId === item.members[1].participantId && p.status === 'replaced'; }), 'replaced participant kept as history');
var badRp = A('replaceParticipant', { registrationId: rid, participantId: rp.data.members[1].participantId, studentName: 'นายม.ปลาย ผิด', gradeId: grade('ม.4/1'), classroomId: room('ม.4/1'), reason: 'x' });
assert(badRp.errorCode === 'VALIDATION_ERROR' && badRp.message.indexOf('ช่วงชั้น') >= 0, 'replacement violating eligibility rejected: ' + badRp.message);
var mv = A('updateRegistration', { registrationId: rid, divisionId: upper.divisionId, reason: 'ย้าย' });
assert(mv.errorCode === 'VALIDATION_ERROR', 'moving lower-level team to upper division rejected');
var conf = A('updateRegistration', { registrationId: rid, status: 'confirmed' });
assert(conf.success && conf.data.status === 'confirmed', 'confirm registration');
var created = A('adminCreateRegistration', { divisionId: lower.divisionId, teamName: 'Admin Team', contactName: 'ครูแอดมิน', members: [M('ด.ช.แอด หนึ่ง', 'ม.2/2'), M('ด.ช.แอด สอง', 'ม.2/1')] });
assert(created.success && created.data.status === 'confirmed', 'admin adds registration (confirmed by default)');
var r3 = A('adminCreateRegistration', { divisionId: lower.divisionId, teamName: 'Third', contactName: 'ครู', members: [M('ด.ญ.สาม หนึ่ง', 'ม.1/2'), M('ด.ญ.สาม สอง', 'ม.1/2')] });
assert(r3.success && A('adminCreateRegistration', { divisionId: lower.divisionId, teamName: 'Fourth', contactName: 'ครู', members: [M('ด.ญ.สี่ หนึ่ง', 'ม.1/2'), M('ด.ญ.สี่ สอง', 'ม.1/2')] }).errorCode === 'FULL', 'admin add still respects capacity');
var bulk = A('bulkUpdateRegistrations', { registrationIds: [r3.data.registrationId, 'nope'], status: 'cancelled', reason: 'test' });
assert(bulk.success && bulk.data.updated === 1 && bulk.data.failed.length === 1, 'bulk update reports partial failures');
var restore = A('updateRegistration', { registrationId: r3.data.registrationId, status: 'confirmed' });
assert(restore.success, 'restore cancelled registration re-checks capacity (ok: slot free)');
// duplicate report: create grade mismatch by admin with same name in another competition
A('adminCreateRegistration', { divisionId: 'sample-comp-S1-L', contactName: 'ครู', members: [M('ด.ช.แอด หนึ่ง', 'ม.3/1')] });
var dup = A('getDuplicateReport');
assert(dup.success && dup.data.issues.some(function (i) { return i.type === 'grade_mismatch'; }), 'duplicate report flags same name with different grade');

// ---------- Announcements ----------
assert(A('createAnnouncement', { announcement: { title: '', showInCalendar: true } }).errorCode === 'VALIDATION_ERROR', 'announcement validation');
var an = A('createAnnouncement', { announcement: { title: 'ข่าวทดสอบ', category: 'special', showInCalendar: true, eventStart: day(3), eventEnd: day(3), isPinned: true, imageUrl: 'javascript:alert(1)' } });
assert(an.errorCode === 'VALIDATION_ERROR', 'non-https image url rejected');
an = A('createAnnouncement', { announcement: { title: 'ข่าวทดสอบ', category: 'special', showInCalendar: true, eventStart: day(3), eventEnd: day(3), isPinned: true } });
assert(an.success && call('getPublicAnnouncements', {}, null, 'GET').data[0].announcementId === an.data.announcementId, 'pinned announcement appears first publicly');
var hidden = A('updateAnnouncement', { announcementId: an.data.announcementId, status: 'hidden' });
assert(hidden.success && !call('getPublicAnnouncements', {}, null, 'GET').data.some(function (a) { return a.announcementId === an.data.announcementId; }), 'hidden announcement not public');
assert(call('getPublicCalendar', {}, null, 'GET').data.events.some(function (e) { return e.sourceId === an.data.announcementId; }), 'hiding news keeps its calendar history');
A('updateAnnouncement', { announcementId: an.data.announcementId, status: 'deleted' });
assert(!call('getPublicCalendar', {}, null, 'GET').data.events.some(function (e) { return e.sourceId === an.data.announcementId; }), 'soft-deleted news removed from calendar');

// ---------- Calendar ----------
var ev = A('createCalendarEvent', { event: { title: 'ประชุมกรรมการ', eventStart: day(2), eventType: 'special' } });
assert(ev.success && call('getPublicCalendar', {}, null, 'GET').data.events.some(function (e) { return e.eventId === ev.data.eventId; }), 'manual calendar event public');
var cal = A('getAdminCalendar');
var gen = cal.data.generated.filter(function (e) { return e.sourceId === lower.divisionId && e.eventType === 'registration'; })[0];
assert(cal.success && gen, 'admin sees generated division events');
A('updateCalendarEvent', { sourceType: 'division', sourceId: lower.divisionId, eventType: 'registration', hidden: true });
assert(!call('getPublicCalendar', {}, null, 'GET').data.events.some(function (e) { return e.sourceId === lower.divisionId && e.eventType === 'registration'; }), 'hide generated event');
assert(A('getAdminCalendar').data.generated.filter(function (e) { return e.sourceId === lower.divisionId && e.eventType === 'registration'; })[0].hidden, 'admin still sees hidden generated event');
A('updateCalendarEvent', { sourceType: 'division', sourceId: lower.divisionId, eventType: 'registration', hidden: false });
var back = call('getPublicCalendar', {}, null, 'GET').data.events.filter(function (e) { return e.sourceId === lower.divisionId && e.eventType === 'registration'; })[0];
assert(back && back.title.indexOf('เปิดรับสมัคร') === 0, 'un-hide restores generated event with original title');

// ---------- Uploads ----------
_props.FOLDER_ANNOUNCEMENTS = 'folder-ann';
var png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
var up = A('uploadImage', { purpose: 'announcements', fileName: 'a.png', mimeType: 'image/png', base64: png });
assert(up.success && /^https:\/\/lh3\.googleusercontent\.com\/d\//.test(up.data.url) && MOCK_FILES[MOCK_FILES.length - 1].sharing === 'ANYONE_WITH_LINK:VIEW', 'image upload to Drive returns public URL');
assert(A('uploadImage', { purpose: 'announcements', fileName: 'a.jpg', mimeType: 'image/jpeg', base64: png }).errorCode === 'UNSUPPORTED_FILE', 'mime/content mismatch rejected');
assert(A('uploadImage', { purpose: 'announcements', fileName: 'x.exe', mimeType: 'application/x-msdownload', base64: png }).errorCode === 'UNSUPPORTED_FILE', 'disallowed type rejected');

// ---------- Results ----------
var ed = A('getResultsEditor', { divisionId: lower.divisionId });
assert(ed.success && ed.data.awardTypes.length === 5 && ed.data.state.status === 'none', 'default award types created');
var candIds = ed.data.candidates.map(function (c) { return c.registrationId; });
assert(candIds.length === 3, 'only confirmed registrations are candidates: ' + candIds.length);
var T = {}; ed.data.awardTypes.forEach(function (t) { T[t.awardRank] = t.awardTypeId; });
assert(A('saveResultDraft', { divisionId: lower.divisionId, entries: [{ awardTypeId: T[1], registrationId: candIds[0] }, { awardTypeId: T[2], registrationId: candIds[0] }] }).errorCode === 'VALIDATION_ERROR', 'same entry in two exclusive awards rejected');
assert(A('saveResultDraft', { divisionId: lower.divisionId, entries: [{ awardTypeId: T[1], registrationId: 'sample-x' }] }).errorCode === 'VALIDATION_ERROR', 'non-registered winner rejected');
var otherDivReg = rowsOf_('Registrations').filter(function (r) { return r.divisionId === 'sample-comp-S1-L'; })[0].registrationId;
assert(A('saveResultDraft', { divisionId: lower.divisionId, entries: [{ awardTypeId: T[1], registrationId: otherDivReg }] }).errorCode === 'VALIDATION_ERROR', 'winner from another division rejected');
var dr = A('saveResultDraft', { divisionId: lower.divisionId,
  awardTypes: [{ tempId: 'n1', awardNameTH: 'Best Teamwork', awardRank: 91, maxRecipients: 1, allowDuplicateRecipient: true }],
  entries: [{ awardTypeId: T[1], registrationId: candIds[0], score: 95 }, { awardTypeId: T[2], registrationId: candIds[1] }, { awardTypeId: 'n1', registrationId: candIds[0] }] });
assert(dr.success && dr.data.state.status === 'draft' && dr.data.entries.length === 3 && dr.data.awardTypes.length === 6, 'draft saved with custom special award (duplicate allowed)');
var dr2 = A('saveResultDraft', { divisionId: lower.divisionId, entries: [{ awardTypeId: T[1], registrationId: candIds[0], score: 95 }, { awardTypeId: T[2], registrationId: candIds[1] }, { awardTypeId: T[3], registrationId: candIds[2] }] });
resetTableCache_();
assert(dr2.success && rowsOf_('Results').filter(function (r) { return r.divisionId === lower.divisionId && r.publishStatus === 'void'; }).length === 3, 'resaving draft voids old rows (no delete)');
assert(A('publishResults', { divisionId: lower.divisionId }).errorCode === 'INVALID_STATE', 'cannot publish a draft');
assert(!call('getPublishedResults', {}, null, 'GET').data.competitions.some(function (c) { return c.competitionId === both.data.competitionId; }), 'draft not public');
var fin = A('finalizeResultsByDivision', { divisionId: lower.divisionId });
assert(fin.success && fin.data.state.status === 'finalized', 'finalize');
assert(A('saveResultDraft', { divisionId: lower.divisionId, entries: [] }).errorCode === 'RESULT_LOCKED', 'finalized results locked');
assert(A('enableCeremonyResults', { divisionId: lower.divisionId }).data.state.status === 'ceremony_ready', 'ceremony ready');
var pub = A('publishResults', { divisionId: lower.divisionId });
assert(pub.success && pub.data.state.status === 'published', 'publish');
var pr = call('getPublishedResults', { competitionId: both.data.competitionId }, null, 'GET').data;
var champ = pr.competitions[0].divisions[0].awards[0];
assert(champ.awardRank === 1 && champ.winners[0].teamName === 'Painters' && champ.winners[0].members.length === 2 && champ.winners[0].score === null, 'public results show podium with team members, no score by default');
assert(JSON.stringify(pr).indexOf('contact') < 0 && JSON.stringify(pr).indexOf('registrationId') < 0, 'public results leak no contact/registration ids');
// edit registration after publish → needs acknowledgement → flagged for review
var winnerReg = candIds[0];
var wr = A('getAdminRegistrations', { competitionId: both.data.competitionId }).data.items.filter(function (r) { return r.registrationId === winnerReg; })[0];
assert(wr.hasLockedResult, 'admin list flags registrations with confirmed results');
assert(A('updateRegistration', { registrationId: winnerReg, teamName: 'Renamed', reason: 'แก้ชื่อ' }).errorCode === 'RESULT_EXISTS', 'editing winner requires acknowledgement');
var ack = A('updateRegistration', { registrationId: winnerReg, teamName: 'Renamed', reason: 'แก้ชื่อ', acknowledgeResults: true });
assert(ack.success && A('getResultsEditor', { divisionId: lower.divisionId }).data.state.needsReview, 'acknowledged edit marks results as needs review');
assert(A('enableCeremonyResults', { divisionId: lower.divisionId }).errorCode !== undefined, 'needs-review results cannot go (back) to ceremony');
var ro = A('reopenResults', { divisionId: lower.divisionId, reason: 'ตรวจใหม่' });
assert(ro.success && ro.data.state.status === 'draft' && ro.data.state.version === 2 && ro.data.entries.length === 3, 'reopen creates version 2 draft copy');
assert(!call('getPublishedResults', { competitionId: both.data.competitionId }, null, 'GET').data.competitions.length, 'reopened results removed from public until republished');
A('finalizeResultsByDivision', { divisionId: lower.divisionId });
A('publishResults', { divisionId: lower.divisionId });
assert(call('getResultsByDivision', { divisionId: lower.divisionId }, null, 'GET').data.competitions[0].divisions[0].awards[0].winners[0].teamName === 'Renamed', 'republished v2 shows updated team name');
upsertByField_('Settings', 'key', 'showScoresPublic', { key: 'showScoresPublic', value: 'TRUE' });
assert(call('getResultsByDivision', { divisionId: lower.divisionId }, null, 'GET').data.competitions[0].divisions[0].awards[0].winners[0].score === 95, 'score shown when showScoresPublic on');
var ov = A('getResultsOverview');
assert(ov.success && ov.data.some(function (c) { return c.divisions.some(function (d) { return d.divisionId === lower.divisionId && d.status === 'published' && d.version === 2; }); }), 'results overview shows published v2');
print(FAILS ? FAILS + ' FAILURES' : 'ALL PASSED (incl. Phase 3)');
