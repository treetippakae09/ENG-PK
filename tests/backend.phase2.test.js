// Phase 2: รับสมัคร / ตรวจสถานะ / ประกาศรายชื่อ — รันต่อจาก backend.test.js (ใช้ฐานข้อมูลจำลองเดียวกัน)
print('--- Phase 2 ---');
seedSampleData();
resetTableCache_();
var room = function (n) { return rowsOf_('Classrooms').filter(function (r) { return r.classroomName === n; })[0].classroomId; };
var grade = function (n) { return rowsOf_('GradeLevels').filter(function (r) { return r.gradeName === n.split('/')[0]; })[0].gradeId; };
var M = function (name, cls) { return { studentName: name, gradeId: grade(cls), classroomId: room(cls) }; };
var reg = function (div, members, team, extra) {
  var p = { divisionId: div, teamName: team || '', contactName: 'ครู ทดสอบ', members: members };
  for (var k in extra || {}) p[k] = extra[k];
  return call('submitRegistration', p);
};
assert(rowsOf_('Registrations').filter(function (r) { return r.competitionId.indexOf('sample-') === 0; }).length === 6, 'sample registrations seeded through real API: ' + rowsOf_('Registrations').length);

var r1 = reg('sample-comp-S1-U', [M('นายใหม่ เอี่ยม', 'ม.6/2')]);
assert(r1.success && /^PK[A-Z0-9]{6}$/.test(r1.data.registration.registrationCode) && r1.data.registration.status === 'pending', 'individual registration ok, code ' + (r1.data && r1.data.registration.registrationCode));
assert(call('submitRegistration', {divisionId:'sample-comp-S1-U', members:[]}, null, 'GET').errorCode === 'METHOD_NOT_ALLOWED', 'registration over GET rejected');
assert(reg('sample-comp-S1-U', [M('นาย ใหม่   เอี่ยม', 'ม.6/2')]).errorCode === 'VALIDATION_ERROR', 'duplicate student (spacing/prefix-insensitive) rejected');
assert(reg('sample-comp-S1-U', [M('นายใหม่ เอี่ยม', 'ม.6/2'), M('นายสอง คน', 'ม.6/2')]).errorCode === 'VALIDATION_ERROR', 'individual with 2 people rejected');
assert(reg('sample-comp-S1-U', [M('ชื่อเดียว', 'ม.6/2')]).message.indexOf('นามสกุล') >= 0, 'requires first and last name');
assert(reg('sample-comp-S1-U', [M('นายม.ต้น มาผิด', 'ม.2/1')]).message.indexOf('ช่วงชั้น') >= 0, 'lower-secondary student rejected from upper division');
var badRoom = M('นายห้อง ผิด', 'ม.6/2'); badRoom.classroomId = room('ม.5/1');
assert(reg('sample-comp-S1-U', [badRoom]).errorCode === 'VALIDATION_ERROR', 'classroom not matching grade rejected');
// per-classroom limit = 2 on S1
reg('sample-comp-S1-L', [M('ด.ญ.หนึ่ง หนึ่งหนึ่ง', 'ม.1/1')]);
var full = reg('sample-comp-S1-L', [M('ด.ญ.สาม สามสาม', 'ม.1/1')]);
assert(full.errorCode === 'VALIDATION_ERROR' && full.message.indexOf('ม.1/1') >= 0, 'max entries per classroom enforced: ' + full.message);
// Mode C (S2): same classroom only
assert(reg('sample-comp-S2-U', [M('นายก ทีม', 'ม.4/1'), M('นายข ทีม', 'ม.4/1'), M('นายค ทีม', 'ม.4/2')], 'Mixed').message.indexOf('ห้องเรียนเดียวกัน') >= 0, 'mode C rejects mixed classrooms');
var c = reg('sample-comp-S2-U', [M('นายก ทีม', 'ม.4/1'), M('นายข ทีม', 'ม.4/1'), M('นายค ทีม', 'ม.4/1')], 'Room41');
assert(c.success, 'mode C same classroom ok');
assert(reg('sample-comp-S2-U', [M('นายง ทีม', 'ม.5/1'), M('นายจ ทีม', 'ม.5/1'), M('นายฉ ทีม', 'ม.5/1')], 'room41').message.indexOf('ชื่อทีม') >= 0, 'duplicate team name (case-insensitive) rejected');
assert(reg('sample-comp-S2-U', [M('นายง ทีม', 'ม.5/1'), M('นายจ ทีม', 'ม.5/1')], 'Two').message.indexOf('3–6') >= 0, 'team min members enforced');
assert(reg('sample-comp-S2-U', [M('นายง ทีม', 'ม.5/1'), M('นายจ ทีม', 'ม.5/1'), M('นายฉ ทีม', 'ม.5/1')], '').message.indexOf('ชื่อทีม') >= 0, 'team name required');
// Mode B (S3): same grade, mixed rooms
assert(reg('sample-comp-S3-U', [M('นายช บี', 'ม.5/1'), M('นายซ บี', 'ม.6/1')], 'Mixed grades').message.indexOf('ระดับชั้นเดียวกัน') >= 0, 'mode B rejects mixed grades');
assert(reg('sample-comp-S3-U', [M('นายช บี', 'ม.5/1'), M('นายซ บี', 'ม.5/3')], 'Grade5').success, 'mode B same grade mixed rooms ok');
// Mode A (S4): mixed grades within lower level; never across levels
assert(reg('sample-comp-S4-L', [M('ด.ช.เอ เอ', 'ม.1/1'), M('ด.ช.บี บี', 'ม.2/2'), M('ด.ช.ซี ซี', 'ม.3/1')], 'AllMix').success, 'mode A mixed grades and rooms ok');
assert(reg('sample-comp-S4-L', [M('ด.ช.ดี ดี', 'ม.1/1'), M('ด.ช.อี อี', 'ม.2/2'), M('นายเอฟ เอฟ', 'ม.4/1')], 'Cross').message.indexOf('ม.ต้น และ ม.ปลาย') >= 0, 'mode A still rejects mixing lower+upper');
// maxCompetitionsPerStudent = 2 on S4 (นับรายการที่สมัครไปแล้ว)
assert(reg('sample-comp-S1-L', [M('ด.ช.โควตา ทดสอบ', 'ม.2/1')]).success, 'quota student: 1st competition');
assert(reg('sample-comp-S2-L', [M('ด.ช.โควตา ทดสอบ', 'ม.2/1'), M('ด.ช.เพื่อน หนึ่ง', 'ม.2/1'), M('ด.ช.เพื่อน สอง', 'ม.2/1')], 'Quota Choir').success, 'quota student: 2nd competition');
var q = reg('sample-comp-S4-L', [M('ด.ช.โควตา ทดสอบ', 'ม.2/1'), M('ด.ช.เพื่อน สาม', 'ม.1/2'), M('ด.ช.เพื่อน สี่', 'ม.3/1')], 'Quota Tree');
assert(q.errorCode === 'VALIDATION_ERROR' && q.message.indexOf('ครบ 2 รายการ') >= 0, 'maxCompetitionsPerStudent enforced: ' + q.message);
// closed / upcoming
assert(reg('sample-comp-S6-L', [M('ด.ช.ปิด แล้ว', 'ม.1/1')]).errorCode === 'REGISTRATION_CLOSED', 'closed registration rejected');
assert(reg('sample-comp-S5-L', [M('ด.ช.ยัง ไม่เปิด', 'ม.1/1')]).errorCode === 'REGISTRATION_NOT_OPEN', 'not-yet-open registration rejected');
// capacity: S3-U max 6
var n = rowsOf_('Registrations').filter(function (r) { return r.divisionId === 'sample-comp-S3-U'; }).length;
for (var i = n; i < 6; i++) reg('sample-comp-S3-U', [M('นายเต็ม' + i + ' ทีม', 'ม.6/1'), M('นายเต็มบี' + i + ' ทีม', 'ม.6/2')], 'Fill' + i);
assert(reg('sample-comp-S3-U', [M('นายเกิน หนึ่ง', 'ม.6/3'), M('นายเกิน สอง', 'ม.6/3')], 'Over').errorCode === 'FULL', 'over capacity rejected (FULL)');
// idempotency
var key = 'idem-123';
var a1 = reg('sample-comp-S1-U', [M('นางสาวกดซ้ำ สองที', 'ม.4/2')], '', { idempotencyKey: key });
var a2 = reg('sample-comp-S1-U', [M('นางสาวกดซ้ำ สองที', 'ม.4/2')], '', { idempotencyKey: key });
assert(a1.success && a2.success && a2.data.duplicateRequest && a2.data.registration.registrationCode === a1.data.registration.registrationCode, 'double submit with same idempotency key returns same registration');
// formula injection on team name
var inj = reg('sample-comp-S2-L', [M('ด.ช.สูตร หนึ่ง', 'ม.2/1'), M('ด.ช.สูตร สอง', 'ม.2/1'), M('ด.ช.สูตร สาม', 'ม.2/1')], '=IMPORTXML("x")');
resetTableCache_();
assert(inj.success && MOCK_SS.sheets.Registrations.data.some(function (row) { return row.indexOf('=IMPORTXML("x")') >= 0; }), 'formula-like team name stored as text');
// status check
var code = r1.data.registration.registrationCode;
assert(call('checkRegistrationStatus', { registrationCode: code, studentName: 'นายใหม่ เอี่ยม' }, null, 'GET').errorCode === 'METHOD_NOT_ALLOWED', 'status check refuses GET (no PII in URL)');
var st = call('checkRegistrationStatus', { registrationCode: code.toLowerCase(), studentName: 'ใหม่  เอี่ยม' });
assert(st.success && st.data.statusLabel === 'รอตรวจสอบ' && st.data.members[0].classroomName === 'ม.6/2', 'status check by code + name');
assert(call('checkRegistrationStatus', { registrationCode: code, studentName: 'คนอื่น' }).errorCode === 'NOT_FOUND', 'status check wrong name rejected');
assert(!('contactPhone' in st.data), 'status check does not return phone');
// auto-confirm setting
upsertByField_('Settings', 'key', 'registrationAutoConfirm', { key: 'registrationAutoConfirm', value: 'TRUE' });
var ac = reg('sample-comp-S1-U', [M('นายยืนยัน อัตโนมัติ', 'ม.4/1')]);
assert(ac.success && ac.data.registration.status === 'confirmed', 'auto-confirm setting applied');
// public participants
var ov = call('getPublicParticipants', {}, null, 'GET');
assert(ov.success && ov.data.competitions.length === 7 && ov.data.competitions[0].divisions[0].entries === undefined, 'participants overview without names (6 sample + 1 from phase-1 test)');
var pp = call('getPublicParticipants', { competitionId: 'sample-comp-S4' }, null, 'GET').data;
var team = pp.competitions[0].divisions[0].entries.filter(function (e) { return e.teamName === 'AllMix'; })[0];
assert(team && team.isMixedGrades && team.isMixedClassrooms && team.memberCount === 3, 'mixed team flagged and counted once');
assert(pp.competitions[0].divisions[0].teamCount === pp.competitions[0].divisions[0].entryCount, 'team count = entries for team competitions');
var json = JSON.stringify(call('getPublicParticipants', { competitionId: 'sample-comp-S1' }, null, 'GET'));
assert(json.indexOf('0812345678') < 0 && json.indexOf('registrationCode') < 0 && json.indexOf('contact') < 0, 'no phone/contact/code leaked in public participants');
upsertByField_('Settings', 'key', 'participantDisclosure', { key: 'participantDisclosure', value: 'initial' });
var ini = call('getParticipantsByDivision', { divisionId: 'sample-comp-S1-U' }, null, 'GET').data.division.entries;
assert(ini.some(function (e) { return e.members[0].name === 'นายใหม่ อ.'; }) || ini.some(function (e) { return / [^\s]{1,2}\.$/.test(e.members[0].name); }), 'initial disclosure masks surname: ' + ini[0].members[0].name);
var lead = displayName_('สมหญิง เจริญ', 'initial');
assert(lead === 'สมหญิง เจ.', 'Thai leading vowel kept in initial: ' + lead);
upsertByField_('Settings', 'key', 'participantDisclosure', { key: 'participantDisclosure', value: 'hidden' });
var hid = call('getParticipantsByDivision', { divisionId: 'sample-comp-S1-U' }, null, 'GET').data.division;
assert(hid.entries.length === 0 && hid.entryCount > 0, 'hidden disclosure returns counts only');
upsertByField_('Settings', 'key', 'module_participants', { key: 'module_participants', value: 'FALSE' });
assert(call('getPublicParticipants', {}, null, 'GET').errorCode === 'MODULE_DISABLED', 'participants module can be disabled');
upsertByField_('Settings', 'key', 'module_registration', { key: 'module_registration', value: 'FALSE' });
assert(reg('sample-comp-S1-U', [M('นายปิด ระบบ', 'ม.4/1')]).errorCode === 'MODULE_DISABLED', 'registration module can be disabled');
var stats = call('getPublicStatistics', {}, null, 'GET').data;
assert(stats.teamCount > 0 && stats.individualParticipants > 0 && stats.openCompetitions === 5, 'statistics reflect registrations (open comps=' + stats.openCompetitions + ', 4 sample + 1 phase-1)');
print(FAILS ? FAILS + ' FAILURES' : 'ALL PASSED (incl. Phase 2)');
