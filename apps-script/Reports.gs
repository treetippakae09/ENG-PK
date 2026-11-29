/**
 * PK Christmas 2026 — Reports.gs
 * รายงานและส่งออกเอกสาร (ข้อ 26) — Admin เท่านั้น (มีข้อมูลส่วนบุคคล/คะแนนกรรมการ)
 *
 * exportReport คืน "ข้อมูลรายงาน" (sections/columns/rows) ให้หน้าเว็บสร้างไฟล์จริง:
 *   - Excel (.xlsx) ด้วย SheetJS · Word (.docx) ด้วย docx.js  (สร้างในเบราว์เซอร์)
 *   - PDF: format = 'pdf' → สร้าง Google Docs (ฟอนต์ Sarabun รองรับภาษาไทย) แล้ว Export เป็น PDF ที่ Server
 */

const REPORT_TYPES = {
  registrations: 'รายชื่อผู้สมัคร',
  byDivision: 'รายชื่อผู้เข้าแข่งขันแยกช่วงชั้น',
  byClassroom: 'รายชื่อผู้เข้าแข่งขันแยกห้องเรียน',
  teams: 'รายชื่อสมาชิกแต่ละทีม',
  signin: 'ใบเซ็นชื่อผู้เข้าแข่งขัน',
  summary: 'สรุปจำนวนผู้สมัคร',
  judges: 'รายชื่อกรรมการ',
  judgeForm: 'แบบบันทึกคะแนนกรรมการ',
  scoresByJudge: 'ตารางคะแนนรายกรรมการ',
  scoresByCriterion: 'ตารางคะแนนรายเกณฑ์ (เฉลี่ย)',
  scoreTotals: 'ตารางคะแนนรวมและคะแนนเฉลี่ย',
  scoresByGrade: 'ตารางคะแนนแยก ม.1–ม.6',
  ranking: 'รายงานการจัดอันดับ',
  winners: 'รายชื่อผู้ได้รับรางวัล',
  full: 'รายงานผลการแข่งขันฉบับสมบูรณ์'
};
const REG_STATUS_TH = { pending: 'รอตรวจสอบ', confirmed: 'ยืนยันแล้ว', needs_fix: 'ต้องแก้ไข', cancelled: 'ยกเลิก' };

function api_getReportCatalog() {
  return Object.keys(REPORT_TYPES).map(function (k) { return { reportType: k, nameTH: REPORT_TYPES[k] }; });
}

/** ข้อมูลผู้สมัครที่ผ่านตัวกรอง: [{reg, comp, div, level, members[], mixed...}] */
function reportRegistrations_(f) {
  var maps = structureMaps_();
  var comps = {}; rowsOf_('Competitions').forEach(function (c) { comps[c.competitionId] = c; });
  var divs = {}; rowsOf_('CompetitionDivisions').forEach(function (d) { divs[d.divisionId] = d; });
  var parts = {};
  rowsOf_('Participants').forEach(function (p) { if (p.status === 'active') (parts[p.registrationId] = parts[p.registrationId] || []).push(p); });
  return rowsOf_('Registrations').filter(function (r) {
    var c = comps[r.competitionId];
    if (!c || c.status === 'archived' && !f.includeArchived) return false;
    if (f.competitionId && r.competitionId !== f.competitionId) return false;
    if (f.divisionId && r.divisionId !== f.divisionId) return false;
    if (f.educationLevelId && r.educationLevelId !== f.educationLevelId) return false;
    if (f.competitionType && c.competitionType !== f.competitionType) return false;
    if (f.status) { if (r.status !== f.status) return false; } else if (r.status === 'cancelled' && !f.includeCancelled) return false;
    var ps = parts[r.registrationId] || [];
    if (f.gradeId && !ps.some(function (p) { return p.gradeId === f.gradeId; })) return false;
    if (f.classroomId && !ps.some(function (p) { return p.classroomId === f.classroomId; })) return false;
    var mg = unique_(ps.map(function (p) { return p.gradeId; })).length > 1;
    var mr = unique_(ps.map(function (p) { return p.classroomId; })).length > 1;
    if (f.mixedGrades === true && !mg) return false;
    if (f.mixedClassrooms === true && !mr) return false;
    return true;
  }).sort(function (a, b) {
    return (toNum_(comps[a.competitionId].sortOrder, 0) - toNum_(comps[b.competitionId].sortOrder, 0)) ||
      String(a.divisionId).localeCompare(String(b.divisionId)) || String(a.submittedAt).localeCompare(String(b.submittedAt));
  }).map(function (r) {
    var ps = (parts[r.registrationId] || []).sort(function (a, b) { return toNum_(a.memberOrder, 0) - toNum_(b.memberOrder, 0); });
    return {
      reg: r, comp: comps[r.competitionId], div: divs[r.divisionId], level: maps.levels[r.educationLevelId] || {},
      members: ps.map(function (p) { return { name: p.studentName, gradeId: p.gradeId, classroomId: p.classroomId,
        gradeName: (maps.grades[p.gradeId] || {}).gradeName || '', classroomName: (maps.rooms[p.classroomId] || {}).classroomName || '',
        gradeSort: toNum_((maps.grades[p.gradeId] || {}).sortOrder, 0), roomSort: toNum_((maps.rooms[p.classroomId] || {}).sortOrder, 0) }; }),
      mixedGrades: unique_(ps.map(function (p) { return p.gradeId; })).length > 1,
      mixedClassrooms: unique_(ps.map(function (p) { return p.classroomId; })).length > 1
    };
  });
}

function divLabel_(x) { return x.comp.nameTH + ' — ' + (x.level.nameTH || ''); }
function groupBy_(list, keyFn) {
  var order = [], map = {};
  list.forEach(function (x) { var k = keyFn(x); if (!map[k]) { map[k] = []; order.push(k); } map[k].push(x); });
  return order.map(function (k) { return { key: k, items: map[k] }; });
}
function yesNo_(b) { return b ? 'ใช่' : ''; }

function sectionRegistrations_(name, items, f) {
  var cols = ['ลำดับ', 'รหัสการสมัคร', 'รายการแข่งขัน', 'ช่วงชั้น', 'ชื่อทีม', 'ชื่อ–นามสกุล', 'ระดับชั้น', 'ห้อง', 'คละชั้น', 'คละห้อง', 'สถานะ'];
  if (f.includeContact) cols = cols.concat(['ผู้ติดต่อ', 'โทรศัพท์', 'อีเมล']);
  var rows = [], n = 0;
  items.forEach(function (x) {
    x.members.forEach(function (m, i) {
      var row = [i === 0 ? ++n : '', i === 0 ? x.reg.registrationCode : '', x.comp.nameTH, x.level.nameTH || '', x.reg.teamName || '', m.name, m.gradeName, m.classroomName,
        i === 0 ? yesNo_(x.mixedGrades) : '', i === 0 ? yesNo_(x.mixedClassrooms) : '', i === 0 ? (REG_STATUS_TH[x.reg.status] || x.reg.status) : ''];
      if (f.includeContact) row = row.concat(i === 0 ? [x.reg.contactName, x.reg.contactPhone, x.reg.contactEmail] : ['', '', '']);
      rows.push(row);
    });
  });
  return { name: name, columns: cols, rows: rows };
}

/* ---------------------------- Score helpers ---------------------------- */

function scoreContext_(f) {
  var comp = fashionCompetition_(true);
  var divisions = fashionDivisions_(comp).filter(function (d) { return (!f.divisionId || d.divisionId === f.divisionId) && (!f.educationLevelId || d.educationLevelId === f.educationLevelId); });
  var contestants = fashionContestantViews_(comp, false).filter(function (c) {
    return divisions.some(function (d) { return d.divisionId === c.divisionId; }) && (!f.gradeId || c.gradeId === f.gradeId) && (!f.classroomId || c.classroomId === f.classroomId);
  });
  var judges = competitionJudges_(comp, false).filter(function (j) {
    if (f.judgeId && j.judgeId !== f.judgeId) return false;
    if (f.finalStatus) { var st = finalStatusFor_(j.judgeId).status; if (f.finalStatus === 'committed' ? st !== 'committed' : st === 'committed') return false; }
    return true;
  });
  var crit = {};
  divisions.forEach(function (d) { crit[d.divisionId] = activeCriteria_(d.divisionId); });
  var subs = rowsOf_('ScoreSubmissions').filter(function (s) { return s.competitionId === comp.competitionId; });
  var ids = {}; subs.forEach(function (s) { ids[s.submissionId] = true; });
  var details = {}; rowsOf_('ScoreDetails').forEach(function (d) { if (ids[d.submissionId]) (details[d.submissionId] = details[d.submissionId] || []).push(d); });
  var stateOf = function (judgeId, c) {
    var cr = crit[c.divisionId]; if (!cr) return null;
    var sub = subs.filter(function (s) { return s.judgeId === judgeId && s.contestantId === c.contestantId && toNum_(s.criteriaVersion) === cr.version; })[0];
    if (!sub) return null;
    var st = scoreState_(sub, details[sub.submissionId], cr);
    st.submitted = sub.submissionStatus === 'submitted';
    return st;
  };
  return { comp: comp, divisions: divisions, contestants: contestants, judges: judges, crit: crit, stateOf: stateOf };
}
var blank_ = function (v) { return v === null || v === undefined ? '' : v; };

function totalsSection_(name, ctx, list, cr) {
  var cols = ['หมายเลข', 'ชื่อ–นามสกุล', 'ระดับชั้น/ห้อง'].concat(ctx.judges.map(function (j) { return j.judgeName; })).concat(['คะแนนรวม', 'คะแนนเฉลี่ย', 'คะแนนเต็มรวม', 'ร้อยละ', 'กรรมการให้ครบ']);
  var rows = list.map(function (c) {
    var req = requiredJudgesForGrade_(ctx.comp, c.gradeId).map(function (j) { return j.judgeId; });
    var per = ctx.judges.map(function (j) { if (req.indexOf(j.judgeId) < 0) return '—'; var s = ctx.stateOf(j.judgeId, c); return s && s.complete ? s.totalScore : (s ? s.totalScore + '*' : ''); });
    var done = ctx.judges.filter(function (j) { var s = ctx.stateOf(j.judgeId, c); return req.indexOf(j.judgeId) >= 0 && s && s.complete; });
    var total = done.reduce(function (a, j) { return a + ctx.stateOf(j.judgeId, c).totalScore; }, 0);
    return [c.contestantNumber, c.studentName, c.gradeName + ' ' + c.classroomName].concat(per)
      .concat([Math.round(total * 100) / 100, done.length ? Math.round(total / done.length * 1000) / 1000 : '', cr ? cr.maxTotal * req.length : '',
        done.length && cr ? Math.round(total / (cr.maxTotal * done.length) * 10000) / 100 : '', done.length + '/' + req.length]);
  });
  return { name: name, columns: cols, rows: rows, note: '* = ให้คะแนนยังไม่ครบทุกเกณฑ์ (ไม่นำไปคำนวณ) · — = ไม่ได้รับมอบหมาย' };
}

/* ---------------------------- Builder ---------------------------- */

/** payload: { reportType, filters:{...}, format?: 'data'|'pdf' } */
function api_exportReport(payload, ctx) {
  var type = payload.reportType;
  if (!REPORT_TYPES[type]) fail_('VALIDATION_ERROR', 'ไม่รู้จักประเภทรายงาน');
  var f = payload.filters || {};
  ['mixedGrades', 'mixedClassrooms', 'includeContact', 'includeCancelled', 'includeUnpublished'].forEach(function (k) { if (f[k] !== undefined) f[k] = toBool_(f[k]); });
  var report = buildReport_(type, f);
  logAudit_(ctx, 'EXPORT_REPORT', 'Report', type, '', { format: payload.format || 'data', filters: f, sections: report.sections.length }, '');
  if (payload.format === 'pdf') return pdfFromReport_(report);
  return report;
}

function buildReport_(type, f) {
  var s = getSettingsMap_();
  var sections = [];
  var subtitle = [];
  var comp = f.competitionId ? findById_('Competitions', f.competitionId) : null;
  var div = f.divisionId ? findById_('CompetitionDivisions', f.divisionId) : null;
  var lvl = div ? findById_('EducationLevels', div.educationLevelId) : (f.educationLevelId ? findById_('EducationLevels', f.educationLevelId) : null);
  if (comp) subtitle.push(comp.nameTH);
  if (lvl) subtitle.push(lvl.nameTH);

  if (['registrations', 'byDivision', 'byClassroom', 'teams', 'signin', 'summary'].indexOf(type) >= 0) {
    var regs = reportRegistrations_(f);
    if (type === 'registrations') sections.push(sectionRegistrations_('รายชื่อผู้สมัคร', regs, f));
    if (type === 'byDivision') groupBy_(regs, function (x) { return x.reg.divisionId; }).forEach(function (g) { sections.push(sectionRegistrations_(divLabel_(g.items[0]), g.items, f)); });
    if (type === 'byClassroom') {
      var rowsByRoom = [];
      regs.forEach(function (x) { x.members.forEach(function (m) { if (!f.classroomId || m.classroomId === f.classroomId) rowsByRoom.push({ x: x, m: m }); }); });
      rowsByRoom.sort(function (a, b) { return (a.m.gradeSort - b.m.gradeSort) || (a.m.roomSort - b.m.roomSort) || a.m.name.localeCompare(b.m.name, 'th'); });
      groupBy_(rowsByRoom, function (r) { return r.m.classroomName; }).forEach(function (g) {
        sections.push({ name: 'ห้อง ' + g.key, columns: ['ลำดับ', 'ชื่อ–นามสกุล', 'รายการแข่งขัน', 'ช่วงชั้น', 'ชื่อทีม', 'สถานะ'],
          rows: g.items.map(function (r, i) { return [i + 1, r.m.name, r.x.comp.nameTH, r.x.level.nameTH || '', r.x.reg.teamName || '', REG_STATUS_TH[r.x.reg.status] || r.x.reg.status]; }) });
      });
    }
    if (type === 'teams') {
      regs.filter(function (x) { return x.comp.competitionType === 'team'; }).forEach(function (x) {
        sections.push({ name: (x.reg.teamName || x.reg.registrationCode) + ' (' + x.comp.nameTH + ' ' + (x.level.nameTH || '') + ')', columns: ['ลำดับ', 'ชื่อ–นามสกุล', 'ระดับชั้น', 'ห้อง'],
          rows: x.members.map(function (m, i) { return [i + 1, m.name, m.gradeName, m.classroomName]; }),
          note: 'รหัส ' + x.reg.registrationCode + ' · ' + x.members.length + ' คน' + (x.mixedGrades ? ' · คละระดับชั้น' : x.mixedClassrooms ? ' · คละห้องเรียน' : '') + ' · สถานะ ' + (REG_STATUS_TH[x.reg.status] || '') });
      });
    }
    if (type === 'signin') {
      groupBy_(regs.filter(function (x) { return x.reg.status !== 'cancelled'; }), function (x) { return x.reg.divisionId; }).forEach(function (g) {
        var rows = [], n = 0;
        g.items.forEach(function (x) { x.members.forEach(function (m) { rows.push([++n, m.name, m.gradeName + ' ' + m.classroomName, x.reg.teamName || '', '']); }); });
        sections.push({ name: divLabel_(g.items[0]), columns: ['ลำดับ', 'ชื่อ–นามสกุล', 'ระดับชั้น/ห้อง', 'ชื่อทีม', 'ลายมือชื่อ'], rows: rows, signature: true, signatureColumn: 4 });
      });
    }
    if (type === 'summary') {
      var all = reportRegistrations_(Object.assign({}, f, { includeCancelled: true, status: '' }));
      var counts = {};
      all.forEach(function (x) {
        var k = x.reg.divisionId; counts[k] = counts[k] || { x: x, total: 0, pending: 0, confirmed: 0, needs_fix: 0, cancelled: 0, people: 0 };
        counts[k][x.reg.status] = (counts[k][x.reg.status] || 0) + 1;
        if (x.reg.status !== 'cancelled') { counts[k].total++; counts[k].people += x.members.length; }
      });
      var rows = rowsOf_('CompetitionDivisions').filter(function (d) {
        var c = findById_('Competitions', d.competitionId);
        return c && c.status !== 'archived' && d.status !== 'inactive' && (!f.competitionId || d.competitionId === f.competitionId) && (!f.divisionId || d.divisionId === f.divisionId) && (!f.competitionType || c.competitionType === f.competitionType);
      }).map(function (d) {
        var c = findById_('Competitions', d.competitionId), k = counts[d.divisionId] || {};
        var max = toNum_(d.maxEntries);
        return [c.nameTH, (findById_('EducationLevels', d.educationLevelId) || {}).nameTH || '', c.competitionType === 'team' ? 'ทีม' : 'เดี่ยว', max === null ? 'ไม่จำกัด' : max,
          k.total || 0, k.confirmed || 0, k.pending || 0, k.needs_fix || 0, k.cancelled || 0, k.people || 0, max === null ? '' : Math.max(0, max - (k.total || 0))];
      });
      sections.push({ name: 'สรุปจำนวนผู้สมัคร', columns: ['รายการแข่งขัน', 'ช่วงชั้น', 'ประเภท', 'จำนวนที่รับ', 'ใบสมัคร (ไม่รวมยกเลิก)', 'ยืนยันแล้ว', 'รอตรวจสอบ', 'ต้องแก้ไข', 'ยกเลิก', 'ผู้เข้าแข่งขัน (คน)', 'คงเหลือ'], rows: rows });
    }
  }

  if (['judges', 'judgeForm', 'scoresByJudge', 'scoresByCriterion', 'scoreTotals', 'scoresByGrade', 'ranking'].indexOf(type) >= 0 || (type === 'full' && fashionCompetition_(false) && (!f.competitionId || f.competitionId === getSetting_('fashionCompetitionId')))) {
    var sc = scoreContext_(f);
    if (!comp) subtitle.unshift(sc.comp.nameTH);
    var maps = structureMaps_();
    if (type === 'judges') {
      sections.push({ name: 'รายชื่อกรรมการ', columns: ['ลำดับ', 'ชื่อกรรมการ', 'ระดับชั้นที่รับผิดชอบ', 'สถานะส่งคะแนน', 'เวลาส่ง', 'ลายมือชื่อ'], signature: true, signatureColumn: 5,
        rows: sc.judges.map(function (j) { var fs = finalStatusFor_(j.judgeId);
          return [toNum_(j.judgeNumber), j.judgeName, judgeAssignedGrades_(j.judgeId).map(function (g) { return (maps.grades[g] || {}).gradeName; }).join(', '),
            fs.status === 'committed' ? 'ส่งแล้ว' : fs.status === 'unlocked' ? 'ปลดล็อก (รอส่งใหม่)' : 'ยังไม่ส่ง', fs.submittedAt ? Utilities.formatDate(parseDate_(fs.submittedAt), TIMEZONE, 'dd/MM/yyyy HH:mm') : '', '']; }) });
    }
    if (type === 'judgeForm') {
      sc.judges.forEach(function (j) {
        var grades = judgeAssignedGrades_(j.judgeId);
        groupBy_(sc.contestants.filter(function (c) { return grades.indexOf(c.gradeId) >= 0; }), function (c) { return c.gradeId; }).forEach(function (g) {
          var cr = sc.crit[g.items[0].divisionId]; if (!cr) return;
          sections.push({ name: j.judgeName + ' — ' + g.items[0].gradeName, columns: ['หมายเลข', 'ชื่อ–นามสกุล', 'ห้อง'].concat(cr.criteria.map(function (k) { return k.criterionName + ' (' + k.maxScore + ')'; })).concat(['รวม (' + cr.maxTotal + ')']),
            rows: g.items.map(function (c) { return [c.contestantNumber, c.studentName, c.classroomName].concat(cr.criteria.map(function () { return ''; })).concat(['']); }), signature: true, signatureLabel: 'ลงชื่อ ' + j.judgeName + ' (กรรมการ)' });
        });
      });
    }
    if (type === 'scoresByJudge') {
      sc.judges.forEach(function (j) {
        var grades = judgeAssignedGrades_(j.judgeId);
        groupBy_(sc.contestants.filter(function (c) { return grades.indexOf(c.gradeId) >= 0; }), function (c) { return c.divisionId; }).forEach(function (g) {
          var cr = sc.crit[g.key]; if (!cr) return;
          sections.push({ name: j.judgeName + ' — ' + g.items[0].educationLevelNameTH, columns: ['หมายเลข', 'ชื่อ–นามสกุล', 'ระดับชั้น/ห้อง'].concat(cr.criteria.map(function (k) { return k.criterionName + ' (' + k.maxScore + ')'; })).concat(['รวม (' + cr.maxTotal + ')', 'สถานะ']),
            rows: g.items.map(function (c) { var st = sc.stateOf(j.judgeId, c);
              return [c.contestantNumber, c.studentName, c.gradeName + ' ' + c.classroomName].concat(cr.criteria.map(function (k) { return st ? blank_(st.scores[k.criterionId]) : ''; }))
                .concat([st ? st.totalScore : '', !st ? 'ยังไม่ให้คะแนน' : st.submitted ? 'ส่งแล้ว' : st.complete ? 'ครบ (ร่าง)' : 'ไม่ครบ']); }) });
        });
      });
    }
    if (type === 'scoresByCriterion') {
      sc.divisions.forEach(function (d) {
        var cr = sc.crit[d.divisionId]; if (!cr) return;
        var list = sc.contestants.filter(function (c) { return c.divisionId === d.divisionId; });
        sections.push({ name: 'รายเกณฑ์ — ' + d.educationLevelNameTH, columns: ['หมายเลข', 'ชื่อ–นามสกุล', 'ระดับชั้น/ห้อง'].concat(cr.criteria.map(function (k) { return k.criterionName + ' (เฉลี่ย/' + k.maxScore + ')'; })).concat(['เฉลี่ยรวม']),
          rows: list.map(function (c) {
            var done = sc.judges.map(function (j) { return sc.stateOf(j.judgeId, c); }).filter(function (s) { return s && s.complete; });
            var avg = cr.criteria.map(function (k) { return done.length ? Math.round(done.reduce(function (a, s) { return a + s.scores[k.criterionId]; }, 0) / done.length * 100) / 100 : ''; });
            return [c.contestantNumber, c.studentName, c.gradeName + ' ' + c.classroomName].concat(avg).concat([done.length ? Math.round(done.reduce(function (a, s) { return a + s.totalScore; }, 0) / done.length * 100) / 100 : '']);
          }) });
      });
    }
    if (type === 'scoreTotals') sc.divisions.forEach(function (d) { sections.push(totalsSection_('คะแนนรวม — ' + d.educationLevelNameTH, sc, sc.contestants.filter(function (c) { return c.divisionId === d.divisionId; }), sc.crit[d.divisionId])); });
    if (type === 'scoresByGrade') groupBy_(sc.contestants, function (c) { return c.gradeId; }).forEach(function (g) { sections.push(totalsSection_(g.items[0].gradeName, sc, g.items, sc.crit[g.items[0].divisionId])); });
    if (type === 'ranking' || type === 'full') {
      var mode = f.provisional ? 'provisional' : 'official';
      sc.divisions.forEach(function (d) {
        var r = computeRanking_(sc.comp, d.divisionId, mode);
        var prop = proposeAwards_(r);
        var awardOf = {}; prop.awards.forEach(function (a) { awardOf[a.contestantId] = a.awardRank <= 3 ? ['', 'ชนะเลิศ', 'รองชนะเลิศอันดับ 1', 'รองชนะเลิศอันดับ 2'][a.awardRank] : 'ชมเชย'; });
        sections.push({ name: 'การจัดอันดับ — ' + d.educationLevelNameTH, columns: ['อันดับ', 'หมายเลข', 'ชื่อ–นามสกุล', 'ระดับชั้น/ห้อง', 'คะแนนเฉลี่ย', 'คะแนนรวม', 'คะแนนเต็มรวม', 'ร้อยละ', 'กรรมการ', 'หมายเหตุ', 'รางวัล (เสนอ)'],
          rows: r.rows.map(function (x) { return [blank_(x.rank), x.contestantNumber, x.studentName, x.gradeName + ' ' + x.classroomName, blank_(x.averageScore), x.totalScore, x.maxScore, blank_(x.percent),
            x.completedJudgeCount + '/' + x.requiredJudgeCount, x.tie ? 'Tie — รอการตัดสิน' : x.resolvedManually ? 'ตัดสินโดยคณะกรรมการ' : '', awardOf[x.contestantId] || '']; }),
          note: (mode === 'provisional' ? 'อันดับชั่วคราว (Provisional) — ห้ามนำไปประกาศ' : (r.ready ? 'อันดับอย่างเป็นทางการ (ใช้เฉพาะคะแนนที่กรรมการส่งครั้งสุดท้ายแล้ว)' : 'ยังไม่พร้อมจัดอันดับทางการ: ' + r.issues.slice(0, 3).join(' / '))) });
      });
    }
  }

  if (type === 'winners' || type === 'full') {
    var states = f.includeUnpublished ? ['finalized', 'ceremony_ready', 'published'] : ['published'];
    var regs2 = {}; rowsOf_('Registrations').forEach(function (r) { regs2[r.registrationId] = r; });
    var maps2 = structureMaps_();
    var parts2 = {}; rowsOf_('Participants').forEach(function (p) { if (p.status === 'active') (parts2[p.registrationId] = parts2[p.registrationId] || []).push(p); });
    rowsOf_('CompetitionDivisions').filter(function (d) {
      var c = findById_('Competitions', d.competitionId);
      return c && c.status !== 'archived' && d.status !== 'inactive' && (!f.competitionId || d.competitionId === f.competitionId) && (!f.divisionId || d.divisionId === f.divisionId) && (!f.educationLevelId || d.educationLevelId === f.educationLevelId);
    }).forEach(function (d) {
      var st = divisionResultState_(d.divisionId);
      if (states.indexOf(st.status) < 0) return;
      var c = findById_('Competitions', d.competitionId);
      var rows = [];
      awardTypesFor_(d.divisionId).forEach(function (t) {
        var group = t.awardRank >= 90 ? 'special' : t.awardRank === 4 ? 'honorable' : String(t.awardRank);
        if (f.awardGroup && f.awardGroup !== group) return;
        st.rows.filter(function (r) { return r.awardTypeId === t.awardTypeId; }).forEach(function (r) {
          var reg = regs2[r.registrationId] || {};
          (parts2[r.registrationId] || []).sort(function (a, b) { return toNum_(a.memberOrder, 0) - toNum_(b.memberOrder, 0); }).forEach(function (p, i) {
            rows.push([i === 0 ? t.awardNameTH : '', i === 0 ? (reg.teamName || '') : '', p.studentName, ((maps2.grades[p.gradeId] || {}).gradeName || '') + ' ' + ((maps2.rooms[p.classroomId] || {}).classroomName || ''), i === 0 ? blank_(r.score) : '']);
          });
        });
      });
      if (rows.length) sections.push({ name: 'ผู้ได้รับรางวัล — ' + c.nameTH + ' ' + ((findById_('EducationLevels', d.educationLevelId) || {}).nameTH || ''), columns: ['รางวัล', 'ชื่อทีม', 'ชื่อ–นามสกุล', 'ระดับชั้น/ห้อง', 'คะแนน'], rows: rows,
        note: 'สถานะผล: ' + st.statusLabel + (st.version > 1 ? ' (เวอร์ชัน ' + st.version + ')' : '') });
    });
  }
  if (type === 'full') {
    var sum = buildReport_('summary', f).sections[0];
    sections.unshift(sum);
  }

  return {
    reportType: type, title: REPORT_TYPES[type], subtitle: subtitle.join(' · '),
    header: { eventName: s.eventName, slogan: s.slogan, schoolName: s.schoolName, logoUrl: s.logoUrl },
    generatedAt: nowIso_(),
    generatedAtText: Utilities.formatDate(new Date(), TIMEZONE, 'dd/MM/yyyy HH:mm') + ' น.',
    sections: sections,
    signatures: ['ผู้จัดทำรายงาน', 'ครูผู้รับผิดชอบ'],
    containsPersonalData: ['summary', 'judges'].indexOf(type) < 0
  };
}

/* ---------------------------- PDF (Google Docs, Thai) ---------------------------- */

function pdfFromReport_(report) {
  var folder = getFolderByProp_('FOLDER_DOCUMENTS');
  var wide = report.sections.some(function (s) { return s.columns.length > 7; });
  var doc = DocumentApp.create('report-' + report.reportType + '-' + Utilities.formatDate(new Date(), TIMEZONE, 'yyyyMMdd-HHmmss'));
  var file = DriveApp.getFileById(doc.getId());
  try {
    if (folder) file.moveTo(folder);
    var body = doc.getBody();
    var W = 841.89, H = 595.28;                                    // A4 แนวนอน (pt)
    if (wide) body.setPageWidth(W).setPageHeight(H); else body.setPageWidth(H).setPageHeight(W);
    body.setMarginTop(36).setMarginBottom(36).setMarginLeft(36).setMarginRight(36);
    var font = { };
    font[DocumentApp.Attribute.FONT_FAMILY] = 'Sarabun';
    font[DocumentApp.Attribute.FONT_SIZE] = 11;
    body.setAttributes(font);
    var logo = reportLogoBlob_(report.header.logoUrl);
    if (logo) { try { var li = body.appendParagraph('').setAlignment(DocumentApp.HorizontalAlignment.CENTER).appendInlineImage(logo); li.setWidth(54).setHeight(54); } catch (e) { /* ข้ามโลโก้ */ } }
    var p = function (text, size, bold, color) {
      var para = body.appendParagraph(text).setAlignment(DocumentApp.HorizontalAlignment.CENTER);
      para.editAsText().setFontFamily('Sarabun').setFontSize(size).setBold(!!bold).setForegroundColor(color || '#222222');
      para.setSpacingAfter(2);
      return para;
    };
    p((report.header.eventName || 'PK Christmas 2026') + ' — “' + (report.header.slogan || 'Give love on Christmas Day') + '”', 13, true, '#790D20');
    p(report.header.schoolName || 'โรงเรียนพิทยาลงกรณ์พิทยาคม', 12, true);
    p(report.title, 15, true, '#650D1C');
    if (report.subtitle) p(report.subtitle, 12, false);
    p('จัดทำเมื่อ ' + report.generatedAtText, 10, false, '#666666');
    report.sections.forEach(function (sec) {
      var h = body.appendParagraph(sec.name);
      h.editAsText().setFontFamily('Sarabun').setFontSize(12.5).setBold(true).setForegroundColor('#790D20');
      h.setSpacingBefore(10).setSpacingAfter(4);
      var cells = [sec.columns.map(String)].concat(sec.rows.map(function (r) { return r.map(function (v) { return v === null || v === undefined ? '' : String(v); }); }));
      if (cells.length === 1) cells.push(sec.columns.map(function () { return ''; }));
      var t = body.appendTable(cells);
      t.setBorderColor('#B8A88E');
      for (var r = 0; r < t.getNumRows(); r++) {
        var row = t.getRow(r);
        for (var c = 0; c < row.getNumCells(); c++) {
          var cell = row.getCell(c);
          cell.setPaddingTop(2).setPaddingBottom(2).setPaddingLeft(4).setPaddingRight(4);
          cell.editAsText().setFontFamily('Sarabun').setFontSize(sec.columns.length > 10 ? 9 : 10.5).setBold(r === 0);
          if (r === 0) cell.setBackgroundColor('#F5E6CC');
          if (sec.signature && r > 0) row.setMinimumHeight(24);
        }
      }
      if (sec.note) { var n = body.appendParagraph(sec.note); n.editAsText().setFontFamily('Sarabun').setFontSize(9.5).setItalic(true).setForegroundColor('#555555'); }
      if (sec.signatureLabel) { var sl = body.appendParagraph('\n\n.............................................................\n' + sec.signatureLabel).setAlignment(DocumentApp.HorizontalAlignment.RIGHT); sl.editAsText().setFontFamily('Sarabun').setFontSize(11); }
    });
    var sig = body.appendParagraph('\n\nลงชื่อ ....................................................... ' + report.signatures[0] + '\t\tลงชื่อ ....................................................... ' + report.signatures[1]);
    sig.editAsText().setFontFamily('Sarabun').setFontSize(11);
    var footer = doc.addFooter();
    footer.appendParagraph((report.header.eventName || 'PK Christmas 2026') + ' · ' + report.title + ' · พิมพ์เมื่อ ' + report.generatedAtText).setAlignment(DocumentApp.HorizontalAlignment.CENTER)
      .editAsText().setFontFamily('Sarabun').setFontSize(8.5).setForegroundColor('#777777');
    doc.saveAndClose();
    var pdf = file.getAs('application/pdf');
    var bytes = pdf.getBytes();
    if (bytes.length > 9 * 1024 * 1024) fail_('FILE_TOO_LARGE', 'เอกสารใหญ่เกินไป กรุณากรองข้อมูลให้น้อยลง หรือส่งออกเป็น Excel/Word');
    return { fileName: report.title + '.pdf', mimeType: 'application/pdf', base64: Utilities.base64Encode(bytes) };
  } finally {
    try { file.setTrashed(true); } catch (e) { /* ignore */ }   // ไม่เก็บเอกสารชั่วคราวที่มีข้อมูลส่วนบุคคล
  }
}

function reportLogoBlob_(url) {
  try {
    if (!url) return null;
    var m = String(url).match(/\/d\/([A-Za-z0-9_-]{20,})/);
    if (m) return DriveApp.getFileById(m[1]).getBlob();
    if (/^https:\/\//.test(url)) { var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true }); return r.getResponseCode() === 200 ? r.getBlob() : null; }
  } catch (e) { /* ignore */ }
  return null;
}
