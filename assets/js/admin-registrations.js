/**
 * PK Christmas 2026 — admin-registrations.js
 * เมนู "จัดการผู้สมัคร": ค้นหา/กรอง, ยืนยัน/ต้องแก้ไข/ยกเลิก (ทีละรายการและหลายรายการ),
 * แก้ไขชื่อทีม/สมาชิก/เปลี่ยนตัว/ย้ายรายการ, เพิ่มผู้สมัครเอง, ตรวจผู้สมัครซ้ำ
 * Backend ตรวจเงื่อนไขเดียวกับหน้าสมัครทุกครั้ง และเตือนเมื่อมีผลรางวัลที่ยืนยันแล้ว
 */
(function () {
  const A = window.PKAdmin;
  const { esc, icons, fmtDT, toast, showApiError, loading, errorState, withBusy, drawer, adminStructure } = A;
  const STATUS = { pending: 'รอตรวจสอบ', confirmed: 'ยืนยันแล้ว', needs_fix: 'ต้องแก้ไข', cancelled: 'ยกเลิก' };
  const F = { competitionId: '', divisionId: '', status: '', gradeId: '', classroomId: '', search: '', page: 1 };
  let comps = [], levels = [], data = null, selected = new Set();

  const gradesAll = () => levels.flatMap((l) => l.grades);
  const roomsOf = (gid) => ((gradesAll().find((g) => g.gradeId === gid) || {}).classrooms || []);

  async function viewRegistrations() {
    const pre = sessionStorage.getItem('pk_admin_reg_comp');
    if (pre) { F.competitionId = pre; F.divisionId = ''; F.page = 1; sessionStorage.removeItem('pk_admin_reg_comp'); }
    loading();
    try {
      [comps, levels] = await Promise.all([PKApi.post('getAdminCompetitions', { includeArchived: true }), adminStructure()]);
      await load();
    } catch (err) { errorState(err, viewRegistrations); }
  }

  async function load() {
    data = await PKApi.post('getAdminRegistrations', Object.assign({}, F, { pageSize: 25 }));
    selected = new Set();
    render();
  }

  function render() {
    const comp = comps.find((c) => c.competitionId === F.competitionId);
    const rooms = F.gradeId ? roomsOf(F.gradeId) : [];
    const c = data.counts;
    A.view().innerHTML = `<section class="panel">
      <div class="panel-head"><h2>ใบสมัคร (${data.total})</h2>
        <div class="toolbar">
          <button class="btn btn-sm btn-outline" id="rdup"><i data-lucide="scan-search"></i> ตรวจผู้สมัครซ้ำ</button>
          <button class="btn btn-sm btn-primary" id="radd"><i data-lucide="user-plus"></i> เพิ่มผู้สมัคร</button></div></div>
      <div class="panel-body" style="padding-bottom:0">
        <form class="toolbar" id="rfilter" style="margin-bottom:12px">
          <select class="form-control" name="competitionId" aria-label="รายการแข่งขัน"><option value="">ทุกรายการ</option>${comps.map((x) => `<option value="${esc(x.competitionId)}" ${x.competitionId === F.competitionId ? 'selected' : ''}>${esc(x.nameTH)}</option>`).join('')}</select>
          <select class="form-control" name="divisionId" aria-label="ช่วงชั้น"><option value="">ทุกช่วงชั้น</option>${(comp ? comp.divisions : []).map((d) => `<option value="${esc(d.divisionId)}" ${d.divisionId === F.divisionId ? 'selected' : ''}>${esc(d.educationLevelNameTH)}</option>`).join('')}</select>
          <select class="form-control" name="gradeId" aria-label="ระดับชั้น"><option value="">ทุกระดับชั้น</option>${gradesAll().map((g) => `<option value="${esc(g.gradeId)}" ${g.gradeId === F.gradeId ? 'selected' : ''}>${esc(g.gradeName)}</option>`).join('')}</select>
          <select class="form-control" name="classroomId" aria-label="ห้อง" ${F.gradeId ? '' : 'disabled'}><option value="">ทุกห้อง</option>${rooms.map((r) => `<option value="${esc(r.classroomId)}" ${r.classroomId === F.classroomId ? 'selected' : ''}>${esc(r.classroomName)}</option>`).join('')}</select>
          <input class="form-control" name="search" placeholder="ค้นหาชื่อ/ทีม/รหัส" value="${esc(F.search)}" aria-label="ค้นหา">
          <button class="btn btn-sm btn-primary"><i data-lucide="search"></i></button>
        </form>
        <div class="chips" style="margin-bottom:12px">${[['', 'ทั้งหมด', c.all], ['pending', STATUS.pending, c.pending], ['confirmed', STATUS.confirmed, c.confirmed], ['needs_fix', STATUS.needs_fix, c.needs_fix], ['cancelled', STATUS.cancelled, c.cancelled]]
          .map(([v, l, n]) => `<button type="button" class="chip" data-st="${v}" aria-pressed="${F.status === v}">${l} <b>${n}</b></button>`).join('')}</div>
      </div>
      <div class="table-wrap"><table class="table"><thead><tr><th><input type="checkbox" id="rall" aria-label="เลือกทั้งหมด"></th><th>รหัส</th><th>รายการ / ช่วงชั้น</th><th>ผู้เข้าแข่งขัน</th><th>ผู้ติดต่อ</th><th>สถานะ</th><th>ส่งเมื่อ</th><th></th></tr></thead><tbody>
      ${data.items.map((r) => `<tr>
        <td><input type="checkbox" data-sel="${esc(r.registrationId)}" aria-label="เลือก ${esc(r.registrationCode)}"></td>
        <td><code>${esc(r.registrationCode || '-')}</code></td>
        <td>${esc(r.competitionNameTH)}<div class="member-line">${esc(r.educationLevelNameTH)}</div></td>
        <td>${r.teamName ? `<strong>${esc(r.teamName)}</strong> ` : ''}${r.isMixedGrades ? '<span class="status-chip finalized">คละชั้น</span>' : r.isMixedClassrooms ? '<span class="status-chip active">คละห้อง</span>' : ''}
          ${r.members.map((m) => `<div class="member-line">${esc(m.studentName)}${m.classroomName ? ' · ' + esc(m.classroomName) : ''}</div>`).join('')}</td>
        <td>${esc(r.contactName)}<div class="member-line">${esc(r.contactPhone || '')}</div></td>
        <td><span class="status-chip ${esc(r.status)}">${esc(STATUS[r.status])}</span>${r.hasLockedResult ? '<div><span class="status-chip ceremony_ready" title="มีผลรางวัลที่ยืนยันแล้ว">มีผลรางวัล</span></div>' : ''}
          ${r.statusNote ? `<div class="member-line" title="${esc(r.statusNote)}">📝 ${esc(r.statusNote.slice(0, 30))}</div>` : ''}</td>
        <td style="white-space:nowrap">${fmtDT(r.submittedAt)}</td>
        <td><div class="row-actions">
          ${r.status !== 'confirmed' ? `<button class="btn btn-sm btn-outline" data-quick="confirmed" data-id="${esc(r.registrationId)}" title="ยืนยัน"><i data-lucide="check"></i></button>` : ''}
          <button class="btn btn-sm btn-outline" data-edit="${esc(r.registrationId)}" title="แก้ไข"><i data-lucide="pencil"></i></button></div></td>
      </tr>`).join('') || '<tr><td colspan="8" class="text-center muted" style="padding:30px">ไม่พบใบสมัคร</td></tr>'}
      </tbody></table></div>
      <div class="pager"><span class="muted">หน้า ${data.page} / ${data.totalPages}</span>
        <button class="btn btn-sm btn-outline" id="rprev" ${data.page <= 1 ? 'disabled' : ''}>ก่อนหน้า</button>
        <button class="btn btn-sm btn-outline" id="rnext" ${data.page >= data.totalPages ? 'disabled' : ''}>ถัดไป</button></div>
      <div id="bulk" class="bulk-bar" hidden></div></section>`;
    icons();
    bindList();
  }

  function bindList() {
    const v = A.view();
    const f = v.querySelector('#rfilter');
    f.onsubmit = (e) => { e.preventDefault(); F.search = f.search.value; F.page = 1; load(); };
    f.competitionId.onchange = () => { F.competitionId = f.competitionId.value; F.divisionId = ''; F.page = 1; load(); };
    f.divisionId.onchange = () => { F.divisionId = f.divisionId.value; F.page = 1; load(); };
    f.gradeId.onchange = () => { F.gradeId = f.gradeId.value; F.classroomId = ''; F.page = 1; load(); };
    f.classroomId.onchange = () => { F.classroomId = f.classroomId.value; F.page = 1; load(); };
    v.querySelectorAll('[data-st]').forEach((b) => b.onclick = () => { F.status = b.dataset.st; F.page = 1; load(); });
    v.querySelector('#rprev').onclick = () => { F.page--; load(); };
    v.querySelector('#rnext').onclick = () => { F.page++; load(); };
    v.querySelector('#radd').onclick = () => openEditor(null);
    v.querySelector('#rdup').onclick = duplicateReport;
    v.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => openEditor(data.items.find((r) => r.registrationId === b.dataset.edit)));
    v.querySelectorAll('[data-quick]').forEach((b) => b.onclick = () => withBusy(b, async () => {
      try { await PKApi.post('updateRegistration', { registrationId: b.dataset.id, status: b.dataset.quick, statusNote: '' }); toast('success', 'ยืนยันแล้ว'); await load(); }
      catch (err) { showApiError(err); }
    }));
    const upd = () => {
      const bar = v.querySelector('#bulk');
      bar.hidden = !selected.size;
      bar.innerHTML = `<span>เลือก ${selected.size} รายการ</span>
        <button class="btn btn-gold" data-bulk="confirmed"><i data-lucide="check"></i> ยืนยัน</button>
        <button class="btn btn-ghost-light" data-bulk="needs_fix">ต้องแก้ไข</button>
        <button class="btn btn-ghost-light" data-bulk="pending">รอตรวจสอบ</button>
        <button class="btn btn-ghost-light" data-bulk="cancelled">ยกเลิก</button>`;
      icons();
      bar.querySelectorAll('[data-bulk]').forEach((b) => b.onclick = () => bulk(b.dataset.bulk));
    };
    v.querySelectorAll('[data-sel]').forEach((cb) => cb.onchange = () => { if (cb.checked) selected.add(cb.dataset.sel); else selected.delete(cb.dataset.sel); upd(); });
    v.querySelector('#rall').onchange = (e) => { v.querySelectorAll('[data-sel]').forEach((cb) => { cb.checked = e.target.checked; cb.onchange(); }); };
  }

  async function bulk(status) {
    let note = '';
    const r = await Swal.fire({ title: `เปลี่ยน ${selected.size} รายการเป็น "${STATUS[status]}"?`, icon: 'question', showCancelButton: true,
      input: status === 'needs_fix' ? 'textarea' : undefined, inputPlaceholder: 'สิ่งที่ต้องแก้ไข (ผู้สมัครจะเห็นข้อความนี้)',
      inputValidator: status === 'needs_fix' ? (x) => !x.trim() && 'กรุณาระบุสิ่งที่ต้องแก้ไข' : undefined,
      confirmButtonText: 'ยืนยัน', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20' });
    if (!r.isConfirmed) return;
    note = typeof r.value === 'string' ? r.value.trim() : ''; // Swal คืน true เมื่อไม่มีช่องกรอก
    try {
      const res = await PKApi.post('bulkUpdateRegistrations', { registrationIds: [...selected], status, statusNote: note });
      if (res.failed.length) await Swal.fire({ icon: 'warning', title: `สำเร็จ ${res.updated} · ไม่สำเร็จ ${res.failed.length}`, confirmButtonColor: '#790D20',
        html: `<ul style="text-align:left">${res.failed.map((x) => `<li><code>${esc(x.code)}</code> ${esc(x.message)}</li>`).join('')}</ul>` });
      else toast('success', `อัปเดต ${res.updated} รายการ`);
      await load();
    } catch (err) { showApiError(err); }
  }

  async function duplicateReport() {
    try {
      const d = await PKApi.post('getDuplicateReport', { competitionId: F.competitionId });
      Swal.fire({ title: 'ตรวจผู้สมัครซ้ำ', width: 760, confirmButtonColor: '#790D20', confirmButtonText: 'ปิด',
        html: d.issues.length ? `<div style="text-align:left;max-height:60vh;overflow:auto">${d.issues.map((i) => `<div style="margin-bottom:14px"><b style="color:#C41E3A">${esc(i.label)}</b>
          <ul>${i.entries.map((e) => `<li>${esc(e.studentName)}${e.classroomName ? ` (${esc(e.classroomName)})` : ''} — ${esc(e.competitionNameTH)} <code>${esc(e.registrationCode)}</code> · ${esc(STATUS[e.status])}</li>`).join('')}</ul></div>`).join('')}</div>`
          : '<p>ไม่พบผู้สมัครที่น่าจะซ้ำ</p><p style="font-size:.85rem;color:#666">ระบบเทียบชื่อโดยไม่สนคำนำหน้า/ช่องว่าง (ชื่อสะกดต่างกันจะไม่ถูกจับ)</p>' });
    } catch (err) { showApiError(err); }
  }

  /* ---------------- Editor ---------------- */
  function memberRow(m, i, levelId, free) {
    const grades = gradesAll().filter((g) => !levelId || g.educationLevelId === levelId);
    return `<div class="member-card" data-row="${i}" data-pid="${esc(m.participantId || '')}">
      <h4>สมาชิก ${i + 1}${m.participantId ? '' : ' <span class="status-chip finalized">ใหม่</span>'}</h4>
      <button type="button" class="btn btn-sm btn-outline remove" data-del="${i}" aria-label="ลบสมาชิก"><i data-lucide="trash-2"></i></button>
      <div class="form-row">
        <div class="form-group"><label class="form-label">ชื่อ–นามสกุล</label><input class="form-control" data-m="studentName" value="${esc(m.studentName || '')}"></div>
        ${free ? '<div class="form-group"><span class="form-label">ระดับชั้น / ห้อง</span><div class="locked-field">แข่งแบบอิสระ (ไม่ต้องกรอก)</div></div>' : `<div class="form-group"><label class="form-label">ระดับชั้น</label><select class="form-control" data-m="gradeId"><option value="">—</option>${grades.map((g) => `<option value="${esc(g.gradeId)}" ${g.gradeId === m.gradeId ? 'selected' : ''}>${esc(g.gradeName)}</option>`).join('')}</select></div>
        <div class="form-group"><label class="form-label">ห้อง</label><select class="form-control" data-m="classroomId"><option value="">—</option>${roomsOf(m.gradeId).map((r) => `<option value="${esc(r.classroomId)}" ${r.classroomId === m.classroomId ? 'selected' : ''}>${esc(r.classroomName)}</option>`).join('')}</select></div>`}
      </div></div>`;
  }

  function openEditor(r) {
    const isNew = !r;
    const st = { members: r ? r.members.map((m) => Object.assign({}, m)) : [{ studentName: '', gradeId: '', classroomId: '' }], divisionId: r ? r.divisionId : '' };
    const divOptions = () => comps.filter((c) => c.status !== 'archived').map((c) => `<optgroup label="${esc(c.nameTH)}">${c.divisions.filter((d) => d.status !== 'inactive').map((d) =>
      `<option value="${esc(d.divisionId)}" ${d.divisionId === st.divisionId ? 'selected' : ''}>${esc(c.nameTH)} — ${esc(d.educationLevelNameTH)}${c.competitionType === 'team' ? ' (ทีม)' : ''}</option>`).join('')}</optgroup>`).join('');
    const compOf = (divId) => comps.find((c) => c.divisions.some((d) => d.divisionId === divId));
    const divOf = (divId) => { const c = compOf(divId); return c ? c.divisions.find((d) => d.divisionId === divId) : null; };

    const dr = drawer(isNew ? 'เพิ่มผู้สมัคร' : 'ใบสมัคร ' + (r.registrationCode || ''), `<form id="rform" novalidate>
      ${r && r.hasLockedResult ? '<div class="alert alert-warn"><i data-lucide="alert-triangle"></i><div>ใบสมัครนี้มีผลรางวัลที่ยืนยันแล้ว การแก้ไขสมาชิก/ย้ายรายการ/ยกเลิก จะทำให้ผลต้องตรวจสอบใหม่</div></div>' : ''}
      <fieldset class="fieldset"><legend>สถานะ</legend><div class="form-grid">
        <div class="form-group"><label class="form-label">สถานะใบสมัคร</label><select class="form-control" name="status">${Object.keys(STATUS).map((k) => `<option value="${k}" ${(r ? r.status : 'confirmed') === k ? 'selected' : ''}>${STATUS[k]}</option>`).join('')}</select></div>
        <div class="form-group"><span class="form-label">ส่งเมื่อ</span><div class="locked-field">${r ? fmtDT(r.submittedAt) : '—'}</div></div>
        <div class="form-group full"><label class="form-label">หมายเหตุถึงผู้สมัคร (แสดงตอนตรวจสถานะ)</label><textarea class="form-control" name="statusNote" rows="2">${esc(r ? r.statusNote : '')}</textarea></div>
      </div></fieldset>
      <fieldset class="fieldset"><legend>รายการแข่งขันและผู้เข้าแข่งขัน</legend>
        <div class="form-group"><label class="form-label">รายการ / ช่วงชั้น</label><select class="form-control" name="divisionId"><option value="">— เลือก —</option>${divOptions()}</select>
          ${r ? '<div class="form-hint">เปลี่ยนเพื่อย้ายใบสมัครไปรายการ/ช่วงชั้นอื่น (ตรวจเงื่อนไขและจำนวนรับใหม่)</div>' : ''}</div>
        <div class="form-group team-field"><label class="form-label">ชื่อทีม</label><input class="form-control" name="teamName" value="${esc(r ? r.teamName : '')}"></div>
        <div id="members"></div>
        <button type="button" class="btn btn-sm btn-outline" id="madd"><i data-lucide="user-plus"></i> เพิ่มสมาชิก</button>
        <div class="mode-summary" id="cond" style="margin-top:10px"></div>
      </fieldset>
      <fieldset class="fieldset"><legend>ผู้ติดต่อ (เห็นเฉพาะแอดมิน)</legend><div class="form-grid">
        <div class="form-group"><label class="form-label">ชื่อผู้ติดต่อ</label><input class="form-control" name="contactName" value="${esc(r ? r.contactName : '')}"></div>
        <div class="form-group"><label class="form-label">เบอร์โทร</label><input class="form-control" name="contactPhone" value="${esc(r ? r.contactPhone : '')}"></div>
        <div class="form-group full"><label class="form-label">อีเมล</label><input class="form-control" name="contactEmail" value="${esc(r ? r.contactEmail : '')}"></div>
      </div></fieldset>
      <div class="form-group"><label class="form-label">เหตุผลการแก้ไข ${isNew ? '' : '<span class="req">*</span> (จำเป็นเมื่อแก้สมาชิก/ทีม/ย้ายรายการ)'}</label><textarea class="form-control" name="reason" rows="2"></textarea></div>
    </form>`, { wide: true, footer: '<button type="button" class="btn btn-outline" data-close>ยกเลิก</button><button type="button" class="btn btn-primary" id="rsave"><i data-lucide="save"></i> บันทึก</button>' });
    const form = dr.el.querySelector('#rform');

    const drawMembers = () => {
      const d = divOf(st.divisionId), c = compOf(st.divisionId);
      const free = !!c && c.participantInfoMode === 'free';
      form.querySelector('#members').innerHTML = st.members.map((m, i) => memberRow(m, i, d && d.educationLevelId, free)).join('');
      const team = c && c.competitionType === 'team';
      form.querySelector('.team-field').hidden = c ? !team : false;
      const e = (d && d.eligibility) || {};
      const min = team ? (e.minMembers || c.minMembers) : 1, max = team ? (e.maxMembers || c.maxMembers) : 1;
      form.querySelector('#madd').hidden = !c || st.members.length >= max;
      const modeText = free ? 'แข่งแบบอิสระ (ไม่ต้องกรอกระดับชั้น)' : e.allowMixedGrades ? 'แบบยืดหยุ่น (ต่างชั้น ต่างห้องได้)' : e.allowMixedClassrooms ? 'ชั้นเดียวกัน ต่างห้องได้' : 'แบบต้องอยู่ชั้นเดียวกัน ห้องด้วยกัน';
      form.querySelector('#cond').innerHTML = c ? `${team ? `ทีม ${min}–${max} คน · ${modeText}` : 'ประเภทเดี่ยว 1 คน' + (free ? ' · ' + modeText : '')}${free ? '' : ' · ไม่อนุญาตคละ ม.ต้น/ม.ปลาย'}` : 'เลือกรายการก่อน';
      form.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => { st.members.splice(Number(b.dataset.del), 1); drawMembers(); });
      icons();
    };
    form.addEventListener('change', (e) => {
      const row = e.target.closest('[data-row]');
      if (row && e.target.dataset.m) {
        const m = st.members[Number(row.dataset.row)];
        m[e.target.dataset.m] = e.target.value;
        if (e.target.dataset.m === 'gradeId') { m.classroomId = ''; drawMembers(); }
      }
      if (e.target.name === 'divisionId') { st.divisionId = e.target.value; drawMembers(); }
    });
    form.addEventListener('input', (e) => { const row = e.target.closest('[data-row]'); if (row && e.target.dataset.m === 'studentName') st.members[Number(row.dataset.row)].studentName = e.target.value; });
    form.querySelector('#madd').onclick = () => { st.members.push({ studentName: '', gradeId: '', classroomId: '' }); drawMembers(); };
    drawMembers();

    const send = async (ack) => {
      const v = (n) => form.elements[n].value.trim();
      const members = st.members.map((m) => ({ participantId: m.participantId, studentName: m.studentName.trim(), gradeId: m.gradeId, classroomId: m.classroomId }));
      if (isNew) {
        return PKApi.post('adminCreateRegistration', { divisionId: st.divisionId, teamName: v('teamName'), contactName: v('contactName'), contactPhone: v('contactPhone'),
          contactEmail: v('contactEmail'), members, status: v('status'), reason: v('reason') });
      }
      const changedMembers = JSON.stringify(members.map((m) => [m.participantId || '', m.studentName, m.gradeId, m.classroomId])) !==
        JSON.stringify(r.members.map((m) => [m.participantId, m.studentName, m.gradeId, m.classroomId]));
      const p = { registrationId: r.registrationId, reason: v('reason'), acknowledgeResults: ack };
      if (changedMembers) p.members = members;
      if (st.divisionId !== r.divisionId) p.divisionId = st.divisionId;
      if (v('teamName') !== (r.teamName || '')) p.teamName = v('teamName');
      if (v('contactName') !== (r.contactName || '') || v('contactPhone') !== (r.contactPhone || '') || v('contactEmail') !== (r.contactEmail || '')) {
        p.contactName = v('contactName'); p.contactPhone = v('contactPhone'); p.contactEmail = v('contactEmail');
      }
      if (v('status') !== r.status || v('statusNote') !== (r.statusNote || '')) { p.status = v('status'); p.statusNote = v('statusNote'); }
      if (Object.keys(p).length <= 3) return null;
      return PKApi.post('updateRegistration', p);
    };
    dr.el.querySelector('#rsave').onclick = (ev) => withBusy(ev.currentTarget, async () => {
      try {
        let res;
        try { res = await send(false); }
        catch (err) {
          if (err.code !== 'RESULT_EXISTS') throw err;
          const ok = await Swal.fire({ icon: 'warning', title: 'มีผลรางวัลที่ยืนยันแล้ว', text: err.message, showCancelButton: true, confirmButtonText: 'ยืนยันแก้ไข', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#C41E3A' });
          if (!ok.isConfirmed) return;
          res = await send(true);
        }
        if (res === null) { toast('info', 'ไม่มีการเปลี่ยนแปลง'); return; }
        dr.close(true);
        toast('success', isNew ? 'เพิ่มผู้สมัครแล้ว รหัส ' + res.registrationCode : 'บันทึกแล้ว');
        load();
      } catch (err) { showApiError(err); }
    });
  }

  A.views.registrations = viewRegistrations;
})();
