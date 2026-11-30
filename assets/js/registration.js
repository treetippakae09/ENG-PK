/**
 * PK Christmas 2026 — registration.js (สมัครแข่งขัน + ตรวจสอบสถานะ)
 *
 * ขั้นตอน: 1 เลือกรายการ → 2 เลือกช่วงชั้น + อ่านกติกา → 3 กรอกข้อมูล → 4 ตรวจสอบและส่ง → สำเร็จ (รหัสการสมัคร)
 * ฟอร์มสร้างตามการตั้งค่าของรายการ:
 *   ประเภทเดี่ยว            → ชื่อ + ระดับชั้น + ห้อง (1 คน)
 *   ทีมแบบ C (ห้องเดียวกัน)  → เลือกระดับชั้น+ห้องของทีมครั้งเดียว แล้วกรอกเฉพาะชื่อสมาชิก
 *   ทีมแบบ B (ชั้นเดียวกัน)  → เลือกระดับชั้นของทีมครั้งเดียว แล้วเลือกห้องรายคน
 *   ทีมแบบ A (คละชั้นได้)    → เลือกระดับชั้น+ห้องรายคน (ภายในช่วงชั้นเดียวกัน)
 * Frontend ตรวจเบื้องต้นเพื่อช่วยผู้ใช้ — Backend ตรวจซ้ำทุกข้อ (จำนวนรับ, ซ้ำ, ช่วงเวลา, LockService)
 */
window.PKPages = window.PKPages || {};
window.PKPages.registration = function () {
  const { esc, fmt, icons, stateBox, BASE, param, REG_STATE, compState, decoFor, typeLabel } = PK;
  const root = document.getElementById('reg-root');
  const DRAFT_KEY = 'pk_reg_draft_';
  const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : 'k' + Date.now() + Math.random().toString(36).slice(2));

  const S = {
    tab: param('tab') === 'status' ? 'status' : 'register',
    comps: [], idx: null, comp: null, div: null, step: 1, accepted: false,
    form: null, idemKey: newKey(), submitting: false, result: null
  };

  /* ====================== helpers ====================== */
  const mode = () => (PKComp.isFree(S.comp) ? 'F' : S.comp.competitionType === 'team' ? PKComp.mixMode(S.div.eligibility) : 'I');
  const range = () => PKComp.memberRange(S.comp, S.div);
  const allowedGrades = () => {
    const names = PKComp.gradeNames(S.div, S.idx);
    return Object.values(S.idx.grades).filter((g) => names.includes(g.gradeName) && g.educationLevelId === S.div.educationLevelId && g.status !== 'inactive')
      .sort((a, b) => a.sortOrder - b.sortOrder);
  };
  const roomsOf = (gradeId) => ((S.idx.grades[gradeId] || {}).classrooms || []).filter((c) => c.status !== 'inactive');
  const gradeOptions = (sel) => `<option value="">— เลือกระดับชั้น —</option>` + allowedGrades().map((g) => `<option value="${esc(g.gradeId)}" ${g.gradeId === sel ? 'selected' : ''}>${esc(g.gradeName)}</option>`).join('');
  const roomOptions = (gradeId, sel) => gradeId
    ? `<option value="">— เลือกห้อง —</option>` + roomsOf(gradeId).map((c) => `<option value="${esc(c.classroomId)}" ${c.classroomId === sel ? 'selected' : ''}>${esc(c.classroomName)}</option>`).join('')
    : '<option value="">เลือกระดับชั้นก่อน</option>';

  function blankForm() {
    const n = range().min;
    return { teamName: '', teamGradeId: '', teamClassroomId: '', contactName: '', contactPhone: '', contactEmail: '',
      members: Array.from({ length: n }, () => ({ studentName: '', gradeId: '', classroomId: '' })) };
  }
  const saveDraft = () => { try { sessionStorage.setItem(DRAFT_KEY + S.div.divisionId, JSON.stringify(S.form)); } catch (e) { /* ignore */ } };
  const loadDraft = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT_KEY + S.div.divisionId) || 'null'); } catch (e) { return null; } };
  const clearDraft = () => { try { sessionStorage.removeItem(DRAFT_KEY + S.div.divisionId); } catch (e) { /* ignore */ } };

  /** สร้างรายชื่อสมาชิกที่จะส่ง (นำค่าระดับทีมไปใช้ตามรูปแบบ) */
  function buildMembers() {
    const m = mode();
    return S.form.members.map((x) => ({
      studentName: x.studentName.trim().replace(/\s+/g, ' '),
      gradeId: m === 'F' ? '' : m === 'C' || m === 'B' ? S.form.teamGradeId : x.gradeId,
      classroomId: m === 'F' ? '' : m === 'C' ? S.form.teamClassroomId : x.classroomId
    }));
  }

  /** ตรวจเบื้องต้นฝั่งหน้าเว็บ (ข้อความเดียวกับ Backend) */
  function validate() {
    const errs = [];
    const f = S.form; const m = mode(); const r = range();
    const members = buildMembers();
    if (S.comp.competitionType === 'team' && !f.teamName.trim()) errs.push('กรุณากรอกชื่อทีม');
    if (members.length < r.min || members.length > r.max) errs.push(`จำนวนสมาชิกต้องอยู่ระหว่าง ${r.min}–${r.max} คน`);
    if ((m === 'C' || m === 'B') && !f.teamGradeId) errs.push('กรุณาเลือกระดับชั้นของทีม');
    if (m === 'C' && !f.teamClassroomId) errs.push('กรุณาเลือกห้องเรียนของทีม');
    const seen = {};
    members.forEach((x, i) => {
      const lb = S.comp.competitionType === 'team' ? `สมาชิกคนที่ ${i + 1}: ` : '';
      if (x.studentName.length < 3) errs.push(lb + 'กรุณากรอกชื่อ–นามสกุล');
      else if (!/\s/.test(x.studentName)) errs.push(lb + 'กรุณากรอกทั้งชื่อและนามสกุล');
      if (m !== 'C' && m !== 'B' && m !== 'F' && !x.gradeId) errs.push(lb + 'กรุณาเลือกระดับชั้น');
      if (m !== 'C' && m !== 'F' && !x.classroomId) errs.push(lb + 'กรุณาเลือกห้องเรียน');
      const k = x.studentName.toLowerCase() + '|' + x.gradeId;
      if (x.studentName && seen[k]) errs.push(lb + 'ชื่อซ้ำกับสมาชิกคนอื่นในทีม');
      seen[k] = true;
    });
    if (members.length > 1 && m === 'B' && new Set(members.map((x) => x.gradeId)).size > 1) errs.push('รายการนี้กำหนดให้สมาชิกทุกคนอยู่ระดับชั้นเดียวกัน');
    if (!f.contactName.trim()) errs.push('กรุณากรอกชื่อผู้ติดต่อ / ครูผู้ควบคุม');
    const ph = f.contactPhone.replace(/[^\d+]/g, '');
    if (ph && !/^(\+66|0)\d{8,9}$/.test(ph)) errs.push('เบอร์โทรศัพท์ไม่ถูกต้อง');
    if (f.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.contactEmail.trim())) errs.push('อีเมลไม่ถูกต้อง');
    return errs;
  }

  /* ====================== layout ====================== */
  function renderTabs() {
    return `<div style="display:flex;justify-content:center;margin-bottom:24px"><div class="tabs" role="tablist">
      <button class="tab" role="tab" data-tab="register" aria-selected="${S.tab === 'register'}"><i data-lucide="pen-line" style="width:16px"></i> สมัครแข่งขัน</button>
      <button class="tab" role="tab" data-tab="status" aria-selected="${S.tab === 'status'}"><i data-lucide="search-check" style="width:16px"></i> ตรวจสอบสถานะการสมัคร</button>
    </div></div>`;
  }
  function stepsHtml() {
    const labels = ['เลือกรายการ', 'กติกาและเงื่อนไข', 'กรอกข้อมูล', 'ตรวจสอบและส่ง'];
    return `<ol class="steps" aria-label="ขั้นตอนการสมัคร">${labels.map((l, i) => `<li class="${i + 1 < S.step ? 'done' : i + 1 === S.step ? 'active' : ''}" ${i + 1 === S.step ? 'aria-current="step"' : ''}>${l}</li>`).join('')}</ol>`;
  }
  function asideHtml() {
    if (!S.comp) return `<div class="card card-gold-top"><div class="card-body"><h3 style="font-size:1rem;color:var(--burgundy)">วิธีสมัคร</h3>
      <ol style="padding-left:20px;margin:0;font-size:.92rem;display:grid;gap:6px"><li>เลือกรายการที่เปิดรับสมัคร</li><li>อ่านกติกาและเงื่อนไข</li><li>กรอกข้อมูลผู้เข้าแข่งขัน</li><li>ตรวจสอบแล้วกดส่ง เก็บ <b>รหัสการสมัคร</b> ไว้ตรวจสถานะ</li></ol></div></div>`;
    return `<div class="card card-gold-top"><div class="card-body">
      <div class="muted" style="font-size:.8rem">รายการที่เลือก</div>
      <h3 style="font-size:1.05rem;color:var(--burgundy);margin:2px 0 8px">${esc(S.comp.nameTH)}</h3>
      <div class="comp-meta" style="margin-bottom:10px"><span class="badge">${typeLabel(S.comp.competitionType)}</span>${S.div ? `<span class="badge badge-gold">${esc(S.div.educationLevelNameTH)}</span>` : ''}</div>
      ${S.div ? PKComp.conditionHtml(S.comp, S.div, S.idx) : ''}
      ${S.step < 5 ? '<button type="button" class="btn btn-outline btn-sm btn-block" style="margin-top:14px" data-act="change-comp"><i data-lucide="repeat"></i> เปลี่ยนรายการ</button>' : ''}
    </div></div>`;
  }

  function render() {
    if (S.tab === 'status') return renderStatusTab();
    let body;
    if (S.step === 1) body = step1();
    else if (S.step === 2) body = step2();
    else if (S.step === 3) body = step3();
    else if (S.step === 4) body = step4();
    else body = stepDone();
    root.innerHTML = renderTabs() + (S.step <= 4 ? stepsHtml() : '') +
      (S.step === 5 ? body : `<div class="reg-layout"><div>${body}</div><aside class="reg-aside">${asideHtml()}</aside></div>`);
    bind();
    icons();
  }

  /* ---------- Step 1 ---------- */
  function step1() {
    const open = S.comps.filter((c) => compState(c) === 'open');
    const other = S.comps.filter((c) => compState(c) !== 'open');
    if (!S.comps.length) return stateBox('empty', 'ยังไม่มีรายการแข่งขัน', 'รายการจะแสดงเมื่อผู้จัดงานเผยแพร่');
    const pick = (c, dis) => `<button type="button" class="pick-card" data-comp="${esc(c.competitionId)}" ${dis ? 'disabled' : ''}>
      <img src="${BASE}assets/images/decor/${decoFor(c.competitionId)}.svg" alt="" style="width:40px;height:40px" aria-hidden="true">
      <strong>${esc(c.nameTH)}</strong><small>${typeLabel(c.competitionType)} · ${c.divisions.map((d) => esc(d.educationLevelNameTH)).join(', ')}</small>
      <span class="state-dot ${REG_STATE[compState(c)].cls}" style="padding:0;background:none">${REG_STATE[compState(c)].th}</span></button>`;
    return `<h2 style="font-size:1.25rem;color:var(--burgundy)">เลือกรายการที่ต้องการสมัคร</h2>
      ${open.length ? `<div class="pick-grid">${open.map((c) => pick(c)).join('')}</div>` : stateBox('empty', 'ขณะนี้ยังไม่มีรายการที่เปิดรับสมัคร', 'ดูกำหนดการเปิดรับสมัครได้ที่หน้าปฏิทินกิจกรรม')}
      ${other.length ? `<h3 style="font-size:1rem;color:var(--text-muted);margin-top:26px">รายการอื่น (ยังไม่เปิด/ปิดรับแล้ว)</h3><div class="pick-grid">${other.map((c) => pick(c, true)).join('')}</div>` : ''}`;
  }

  /* ---------- Step 2 ---------- */
  function step2() {
    const c = S.comp;
    const divs = c.divisions;
    return `<h2 style="font-size:1.25rem;color:var(--burgundy)">เลือกช่วงชั้น และอ่านกติกา</h2>
      <div class="pick-grid" style="margin-bottom:22px">${divs.map((d) => {
        const st = d.registrationState === 'open' && d.remaining === 0 ? 'full' : d.registrationState;
        return `<button type="button" class="pick-card" data-div="${esc(d.divisionId)}" aria-pressed="${S.div && S.div.divisionId === d.divisionId}" ${st !== 'open' ? 'disabled' : ''}>
          <strong>${esc(d.educationLevelNameTH)}</strong><small class="en">${esc(d.educationLevelNameEN)}</small>
          <small>${d.maxEntries ? `เหลือ ${d.remaining} จาก ${d.maxEntries} ${c.competitionType === 'team' ? 'ทีม' : 'คน'}` : `สมัครแล้ว ${d.entryCount}`}</small>
          <span class="state-dot ${REG_STATE[st].cls}" style="padding:0;background:none">${REG_STATE[st].th}</span></button>`;
      }).join('')}</div>
      ${S.div ? `<div class="card" style="margin-bottom:18px"><div class="card-body">
          <h3 style="font-size:1.05rem;color:var(--burgundy)">กำหนดการ</h3>${PKComp.scheduleHtml(S.div)}
          ${c.rules || S.div.rulesOverride ? `<h3 style="font-size:1.05rem;color:var(--burgundy);margin-top:18px">กติกาการแข่งขัน</h3><div class="rules-box">${esc(S.div.rulesOverride || c.rules)}</div>` : ''}
          <h3 style="font-size:1.05rem;color:var(--burgundy);margin-top:18px">เงื่อนไขการสมัคร</h3>${PKComp.conditionHtml(c, S.div, S.idx)}
        </div></div>
        <label class="check-line"><input type="checkbox" id="accept" ${S.accepted ? 'checked' : ''}> <span>ข้าพเจ้าได้อ่านกติกาและเงื่อนไขแล้ว และยืนยันว่าข้อมูลที่จะกรอกเป็นความจริง</span></label>` : ''}
      <div style="display:flex;justify-content:space-between;gap:10px;margin-top:20px">
        <button type="button" class="btn btn-outline" data-act="back"><i data-lucide="arrow-left"></i> ย้อนกลับ</button>
        <button type="button" class="btn btn-primary" data-act="to3" ${S.div && S.accepted ? '' : 'disabled'}>ถัดไป <i data-lucide="arrow-right"></i></button></div>`;
  }

  /* ---------- Step 3 ---------- */
  function memberCard(x, i) {
    const m = mode(); const r = range(); const team = S.comp.competitionType === 'team';
    const nameField = `<div class="form-group"><label class="form-label" for="m-name-${i}">ชื่อ–นามสกุล <span class="req">*</span></label>
      <input class="form-control" id="m-name-${i}" data-m="${i}" data-f="studentName" value="${esc(x.studentName)}" placeholder="เช่น เด็กหญิงใจดี รักเรียน" autocomplete="off" maxlength="120"></div>`;
    let rest = '';
    if (m === 'F') {
      rest = ''; // แข่งแบบอิสระ: กรอกเฉพาะชื่อ–นามสกุล
    } else if (m === 'A' || m === 'I') {
      rest = `<div class="form-group"><label class="form-label" for="m-grade-${i}">ระดับชั้น <span class="req">*</span></label>
          <select class="form-control" id="m-grade-${i}" data-m="${i}" data-f="gradeId">${gradeOptions(x.gradeId)}</select></div>
        <div class="form-group"><label class="form-label" for="m-room-${i}">ห้องเรียน <span class="req">*</span></label>
          <select class="form-control" id="m-room-${i}" data-m="${i}" data-f="classroomId">${roomOptions(x.gradeId, x.classroomId)}</select></div>`;
    } else if (m === 'B') {
      rest = `<div class="form-group"><span class="form-label">ระดับชั้น</span><div class="locked-field"><i data-lucide="lock" style="width:14px"></i>${esc((S.idx.grades[S.form.teamGradeId] || {}).gradeName || 'เลือกด้านบน')}</div></div>
        <div class="form-group"><label class="form-label" for="m-room-${i}">ห้องเรียน <span class="req">*</span></label>
          <select class="form-control" id="m-room-${i}" data-m="${i}" data-f="classroomId">${roomOptions(S.form.teamGradeId, x.classroomId)}</select></div>`;
    } else {
      rest = `<div class="form-group" style="grid-column:span 2"><span class="form-label">ระดับชั้น / ห้อง</span><div class="locked-field"><i data-lucide="lock" style="width:14px"></i>${esc((S.idx.rooms[S.form.teamClassroomId] || {}).classroomName || 'เลือกห้องของทีมด้านบน')}</div></div>`;
    }
    return `<div class="member-card">
      <h4><i data-lucide="${team ? 'user-round' : 'user'}" style="width:18px"></i>${team ? `สมาชิกคนที่ ${i + 1}${i === 0 ? ' (หัวหน้าทีม)' : ''}` : 'ผู้เข้าแข่งขัน'}</h4>
      ${team && S.form.members.length > r.min ? `<button type="button" class="btn btn-sm btn-outline remove" data-remove="${i}" aria-label="ลบสมาชิกคนที่ ${i + 1}"><i data-lucide="trash-2"></i></button>` : ''}
      <div class="form-row">${nameField}${rest}</div></div>`;
  }

  function step3() {
    const f = S.form; const m = mode(); const r = range(); const team = S.comp.competitionType === 'team';
    const teamSel = m === 'C' ? `<div class="form-row-2">
        <div class="form-group"><label class="form-label" for="t-grade">ระดับชั้นของทีม <span class="req">*</span></label><select class="form-control" id="t-grade" data-t="teamGradeId">${gradeOptions(f.teamGradeId)}</select></div>
        <div class="form-group"><label class="form-label" for="t-room">ห้องเรียนของทีม <span class="req">*</span></label><select class="form-control" id="t-room" data-t="teamClassroomId">${roomOptions(f.teamGradeId, f.teamClassroomId)}</select>
          <div class="form-hint">สมาชิกทุกคนจะใช้ห้องเรียนนี้</div></div></div>`
      : m === 'B' ? `<div class="form-group" style="max-width:320px"><label class="form-label" for="t-grade">ระดับชั้นของทีม <span class="req">*</span></label><select class="form-control" id="t-grade" data-t="teamGradeId">${gradeOptions(f.teamGradeId)}</select>
          <div class="form-hint">สมาชิกทุกคนต้องอยู่ระดับชั้นนี้ เลือกห้องแยกรายคนได้</div></div>` : '';
    return `<form id="reg-form" novalidate>
      <div id="err-box"></div>
      ${team ? `<div class="card" style="margin-bottom:18px"><div class="card-body">
        <h3 style="font-size:1.05rem;color:var(--burgundy)">ข้อมูลทีม</h3>
        <div class="alert alert-info"><i data-lucide="info"></i><div>${esc(PKComp.MODE_TEXT[m])} · สมาชิก ${r.min === r.max ? r.min : r.min + '–' + r.max} คน</div></div>
        <div class="form-group"><label class="form-label" for="t-name">ชื่อทีม <span class="req">*</span></label><input class="form-control" id="t-name" data-t="teamName" value="${esc(f.teamName)}" maxlength="100" autocomplete="off"></div>
        ${teamSel}</div></div>` : ''}
      <h3 style="font-size:1.05rem;color:var(--burgundy)">${team ? `สมาชิกทีม (${f.members.length}/${r.max})` : 'ข้อมูลผู้เข้าแข่งขัน'}</h3>
      ${m === 'F' && !team ? `<div class="alert alert-info"><i data-lucide="info"></i><div>${esc(PKComp.MODE_TEXT.F)}</div></div>` : ''}
      <div id="members">${f.members.map(memberCard).join('')}</div>
      ${team && f.members.length < r.max ? '<button type="button" class="btn btn-outline btn-sm" data-act="add-member"><i data-lucide="user-plus"></i> เพิ่มสมาชิก</button>' : ''}
      <div class="card" style="margin-top:20px"><div class="card-body">
        <h3 style="font-size:1.05rem;color:var(--burgundy)">ผู้ติดต่อ / ครูผู้ควบคุม</h3>
        <div class="form-row">
          <div class="form-group"><label class="form-label" for="c-name">ชื่อผู้ติดต่อ <span class="req">*</span></label><input class="form-control" id="c-name" data-t="contactName" value="${esc(f.contactName)}" maxlength="120"></div>
          <div class="form-group"><label class="form-label" for="c-phone">เบอร์โทร</label><input class="form-control" id="c-phone" data-t="contactPhone" value="${esc(f.contactPhone)}" inputmode="tel" maxlength="20" placeholder="08xxxxxxxx"></div>
          <div class="form-group"><label class="form-label" for="c-email">อีเมล</label><input class="form-control" id="c-email" type="email" data-t="contactEmail" value="${esc(f.contactEmail)}" maxlength="120"></div>
        </div>
        <p class="form-hint" style="margin:0"><i data-lucide="shield-check" style="width:14px;vertical-align:-2px"></i> ข้อมูลติดต่อใช้เพื่อการประสานงานเท่านั้น ไม่แสดงในหน้ารายชื่อผู้สมัคร</p>
      </div></div>
      <div style="display:flex;justify-content:space-between;gap:10px;margin-top:20px">
        <button type="button" class="btn btn-outline" data-act="back"><i data-lucide="arrow-left"></i> ย้อนกลับ</button>
        <button type="submit" class="btn btn-primary">ตรวจสอบข้อมูล <i data-lucide="arrow-right"></i></button></div>
    </form>`;
  }

  /* ---------- Step 4 ---------- */
  function step4() {
    const f = S.form; const team = S.comp.competitionType === 'team'; const m = mode();
    const members = buildMembers();
    return `<div class="card"><div class="card-body">
      <h2 style="font-size:1.2rem;color:var(--burgundy)">ตรวจสอบข้อมูลก่อนส่ง</h2>
      <dl class="summary-list">
        <div><dt>รายการ</dt><dd>${esc(S.comp.nameTH)}</dd></div>
        <div><dt>ช่วงชั้น</dt><dd>${esc(S.div.educationLevelNameTH)}</dd></div>
        ${team ? `<div><dt>ชื่อทีม</dt><dd>${esc(f.teamName)}</dd></div>` : ''}
        <div><dt>ผู้ติดต่อ</dt><dd>${esc(f.contactName)}${f.contactPhone ? ' · ' + esc(f.contactPhone) : ''}</dd></div>
      </dl>
      <table class="part-table" style="margin-top:16px"><thead><tr><th>#</th><th>ชื่อ–นามสกุล</th><th>ระดับชั้น / ห้อง</th></tr></thead><tbody>
        ${members.map((x, i) => `<tr><td class="no">${i + 1}</td><td>${esc(x.studentName)}</td><td>${esc((S.idx.rooms[x.classroomId] || {}).classroomName || (m === 'F' ? 'แข่งแบบอิสระ' : ''))}</td></tr>`).join('')}
      </tbody></table>
      <div id="submit-err" style="margin-top:14px"></div>
      <div style="display:flex;justify-content:space-between;gap:10px;margin-top:20px;flex-wrap:wrap">
        <button type="button" class="btn btn-outline" data-act="back"><i data-lucide="pencil"></i> แก้ไขข้อมูล</button>
        <button type="button" class="btn btn-gold btn-lg" data-act="submit" id="submit-btn"><i data-lucide="send"></i> ยืนยันและส่งใบสมัคร</button></div>
    </div></div>`;
  }

  /* ---------- Done ---------- */
  function resultCard(r, title) {
    return `<div class="card card-gold-top" style="max-width:720px;margin:0 auto"><div class="success-card">
      <img src="${BASE}assets/images/decor/gift.svg" alt="" style="width:90px;margin:0 auto 6px" aria-hidden="true">
      <h2 style="color:var(--burgundy);margin-bottom:4px">${esc(title)}</h2>
      <div class="muted">รหัสการสมัคร · Registration Code</div>
      <div class="code" id="reg-code">${esc(r.registrationCode)}</div>
      <p><span class="status-pill ${esc(r.status)}">${esc(r.statusLabel)}</span></p>
      ${r.statusNote ? `<div class="alert alert-warn" style="text-align:left"><i data-lucide="message-square-warning"></i><div><b>หมายเหตุจากผู้จัดงาน:</b> ${esc(r.statusNote)}</div></div>` : ''}
      <dl class="summary-list" style="text-align:left;max-width:520px;margin:18px auto 0">
        <div><dt>รายการ</dt><dd>${esc(r.competitionNameTH)}</dd></div>
        <div><dt>ช่วงชั้น</dt><dd>${esc(r.educationLevelNameTH)}</dd></div>
        ${r.teamName ? `<div><dt>ชื่อทีม</dt><dd>${esc(r.teamName)}</dd></div>` : ''}
        ${r.members.map((x, i) => `<div><dt>${r.members.length > 1 ? 'สมาชิก ' + (i + 1) : 'ผู้เข้าแข่งขัน'}</dt><dd>${esc(x.studentName)}${x.classroomName ? ` <span class="muted">(${esc(x.classroomName)})</span>` : ''}</dd></div>`).join('')}
        <div><dt>ส่งเมื่อ</dt><dd>${esc(fmt.dateTime(r.submittedAt))}</dd></div>
      </dl>
    </div></div>`;
  }
  function stepDone() {
    const r = S.result.registration;
    return resultCard(r, 'สมัครเรียบร้อยแล้ว!') + `
      <div class="alert alert-info" style="max-width:720px;margin:18px auto"><i data-lucide="info"></i><div>
        กรุณาจด/ถ่ายภาพ <b>รหัสการสมัคร</b> ไว้ ใช้คู่กับชื่อ–นามสกุลผู้เข้าแข่งขันเพื่อตรวจสอบสถานะได้ที่แท็บ "ตรวจสอบสถานะการสมัคร"
        ${r.status === 'pending' ? '<br>ใบสมัครอยู่ระหว่างรอผู้จัดงานตรวจสอบ' : ''}</div></div>
      <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap">
        <button type="button" class="btn btn-outline" data-act="copy"><i data-lucide="copy"></i> คัดลอกรหัส</button>
        <button type="button" class="btn btn-outline" data-act="print"><i data-lucide="printer"></i> พิมพ์</button>
        <a class="btn btn-outline" href="participants.html?competitionId=${encodeURIComponent(S.comp.competitionId)}"><i data-lucide="users"></i> ดูรายชื่อผู้สมัคร</a>
        <button type="button" class="btn btn-primary" data-act="again"><i data-lucide="plus"></i> สมัครรายการอื่น</button></div>`;
  }

  /* ---------- Status tab ---------- */
  function renderStatusTab() {
    root.innerHTML = renderTabs() + `<div style="max-width:560px;margin:0 auto">
      <form class="card card-gold-top" id="status-form" novalidate><div class="card-body">
        <h2 style="font-size:1.2rem;color:var(--burgundy)">ตรวจสอบสถานะการสมัคร</h2>
        <p class="muted" style="font-size:.92rem">กรอกรหัสการสมัคร และชื่อ–นามสกุลของผู้เข้าแข่งขันคนใดคนหนึ่งในใบสมัคร</p>
        <div class="form-group"><label class="form-label" for="s-code">รหัสการสมัคร <span class="req">*</span></label>
          <input class="form-control en" id="s-code" placeholder="PKXXXXXX" maxlength="12" autocomplete="off" style="text-transform:uppercase;letter-spacing:2px"></div>
        <div class="form-group"><label class="form-label" for="s-name">ชื่อ–นามสกุลผู้เข้าแข่งขัน <span class="req">*</span></label>
          <input class="form-control" id="s-name" maxlength="120" autocomplete="off"></div>
        <div id="s-err"></div>
        <button class="btn btn-primary btn-block" id="s-btn"><i data-lucide="search-check"></i> ตรวจสอบ</button>
      </div></form></div><div id="s-result" style="margin-top:22px" aria-live="polite"></div>`;
    bindTabs();
    const form = document.getElementById('status-form');
    form.onsubmit = async (e) => {
      e.preventDefault();
      const code = document.getElementById('s-code').value.trim(), name = document.getElementById('s-name').value.trim();
      const errBox = document.getElementById('s-err');
      errBox.innerHTML = '';
      if (!code || !name) { errBox.innerHTML = '<div class="error-summary">กรุณากรอกรหัสการสมัครและชื่อ–นามสกุล</div>'; return; }
      const btn = document.getElementById('s-btn');
      if (btn.disabled) return;
      btn.disabled = true; btn.classList.add('is-loading');
      try {
        const r = await PKApi.post('checkRegistrationStatus', { registrationCode: code, studentName: name }, { auth: false });
        document.getElementById('s-result').innerHTML = resultCard(r, 'สถานะการสมัคร');
      } catch (err) {
        document.getElementById('s-result').innerHTML = '';
        errBox.innerHTML = `<div class="error-summary">${esc(err.message)}</div>`;
      } finally { btn.disabled = false; btn.classList.remove('is-loading'); icons(); }
    };
    icons();
  }

  /* ====================== events ====================== */
  function bindTabs() {
    root.querySelectorAll('[data-tab]').forEach((t) => t.onclick = () => {
      S.tab = t.dataset.tab;
      history.replaceState(null, '', S.tab === 'status' ? '?tab=status' : location.pathname);
      render();
    });
  }

  function selectComp(id) {
    S.comp = S.comps.find((c) => c.competitionId === id) || null;
    if (!S.comp) return;
    const open = S.comp.divisions.filter((d) => d.registrationState === 'open' && d.remaining !== 0);
    S.div = open.length === 1 ? open[0] : null;
    S.accepted = false; S.step = 2;
    render();
  }

  function goStep(n) {
    S.step = n;
    render();
    root.scrollIntoView({ behavior: PK.reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }

  function bind() {
    bindTabs();
    root.querySelectorAll('[data-comp]').forEach((b) => b.onclick = () => selectComp(b.dataset.comp));
    root.querySelectorAll('[data-div]').forEach((b) => b.onclick = () => { S.div = S.comp.divisions.find((d) => d.divisionId === b.dataset.div); render(); });
    const acc = document.getElementById('accept');
    if (acc) acc.onchange = () => { S.accepted = acc.checked; root.querySelector('[data-act="to3"]').disabled = !S.accepted; };

    root.querySelectorAll('[data-act]').forEach((b) => b.onclick = async () => {
      const a = b.dataset.act;
      if (a === 'change-comp') { S.comp = null; S.div = null; S.form = null; goStep(1); }
      else if (a === 'back') goStep(Math.max(1, S.step - 1));
      else if (a === 'to3') {
        const draft = loadDraft();
        S.form = S.form && S.form._div === S.div.divisionId ? S.form : (draft || blankForm());
        S.form._div = S.div.divisionId;
        goStep(3);
      } else if (a === 'add-member') { S.form.members.push({ studentName: '', gradeId: '', classroomId: '' }); saveDraft(); render(); }
      else if (a === 'submit') submit(b);
      else if (a === 'copy') { try { await navigator.clipboard.writeText(S.result.registration.registrationCode); PK.toast('success', 'คัดลอกรหัสแล้ว'); } catch (e) { PK.toast('info', S.result.registration.registrationCode); } }
      else if (a === 'print') window.print();
      else if (a === 'again') { S.comp = null; S.div = null; S.form = null; S.result = null; S.idemKey = newKey(); load(); }
    });
    root.querySelectorAll('[data-remove]').forEach((b) => b.onclick = () => { S.form.members.splice(Number(b.dataset.remove), 1); saveDraft(); render(); });

    const form = document.getElementById('reg-form');
    if (form) {
      form.addEventListener('input', onField);
      form.addEventListener('change', onField);
      form.onsubmit = (e) => {
        e.preventDefault();
        const errs = validate();
        const box = document.getElementById('err-box');
        if (errs.length) {
          box.innerHTML = `<div class="error-summary" role="alert" tabindex="-1"><b>กรุณาแก้ไขข้อมูล ${errs.length} รายการ</b><ul>${errs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
          box.firstChild.focus();
          return;
        }
        goStep(4);
      };
    }
  }

  function onField(e) {
    const el = e.target;
    if (el.dataset.t) {
      S.form[el.dataset.t] = el.value;
      if (el.dataset.t === 'teamGradeId' && e.type === 'change') {
        S.form.teamClassroomId = '';
        S.form.members.forEach((m) => { m.classroomId = ''; });
        saveDraft(); render(); return;
      }
      if (el.dataset.t === 'teamClassroomId' && e.type === 'change') { saveDraft(); render(); return; } // อัปเดตช่องห้องที่ล็อกของสมาชิก
    } else if (el.dataset.m !== undefined) {
      const m = S.form.members[Number(el.dataset.m)];
      m[el.dataset.f] = el.value;
      if (el.dataset.f === 'gradeId' && e.type === 'change') {
        m.classroomId = '';
        const room = document.getElementById('m-room-' + el.dataset.m);
        if (room) room.innerHTML = roomOptions(m.gradeId, '');
      }
    }
    saveDraft();
  }

  async function submit(btn) {
    if (S.submitting) return;
    S.submitting = true;
    btn.disabled = true; btn.classList.add('is-loading');
    const box = document.getElementById('submit-err');
    box.innerHTML = '';
    try {
      const res = await PKApi.post('submitRegistration', {
        divisionId: S.div.divisionId, teamName: S.form.teamName.trim(), contactName: S.form.contactName.trim(),
        contactPhone: S.form.contactPhone.trim(), contactEmail: S.form.contactEmail.trim(),
        members: buildMembers(), idempotencyKey: S.idemKey
      }, { auth: false });
      S.result = res;
      clearDraft();
      S.idemKey = newKey();
      S.step = 5;
      render();
      window.scrollTo({ top: 0, behavior: PK.reducedMotion ? 'auto' : 'smooth' });
    } catch (err) {
      const list = err.data && err.data.errors ? err.data.errors : [err.message];
      box.innerHTML = `<div class="error-summary" role="alert"><b>ส่งใบสมัครไม่สำเร็จ</b><ul>${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`;
      // คำขอที่ไม่ได้ถึง Server ให้ใช้ idempotencyKey เดิมเมื่อกดซ้ำ; ถ้า Server ปฏิเสธแล้ว เปลี่ยน key ได้
      if (err.code !== 'NETWORK_ERROR' && err.code !== 'TIMEOUT') S.idemKey = newKey();
    } finally {
      S.submitting = false;
      btn.disabled = false; btn.classList.remove('is-loading');
    }
  }

  /* ====================== load ====================== */
  async function load() {
    root.innerHTML = '<div class="skeleton" style="height:60px;max-width:420px;margin:0 auto 24px"></div><div class="pick-grid">' + '<div class="skeleton" style="height:150px"></div>'.repeat(4) + '</div>';
    try {
      const [settings, comps, levels] = await Promise.all([PK.loadSettings(), PKApi.get('getPublicCompetitions'), PK.structure()]);
      PK.applySettings(settings);
      if (!PK.requireModule(settings, 'module_registration', root, 'ระบบรับสมัคร')) return;
      S.comps = comps; S.idx = PK.indexStructure(levels);
      const pre = param('competitionId');
      if (pre && S.tab === 'register' && comps.some((c) => c.competitionId === pre && compState(c) === 'open')) return selectComp(pre);
      render();
    } catch (err) {
      PK.applySettings(null);
      PK.showError(root, err, load);
    }
  }
  load();
};
