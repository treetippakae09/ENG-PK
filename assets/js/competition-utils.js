/**
 * PK Christmas 2026 — competition-utils.js
 * ข้อความสรุปเงื่อนไขการสมัคร/คละชั้น ใช้ร่วมกันระหว่างหน้า รายการแข่งขัน และ สมัครแข่งขัน
 * (Backend ตรวจเงื่อนไขเดียวกันซ้ำเสมอ — ฝั่งนี้มีไว้แสดงผลและช่วยผู้ใช้เท่านั้น)
 */
window.PKComp = (function () {
  /** A = คละระดับชั้นและห้อง, B = ระดับชั้นเดียวกันคละห้อง, C = ห้องเดียวกัน */
  function mixMode(elig) {
    if (!elig) return 'C';
    if (elig.allowMixedGrades) return 'A';
    if (elig.allowMixedClassrooms) return 'B';
    return 'C';
  }
  const MODE_TEXT = {
    A: 'คละระดับชั้นและห้องเรียนได้ (ภายในช่วงชั้นเดียวกัน)',
    B: 'ระดับชั้นเดียวกัน คละห้องเรียนได้',
    C: 'สมาชิกทุกคนต้องอยู่ห้องเรียนเดียวกัน'
  };

  function memberRange(comp, div) {
    if (comp.competitionType !== 'team') return { min: 1, max: 1 };
    const e = (div && div.eligibility) || {};
    const min = e.minMembers || comp.minMembers || 2;
    const max = Math.max(min, e.maxMembers || comp.maxMembers || Math.max(min, 10));
    return { min, max };
  }

  function gradeNames(div, idx) {
    const ids = (div.allowedGradeIds && div.allowedGradeIds.length) ? div.allowedGradeIds
      : Object.values(idx.grades).filter((g) => g.educationLevelId === div.educationLevelId && g.status !== 'inactive').map((g) => g.gradeId);
    return ids.map((id) => (idx.grades[id] || {}).gradeName).filter(Boolean);
  }

  /** รายการเงื่อนไข [{ok:boolean, text}] สำหรับแสดงก่อนกรอกใบสมัคร */
  function conditionLines(comp, div, idx) {
    const r = memberRange(comp, div);
    const lines = [];
    const grades = idx ? gradeNames(div, idx) : [];
    lines.push({ ok: true, text: `ช่วงชั้น: ${div.educationLevelNameTH}${grades.length ? ' (' + grades.join(', ') + ')' : ''}` });
    if (comp.competitionType === 'team') {
      lines.push({ ok: true, text: `ประเภททีม สมาชิก ${r.min === r.max ? r.min : r.min + '–' + r.max} คน` });
      lines.push({ ok: true, text: 'เงื่อนไขทีม: ' + MODE_TEXT[mixMode(div.eligibility)] });
      lines.push({ ok: false, text: 'ไม่อนุญาตให้คละ ม.ต้น และ ม.ปลาย ในทีมเดียวกัน' });
    } else {
      lines.push({ ok: true, text: 'ประเภทเดี่ยว ผู้เข้าแข่งขัน 1 คนต่อใบสมัคร' });
    }
    if (div.maxEntries) lines.push({ ok: true, text: `รับสมัครสูงสุด ${div.maxEntries} ${comp.competitionType === 'team' ? 'ทีม' : 'คน'} (เหลือ ${div.remaining})` });
    if (div.maxEntriesPerClassroom) lines.push({ ok: true, text: `ห้องเรียนละไม่เกิน ${div.maxEntriesPerClassroom} ${comp.competitionType === 'team' ? 'ทีม' : 'คน'}` });
    if (comp.maxCompetitionsPerStudent) lines.push({ ok: true, text: `นักเรียน 1 คนสมัครได้ไม่เกิน ${comp.maxCompetitionsPerStudent} รายการ (นับรวมรายการอื่น)` });
    lines.push({ ok: false, text: 'นักเรียน 1 คนสมัครรายการเดียวกันซ้ำไม่ได้' });
    return lines;
  }

  function conditionHtml(comp, div, idx) {
    const esc = PK.esc;
    return `<ul class="cond-list">${conditionLines(comp, div, idx).map((l) =>
      `<li class="${l.ok ? '' : 'no'}"><i data-lucide="${l.ok ? 'check-circle-2' : 'x-circle'}"></i><span>${esc(l.text)}</span></li>`).join('')}</ul>`;
  }

  function scheduleHtml(div) {
    const { esc, fmt } = PK;
    return `<dl class="detail-list">
      <div><dt>รับสมัคร</dt><dd>${div.registrationStart ? esc(fmt.range(div.registrationStart, div.registrationEnd)) : 'รอกำหนดการ'}</dd></div>
      <div><dt>วันแข่งขัน</dt><dd>${div.competitionStart ? esc(fmt.range(div.competitionStart, div.competitionEnd)) : 'รอกำหนดการ'}</dd></div>
      ${div.location ? `<div><dt>สถานที่</dt><dd>${esc(div.location)}</dd></div>` : ''}
    </dl>`;
  }

  return { mixMode, MODE_TEXT, memberRange, gradeNames, conditionLines, conditionHtml, scheduleHtml };
})();
