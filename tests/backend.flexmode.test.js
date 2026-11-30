// Flex mode: แข่งแบบอิสระ (ไม่ต้องกรอกระดับชั้น) + การรับสมัครแบบต้องอยู่ชั้นเดียวกัน ห้องด้วยกัน / แบบยืดหยุ่น
// รันต่อจาก phase6 (ใช้ฐานข้อมูลจำลองเดียวกัน)
print('--- Flex registration modes ---');
resetTableCache_();
['module_registration', 'module_participants'].forEach(function (k) { upsertByField_('Settings', 'key', k, { key: k, value: 'TRUE' }); });
resetTableCache_();
var FT = call('adminLogin', { username: 'admin', password: 'Xmas2026pk' }).data.token;
var FA = function (action, payload) { return call(action, payload || {}, FT); };
var flv = {}; rowsOf_('EducationLevels').forEach(function (l) { flv[l.nameEN] = l.educationLevelId; });
var fday = function (d) { return toIso_(new Date(Date.now() + d * 86400000)); };
var froom = function (n) { return rowsOf_('Classrooms').filter(function (r) { return r.classroomName === n; })[0].classroomId; };
var fgrade = function (n) { return rowsOf_('GradeLevels').filter(function (r) { return r.gradeName === n.split('/')[0]; })[0].gradeId; };
var FM = function (name, cls) { return { studentName: name, gradeId: fgrade(cls), classroomId: froom(cls) }; };
var FN = function (name) { return { studentName: name }; };
var freg = function (div, members, team) { return call('submitRegistration', { divisionId: div, teamName: team || '', contactName: 'ครู อิสระ', members: members }); };
var openDiv = function (level, extra) {
  var d = { educationLevelId: flv[level], registrationStart: fday(-1), registrationEnd: fday(5) };
  for (var k in extra || {}) d[k] = extra[k];
  return d;
};

// ---------- แข่งแบบอิสระ (เดี่ยว) ----------
var free1 = FA('createCompetition', { competition: { nameTH: '[ทดสอบ] ร้องเพลงอิสระ', competitionType: 'individual', participantInfoMode: 'free', status: 'published', maxCompetitionsPerStudent: 2 },
  divisions: [openDiv('Upper Secondary', { maxEntriesPerClassroom: 1, allowedGradeIds: [fgrade('ม.6/1')] })] });
assert(free1.success && free1.data.participantInfoMode === 'free', 'create free-mode competition');
var fd1 = free1.data.divisions[0];
assert(fd1.allowedGradeIds.length === 0 && !fd1.maxEntriesPerClassroom, 'free mode ignores grade list and per-classroom limit');
var pub = call('getPublicCompetitions', {}, null, 'GET').data.filter(function (c) { return c.competitionId === free1.data.competitionId; })[0];
assert(pub && pub.participantInfoMode === 'free', 'public API exposes participantInfoMode');
var fr = freg(fd1.divisionId, [FN('นายอิสระ ไม่มีชั้น')]);
assert(fr.success && fr.data.registration.members[0].classroomName === '', 'free mode: name only, no grade/room required');
var fRegRow = rowsOf_('Registrations').filter(function (r) { return r.registrationCode === fr.data.registration.registrationCode; })[0];
var p1 = rowsOf_('Participants').filter(function (p) { return p.registrationId === fRegRow.registrationId; })[0];
assert(p1 && p1.gradeId === '' && p1.classroomId === '', 'free mode stores no grade/room');
assert(freg(fd1.divisionId, [FN('นายอิสระ คนที่สอง')]).success, 'free mode: per-classroom limit not applied');
assert(freg(fd1.divisionId, [FN('นาย อิสระ   ไม่มีชั้น')]).message.indexOf('สมัครรายการนี้แล้ว') >= 0, 'free mode: duplicate name in same competition rejected');
assert(freg(fd1.divisionId, [FN('ชื่อเดียว')]).message.indexOf('นามสกุล') >= 0, 'free mode still requires first + last name');
var lowerStudent = FM('นายอิสระ ม.ต้น', 'ม.2/1');
assert(freg(fd1.divisionId, [lowerStudent]).success, 'free mode: grade sent by client is ignored (no level check)');

// ---------- แข่งแบบอิสระ (ทีม) — ต่างชั้น/ต่างห้อง/ต่างช่วงชั้นได้ ----------
var free2 = FA('createCompetition', { competition: { nameTH: '[ทดสอบ] เต้นอิสระ', competitionType: 'team', minMembers: 2, maxMembers: 4, participantInfoMode: 'free', status: 'published' },
  divisions: [openDiv('Lower Secondary', { allowMixedGrades: false, allowMixedClassrooms: false })] });
assert(free2.success, 'create free-mode team competition');
var fd2 = free2.data.divisions[0].divisionId;
assert(freg(fd2, [FN('ด.ช.ทีม หนึ่ง'), FN('นายทีม สอง')], 'Free Team').success, 'free team: members without grade/room ok');
assert(freg(fd2, [FN('ด.ช.ทีม สาม'), FN('ด.ช.ทีม สาม')], 'Dup Team').message.indexOf('ชื่อซ้ำ') >= 0, 'free team: duplicate member name rejected');

// ---------- โควตาข้ามรายการ: อิสระ ↔ ต้องกรอกระดับชั้น (เทียบชื่อ) ----------
var graded = FA('createCompetition', { competition: { nameTH: '[ทดสอบ] คัดลายมือ', competitionType: 'individual', status: 'published', maxCompetitionsPerStudent: 1 },
  divisions: [openDiv('Upper Secondary')] });
var gd = graded.data.divisions[0].divisionId;
var q1 = freg(gd, [FM('นายอิสระ ไม่มีชั้น', 'ม.5/1')]);
assert(q1.errorCode === 'VALIDATION_ERROR' && q1.message.indexOf('ครบ 1 รายการ') >= 0, 'quota counts free-mode entry with same name: ' + q1.message);

// ---------- เปลี่ยนโหมด ----------
var back = FA('updateCompetition', { competitionId: free1.data.competitionId, competition: { nameTH: '[ทดสอบ] ร้องเพลงอิสระ', competitionType: 'individual', participantInfoMode: 'grade', status: 'published' }, divisions: [] });
assert(back.errorCode === 'VALIDATION_ERROR' && back.message.indexOf('แบบอิสระ') >= 0, 'cannot switch free → grade after entries exist');
var toFree = FA('updateCompetition', { competitionId: graded.data.competitionId, competition: { nameTH: '[ทดสอบ] คัดลายมือ', competitionType: 'individual', participantInfoMode: 'free', status: 'published', maxCompetitionsPerStudent: 1 }, divisions: [] });
assert(toFree.success && toFree.data.participantInfoMode === 'free', 'grade → free allowed');
var legacy = rowsOf_('Competitions').filter(function (c) { return c.competitionId === 'sample-comp-S1'; })[0];
assert(api_getAdminCompetitions({}).filter(function (c) { return c.competitionId === 'sample-comp-S1'; })[0].participantInfoMode === 'grade' && !legacy.participantInfoMode, 'old rows (empty) default to grade mode');

// ---------- รับสมัครแบบต้องอยู่ชั้นเดียวกัน ห้องด้วยกัน / แบบยืดหยุ่น ----------
var strictFlex = FA('createCompetition', { competition: { nameTH: '[ทดสอบ] ตอบปัญหา', competitionType: 'team', minMembers: 2, maxMembers: 3, status: 'published' },
  divisions: [openDiv('Lower Secondary', { allowMixedGrades: false, allowMixedClassrooms: false }), openDiv('Upper Secondary', { allowMixedGrades: true, allowMixedClassrooms: true })] });
var sDiv = strictFlex.data.divisions.filter(function (d) { return d.educationLevelId === flv['Lower Secondary']; })[0].divisionId;
var xDiv = strictFlex.data.divisions.filter(function (d) { return d.educationLevelId === flv['Upper Secondary']; })[0].divisionId;
assert(freg(sDiv, [FM('ด.ช.เคร่ง หนึ่ง', 'ม.1/1'), FM('ด.ช.เคร่ง สอง', 'ม.1/2')], 'S1').message.indexOf('ห้องเรียนเดียวกัน') >= 0, 'strict: different room rejected');
assert(freg(sDiv, [FM('ด.ช.เคร่ง หนึ่ง', 'ม.1/1'), FM('ด.ช.เคร่ง สอง', 'ม.2/1')], 'S2').errorCode === 'VALIDATION_ERROR', 'strict: different grade rejected');
assert(freg(sDiv, [FM('ด.ช.เคร่ง หนึ่ง', 'ม.1/1'), FM('ด.ช.เคร่ง สอง', 'ม.1/1')], 'S3').success, 'strict: same grade + same room ok');
assert(freg(xDiv, [FM('นายยืด หยุ่น', 'ม.4/1'), FM('นายยืด หยุ่นสอง', 'ม.6/2')], 'X1').success, 'flexible: different grade + room ok');
assert(freg(xDiv, [FM('นายยืด ข้ามช่วง', 'ม.4/1'), FM('ด.ช.ยืด ข้ามช่วง', 'ม.2/1')], 'X2').message.indexOf('ม.ต้น') >= 0, 'flexible still never mixes ม.ต้น/ม.ปลาย');

print(FAILS ? FAILS + ' FAILURES' : 'ALL PASSED (incl. flex modes)');
