/**
 * PK Christmas 2026 — admin-competitions.js
 * เมนู "จัดการรายการแข่งขัน": รายการ + ตัวแก้ไข (ข้อมูลรายการ, ช่วงชั้น/Division, เงื่อนไขคละชั้น, กำหนดการ)
 * รูปแบบการกรอกข้อมูล: ต้องกรอกระดับชั้น/ห้อง หรือ แข่งแบบอิสระ (ไม่ต้องกรอกระดับชั้น)
 * รูปแบบการรับสมัคร (ทีม): แบบต้องอยู่ชั้นเดียวกัน ห้องด้วยกัน (C) | แบบยืดหยุ่น (A) · ห้ามคละช่วงชั้นเสมอ · B = ค่าเดิมจากเวอร์ชันก่อน
 */
(function () {
  const A = window.PKAdmin;
  const { esc, icons, fmtDT, toast, showApiError, loading, errorState, withBusy, drawer, uploadFile, adminStructure, dtLocal } = A;
  const STATUS = { draft: 'ฉบับร่าง', published: 'เผยแพร่', archived: 'เก็บถาวร' };
  const MODE_TEXT = PKComp.MODE_TEXT;
  const MODE_SHORT = { C: 'ชั้นเดียวกัน ห้องด้วยกัน', A: 'ยืดหยุ่น', B: 'ชั้นเดียวกัน ต่างห้องได้', F: 'อิสระ' };
  const MODE_FLAGS = { C: [false, false], B: [false, true], A: [true, true] };
  const modeOf = (g, r) => (g ? 'A' : r ? 'B' : 'C');
  const S = { list: [], q: '', archived: false };

  async function viewCompetitions() {
    loading();
    try {
      S.list = await PKApi.post('getAdminCompetitions', { includeArchived: S.archived });
      await adminStructure();
    } catch (err) { return errorState(err, viewCompetitions); }
    render();
  }

  function render() {
    const q = S.q.trim().toLowerCase();
    const items = S.list.filter((c) => !q || [c.nameTH, c.nameEN, c.competitionCode, c.category].join(' ').toLowerCase().includes(q));
    A.view().innerHTML = `<section class="panel">
      <div class="panel-head"><h2>รายการแข่งขันทั้งหมด (${S.list.length})</h2>
        <div class="toolbar">
          <input class="form-control" id="cq" placeholder="ค้นหา..." value="${esc(S.q)}" aria-label="ค้นหารายการ">
          <label class="inline-check"><input type="checkbox" id="carch" ${S.archived ? 'checked' : ''}> แสดงที่เก็บถาวร</label>
          <button class="btn btn-primary btn-sm" id="cadd"><i data-lucide="plus"></i> เพิ่มรายการแข่งขัน</button>
        </div></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>รหัส</th><th>ชื่อรายการ</th><th>ประเภท</th><th>ช่วงชั้น / ผู้สมัคร</th><th>สถานะ</th><th></th></tr></thead><tbody>
      ${items.map((c) => `<tr>
        <td><code>${esc(c.competitionCode || '-')}</code></td>
        <td><strong>${esc(c.nameTH)}</strong><div class="member-line">${esc(c.nameEN || '')}${c.category ? ' · ' + esc(c.category) : ''}</div></td>
        <td>${c.competitionType === 'team' ? `ทีม ${c.minMembers}–${c.maxMembers} คน` : 'เดี่ยว'}${c.participantInfoMode === 'free' ? '<div><span class="status-chip published">แข่งแบบอิสระ</span></div>' : ''}</td>
        <td>${c.divisions.map((d) => `<div class="member-line"><span class="status-chip ${d.status === 'inactive' ? 'inactive' : 'active'}">${esc(d.educationLevelNameTH)}</span>
          ${d.entryCount}${d.maxEntries ? '/' + d.maxEntries : ''} ${c.competitionType === 'team' ? 'ทีม' : 'คน'}
          ${c.participantInfoMode === 'free' ? '' : c.competitionType === 'team' ? ' · ' + MODE_SHORT[modeOf(d.eligibility.allowMixedGrades, d.eligibility.allowMixedClassrooms)] : ''}</div>`).join('') || '<span class="muted">-</span>'}</td>
        <td><span class="status-chip ${esc(c.status)}">${esc(STATUS[c.status] || c.status)}</span></td>
        <td><div class="row-actions">
          <button class="btn btn-sm btn-outline" data-edit="${esc(c.competitionId)}" title="แก้ไข"><i data-lucide="pencil"></i></button>
          <a class="btn btn-sm btn-outline" href="#registrations" data-regs="${esc(c.competitionId)}" title="ผู้สมัคร"><i data-lucide="users"></i></a>
          <a class="btn btn-sm btn-outline" href="#results" title="ผลการแข่งขัน"><i data-lucide="medal"></i></a>
          <button class="btn btn-sm btn-outline" data-arch="${esc(c.competitionId)}" title="${c.status === 'archived' ? 'นำกลับ' : 'เก็บถาวร'}"><i data-lucide="${c.status === 'archived' ? 'archive-restore' : 'archive'}"></i></button>
        </div></td></tr>`).join('') || '<tr><td colspan="6" class="text-center muted" style="padding:30px">ยังไม่มีรายการแข่งขัน — กด "เพิ่มรายการแข่งขัน"</td></tr>'}
      </tbody></table></div></section>`;
    icons();
    const v = A.view();
    v.querySelector('#cq').oninput = (e) => { S.q = e.target.value; const pos = e.target.selectionStart; render(); const el = A.view().querySelector('#cq'); el.focus(); el.setSelectionRange(pos, pos); };
    v.querySelector('#carch').onchange = (e) => { S.archived = e.target.checked; viewCompetitions(); };
    v.querySelector('#cadd').onclick = () => openEditor(null);
    v.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => openEditor(S.list.find((c) => c.competitionId === b.dataset.edit)));
    v.querySelectorAll('[data-regs]').forEach((b) => b.onclick = () => { sessionStorage.setItem('pk_admin_reg_comp', b.dataset.regs); });
    v.querySelectorAll('[data-arch]').forEach((b) => b.onclick = async () => {
      const c = S.list.find((x) => x.competitionId === b.dataset.arch);
      const toArchive = c.status !== 'archived';
      const r = await Swal.fire({ title: toArchive ? 'เก็บถาวรรายการนี้?' : 'นำรายการกลับมา?', text: toArchive ? 'รายการจะถูกซ่อนจากเว็บไซต์ ข้อมูลผู้สมัครและผลยังอยู่ครบ' : 'รายการจะกลับเป็นฉบับร่าง',
        input: 'text', inputPlaceholder: 'เหตุผล (ไม่บังคับ)', showCancelButton: true, confirmButtonText: 'ยืนยัน', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20' });
      if (!r.isConfirmed) return;
      try { await PKApi.post('archiveCompetition', { competitionId: c.competitionId, archive: toArchive, reason: r.value }); toast('success', 'บันทึกแล้ว'); viewCompetitions(); }
      catch (err) { showApiError(err); }
    });
  }

  /* ---------------- Editor ---------------- */
  function divisionBlock(level, d, isTeam, compMin, compMax) {
    const on = !!d && d.status !== 'inactive';
    const e = (d && d.eligibility) || {};
    const grades = level.grades.filter((g) => g.status !== 'inactive');
    const allowed = d && d.allowedGradeIds && d.allowedGradeIds.length ? d.allowedGradeIds : grades.map((g) => g.gradeId);
    const id = level.educationLevelId;
    return `<div class="div-editor ${on ? '' : 'off'}" data-level="${esc(id)}" data-division="${esc(d ? d.divisionId : '')}" data-entries="${d ? d.entryCount : 0}">
      <h4><label class="inline-check"><input type="checkbox" data-on ${on ? 'checked' : ''}> ${esc(level.nameTH)} <span class="en muted" style="font-weight:400">${esc(level.nameEN)}</span></label>
        ${d && d.entryCount ? `<span class="status-chip active">${d.entryCount} ผู้สมัคร</span>` : ''}</h4>
      <div data-body ${on ? '' : 'hidden'}>
        <div class="form-group grade-only"><span class="form-label">ระดับชั้นที่มีสิทธิ์สมัคร</span><div class="grade-checks">
          ${grades.map((g) => `<label><input type="checkbox" data-grade value="${esc(g.gradeId)}" ${allowed.includes(g.gradeId) ? 'checked' : ''}> ${esc(g.gradeName)}</label>`).join('')}</div></div>
        <div class="form-grid">
          <div class="form-group"><label class="form-label">จำนวนที่รับสูงสุด (${isTeam ? 'ทีม' : 'คน'})</label><input class="form-control" type="number" min="1" data-f="maxEntries" value="${esc(d && d.maxEntries || '')}" placeholder="ว่าง = ไม่จำกัด"></div>
          <div class="form-group grade-only"><label class="form-label">สูงสุดต่อห้องเรียน</label><input class="form-control" type="number" min="1" data-f="maxEntriesPerClassroom" value="${esc(d && d.maxEntriesPerClassroom || '')}" placeholder="ว่าง = ไม่จำกัด"></div>
          <div class="form-group"><label class="form-label">เปิดรับสมัคร</label><input class="form-control" type="datetime-local" data-f="registrationStart" value="${esc(dtLocal(d && d.registrationStart))}"></div>
          <div class="form-group"><label class="form-label">ปิดรับสมัคร</label><input class="form-control" type="datetime-local" data-f="registrationEnd" value="${esc(dtLocal(d && d.registrationEnd))}"></div>
          <div class="form-group"><label class="form-label">เริ่มแข่งขัน</label><input class="form-control" type="datetime-local" data-f="competitionStart" value="${esc(dtLocal(d && d.competitionStart))}"></div>
          <div class="form-group"><label class="form-label">สิ้นสุดการแข่งขัน</label><input class="form-control" type="datetime-local" data-f="competitionEnd" value="${esc(dtLocal(d && d.competitionEnd))}"></div>
          <div class="form-group full"><label class="form-label">สถานที่แข่งขัน</label><input class="form-control" data-f="location" value="${esc(d && d.location || '')}"></div>
        </div>
        <div class="team-only" ${isTeam ? '' : 'hidden'}>
          <div class="form-group grade-only"><label class="form-label">รูปแบบการรับสมัคร (ประเภททีม)</label>
            <select class="form-control" data-mode style="max-width:520px">
              <option value="C" ${modeOf(e.allowMixedGrades, e.allowMixedClassrooms || e.allowMixedGrades) === 'C' ? 'selected' : ''}>การรับสมัครแบบต้องอยู่ชั้นเดียวกัน ห้องด้วยกัน</option>
              <option value="A" ${modeOf(e.allowMixedGrades, e.allowMixedClassrooms || e.allowMixedGrades) === 'A' ? 'selected' : ''}>แบบยืดหยุ่น (ต่างชั้น ต่างห้อง สมัครด้วยกันได้)</option>
              ${modeOf(e.allowMixedGrades, e.allowMixedClassrooms || e.allowMixedGrades) === 'B' ? `<option value="B" selected>ชั้นเดียวกัน ต่างห้องได้ (ค่าเดิม)</option>` : ''}
            </select>
            <div class="mode-summary" data-summary></div></div>
          <div class="mode-summary free-only" hidden><b>แข่งแบบอิสระ:</b> สมาชิกกรอกแค่ชื่อ–นามสกุล ไม่ต้องเลือกระดับชั้น/ห้อง จึงต่างชั้น ต่างห้องอยู่ทีมเดียวกันได้</div>
          <div class="form-grid">
            <div class="form-group"><label class="form-label">สมาชิกขั้นต่ำ (เฉพาะช่วงชั้นนี้)</label><input class="form-control" type="number" min="2" data-f="minMembers" value="${esc(e.minMembers && e.minMembers !== compMin ? e.minMembers : '')}" placeholder="ใช้ค่าของรายการ"></div>
            <div class="form-group"><label class="form-label">สมาชิกสูงสุด (เฉพาะช่วงชั้นนี้)</label><input class="form-control" type="number" min="2" data-f="maxMembers" value="${esc(e.maxMembers && e.maxMembers !== compMax ? e.maxMembers : '')}" placeholder="ใช้ค่าของรายการ"></div>
          </div>
        </div>
        <div class="form-group"><label class="form-label">กติกาเพิ่มเติมเฉพาะช่วงชั้นนี้</label><textarea class="form-control" data-f="rulesOverride" rows="2">${esc(d && d.rulesOverride || '')}</textarea></div>
      </div></div>`;
  }

  function imgField(name, label, url, purpose, accept) {
    return `<div class="form-group full"><label class="form-label">${label}</label><div class="img-field">
      ${accept.includes('image') ? `<img class="preview" data-preview="${name}" src="${esc(url || '../assets/images/decor/gift.svg')}" alt="">` : ''}
      <input class="form-control" name="${name}" value="${esc(url || '')}" placeholder="https://...">
      <label class="btn btn-sm btn-outline" style="flex-shrink:0"><i data-lucide="upload"></i> อัปโหลด<input type="file" accept="${accept}" data-upload="${name}" data-purpose="${purpose}" hidden></label>
    </div></div>`;
  }

  async function openEditor(c) {
    const levels = (await adminStructure()).filter((l) => l.status !== 'inactive' || (c && c.divisions.some((d) => d.educationLevelId === l.educationLevelId)));
    const cats = [...new Set(S.list.map((x) => x.category).filter(Boolean))];
    const x = c || { competitionType: 'individual', status: 'draft', minMembers: 2, maxMembers: 5, divisions: [] };
    const isTeam = x.competitionType === 'team';
    const isFree = x.participantInfoMode === 'free';
    const lockFree = isFree && !!(c && c.totalEntries);
    const dr = drawer(c ? 'แก้ไขรายการแข่งขัน' : 'เพิ่มรายการแข่งขัน', `<form id="cform" novalidate>
      <fieldset class="fieldset"><legend>ข้อมูลรายการ</legend><div class="form-grid">
        <div class="form-group"><label class="form-label">รหัสรายการ</label><input class="form-control" name="competitionCode" value="${esc(x.competitionCode || '')}" placeholder="เช่น C01" maxlength="20"></div>
        <div class="form-group"><label class="form-label">สถานะ</label><select class="form-control" name="status">${Object.keys(STATUS).filter((k) => k !== 'archived' || x.status === 'archived').map((k) => `<option value="${k}" ${x.status === k ? 'selected' : ''}>${STATUS[k]}</option>`).join('')}</select>
          <div class="form-hint">ฉบับร่าง = ยังไม่แสดงบนเว็บไซต์</div></div>
        <div class="form-group full"><label class="form-label">ชื่อภาษาไทย <span class="req">*</span></label><input class="form-control" name="nameTH" value="${esc(x.nameTH || '')}" maxlength="200" required></div>
        <div class="form-group full"><label class="form-label">ชื่อภาษาอังกฤษ</label><input class="form-control" name="nameEN" value="${esc(x.nameEN || '')}" maxlength="200"></div>
        <div class="form-group"><label class="form-label">หมวดหมู่</label><input class="form-control" name="category" list="cat-list" value="${esc(x.category || '')}"><datalist id="cat-list">${cats.map((k) => `<option value="${esc(k)}">`).join('')}</datalist></div>
        <div class="form-group"><label class="form-label">ลำดับการแสดงผล</label><input class="form-control" type="number" name="sortOrder" value="${esc(x.sortOrder || '')}"></div>
        <div class="form-group full"><span class="form-label">ประเภท <span class="req">*</span></span>
          <div style="display:flex;gap:18px"><label class="inline-check"><input type="radio" name="competitionType" value="individual" ${!isTeam ? 'checked' : ''} ${c && c.totalEntries ? 'disabled' : ''}> ประเภทเดี่ยว</label>
          <label class="inline-check"><input type="radio" name="competitionType" value="team" ${isTeam ? 'checked' : ''} ${c && c.totalEntries ? 'disabled' : ''}> ประเภททีม</label></div>
          ${c && c.totalEntries ? '<div class="form-hint">มีผู้สมัครแล้ว เปลี่ยนประเภทไม่ได้</div>' : ''}</div>
        <div class="form-group full"><span class="form-label">รูปแบบการกรอกข้อมูลผู้สมัคร <span class="req">*</span></span>
          <div style="display:flex;gap:18px;flex-wrap:wrap">
            <label class="inline-check"><input type="radio" name="participantInfoMode" value="grade" ${!isFree ? 'checked' : ''} ${lockFree ? 'disabled' : ''}> ต้องกรอกระดับชั้นและห้องเรียน</label>
            <label class="inline-check"><input type="radio" name="participantInfoMode" value="free" ${isFree ? 'checked' : ''}> แข่งแบบอิสระ (ไม่ต้องกรอกระดับชั้น)</label></div>
          <div class="form-hint">${lockFree ? 'มีผู้สมัครแบบอิสระแล้ว จึงเปลี่ยนกลับเป็นแบบต้องกรอกระดับชั้นไม่ได้' : 'แข่งแบบอิสระ: กรอกเฉพาะชื่อ–นามสกุล ไม่ตรวจระดับชั้น/ห้อง และไม่จำกัดจำนวนต่อห้อง'}</div></div>
        <div class="form-group team-only" ${isTeam ? '' : 'hidden'}><label class="form-label">สมาชิกขั้นต่ำต่อทีม</label><input class="form-control" type="number" min="2" name="minMembers" value="${esc(x.minMembers || 2)}"></div>
        <div class="form-group team-only" ${isTeam ? '' : 'hidden'}><label class="form-label">สมาชิกสูงสุดต่อทีม</label><input class="form-control" type="number" min="2" name="maxMembers" value="${esc(x.maxMembers || 5)}"></div>
        <div class="form-group"><label class="form-label">นักเรียน 1 คนสมัครได้สูงสุด (รายการ)</label><input class="form-control" type="number" min="1" name="maxCompetitionsPerStudent" value="${esc(x.maxCompetitionsPerStudent || '')}" placeholder="ว่าง = ไม่จำกัด"></div>
        <div class="form-group"><label class="form-label">ครูผู้รับผิดชอบ</label><input class="form-control" name="coordinator" value="${esc(x.coordinator || '')}"></div>
        <div class="form-group full"><label class="form-label">ช่องทางติดต่อ</label><input class="form-control" name="contactInfo" value="${esc(x.contactInfo || '')}"></div>
        ${imgField('coverImageUrl', 'ภาพปก', x.coverImageUrl, 'competitions', 'image/jpeg,image/png,image/webp')}
        ${imgField('attachmentUrl', 'เอกสารประกอบ (PDF หรือลิงก์)', x.attachmentUrl, 'competitions', 'application/pdf')}
        <div class="form-group full"><label class="form-label">กติกาการแข่งขัน</label><textarea class="form-control" name="rules" rows="5">${esc(x.rules || '')}</textarea></div>
        <div class="form-group full"><label class="form-label">เกณฑ์การตัดสิน</label><textarea class="form-control" name="judgingCriteria" rows="4">${esc(x.judgingCriteria || '')}</textarea></div>
      </div></fieldset>
      <fieldset class="fieldset"><legend>ช่วงชั้นที่เปิดรับสมัคร</legend>
        <p class="form-hint" style="margin-top:0">เลือกทั้งสองช่วงชั้นได้ ระบบจะแยกการรับสมัครและประกาศผล ม.ต้น / ม.ปลาย ภายใต้รายการเดียวกัน · ไม่อนุญาตให้คละ ม.ต้น และ ม.ปลาย</p>
        ${levels.map((l) => divisionBlock(l, x.divisions.find((d) => d.educationLevelId === l.educationLevelId), isTeam, x.minMembers, x.maxMembers)).join('')}
      </fieldset></form>`, { wide: true, footer: '<button type="button" class="btn btn-outline" data-close>ยกเลิก</button><button type="button" class="btn btn-primary" id="csave"><i data-lucide="save"></i> บันทึก</button>' });
    const form = dr.el.querySelector('#cform');

    const refresh = () => {
      const team = form.querySelector('[name=competitionType]:checked').value === 'team';
      const free = form.querySelector('[name=participantInfoMode]:checked').value === 'free';
      form.querySelectorAll('.team-only').forEach((el) => { el.hidden = !team; });
      form.querySelectorAll('.div-editor').forEach((blk) => {
        const on = blk.querySelector('[data-on]').checked;
        blk.classList.toggle('off', !on);
        blk.querySelector('[data-body]').hidden = !on;
        blk.querySelectorAll('.grade-only').forEach((el) => { el.hidden = free; });
        blk.querySelectorAll('.free-only').forEach((el) => { el.hidden = !free; });
        const md = blk.querySelector('[data-mode]').value;
        blk.querySelector('[data-summary]').textContent = MODE_TEXT[md];
      });
    };
    form.addEventListener('change', (e) => {
      if (e.target.matches('[data-on]') && !e.target.checked && Number(e.target.closest('.div-editor').dataset.entries) > 0) {
        Swal.fire({ icon: 'info', title: 'ช่วงชั้นนี้มีผู้สมัครแล้ว', text: 'ระบบจะปิดการใช้งาน (ไม่ลบ) ผู้สมัครเดิมยังอยู่ครบ', confirmButtonColor: '#790D20' });
      }
      refresh();
    });
    form.querySelectorAll('[data-upload]').forEach((inp) => inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      const target = form.querySelector(`[name=${inp.dataset.upload}]`);
      target.disabled = true;
      try {
        target.value = await uploadFile(f, inp.dataset.purpose);
        const pv = form.querySelector(`[data-preview=${inp.dataset.upload}]`);
        if (pv) pv.src = target.value;
        toast('success', 'อัปโหลดแล้ว');
      } catch (err) { showApiError(err); } finally { target.disabled = false; inp.value = ''; }
    });
    refresh();

    dr.el.querySelector('#csave').onclick = (ev) => withBusy(ev.currentTarget, async () => {
      const fd = (n) => { const el = form.elements[n]; return el ? el.value.trim() : ''; };
      const team = form.querySelector('[name=competitionType]:checked').value;
      const competition = { competitionCode: fd('competitionCode'), nameTH: fd('nameTH'), nameEN: fd('nameEN'), category: fd('category'),
        competitionType: team, participantInfoMode: form.querySelector('[name=participantInfoMode]:checked').value, minMembers: fd('minMembers'), maxMembers: fd('maxMembers'), maxCompetitionsPerStudent: fd('maxCompetitionsPerStudent'),
        coordinator: fd('coordinator'), contactInfo: fd('contactInfo'), coverImageUrl: fd('coverImageUrl'), attachmentUrl: fd('attachmentUrl'),
        rules: form.elements.rules.value, judgingCriteria: form.elements.judgingCriteria.value, status: fd('status'), sortOrder: fd('sortOrder') };
      const divisions = [];
      const summary = [];
      form.querySelectorAll('.div-editor').forEach((blk) => {
        const on = blk.querySelector('[data-on]').checked;
        const existing = blk.dataset.division;
        if (!on && !existing) return;
        const val = (f) => { const el = blk.querySelector(`[data-f=${f}]`); return el ? el.value : ''; };
        const md = blk.querySelector('[data-mode]').value; const [g, r] = MODE_FLAGS[md] || MODE_FLAGS.C;
        divisions.push({ divisionId: existing || undefined, educationLevelId: blk.dataset.level, status: on ? 'active' : 'inactive',
          allowedGradeIds: [...blk.querySelectorAll('[data-grade]:checked')].map((i) => i.value),
          maxEntries: val('maxEntries'), maxEntriesPerClassroom: val('maxEntriesPerClassroom'),
          registrationStart: val('registrationStart'), registrationEnd: val('registrationEnd'), competitionStart: val('competitionStart'), competitionEnd: val('competitionEnd'),
          location: val('location'), rulesOverride: val('rulesOverride'), allowMixedGrades: g, allowMixedClassrooms: r, minMembers: val('minMembers'), maxMembers: val('maxMembers') });
        const name = blk.querySelector('h4 label').textContent.trim().split(/\s{2,}/)[0];
        if (on) summary.push(`<li><b>${esc(name)}</b>: ${competition.participantInfoMode === 'free' ? 'แข่งแบบอิสระ (ไม่ต้องกรอกระดับชั้น)' : team === 'team' ? esc(MODE_TEXT[md]) : 'ประเภทเดี่ยว'}${val('maxEntries') ? ` · รับ ${esc(val('maxEntries'))}` : ''}</li>`);
        else summary.push(`<li><b>${esc(name)}</b>: ปิดการใช้งาน</li>`);
      });
      if (!divisions.some((d) => d.status === 'active')) { Swal.fire({ icon: 'warning', title: 'กรุณาเลือกช่วงชั้นอย่างน้อย 1 ช่วงชั้น', confirmButtonColor: '#790D20' }); return; }
      const ok = await Swal.fire({ title: 'ยืนยันการบันทึก', icon: 'question', confirmButtonColor: '#790D20', showCancelButton: true, confirmButtonText: 'บันทึก', cancelButtonText: 'กลับไปแก้ไข',
        html: `<div style="text-align:left"><p><b>${esc(competition.nameTH || '(ไม่มีชื่อ)')}</b> — ${team === 'team' ? `ทีม ${esc(competition.minMembers)}–${esc(competition.maxMembers)} คน` : 'ประเภทเดี่ยว'} · ${esc(STATUS[competition.status])}</p>
          <ul style="padding-left:20px">${summary.join('')}</ul>${team === 'team' && competition.participantInfoMode !== 'free' ? '<p style="font-size:.85rem;color:#8C1D18">ไม่อนุญาตให้คละ ม.ต้น และ ม.ปลาย ทุกกรณี</p>' : ''}</div>` });
      if (!ok.isConfirmed) return;
      try {
        if (c) await PKApi.post('updateCompetition', { competitionId: c.competitionId, competition, divisions });
        else await PKApi.post('createCompetition', { competition, divisions });
        dr.close(true);
        toast('success', 'บันทึกรายการแข่งขันแล้ว');
        viewCompetitions();
      } catch (err) { showApiError(err); }
    });
  }

  A.views.competitions = viewCompetitions;
})();
