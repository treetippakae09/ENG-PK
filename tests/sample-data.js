/**
 * ข้อมูลตัวอย่างสำหรับทดสอบ/Dev preview เท่านั้น — ห้ามรันกับฐานข้อมูลจริง
 * ทุกรายการขึ้นต้นด้วย "[ตัวอย่าง]" และไม่ใช่ข้อมูลจริงของโรงเรียน
 * ใช้กับ tests/gas-mock.js (ไม่ได้ถูกคัดลอกไปที่ Apps Script)
 */
function seedSampleData() {
  if (_props.SAMPLE_SEEDED === 'true') return;
  resetTableCache_();
  var DAY = 86400000, now = Date.now();
  var at = function (days, hour) { var d = new Date(now + days * DAY); if (hour !== undefined) d.setUTCHours(hour - 7, 0, 0, 0); return toIso_(d); };
  var lv = {}; rowsOf_('EducationLevels').forEach(function (l) { lv[l.nameEN] = l.educationLevelId; });
  var gr = {}; rowsOf_('GradeLevels').forEach(function (g) { gr[g.gradeName] = g.gradeId; });
  var ts = nowIso_();

  var comps = [
    { id: 'S1', nameTH: '[ตัวอย่าง] ร้องเพลงคริสต์มาสสากล', nameEN: 'Christmas Song Contest', category: 'ดนตรีและการแสดง', type: 'individual',
      levels: ['Lower Secondary', 'Upper Secondary'], max: 10, perRoom: 2, reg: [-1, 10], comp: [20, 21], loc: 'หอประชุม (ตัวอย่าง)' },
    { id: 'S2', nameTH: '[ตัวอย่าง] ประกวดร้องประสานเสียง', nameEN: 'Christmas Choir', category: 'ดนตรีและการแสดง', type: 'team',
      levels: ['Lower Secondary', 'Upper Secondary'], max: 8, min: 3, maxM: 6, mixG: false, mixR: false, reg: [-2, 8], comp: [20, 20] },
    { id: 'S3', nameTH: '[ตัวอย่าง] ตอบปัญหาภาษาอังกฤษ', nameEN: 'English Quiz Bowl', category: 'วิชาการ', type: 'team',
      levels: ['Upper Secondary'], max: 6, min: 2, maxM: 3, mixG: false, mixR: true, reg: [-1, 6], comp: [19, 19] },
    { id: 'S4', nameTH: '[ตัวอย่าง] ตกแต่งต้นคริสต์มาส', nameEN: 'Christmas Tree Decoration', category: 'ศิลปะ', type: 'team',
      levels: ['Lower Secondary'], max: 5, min: 3, maxM: 5, mixG: true, mixR: true, reg: [-3, 7], comp: [21, 21], perStudent: 2 },
    { id: 'S5', nameTH: '[ตัวอย่าง] World Culture Fashion Show', nameEN: 'World Culture Fashion Show', category: 'การแสดง', type: 'individual',
      levels: ['Lower Secondary', 'Upper Secondary'], max: 15, reg: [3, 12], comp: [25, 25] },
    { id: 'S6', nameTH: '[ตัวอย่าง] วาดภาพการ์ดอวยพร', nameEN: 'Greeting Card Drawing', category: 'ศิลปะ', type: 'individual',
      levels: ['Lower Secondary', 'Upper Secondary'], max: 20, reg: [-10, -1], comp: [5, 5] }
  ];
  comps.forEach(function (c, i) {
    var cid = 'sample-comp-' + c.id;
    insertRow_('Competitions', { competitionId: cid, nameTH: c.nameTH, nameEN: c.nameEN, category: c.category, competitionType: c.type,
      minMembers: c.min || '', maxMembers: c.maxM || '', rules: 'กติกาตัวอย่างสำหรับทดสอบระบบ\n1. ส่งชื่อภายในเวลาที่กำหนด\n2. แต่งกายตามธีมคริสต์มาส\n3. ผลการตัดสินของกรรมการถือเป็นที่สิ้นสุด',
      coordinator: 'ครูผู้รับผิดชอบ (ตัวอย่าง)', contactInfo: 'ห้องกิจกรรม (ตัวอย่าง)', maxCompetitionsPerStudent: c.perStudent || '',
      status: 'published', sortOrder: i + 1, createdAt: ts, updatedAt: ts });
    c.levels.forEach(function (name) {
      var did = cid + '-' + (name === 'Lower Secondary' ? 'L' : 'U');
      insertRow_('CompetitionDivisions', { divisionId: did, competitionId: cid, educationLevelId: lv[name], allowedGradeIds: '[]',
        maxEntries: c.max, maxEntriesPerClassroom: c.perRoom || '', registrationStart: at(c.reg[0], 8), registrationEnd: at(c.reg[1], 16),
        competitionStart: at(c.comp[0], 9), competitionEnd: at(c.comp[1], 12), location: c.loc || 'ลานกิจกรรม (ตัวอย่าง)', rulesOverride: '', status: 'active' });
      if (c.type === 'team') {
        insertRow_('CompetitionEligibility', { eligibilityId: uuid_(), competitionId: cid, divisionId: did, allowMixedGrades: c.mixG,
          allowMixedClassrooms: c.mixR, allowMixedEducationLevels: false, minMembers: c.min, maxMembers: c.maxM, version: 1, updatedAt: ts });
      }
    });
  });

  var anns = [
    ['เปิดรับสมัครการแข่งขัน PK Christmas 2026 (ตัวอย่าง)', 'registration', true, -2, 8, -1],
    ['ประกาศกำหนดการแข่งขันร้องประสานเสียง (ตัวอย่าง)', 'schedule', false, -1, 20, 20],
    ['เชิญชวนร่วมชม World Culture Fashion Show (ตัวอย่าง)', 'special', false, 0, 25, 25],
    ['พิธีประกาศรางวัลและมอบเกียรติบัตร (ตัวอย่าง)', 'results', false, 0, 26, 26]
  ];
  anns.forEach(function (a, i) {
    insertRow_('Announcements', { announcementId: 'sample-ann-' + i, title: a[0], description: 'ข่าวตัวอย่างสำหรับทดสอบการแสดงผล ไม่ใช่ประกาศจริงของโรงเรียน รายละเอียดเพิ่มเติมจะอัปเดตโดยผู้จัดงาน',
      category: a[1], imageUrl: '', attachmentUrl: '', publishStart: at(a[3]), publishEnd: at(40), eventStart: at(a[4], 9), eventEnd: at(a[5], 15),
      location: 'โรงเรียน (ตัวอย่าง)', showInCalendar: true, calendarColor: '', isPinned: a[2], sortOrder: i, status: 'active', createdAt: ts, updatedAt: ts });
  });
  insertRow_('Calendar', { eventId: 'sample-cal-1', sourceType: 'manual', sourceId: '', title: 'ซ้อมใหญ่พิธีเปิดงาน (ตัวอย่าง)', description: 'กิจกรรมที่แอดมินเพิ่มเอง',
    eventStart: at(0, 7), eventEnd: at(0, 23), location: 'หอประชุม (ตัวอย่าง)', eventType: 'special', color: '', status: 'active' });

  var room = function (n) { return rowsOf_('Classrooms').filter(function (r) { return r.classroomName === n; })[0].classroomId; };
  var g = function (n) { return gr[n.split('/')[0]]; };
  var m = function (name, cls) { return { studentName: name, gradeId: g(cls), classroomId: room(cls) }; };
  var submit = function (div, members, team) {
    resetTableCache_();
    api_submitRegistration({ divisionId: div, teamName: team || '', contactName: 'ครูที่ปรึกษา (ตัวอย่าง)', contactPhone: '0812345678', members: members }, {});
  };
  submit('sample-comp-S1-L', [m('เด็กหญิงตัวอย่าง หนึ่ง', 'ม.1/1')]);
  submit('sample-comp-S1-L', [m('เด็กชายทดสอบ ระบบดี', 'ม.2/2')]);
  submit('sample-comp-S1-U', [m('นางสาวสมมติ ใจดี', 'ม.5/1')]);
  submit('sample-comp-S2-L', [m('ด.ญ.ก ตัวอย่าง', 'ม.3/1'), m('ด.ญ.ข ตัวอย่าง', 'ม.3/1'), m('ด.ช.ค ตัวอย่าง', 'ม.3/1')], 'Jingle Stars (ตัวอย่าง)');
  submit('sample-comp-S3-U', [m('นายเอ ทดสอบ', 'ม.4/1'), m('นางสาวบี ทดสอบ', 'ม.4/3')], 'Quiz Elves (ตัวอย่าง)');
  submit('sample-comp-S4-L', [m('ด.ช.หนึ่ง ทดลอง', 'ม.1/2'), m('ด.ญ.สอง ทดลอง', 'ม.2/1'), m('ด.ญ.สาม ทดลอง', 'ม.3/2')], 'Snowflakes (ตัวอย่าง)');
  _props.SAMPLE_SEEDED = 'true';
  resetTableCache_();
}

/** ข้อมูลตัวอย่าง Fashion Show สำหรับ Dev server (Simple Mode, เปิดให้คะแนน) */
function seedFashionSample() {
  if (_props.FASHION_SAMPLE_SEEDED === 'true') return;
  resetTableCache_();
  var ctx = { actorId: 'dev-seed', actorType: 'system' };
  var lv = {}; rowsOf_('EducationLevels').forEach(function (l) { lv[l.nameEN] = l.educationLevelId; });
  var at = function (d) { return toIso_(new Date(Date.now() + d * 86400000)); };
  var comp = api_createCompetition({ competition: { nameTH: '[ตัวอย่าง] World Culture Fashion Show (ระบบกรรมการ)', nameEN: 'World Culture Fashion Show', competitionType: 'individual', status: 'published', category: 'การแสดง' },
    divisions: [{ educationLevelId: lv['Lower Secondary'], registrationStart: at(-3), registrationEnd: at(5) }, { educationLevelId: lv['Upper Secondary'], registrationStart: at(-3), registrationEnd: at(5) }] }, ctx);
  resetTableCache_();
  var room = function (n) { return rowsOf_('Classrooms').filter(function (r) { return r.classroomName === n; })[0]; };
  var people = [['ด.ญ.ซากุระ ตัวอย่าง', 'ม.1/1', 'ญี่ปุ่น', 'Kimono'], ['ด.ช.ดาวิด ตัวอย่าง', 'ม.1/2', 'สกอตแลนด์', 'Kilt'], ['ด.ญ.ปริยา ตัวอย่าง', 'ม.2/1', 'อินเดีย', 'Sari'],
    ['ด.ช.ฮวน ตัวอย่าง', 'ม.2/2', 'เม็กซิโก', 'Charro'], ['ด.ญ.มินจี ตัวอย่าง', 'ม.3/1', 'เกาหลีใต้', 'Hanbok'], ['นางสาวอันนา ตัวอย่าง', 'ม.4/1', 'รัสเซีย', 'Sarafan'],
    ['นายโอลา ตัวอย่าง', 'ม.5/2', 'ไนจีเรีย', 'Agbada'], ['นางสาวลีลา ตัวอย่าง', 'ม.6/3', 'ไทย', 'ชุดไทยจักรี']];
  people.forEach(function (p) {
    resetTableCache_();
    var r = room(p[1]);
    var div = comp.divisions.filter(function (d) { return d.educationLevelId === findById_('GradeLevels', r.gradeId).educationLevelId; })[0];
    api_adminCreateRegistration({ divisionId: div.divisionId, contactName: 'ครู (ตัวอย่าง)', members: [{ studentName: p[0], gradeId: r.gradeId, classroomId: r.classroomId }] }, ctx);
  });
  resetTableCache_();
  upsertByField_('Settings', 'key', 'fashionCompetitionId', { key: 'fashionCompetitionId', value: comp.competitionId });
  upsertByField_('Settings', 'key', 'judgingOpen', { key: 'judgingOpen', value: 'TRUE' });
  upsertByField_('Settings', 'key', 'judgeMode', { key: 'judgeMode', value: 'simple' });
  resetTableCache_();
  api_syncFashionContestants({}, ctx);
  resetTableCache_();
  rowsOf_('FashionContestants').filter(function (f) { return f.competitionId === comp.competitionId; }).forEach(function (f, i) {
    var p = people[i];
    updateById_('FashionContestants', f.contestantId, { country: p[2], costumeName: p[3], cultureName: p[2], inspiration: 'แนวคิดตัวอย่างสำหรับทดสอบการแสดงผล' });
  });
  var crit = [['ความสวยงามและความเหมาะสมของเครื่องแต่งกาย', 30, ''], ['การสื่อถึงเอกลักษณ์ทางวัฒนธรรม', 25, 1], ['ความคิดสร้างสรรค์', 20, 2], ['บุคลิกภาพและการนำเสนอ', 15, 3], ['ความสมบูรณ์โดยรวม', 10, '']];
  comp.divisions.forEach(function (d) {
    crit.forEach(function (c) { resetTableCache_(); api_createScoringCriterion({ divisionId: d.divisionId, criterionName: c[0], maxScore: c[1], minScore: 0, decimalPlaces: 1, scoreStep: 0.5, tieBreakPriority: c[2] }, ctx); });
    resetTableCache_();
    api_publishCriteriaVersion({ divisionId: d.divisionId }, ctx);
  });
  resetTableCache_();
  var all = rowsOf_('GradeLevels').map(function (g) { return g.gradeId; });
  var lower = rowsOf_('GradeLevels').filter(function (g) { return g.educationLevelId === lv['Lower Secondary']; }).map(function (g) { return g.gradeId; });
  api_createJudge({ judgeName: 'กรรมการ ก (ตัวอย่าง)', assignedGradeIds: all }, ctx);
  resetTableCache_();
  api_createJudge({ judgeName: 'กรรมการ ข (ตัวอย่าง)', assignedGradeIds: all }, ctx);
  resetTableCache_();
  api_createJudge({ judgeName: 'กรรมการ ค (ตัวอย่าง)', assignedGradeIds: lower }, ctx);
  _props.FASHION_SAMPLE_SEEDED = 'true';
  resetTableCache_();
}

/** ผลตัวอย่างที่พร้อมขึ้นเวที (Dev server เท่านั้น) */
function seedCeremonySample() {
  if (_props.CEREMONY_SAMPLE_SEEDED === 'true') return;
  resetTableCache_();
  var ctx = { actorId: 'dev-seed', actorType: 'system' };
  rowsOf_('Registrations').forEach(function (r) { if (r.status === 'pending') updateById_('Registrations', r.registrationId, { status: 'confirmed' }); });
  var publishDiv = function (divisionId, ceremonyOnly) {
    resetTableCache_();
    var ed = api_getResultsEditor({ divisionId: divisionId }, ctx);
    var T = {}; ed.awardTypes.forEach(function (t) { if (!T[t.awardRank]) T[t.awardRank] = t.awardTypeId; });
    var order = [1, 2, 3, 4, 4];
    var entries = ed.candidates.slice(0, 5).map(function (c, i) { return { awardTypeId: T[order[i]], registrationId: c.registrationId, score: 95 - i * 3 }; });
    if (!entries.length) return;
    resetTableCache_(); api_saveResultDraft({ divisionId: divisionId, entries: entries }, ctx);
    resetTableCache_(); api_finalizeResultsByDivision({ divisionId: divisionId }, ctx);
    resetTableCache_(); api_enableCeremonyResults({ divisionId: divisionId }, ctx);
    if (!ceremonyOnly) { resetTableCache_(); api_publishResults({ divisionId: divisionId }, ctx); }
  };
  publishDiv('sample-comp-S1-L', false);
  publishDiv('sample-comp-S2-L', true);
  // Fashion Show: กรรมการทุกคนให้คะแนนและส่ง แล้วยืนยันผลพร้อมขึ้นเวที
  resetTableCache_();
  var comp = fashionCompetition_(true);
  competitionJudges_(comp, false).forEach(function (j, ji) {
    resetTableCache_();
    var jctx = { judge: j, competition: comp, judgeMode: 'simple', actorId: j.judgeId, actorType: 'judge' };
    var b = api_getJudgeAssignments({}, jctx);
    var rev = 1;
    b.contestants.forEach(function (c, ci) {
      var crit = b.criteria[c.divisionId];
      var scores = {};
      crit.criteria.forEach(function (k, ki) { scores[k.criterionId] = Math.round(k.maxScore * (0.55 + ((ci * 7 + ki * 3 + ji * 5) % 9) * 0.05) * 2) / 2; });
      resetTableCache_();
      api_autoSaveScore({ contestantId: c.contestantId, criteriaVersion: crit.version, scores: scores, clientRevision: ++rev, requestId: 'seed' + ji + '-' + ci }, jctx);
    });
    resetTableCache_();
    api_submitAllGradeScores({ idempotencyKey: 'seed-' + j.judgeId, clientPendingCount: 0 }, jctx);
  });
  fashionDivisions_(comp).forEach(function (d) {
    resetTableCache_();
    var r = computeRanking_(comp, d.divisionId, 'official');
    var order = r.rows.map(function (x) { return x.contestantId; });
    resetTableCache_();
    api_finalizeFashionRanking({ divisionId: d.divisionId, tieBreakOrder: order, enableCeremony: true,
      specialAwards: r.rows.length > 2 ? [{ awardNameTH: 'Best Costume Award', awardNameEN: 'Best Costume Award', contestantId: r.rows[r.rows.length - 1].contestantId }] : [] }, ctx);
  });
  resetTableCache_(); api_publishResults({ divisionId: 'sample-comp-S2-L' }, ctx);
  upsertByField_('Settings', 'key', 'module_certificates', { key: 'module_certificates', value: 'TRUE' });
  _props.CEREMONY_SAMPLE_SEEDED = 'true';
  resetTableCache_();
}
