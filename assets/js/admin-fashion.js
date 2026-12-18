/**
 * PK Christmas 2026 — admin-fashion.js
 * เมนู Fashion Show ของแอดมิน: ตั้งค่า · ผู้เข้าประกวด · กรรมการ (ลิงก์/QR) · เกณฑ์คะแนน · ติดตามคะแนนสด · จัดอันดับ · ยืนยันผล
 */
(function () {
  const A = window.PKAdmin;
  const { esc, icons, fmtDT, toast, showApiError, loading, errorState, withBusy, drawer, uploadFile, adminStructure, dtLocal } = A;
  const notConfigured = () => {
    A.view().innerHTML = `<div class="state-box" style="max-width:620px;margin:20px auto"><img src="../assets/images/decor/star.svg" alt=""><h3>ยังไม่ได้เลือกรายการ World Culture Fashion Show</h3>
      <p>สร้างรายการแข่งขันประเภทเดี่ยวที่เมนู "จัดการรายการแข่งขัน" แล้วเลือกที่เมนู "World Culture Fashion Show"</p><a class="btn btn-primary btn-sm" href="#fashion">ไปตั้งค่า</a></div>`;
    icons();
  };

  /* ======================= Setup ======================= */
  async function viewFashion() {
    loading();
    let comps, settings, cont;
    try {
      [comps, settings, cont] = await Promise.all([PKApi.post('getAdminCompetitions'), PKApi.post('getAdminSettings'), PKApi.post('getAdminFashionContestants')]);
    } catch (err) { return errorState(err, viewFashion); }
    const v = settings.values;
    const ind = comps.filter((c) => c.competitionType === 'individual');
    A.view().innerHTML = `
      <section class="panel"><div class="panel-head"><h2>ตั้งค่า World Culture Fashion Show</h2></div><form class="panel-body" id="fsform">
        <div class="form-grid">
          <div class="form-group full"><label class="form-label">รายการแข่งขันที่ใช้เป็น Fashion Show</label>
            <select class="form-control" name="fashionCompetitionId"><option value="">— เลือก (ต้องเป็นประเภทเดี่ยว) —</option>${ind.map((c) => `<option value="${esc(c.competitionId)}" ${c.competitionId === v.fashionCompetitionId ? 'selected' : ''}>${esc(c.nameTH)}${c.status !== 'published' ? ' (ยังไม่เผยแพร่)' : ''}</option>`).join('')}</select>
            <div class="form-hint">ผู้เข้าประกวดดึงจากใบสมัครที่ยืนยันแล้วของรายการนี้ — ไม่ต้องกรอกซ้ำ</div></div>
          <div class="form-group full"><label class="switch"><input type="checkbox" name="judgingOpen" ${v.judgingOpen ? 'checked' : ''}><span class="track"></span><span><b>เปิดระบบให้คะแนน</b> (ปิด = กรรมการดูได้แต่บันทึกไม่ได้)</span></label></div>
          <div class="form-group full"><label class="switch"><input type="checkbox" name="fashionCombinedRanking" ${v.fashionCombinedRanking ? 'checked' : ''}><span class="track"></span><span><b>แข่งรวมทุกระดับชั้น (ม.1–ม.6)</b> — จัดอันดับและประกาศรางวัลชุดเดียว ไม่แยก ม.ต้น / ม.ปลาย</span></label></div>
          <div class="form-group full"><label class="switch"><input type="checkbox" name="fashionAutoCeremony" ${v.fashionAutoCeremony ? 'checked' : ''}><span class="track"></span><span><b>ส่งผลขึ้นเวทีประกาศรางวัลอัตโนมัติ</b> เมื่อกรรมการทุกคนส่งคะแนนครบ (คะแนนเท่ากันได้รางวัลร่วม)</span></label></div>
          <div class="form-group full"><label class="switch"><input type="checkbox" name="stageAnnounceWithoutLogin" ${v.stageAnnounceWithoutLogin ? 'checked' : ''}><span class="track"></span><span><b>หน้าเวทีกด "ประกาศรางวัลตอนนี้" ได้โดยไม่ต้องใส่รหัสแอดมิน</b> (ผู้ที่เปิดหน้าเวทีได้จะกดประกาศได้ — ล้างคะแนน/แก้ผลยังต้องเป็นแอดมิน)</span></label></div>
          <div class="form-group full"><label class="switch"><input type="checkbox" name="judgingUseTimeWindow" ${v.judgingUseTimeWindow ? 'checked' : ''}><span class="track"></span><span><b>จำกัดช่วงเวลาประเมิน</b> (ปิด = ไม่จำกัดเวลา กรรมการให้คะแนนได้ตลอดเมื่อเปิดระบบ)</span></label></div>
          <div class="form-group" data-timed ${v.judgingUseTimeWindow ? '' : 'hidden'}><label class="form-label">เริ่มช่วงเวลาประเมิน</label><input class="form-control" type="datetime-local" name="judgingStart" value="${esc(dtLocal(v.judgingStart))}"></div>
          <div class="form-group" data-timed ${v.judgingUseTimeWindow ? '' : 'hidden'}><label class="form-label">สิ้นสุดช่วงเวลาประเมิน</label><input class="form-control" type="datetime-local" name="judgingEnd" value="${esc(dtLocal(v.judgingEnd))}"></div>
          <div class="form-group"><label class="form-label">โหมดเข้าใช้งานของกรรมการ</label><select class="form-control" name="judgeMode">
            <option value="secure" ${v.judgeMode === 'secure' ? 'selected' : ''}>Secure Link — ลิงก์/QR เฉพาะบุคคล (แนะนำ)</option>
            <option value="simple" ${v.judgeMode === 'simple' ? 'selected' : ''}>Simple — เลือกชื่ออย่างเดียว</option></select>
            <div class="form-hint" style="color:var(--danger)">${v.judgeMode === 'simple' ? 'โหมด Simple ไม่สามารถยืนยันตัวบุคคลหรือป้องกันการสวมสิทธิ์ได้จริง ใช้เมื่อครูควบคุมอุปกรณ์เท่านั้น' : ''}</div></div>
          <div class="form-group"><label class="form-label">จำนวนรางวัลชมเชยที่เสนออัตโนมัติ (ต่อช่วงชั้น)</label><input class="form-control" type="number" min="0" max="20" name="fashionHonorableCount" value="${esc(v.fashionHonorableCount)}"></div>
        </div>
        <button class="btn btn-primary" id="fssave"><i data-lucide="save"></i> บันทึกการตั้งค่า</button>
      </form></section>
      ${cont.configured ? `<div class="kpi-grid">
        <div class="kpi"><span class="ic gold"><i data-lucide="sparkles"></i></span><div><div class="v">${cont.contestants.filter((c) => c.status === 'active').length}</div><div class="l">ผู้เข้าประกวด</div></div></div>
        <div class="kpi"><span class="ic blue"><i data-lucide="refresh-cw"></i></span><div><div class="v">${cont.pendingSync}</div><div class="l">ใบสมัครที่ยังไม่ได้ดึงเข้า</div></div></div>
        <div class="kpi"><span class="ic ${v.judgingOpen ? 'green' : ''}"><i data-lucide="${v.judgingOpen ? 'door-open' : 'door-closed'}"></i></span><div><div class="v" style="font-size:1.1rem">${v.judgingOpen ? 'เปิดอยู่' : 'ปิดอยู่'}</div><div class="l">ระบบให้คะแนน</div></div></div>
      </div>
      <section class="panel"><div class="panel-head"><h2>ขั้นตอนวันประกวด</h2></div><div class="panel-body"><ol style="margin:0;padding-left:20px;display:grid;gap:6px">
        <li><a href="#contestants">ผู้เข้าประกวด</a>: ดึงจากใบสมัคร ตั้งหมายเลข ลำดับขึ้นเวที ประเทศ/วัฒนธรรม</li>
        <li><a href="#criteria">เกณฑ์คะแนน</a>: สร้างและเผยแพร่เกณฑ์ของ ม.ต้น และ ม.ปลาย</li>
        <li><a href="#judges">กรรมการ</a>: เพิ่มกรรมการ กำหนดระดับชั้นที่รับผิดชอบ ส่งลิงก์/QR</li>
        <li>เปิดระบบให้คะแนน แล้วดูความคืบหน้าที่ <a href="#live-scores">ติดตามคะแนนสด</a></li>
        <li>${v.fashionAutoCeremony ? 'กรรมการส่งคะแนนครบ → ระบบยืนยันผลและส่งขึ้น <b>เวทีประกาศรางวัล</b> ให้เองทันที (ดูผลได้ที่ <a href="#finalize">ตรวจสอบและยืนยันผล</a>)' : '<a href="#finalize">ตรวจสอบและยืนยันผล</a> → ผลเข้าระบบประกาศรางวัลอัตโนมัติ'}</li></ol></div></section>` : ''}`;
    icons();
    const f = document.getElementById('fsform');
    f.judgingUseTimeWindow.onchange = () => f.querySelectorAll('[data-timed]').forEach((x) => { x.hidden = !f.judgingUseTimeWindow.checked; });
    f.onsubmit = (e) => {
      e.preventDefault();
      withBusy(document.getElementById('fssave'), async () => {
        const out = { fashionCompetitionId: f.fashionCompetitionId.value, judgingOpen: f.judgingOpen.checked, judgingStart: f.judgingStart.value, judgingEnd: f.judgingEnd.value,
          judgingUseTimeWindow: f.judgingUseTimeWindow.checked, fashionAutoCeremony: f.fashionAutoCeremony.checked,
          fashionCombinedRanking: f.fashionCombinedRanking.checked, stageAnnounceWithoutLogin: f.stageAnnounceWithoutLogin.checked,
          judgeMode: f.judgeMode.value, fashionHonorableCount: f.fashionHonorableCount.value };
        try { await PKApi.post('updateSettings', { settings: out }); toast('success', 'บันทึกแล้ว'); viewFashion(); } catch (err) { showApiError(err); }
      });
    };
  }

  /* ======================= Contestants ======================= */
  async function viewContestants() {
    loading();
    let d;
    try { d = await PKApi.post('getAdminFashionContestants'); } catch (err) { return errorState(err, viewContestants); }
    if (!d.configured) return notConfigured();
    const rooms = d.contestants.filter((c) => c.status === 'active');
    A.view().innerHTML = `<section class="panel"><div class="panel-head"><h2><i data-lucide="school"></i> ผู้เข้าประกวดแบบห้องเรียน</h2>
        <span class="status-chip ${d.classroomMode ? 'published' : 'draft'}">${d.classroomMode ? 'ใช้งานอยู่ — ประกวดเป็นห้อง ไม่ใช้ชื่อนักเรียน' : 'ยังไม่ใช้'}</span></div>
      <div class="panel-body"><p style="margin-top:0">กรรมการให้คะแนนเป็น<b>ห้องเรียน</b> (เช่น ม.1/1) — หมายเลขและลำดับขึ้นเวทีเรียงตามรายการนี้</p>
        <textarea class="form-control" id="frooms" rows="2">${esc(d.classroomList)}</textarea>
        <p class="form-hint">คั่นแต่ละห้องด้วยจุลภาค เช่น ม.1/1, ม.1/2 · ห้องที่ยังไม่มีในโครงสร้างจะถูกสร้างให้ · ผู้เข้าประกวดเดิมที่เป็นรายชื่อนักเรียนจะถูกตั้งเป็น "ถอนตัว" (ไม่ลบ)</p>
        <button class="btn btn-primary" id="froomgo"><i data-lucide="check"></i> ${d.classroomMode && rooms.length ? 'บันทึกรายชื่อห้อง' : 'ใช้ห้องเรียนเป็นผู้เข้าประกวด'}</button></div></section>
      <section class="panel"><div class="panel-head"><h2>ผู้เข้าประกวด — ${esc(d.competition.nameTH)} (${rooms.length})</h2>
      <div class="toolbar">${d.pendingSync ? `<span class="status-chip pending">มีใบสมัครใหม่/เปลี่ยนแปลง ${d.pendingSync}</span>` : ''}
        ${d.classroomMode ? '' : '<button class="btn btn-sm btn-primary" id="fsync"><i data-lucide="refresh-cw"></i> ดึงจากใบสมัครที่ยืนยันแล้ว</button>'}</div></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>หมายเลข</th><th>ลำดับเวที</th><th>ผู้เข้าประกวด</th><th>ช่วงชั้น / ห้อง</th><th>ประเทศ / วัฒนธรรม / ชุด</th><th>ภาพ</th><th>สถานะ</th><th></th></tr></thead><tbody>
      ${d.contestants.map((c, i) => `<tr ${c.status === 'withdrawn' ? 'style="opacity:.5"' : ''}>
        <td><b style="font-size:1.1rem">#${esc(c.contestantNumber)}</b></td>
        <td style="white-space:nowrap">${esc(c.runwayOrder || '-')} <button class="btn btn-sm btn-outline" data-up="${i}" aria-label="เลื่อนขึ้น" ${i === 0 ? 'disabled' : ''}><i data-lucide="arrow-up"></i></button></td>
        <td><strong>${esc(c.studentName)}</strong>${c.isClassroom ? '<div class="member-line">ห้องเรียน</div>' : `<div class="member-line"><code>${esc(c.registrationCode)}</code></div>`}</td>
        <td>${esc(c.educationLevelNameTH)}<div class="member-line">${esc(c.classroomName)}</div></td>
        <td>${esc([c.country, c.cultureName].filter(Boolean).join(' / ') || '—')}<div class="member-line">${esc(c.costumeName || '')}</div></td>
        <td>${c.photoUrl ? `<img src="${esc(c.photoUrl)}" alt="" style="width:44px;height:44px;border-radius:8px;object-fit:cover">` : '<span class="muted">—</span>'}</td>
        <td><span class="status-chip ${c.status === 'withdrawn' ? 'cancelled' : 'active'}">${c.status === 'withdrawn' ? 'ถอนตัว' : 'เข้าประกวด'}</span></td>
        <td><button class="btn btn-sm btn-outline" data-edit="${esc(c.contestantId)}"><i data-lucide="pencil"></i></button></td></tr>`).join('') || '<tr><td colspan="8" class="muted text-center" style="padding:30px">ยังไม่มี — กด "ดึงจากใบสมัครที่ยืนยันแล้ว"</td></tr>'}
      </tbody></table></div></section>`;
    icons();
    const v = A.view();
    v.querySelector('#froomgo').onclick = async (e) => {
      const btn = e.currentTarget;
      const list = v.querySelector('#frooms').value;
      const ok = await Swal.fire({ icon: 'question', title: 'ใช้ห้องเรียนเป็นผู้เข้าประกวด?', confirmButtonColor: '#790D20', showCancelButton: true, confirmButtonText: 'ยืนยัน', cancelButtonText: 'ยกเลิก',
        html: `ห้อง: <b>${esc(list)}</b><br><small>ผู้เข้าประกวดที่เป็นรายชื่อนักเรียนจะถูกตั้งเป็น "ถอนตัว" (ไม่ลบ) · ถ้ากรรมการเคยให้คะแนนไปแล้ว ระบบจะ<b>ล้างคะแนนเริ่มใหม่</b>ให้อัตโนมัติ (เก็บเป็นประวัติ ไม่ลบ)</small>` });
      if (!ok.isConfirmed) return;
      withBusy(btn, async () => {
        try {
          const r = await PKApi.post('setupFashionClassrooms', { rooms: list });
          toast('success', `ห้องเรียน ${r.rooms} ห้อง · เพิ่ม ${r.added} · ถอนตัว ${r.withdrawn}${r.createdRooms.length ? ' · สร้างห้องใหม่ ' + r.createdRooms.join(', ') : ''}${r.scoresCleared ? ' · ล้างคะแนนเดิมแล้ว' : ''}`);
          viewContestants();
        } catch (err) { showApiError(err); }
      });
    };
    if (v.querySelector('#fsync')) v.querySelector('#fsync').onclick = (e) => withBusy(e.currentTarget, async () => {
      try { const r = await PKApi.post('syncFashionContestants'); toast('success', `เพิ่ม ${r.added} · อัปเดต ${r.updated} · ถอนตัว ${r.withdrawn}`); viewContestants(); } catch (err) { showApiError(err); }
    });
    v.querySelectorAll('[data-up]').forEach((b) => b.onclick = async () => {
      const list = d.contestants.filter((c) => c.status === 'active').sort((a, b2) => (a.runwayOrder || 999) - (b2.runwayOrder || 999));
      const cur = d.contestants[Number(b.dataset.up)];
      const i = list.findIndex((x) => x.contestantId === cur.contestantId);
      if (i <= 0) return;
      [list[i - 1], list[i]] = [list[i], list[i - 1]];
      try { await PKApi.post('reorderRunway', { order: list.map((x) => x.contestantId) }); viewContestants(); } catch (err) { showApiError(err); }
    });
    v.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => editContestant(d.contestants.find((c) => c.contestantId === b.dataset.edit)));
  }

  function editContestant(c) {
    const dr = drawer(`ผู้เข้าประกวด #${c.contestantNumber}`, `<form id="cform"><p><b>${esc(c.studentName)}</b> · ${esc(c.classroomName)}</p><div class="form-grid">
      <div class="form-group"><label class="form-label">หมายเลขผู้เข้าประกวด</label><input class="form-control" type="number" min="1" name="contestantNumber" value="${esc(c.contestantNumber)}"></div>
      <div class="form-group"><label class="form-label">ลำดับการขึ้นเวที</label><input class="form-control" type="number" min="1" name="runwayOrder" value="${esc(c.runwayOrder || '')}"></div>
      <div class="form-group"><label class="form-label">ประเทศ</label><input class="form-control" name="country" value="${esc(c.country || '')}"></div>
      <div class="form-group"><label class="form-label">วัฒนธรรมที่นำเสนอ</label><input class="form-control" name="cultureName" value="${esc(c.cultureName || '')}"></div>
      <div class="form-group full"><label class="form-label">ชื่อชุด</label><input class="form-control" name="costumeName" value="${esc(c.costumeName || '')}"></div>
      <div class="form-group full"><label class="form-label">แนวคิดและแรงบันดาลใจ</label><textarea class="form-control" name="inspiration" rows="3">${esc(c.inspiration || '')}</textarea></div>
      <div class="form-group full"><label class="form-label">ภาพผู้เข้าประกวด (เฉพาะที่ได้รับอนุญาตให้เผยแพร่)</label><div class="img-field">
        <img class="preview" id="cpv" src="${esc(c.photoUrl || '../assets/images/decor/star.svg')}" alt="">
        <input class="form-control" name="photoUrl" value="${esc(c.photoUrl || '')}" placeholder="https://...">
        <label class="btn btn-sm btn-outline" style="flex-shrink:0"><i data-lucide="upload"></i> อัปโหลด<input type="file" accept="image/jpeg,image/png,image/webp" id="cup" hidden></label></div></div>
      <div class="form-group"><label class="form-label">สถานะ</label><select class="form-control" name="status"><option value="active">เข้าประกวด</option><option value="withdrawn" ${c.status === 'withdrawn' ? 'selected' : ''}>ถอนตัว</option></select></div>
    </div></form>`, { footer: '<button type="button" class="btn btn-outline" data-close>ยกเลิก</button><button type="button" class="btn btn-primary" id="csave"><i data-lucide="save"></i> บันทึก</button>' });
    const f = dr.el.querySelector('#cform');
    dr.el.querySelector('#cup').onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try { f.photoUrl.value = await uploadFile(file, 'contestants'); dr.el.querySelector('#cpv').src = f.photoUrl.value; toast('success', 'อัปโหลดแล้ว'); } catch (err) { showApiError(err); }
    };
    dr.el.querySelector('#csave').onclick = (e) => withBusy(e.currentTarget, async () => {
      const contestant = ['contestantNumber', 'runwayOrder', 'country', 'cultureName', 'costumeName', 'inspiration', 'photoUrl', 'status'].reduce((o, k) => (o[k] = f[k].value, o), {});
      try { await PKApi.post('updateFashionContestant', { contestantId: c.contestantId, contestant }); dr.close(true); toast('success', 'บันทึกแล้ว'); viewContestants(); } catch (err) { showApiError(err); }
    });
  }

  /* ======================= Judges ======================= */
  async function viewJudges() {
    loading();
    let d, prog, levels;
    try { [d, levels] = await Promise.all([PKApi.post('getAdminJudges'), adminStructure()]); } catch (err) { return errorState(err, viewJudges); }
    if (!d.configured) return notConfigured();
    try { prog = await PKApi.post('getGlobalJudgeSubmissionProgress'); } catch (e) { prog = []; }
    const pOf = (id) => prog.find((p) => p.judgeId === id) || {};
    A.view().innerHTML = `
      ${d.judgeMode === 'simple' ? '<div class="alert alert-warn"><i data-lucide="shield-alert"></i><div><b>โหมด Simple:</b> กรรมการเลือกชื่อเองได้ทันที ระบบไม่สามารถยืนยันตัวบุคคลหรือป้องกันการสวมสิทธิ์ได้จริง แนะนำ Secure Link ในการประกวดจริง (เปลี่ยนที่เมนู World Culture Fashion Show)</div></div>'
        : '<div class="alert alert-info"><i data-lucide="shield-check"></i><div><b>Secure Link Mode:</b> สร้างลิงก์/QR เฉพาะกรรมการแต่ละคน ลิงก์มีอายุจำกัดและยกเลิกได้</div></div>'}
      <section class="panel"><div class="panel-head"><h2>กรรมการ (${d.judges.length})</h2><button class="btn btn-sm btn-primary" id="jadd"><i data-lucide="plus"></i> เพิ่มกรรมการ</button></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>ลำดับ</th><th>ชื่อกรรมการ</th><th>ระดับชั้นที่รับผิดชอบ</th><th>ลิงก์เฉพาะ</th><th>ส่งคะแนน</th><th></th></tr></thead><tbody>
      ${d.judges.map((j) => { const p = pOf(j.judgeId); return `<tr ${j.status === 'inactive' ? 'style="opacity:.5"' : ''}>
        <td>${esc(j.judgeNumber)}</td><td><strong>${esc(j.judgeName)}</strong>${j.status === 'inactive' ? ' <span class="status-chip inactive">ปิด</span>' : ''}</td>
        <td>${j.assignedGradeNames.length ? j.assignedGradeNames.map((g) => `<span class="status-chip active" style="margin:1px">${esc(g)}</span>`).join('') : '<span class="muted">ยังไม่กำหนด</span>'}</td>
        <td>${j.tokenValid ? `<span class="status-chip active">ใช้ได้ถึง ${fmtDT(j.tokenExpiry)}</span>` : j.hasToken ? '<span class="status-chip cancelled">หมดอายุ</span>' : '<span class="muted">—</span>'}</td>
        <td>${p.status === 'committed' ? `<span class="status-chip published">ส่งแล้ว</span><div class="member-line">${fmtDT(p.submittedAt)}${p.version > 1 ? ' · ครั้งที่ ' + p.version : ''}</div>` : p.status === 'unlocked' ? '<span class="status-chip needs_fix">ปลดล็อกแล้ว รอส่งใหม่</span>' : '<span class="status-chip draft">ยังไม่ส่ง</span>'}</td>
        <td><div class="row-actions">
          <button class="btn btn-sm btn-outline" data-link="${esc(j.judgeId)}" title="ลิงก์/QR"><i data-lucide="qr-code"></i></button>
          <button class="btn btn-sm btn-outline" data-edit="${esc(j.judgeId)}" title="แก้ไข"><i data-lucide="pencil"></i></button>
          ${p.status === 'committed' ? `<button class="btn btn-sm btn-outline" data-unlock="${esc(j.judgeId)}" title="ปลดล็อกคะแนน"><i data-lucide="unlock"></i></button>` : ''}</div></td></tr>`; }).join('') || '<tr><td colspan="6" class="muted text-center" style="padding:30px">ยังไม่มีกรรมการ</td></tr>'}
      </tbody></table></div></section>`;
    icons();
    const v = A.view();
    v.querySelector('#jadd').onclick = () => editJudge(null, levels);
    v.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => editJudge(d.judges.find((j) => j.judgeId === b.dataset.edit), levels));
    v.querySelectorAll('[data-link]').forEach((b) => b.onclick = () => judgeLink(d.judges.find((j) => j.judgeId === b.dataset.link), d.judgeMode));
    v.querySelectorAll('[data-unlock]').forEach((b) => b.onclick = async () => {
      const j = d.judges.find((x) => x.judgeId === b.dataset.unlock);
      const r = await Swal.fire({ icon: 'warning', title: `ปลดล็อกคะแนนของ ${j.judgeName}?`, text: 'กรรมการจะแก้ไขคะแนนได้อีกครั้ง และต้องยืนยันส่งคะแนนทุกระดับชั้นใหม่ หากผลถูกยืนยันแล้ว ผลจะถูกทำเครื่องหมายให้ตรวจสอบใหม่',
        input: 'text', inputPlaceholder: 'เหตุผล (จำเป็น)', inputValidator: (x) => !x.trim() && 'กรุณาระบุเหตุผล', showCancelButton: true, confirmButtonText: 'ปลดล็อก', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#C41E3A' });
      if (!r.isConfirmed) return;
      try { const res = await PKApi.post('unlockGlobalJudgeSubmission', { judgeId: j.judgeId, reason: r.value }); toast('success', res.resultsNeedReview ? 'ปลดล็อกแล้ว — ผลที่ยืนยันแล้วต้องตรวจสอบใหม่' : 'ปลดล็อกแล้ว'); viewJudges(); }
      catch (err) { showApiError(err); }
    });
  }

  function editJudge(j, levels) {
    const x = j || { status: 'active', assignedGradeIds: [] };
    const grades = levels.flatMap((l) => l.grades.filter((g) => g.status !== 'inactive').map((g) => Object.assign({ levelName: l.nameTH }, g)));
    const dr = drawer(j ? 'แก้ไขกรรมการ' : 'เพิ่มกรรมการ', `<form id="jform"><div class="form-grid">
      <div class="form-group full"><label class="form-label">ชื่อกรรมการ <span class="req">*</span></label><input class="form-control" name="judgeName" value="${esc(x.judgeName || '')}"></div>
      <div class="form-group"><label class="form-label">ลำดับ</label><input class="form-control" type="number" name="judgeNumber" value="${esc(x.judgeNumber || '')}" placeholder="อัตโนมัติ"></div>
      <div class="form-group"><label class="form-label">สถานะ</label><select class="form-control" name="status"><option value="active">ใช้งาน</option><option value="inactive" ${x.status === 'inactive' ? 'selected' : ''}>ปิดการใช้งาน</option></select></div>
      <div class="form-group full"><span class="form-label">ระดับชั้นที่รับผิดชอบ</span>
        <div style="display:flex;gap:8px;margin-bottom:8px"><button type="button" class="btn btn-sm btn-outline" data-all>เลือกทั้งหมด</button><button type="button" class="btn btn-sm btn-outline" data-none>ล้าง</button></div>
        ${levels.map((l) => `<div style="margin-bottom:8px"><div class="member-line">${esc(l.nameTH)}</div><div class="grade-checks">${l.grades.filter((g) => g.status !== 'inactive').map((g) => `<label><input type="checkbox" name="g" value="${esc(g.gradeId)}" ${x.assignedGradeIds.includes(g.gradeId) ? 'checked' : ''}> ${esc(g.gradeName)}</label>`).join('')}</div></div>`).join('')}
        <div class="form-hint">ผู้เข้าประกวดที่จัดอันดับร่วมกัน (ช่วงชั้นเดียวกัน) ควรมีชุดกรรมการเดียวกัน เพื่อความเท่าเทียม</div></div>
    </div></form>`, { footer: '<button type="button" class="btn btn-outline" data-close>ยกเลิก</button><button type="button" class="btn btn-primary" id="jsave"><i data-lucide="save"></i> บันทึก</button>' });
    const f = dr.el.querySelector('#jform');
    f.querySelector('[data-all]').onclick = () => f.querySelectorAll('[name=g]').forEach((c) => { c.checked = true; });
    f.querySelector('[data-none]').onclick = () => f.querySelectorAll('[name=g]').forEach((c) => { c.checked = false; });
    dr.el.querySelector('#jsave').onclick = (e) => withBusy(e.currentTarget, async () => {
      const p = { judgeName: f.judgeName.value, judgeNumber: f.judgeNumber.value || undefined, status: f.status.value, assignedGradeIds: [...f.querySelectorAll('[name=g]:checked')].map((c) => c.value) };
      try {
        if (j) await PKApi.post('updateJudge', Object.assign({ judgeId: j.judgeId }, p)); else await PKApi.post('createJudge', p);
        dr.close(true); toast('success', 'บันทึกแล้ว'); viewJudges();
      } catch (err) { showApiError(err); }
    });
  }

  async function judgeLink(j, mode) {
    const r = await Swal.fire({ title: `ลิงก์เฉพาะ: ${j.judgeName}`, icon: 'question', confirmButtonColor: '#790D20', showCancelButton: true, showDenyButton: j.hasToken,
      html: `<p style="font-size:.92rem">สร้างลิงก์ใหม่จะยกเลิกลิงก์เดิมทันที${mode === 'simple' ? '<br><small>(โหมดปัจจุบันคือ Simple — ลิงก์ยังใช้ได้)</small>' : ''}</p>
        <label>อายุลิงก์ <select id="jl-h" class="swal2-select" style="display:inline-block;width:auto"><option value="12">12 ชั่วโมง</option><option value="72" selected>3 วัน</option><option value="168">7 วัน</option></select></label>`,
      confirmButtonText: 'สร้างลิงก์ใหม่', denyButtonText: 'ยกเลิกลิงก์เดิม', cancelButtonText: 'ปิด', preConfirm: () => document.getElementById('jl-h').value });
    if (r.isDenied) { try { await PKApi.post('revokeJudgeToken', { judgeId: j.judgeId }); toast('success', 'ยกเลิกลิงก์แล้ว'); viewJudges(); } catch (err) { showApiError(err); } return; }
    if (!r.isConfirmed) return;
    let t;
    try { t = await PKApi.post('generateJudgeToken', { judgeId: j.judgeId, expiresHours: Number(r.value) }); } catch (err) { return showApiError(err); }
    const url = new URL('../' + t.path, location.href).toString();
    await Swal.fire({ title: j.judgeName, width: 520, confirmButtonColor: '#790D20', confirmButtonText: 'เสร็จสิ้น',
      html: `<div id="qr" style="display:flex;justify-content:center;margin:6px 0 12px"></div>
        <input class="swal2-input" id="ql" value="${esc(url)}" readonly style="font-size:.8rem">
        <p style="font-size:.85rem">ใช้ได้ถึง ${esc(fmtDT(t.expiresAt))}<br><b>แสดงครั้งเดียว</b> — ส่งให้กรรมการท่านนี้เท่านั้น ห้ามโพสต์ในที่สาธารณะ</p>
        <button type="button" class="btn btn-outline btn-sm" id="qc">คัดลอกลิงก์</button>`,
      didOpen: () => {
        if (window.QRCode) new QRCode(document.getElementById('qr'), { text: url, width: 220, height: 220, colorDark: '#650D1C', colorLight: '#FFFFFF', correctLevel: QRCode.CorrectLevel.M });
        else document.getElementById('qr').textContent = 'โหลดตัวสร้าง QR ไม่สำเร็จ — ใช้ลิงก์ด้านล่าง';
        document.getElementById('qc').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('success', 'คัดลอกแล้ว'); } catch (e) { document.getElementById('ql').select(); } };
      } });
    viewJudges();
  }

  /* ======================= Criteria ======================= */
  let critDiv = null;
  async function viewCriteria() {
    loading();
    let d;
    try { d = await PKApi.post('getAdminCriteria', { divisionId: critDiv }); } catch (err) { return errorState(err, viewCriteria); }
    if (!d.configured) return notConfigured();
    critDiv = d.divisionId;
    const other = d.divisions.find((x) => x.divisionId !== d.divisionId);
    const table = (list, editable) => `<table class="table"><thead><tr><th>#</th><th>เกณฑ์</th><th>คะแนน</th><th>ทศนิยม/ขั้น</th><th>ลำดับตัดสินเมื่อเท่ากัน</th>${editable ? '<th></th>' : ''}</tr></thead><tbody>
      ${list.map((c, i) => `<tr><td>${i + 1}</td><td><strong>${esc(c.criterionName)}</strong><div class="member-line">${esc(c.description || '')}</div></td>
        <td>${esc(c.minScore)}–<b>${esc(c.maxScore)}</b></td><td>${esc(c.decimalPlaces)} / ${esc(c.scoreStep)}</td><td>${c.tieBreakPriority ? esc(c.tieBreakPriority) : '—'}</td>
        ${editable ? `<td><div class="row-actions"><button class="btn btn-sm btn-outline" data-cup="${i}" ${i === 0 ? 'disabled' : ''}><i data-lucide="arrow-up"></i></button>
          <button class="btn btn-sm btn-outline" data-cedit="${esc(c.criterionId)}"><i data-lucide="pencil"></i></button>
          <button class="btn btn-sm btn-outline" data-cdel="${esc(c.criterionId)}"><i data-lucide="trash-2"></i></button></div></td>` : ''}</tr>`).join('') || `<tr><td colspan="6" class="muted text-center" style="padding:20px">ยังไม่มีเกณฑ์</td></tr>`}</tbody></table>`;
    A.view().innerHTML = `
      <div class="tabs" role="tablist" style="margin-bottom:14px">${d.divisions.map((x) => `<button class="tab" data-div="${esc(x.divisionId)}" aria-selected="${x.divisionId === d.divisionId}">${esc(x.educationLevelNameTH)}</button>`).join('')}</div>
      <section class="panel"><div class="panel-head"><h2>เวอร์ชันที่ใช้งาน ${d.active ? 'v' + d.active.version : ''}</h2>
        ${d.active ? `<span class="status-chip published">คะแนนเต็มรวม ${esc(d.active.maxTotal)}</span>${d.active.scoreCount ? `<span class="status-chip needs_review">ล็อก — มีคะแนนแล้ว ${d.active.scoreCount} รายการ</span>` : ''}` : '<span class="status-chip none">ยังไม่มี — กรรมการยังให้คะแนนไม่ได้</span>'}
        ${d.active ? '<button class="btn btn-sm btn-outline" id="cpreview"><i data-lucide="eye"></i> ดูตัวอย่างแบบประเมิน</button>' : ''}</div>
        <div class="table-wrap">${d.active ? table(d.active.criteria, false) : '<p class="muted" style="padding:16px">สร้างเกณฑ์ในฉบับร่างด้านล่าง แล้วกด "เผยแพร่เวอร์ชัน"</p>'}</div></section>
      <section class="panel"><div class="panel-head"><h2>ฉบับร่าง ${d.draft.version ? 'v' + d.draft.version : ''}</h2>
        <span class="status-chip draft">คะแนนเต็มรวม ${esc(d.draft.maxTotal)}</span>
        <div class="toolbar">
          ${!d.draft.criteria.length && d.active ? '<button class="btn btn-sm btn-outline" id="cdraft"><i data-lucide="copy"></i> แก้ไข (สร้างร่างจากเวอร์ชันปัจจุบัน)</button>' : ''}
          ${other ? `<button class="btn btn-sm btn-outline" id="ccopy"><i data-lucide="files"></i> คัดลอกจาก ${esc(other.educationLevelNameTH)}</button>` : ''}
          <button class="btn btn-sm btn-primary" id="cadd"><i data-lucide="plus"></i> เพิ่มเกณฑ์</button></div></div>
        <div class="table-wrap">${table(d.draft.criteria, true)}</div>
        ${d.draft.criteria.length ? '<div class="sticky-actions"><button class="btn btn-outline" id="cdiscard">ยกเลิกฉบับร่าง</button><button class="btn btn-gold" id="cpublish"><i data-lucide="upload"></i> เผยแพร่เวอร์ชัน</button></div>' : ''}</section>
      <div class="alert alert-info"><i data-lucide="info"></i><div>ทุกการแก้ไขทำในฉบับร่าง เมื่อกรรมการเริ่มให้คะแนน เวอร์ชันที่ใช้งานจะถูกล็อก — หากเผยแพร่เวอร์ชันใหม่ คะแนนเดิมของช่วงชั้นนี้จะไม่ถูกนับ และกรรมการต้องให้คะแนนใหม่ · ผู้เข้าประกวดช่วงชั้นเดียวกันใช้เกณฑ์ชุดเดียวกันเสมอ</div></div>`;
    icons();
    const v = A.view();
    const reload = (res) => { if (res) toast('success', 'บันทึกแล้ว'); viewCriteria(); };
    const call = async (action, p) => { try { await PKApi.post(action, p); reload(true); } catch (err) { showApiError(err); } };
    v.querySelectorAll('[data-div]').forEach((b) => b.onclick = () => { critDiv = b.dataset.div; viewCriteria(); });
    v.querySelector('#cadd').onclick = () => critEditor(null, d.divisionId);
    const dr = v.querySelector('#cdraft'); if (dr) dr.onclick = () => call('createCriteriaDraft', { divisionId: d.divisionId });
    const cc = v.querySelector('#ccopy'); if (cc) cc.onclick = async () => {
      const ok = await Swal.fire({ title: `คัดลอกเกณฑ์จาก ${other.educationLevelNameTH}?`, text: 'ฉบับร่างปัจจุบันของช่วงชั้นนี้จะถูกแทนที่', icon: 'question', showCancelButton: true, confirmButtonText: 'คัดลอก', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20' });
      if (ok.isConfirmed) call('copyCriteriaToDivision', { fromDivisionId: other.divisionId, toDivisionId: d.divisionId });
    };
    v.querySelectorAll('[data-cedit]').forEach((b) => b.onclick = () => critEditor(d.draft.criteria.find((c) => c.criterionId === b.dataset.cedit), d.divisionId));
    v.querySelectorAll('[data-cdel]').forEach((b) => b.onclick = async () => {
      const ok = await Swal.fire({ title: 'ลบเกณฑ์นี้จากฉบับร่าง?', icon: 'warning', showCancelButton: true, confirmButtonText: 'ลบ', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#C41E3A' });
      if (ok.isConfirmed) call('updateScoringCriterion', { criterionId: b.dataset.cdel, status: 'deleted' });
    });
    v.querySelectorAll('[data-cup]').forEach((b) => b.onclick = () => {
      const ids = d.draft.criteria.map((c) => c.criterionId); const i = Number(b.dataset.cup);
      [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
      call('reorderScoringCriteria', { divisionId: d.divisionId, order: ids });
    });
    const disc = v.querySelector('#cdiscard'); if (disc) disc.onclick = () => call('discardCriteriaDraft', { divisionId: d.divisionId });
    const pub = v.querySelector('#cpublish'); if (pub) pub.onclick = () => withBusy(pub, async () => {
      const ok = await Swal.fire({ title: `เผยแพร่เกณฑ์ v${d.draft.version}?`, html: `${d.draft.criteria.length} เกณฑ์ · คะแนนเต็มรวม <b>${esc(d.draft.maxTotal)}</b>`, icon: 'question', showCancelButton: true, confirmButtonText: 'เผยแพร่', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20' });
      if (!ok.isConfirmed) return;
      try { await PKApi.post('publishCriteriaVersion', { divisionId: d.divisionId }); reload(true); }
      catch (err) {
        if (err.code !== 'CRITERIA_IN_USE') return showApiError(err);
        const c2 = await Swal.fire({ icon: 'warning', title: 'เกณฑ์เดิมมีคะแนนแล้ว', text: err.message, input: 'text', inputPlaceholder: 'เหตุผล (จำเป็น)', inputValidator: (x) => !x.trim() && 'กรุณาระบุเหตุผล',
          showCancelButton: true, confirmButtonText: 'ยืนยันเผยแพร่เวอร์ชันใหม่', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#C41E3A' });
        if (c2.isConfirmed) call('publishCriteriaVersion', { divisionId: d.divisionId, confirmImpact: true, reason: c2.value });
      }
    });
    const pv = v.querySelector('#cpreview'); if (pv) pv.onclick = () => Swal.fire({ title: 'ตัวอย่างแบบประเมิน', width: 560, confirmButtonColor: '#790D20', confirmButtonText: 'ปิด',
      html: `<div style="text-align:left">${d.active.criteria.map((c, i) => `<div style="padding:10px 0;border-bottom:1px solid #eee"><b>${i + 1}. ${esc(c.criterionName)}</b> <span style="float:right;color:#777">เต็ม ${esc(c.maxScore)}</span>
        ${c.description ? `<div style="font-size:.85rem;color:#777">${esc(c.description)}</div>` : ''}<div style="display:grid;grid-template-columns:48px 1fr 48px;gap:6px;margin-top:6px"><button class="btn btn-outline btn-sm" disabled>−</button><input class="form-control" placeholder="—" disabled style="text-align:center"><button class="btn btn-outline btn-sm" disabled>+</button></div></div>`).join('')}
        <p style="text-align:right;margin-top:10px"><b>0 / ${esc(d.active.maxTotal)} คะแนน</b></p></div>` });
  }

  function critEditor(c, divisionId) {
    const x = c || { minScore: 0, decimalPlaces: 0, scoreStep: 1 };
    const dr = drawer(c ? 'แก้ไขเกณฑ์ (ฉบับร่าง)' : 'เพิ่มเกณฑ์', `<form id="kform"><div class="form-grid">
      <div class="form-group full"><label class="form-label">ชื่อเกณฑ์ <span class="req">*</span></label><input class="form-control" name="criterionName" value="${esc(x.criterionName || '')}"></div>
      <div class="form-group full"><label class="form-label">คำอธิบาย</label><textarea class="form-control" name="description" rows="2">${esc(x.description || '')}</textarea></div>
      <div class="form-group"><label class="form-label">คะแนนขั้นต่ำ</label><input class="form-control" type="number" step="any" name="minScore" value="${esc(x.minScore)}"></div>
      <div class="form-group"><label class="form-label">คะแนนเต็ม <span class="req">*</span></label><input class="form-control" type="number" step="any" name="maxScore" value="${esc(x.maxScore || '')}"></div>
      <div class="form-group"><label class="form-label">จำนวนทศนิยม</label><select class="form-control" name="decimalPlaces">${[0, 1, 2].map((n) => `<option ${Number(x.decimalPlaces) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="form-group"><label class="form-label">ช่วงเพิ่ม/ลด (ปุ่ม + −)</label><input class="form-control" type="number" step="any" name="scoreStep" value="${esc(x.scoreStep)}"></div>
      <div class="form-group full"><label class="form-label">ลำดับใช้ตัดสินเมื่อคะแนนเท่ากัน</label><input class="form-control" type="number" min="1" name="tieBreakPriority" value="${esc(x.tieBreakPriority || '')}" placeholder="ว่าง = ไม่ใช้ · 1 = ใช้ก่อน"></div>
    </div></form>`, { footer: '<button type="button" class="btn btn-outline" data-close>ยกเลิก</button><button type="button" class="btn btn-primary" id="ksave"><i data-lucide="save"></i> บันทึก</button>' });
    const f = dr.el.querySelector('#kform');
    dr.el.querySelector('#ksave').onclick = (e) => withBusy(e.currentTarget, async () => {
      const p = ['criterionName', 'description', 'minScore', 'maxScore', 'decimalPlaces', 'scoreStep', 'tieBreakPriority'].reduce((o, k) => (o[k] = f[k].value, o), {});
      try {
        if (c) await PKApi.post('updateScoringCriterion', Object.assign({ criterionId: c.criterionId }, p));
        else await PKApi.post('createScoringCriterion', Object.assign({ divisionId }, p));
        dr.close(true); toast('success', 'บันทึกแล้ว'); viewCriteria();
      } catch (err) { showApiError(err); }
    });
  }

  /* ======================= Live scores (polling) ======================= */
  let liveTimer = null, liveDelay = 8000, lastActivity = Date.now(), liveFilter = '';
  const CELL = { none: ['#EEEEEE', '#777', 'ยังไม่ให้'], draft: ['#FFF1C2', '#6B4E00', 'ร่าง'], complete: ['#E8F1FD', '#1E5FB8', 'ครบ ยังไม่ส่ง'], submitted: ['#DDF3E6', '#1E6B44', 'ส่งแล้ว'], anomaly: ['#FDE8EC', '#C41E3A', 'ผิดปกติ'], na: ['transparent', '#bbb', '—'] };
  ['mousemove', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, () => { lastActivity = Date.now(); }, { passive: true }));
  window.addEventListener('hashchange', () => { if (location.hash !== '#live-scores') { clearTimeout(liveTimer); liveTimer = null; } });

  async function viewLive(silent) {
    if (!silent) loading();
    let d;
    try { d = await PKApi.post('getLiveScores', liveFilter ? { divisionId: liveFilter } : {}); }
    catch (err) {
      if (err.code === 'FASHION_NOT_CONFIGURED') return notConfigured();
      if (!silent) return errorState(err, () => viewLive());
      return scheduleLive();
    }
    if (location.hash !== '#live-scores') return;
    const c = d.counts;
    const kpi = (icon, cls, v, l) => `<div class="kpi"><span class="ic ${cls}"><i data-lucide="${icon}"></i></span><div><div class="v">${v}</div><div class="l">${l}</div></div></div>`;
    A.view().innerHTML = `
      <div class="toolbar" style="justify-content:space-between;margin-bottom:12px">
        <div class="member-line">อัปเดตอัตโนมัติทุก 8 วินาที (30 วินาทีเมื่อไม่มีการใช้งาน)</div>
        <div class="toolbar"><span class="muted" style="font-size:.85rem">อัปเดตล่าสุด ${fmtDT(d.serverTime)} · ${d.judging.isOpenNow ? '<span class="status-chip published">เปิดให้คะแนน</span>' : '<span class="status-chip none">ปิดให้คะแนน</span>'}</span>
          <button class="btn btn-sm btn-outline" id="lrefresh"><i data-lucide="refresh-cw"></i> Refresh Now</button></div></div>
      <div class="kpi-grid">${kpi('gavel', 'blue', c.judges, 'กรรมการทั้งหมด')}${kpi('sparkles', 'gold', c.contestants, 'ผู้เข้าประกวด')}${kpi('play', '', c.started + ' / ' + c.notStarted, 'เริ่มให้คะแนน / ยังไม่เริ่ม')}
        ${kpi('send', 'green', c.submitted + ' / ' + c.notSubmitted, 'ส่งแล้ว / ยังไม่ส่ง')}${kpi('gauge', 'gold', c.progressPercent + '%', 'ความคืบหน้ารวม')}</div>
      <section class="panel"><div class="panel-head"><h2>Judge Progress Matrix</h2></div><div class="table-wrap"><table class="table"><thead><tr><th>กรรมการ</th>${d.grades.map((g) => `<th>${esc(g.gradeName)}</th>`).join('')}<th>รวม</th><th>บันทึกล่าสุด</th><th>Final Submission</th></tr></thead><tbody>
        ${d.judgeMatrix.map((j) => `<tr><td><strong>${esc(j.judgeName)}</strong></td>${d.grades.map((g) => { const x = j.grades[g.gradeId]; if (!x) return '<td class="muted">—</td>'; const col = x.total === 0 ? CELL.na : x.done === x.total ? CELL.submitted : x.done ? CELL.draft : CELL.none; return `<td><span class="status-chip" style="background:${col[0]};color:${col[1]}">${x.total ? x.done + '/' + x.total : 'ไม่มี'}</span></td>`; }).join('')}
          <td><b>${j.percent}%</b></td><td style="white-space:nowrap">${j.lastSavedAt ? fmtDT(j.lastSavedAt) : '-'}</td>
          <td>${j.finalStatus === 'committed' ? `<span class="status-chip published">Submitted</span>` : j.finalStatus === 'unlocked' ? '<span class="status-chip needs_fix">ปลดล็อก</span>' : '<span class="status-chip draft">Draft</span>'}</td></tr>`).join('') || `<tr><td colspan="${d.grades.length + 4}" class="muted">ยังไม่มีกรรมการ</td></tr>`}</tbody></table></div></section>
      <section class="panel"><div class="panel-head"><h2>Scoring Matrix</h2><div class="toolbar" style="font-size:.78rem">${Object.keys(CELL).filter((k) => k !== 'na').map((k) => `<span class="status-chip" style="background:${CELL[k][0]};color:${CELL[k][1]}">${CELL[k][2]}</span>`).join('')}</div></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>ผู้เข้าประกวด</th>${d.judges.map((j) => `<th>${esc(j.judgeName)}</th>`).join('')}</tr></thead><tbody>
        ${d.scoringMatrix.map((r, ri) => `<tr><td><b>${esc(r.contestantNumber)}</b></td><td>${esc(r.studentName)}<div class="member-line">${esc(r.gradeName)}</div></td>
          ${d.judges.map((j) => { const x = r.cells[j.judgeId]; const col = CELL[x.status] || CELL.none; return `<td><button type="button" class="status-chip" data-cell="${ri}|${esc(j.judgeId)}" style="border:0;cursor:${x.details ? 'pointer' : 'default'};background:${col[0]};color:${col[1]}">${x.status === 'na' ? '—' : x.total !== undefined ? esc(x.total) + '/' + esc(x.max) : col[2]}</button></td>`; }).join('')}</tr>`).join('') || '<tr><td colspan="3" class="muted">ยังไม่มีผู้เข้าประกวด</td></tr>'}</tbody></table></div></section>
      ${d.rankings.map((rk) => `<section class="panel"><div class="panel-head"><h2>อันดับชั่วคราว — ${esc(rk.educationLevelNameTH)}</h2><span class="status-chip needs_review">Provisional Ranking · ห้ามนำไปประกาศ</span>
        <a class="btn btn-sm btn-gold" href="#finalize"><i data-lucide="megaphone"></i> ${rk.officialReady ? 'กรรมการส่งครบ — ไปประกาศรางวัล' : 'ประกาศรางวัลตอนนี้'}</a></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>อันดับ</th><th>#</th><th>ผู้เข้าประกวด</th><th>เฉลี่ย</th><th>รวม</th><th>%</th><th>กรรมการให้ครบ</th></tr></thead><tbody>
        ${rk.provisional.map((r) => `<tr><td>${r.rank === null ? '-' : r.rank}${r.tie ? ' <span class="status-chip needs_review">Tie</span>' : ''}</td><td>${esc(r.contestantNumber)}</td><td>${esc(r.studentName)} <span class="member-line">${esc(r.gradeName)}</span></td>
          <td><b>${r.averageScore === null ? '-' : esc(r.averageScore)}</b>/${esc(rk.maxTotal)}</td><td>${esc(r.totalScore)}</td><td>${r.percent === null ? '-' : esc(r.percent)}</td><td>${esc(r.completedJudgeCount)}/${esc(r.requiredJudgeCount)}</td></tr>`).join('')}</tbody></table></div></section>`).join('')}`;
    icons();
    const v = A.view();
    v.querySelector('#lrefresh').onclick = () => viewLive(true);
    v.querySelectorAll('[data-cell]').forEach((b) => b.onclick = () => {
      const [ri, jid] = b.dataset.cell.split('|');
      const r = d.scoringMatrix[Number(ri)]; const x = r.cells[jid];
      if (!x.details) return;
      Swal.fire({ title: `#${r.contestantNumber} ${r.studentName}`, confirmButtonColor: '#790D20', confirmButtonText: 'ปิด',
        html: `<p>${esc(d.judges.find((j) => j.judgeId === jid).judgeName)} · ${esc((CELL[x.status] || CELL.none)[2])}</p><table class="table" style="text-align:left">${Object.keys(x.details).map((k) => `<tr><td>${esc(k)}</td><td style="text-align:right"><b>${x.details[k] === null ? '—' : esc(x.details[k])}</b></td></tr>`).join('')}
          <tr><td><b>รวม</b></td><td style="text-align:right"><b>${esc(x.total)} / ${esc(x.max)}</b></td></tr></table>${x.note ? `<p style="color:#C41E3A">${esc(x.note)}</p>` : ''}` });
    });
    scheduleLive();
  }
  function scheduleLive() {
    clearTimeout(liveTimer);
    if (location.hash !== '#live-scores') return;
    const idle = Date.now() - lastActivity > 120000 || document.hidden;
    liveDelay = idle ? 30000 : 8000;  // ลดความถี่เมื่อไม่มีการใช้งาน เพื่อไม่ให้เกิน Quota
    liveTimer = setTimeout(() => viewLive(true), liveDelay);
  }

  /* ======================= Ranking & finalize ======================= */
  async function viewRanking(official) {
    loading();
    let d;
    try { d = await PKApi.post(official ? 'calculateOfficialRanking' : 'calculateProvisionalRanking'); }
    catch (err) { if (err.code === 'FASHION_NOT_CONFIGURED') return notConfigured(); return errorState(err, () => viewRanking(official)); }
    const tieChoice = {};
    A.view().innerHTML = `<div class="alert ${official ? 'alert-info' : 'alert-warn'}"><i data-lucide="${official ? 'badge-check' : 'alert-triangle'}"></i><div>${esc(d.label)}</div></div>
      ${d.divisions.map((dv, di) => {
        const st = dv.resultState || {};
        const p = dv.proposal;
        return `<section class="panel"><div class="panel-head"><h2>${esc(dv.educationLevelNameTH)}</h2>
          <span class="status-chip ${dv.ready ? (dv.usingAvailable ? 'needs_review' : 'published') : 'draft'}">${official ? (dv.ready ? (dv.usingAvailable ? 'ประกาศได้ (ใช้คะแนนที่มีอยู่)' : 'กรรมการส่งครบ — พร้อมประกาศ') : 'ยังไม่พร้อม') : 'อันดับชั่วคราว'}</span>
          ${st.status && st.status !== 'none' ? `<span class="status-chip ${esc(st.status)}">ผล: ${esc(st.statusLabel)}</span>` : ''}${st.needsReview ? '<span class="status-chip needs_review">ต้องตรวจสอบใหม่</span>' : ''}
          <span class="member-line">คะแนนเต็ม ${esc(dv.maxTotal)} ต่อกรรมการ</span></div>
          ${official && dv.usingAvailable && dv.ready ? `<div class="panel-body" style="padding-bottom:0"><div class="alert alert-warn"><i data-lucide="users"></i><div><b>กรรมการยังส่งคะแนนไม่ครบ</b> — อันดับด้านล่างคำนวณจาก<b>คะแนนเฉลี่ยของกรรมการที่ให้คะแนนครบทุกเกณฑ์แล้ว ณ ตอนนี้</b> (นับทั้งที่ส่งแล้วและยังไม่กดส่ง) กด "ประกาศรางวัลตอนนี้" เพื่อส่งขึ้นเวทีได้เลย
            <ul style="margin:6px 0 0;padding-left:18px">${dv.officialIssues.slice(0, 6).map((x) => `<li>${esc(x)}</li>`).join('')}${dv.officialIssues.length > 6 ? `<li>และอีก ${dv.officialIssues.length - 6} รายการ</li>` : ''}</ul></div></div></div>` : ''}
          ${dv.issues.length ? `<div class="panel-body" style="padding-bottom:0"><div class="alert alert-warn"><i data-lucide="alert-triangle"></i><div><ul style="margin:0;padding-left:18px">${dv.issues.slice(0, 8).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></div></div>` : ''}
          ${dv.warnings.length ? `<div class="panel-body" style="padding-bottom:0">${dv.warnings.map((w) => `<div class="alert alert-info"><i data-lucide="info"></i><div>${esc(w)}</div></div>`).join('')}</div>` : ''}
          <div class="table-wrap"><table class="table"><thead><tr><th>อันดับ</th><th>#</th><th>ผู้เข้าประกวด</th><th>คะแนนเฉลี่ย</th><th>คะแนนรวม</th><th>คะแนนเต็มรวม</th><th>%</th><th>กรรมการ</th><th>รางวัลที่เสนอ</th></tr></thead><tbody>
          ${dv.rows.map((r) => { const aw = p.awards.find((a) => a.contestantId === r.contestantId); return `<tr>
            <td><b>${r.rank === null ? '-' : r.rank}</b>${r.tie ? ' <span class="status-chip needs_review">Tie — รอการตัดสิน</span>' : ''}${r.resolvedManually ? ' <span class="status-chip finalized">ตัดสินโดยแอดมิน</span>' : ''}</td>
            <td>${esc(r.contestantNumber)}</td><td>${esc(r.studentName)}<div class="member-line">${esc(r.gradeName)} · ${esc(r.classroomName)}</div></td>
            <td><b>${r.averageScore === null ? '-' : esc(r.averageScore)}</b></td><td>${esc(r.totalScore)}</td><td>${esc(r.maxScore)}</td><td>${r.percent === null ? '-' : esc(r.percent)}</td>
            <td>${esc(r.completedJudgeCount)}/${esc(r.requiredJudgeCount)}</td>
            <td>${aw ? (aw.awardRank <= 3 ? ['', 'ชนะเลิศ', 'รองชนะเลิศอันดับ 1', 'รองชนะเลิศอันดับ 2'][aw.awardRank] : 'ชมเชย') : ''}</td></tr>`; }).join('') || '<tr><td colspan="9" class="muted">ยังไม่มีข้อมูล</td></tr>'}</tbody></table></div>
          ${official && dv.ready ? finalizeBox(dv, di) : ''}</section>`;
      }).join('')}
      ${official ? '' : '<p><a class="btn btn-primary" href="#finalize"><i data-lucide="badge-check"></i> ไปที่การจัดอันดับอย่างเป็นทางการ</a></p>'}
`;
    icons();
    if (!official) return;
    d.divisions.forEach((dv, di) => {
      const box = document.getElementById('fz-' + di);
      if (!box) return;
      const specials = [];
      const drawSpecials = () => {
        box.querySelector('[data-sp-list]').innerHTML = specials.map((s, i) => `<div class="member-line">★ ${esc(s.awardNameTH)} → #${esc(dv.rows.find((r) => r.contestantId === s.contestantId).contestantNumber)} ${esc(dv.rows.find((r) => r.contestantId === s.contestantId).studentName)} <button type="button" class="btn btn-sm btn-outline" data-sp-del="${i}">ลบ</button></div>`).join('');
        box.querySelectorAll('[data-sp-del]').forEach((b) => b.onclick = () => { specials.splice(Number(b.dataset.spDel), 1); drawSpecials(); });
      };
      const add = box.querySelector('[data-sp-add]');
      if (add) add.onclick = async () => {
        const r = await Swal.fire({ title: 'เพิ่มรางวัลพิเศษ', confirmButtonColor: '#790D20', showCancelButton: true, confirmButtonText: 'เพิ่ม', cancelButtonText: 'ยกเลิก',
          html: `<input id="spn" class="swal2-input" list="spl" placeholder="ชื่อรางวัล"><datalist id="spl"><option>Best Costume Award</option><option>Best Cultural Presentation</option><option>Best Creativity Award</option><option>Best Performance Award</option></datalist>
            <select id="spc" class="swal2-select">${dv.rows.map((x) => `<option value="${esc(x.contestantId)}">#${esc(x.contestantNumber)} ${esc(x.studentName)}</option>`).join('')}</select>`,
          preConfirm: () => { const n = document.getElementById('spn').value.trim(); if (!n) { Swal.showValidationMessage('กรุณาระบุชื่อรางวัล'); return false; } return { awardNameTH: n, contestantId: document.getElementById('spc').value }; } });
        if (r.value) { specials.push(r.value); drawSpecials(); }
      };
      box.querySelector('[data-finalize]').onclick = (e) => withBusy(e.currentTarget, async () => {
        const order = [];
        let share = false;
        box.querySelectorAll('[data-tie]').forEach((sel) => { if (sel.value === '__share__') share = true; else if (sel.value) order.push(...sel.value.split(',')); });
        const missingTie = [...box.querySelectorAll('[data-tie]')].some((sel) => !sel.value);
        if (missingTie) { Swal.fire({ icon: 'warning', title: 'กรุณาเลือกวิธีตัดสินคะแนนเท่ากัน', text: 'เลือกลำดับ หรือเลือก "ให้รางวัลร่วม"', confirmButtonColor: '#790D20' }); return; }
        const ok = await Swal.fire({ icon: 'question', title: `${dv.usingAvailable ? 'ประกาศรางวัลตอนนี้' : 'ยืนยันผล'} ${dv.educationLevelNameTH}?`, confirmButtonColor: '#790D20', showCancelButton: true, confirmButtonText: 'ยืนยันผลและส่งเข้าระบบประกาศรางวัล', cancelButtonText: 'ยกเลิก',
          html: `${dv.usingAvailable ? '<b style="color:#C41E3A">ใช้คะแนนเฉลี่ยของกรรมการที่ให้คะแนนแล้วเท่านั้น</b> — คะแนนที่กรรมการกรอกหลังจากนี้จะไม่ถูกนำมาคิด (ต้อง "เปิดแก้ไขผล" แล้วประกาศใหม่)<br>' : ''}ระบบจะบันทึก Ranking Snapshot ส่งผลเข้าสู่ Results และล็อกผล${specials.length ? `<br>รางวัลพิเศษ ${specials.length} รางวัล` : ''}<br><label style="display:inline-flex;gap:6px;margin-top:10px"><input type="checkbox" id="fz-cer" checked> เปิดสถานะพร้อมประกาศบนเวที (Ceremony Ready)</label>`,
          preConfirm: () => document.getElementById('fz-cer').checked });
        if (!ok.isConfirmed) return;
        try {
          await PKApi.post('finalizeFashionRanking', { divisionId: dv.divisionId, tieBreakOrder: order, shareTies: share, useAvailable: !!dv.usingAvailable, specialAwards: specials, enableCeremony: ok.value });
          await Swal.fire({ icon: 'success', title: 'ยืนยันผลแล้ว', html: 'ผลเข้าสู่ระบบประกาศรางวัลแล้ว — เผยแพร่บนเว็บได้ที่เมนู <b>จัดการผลการแข่งขัน</b>', confirmButtonColor: '#790D20' });
          viewRanking(true);
        } catch (err) { showApiError(err); }
      });
      tieChoice[di] = true;
    });
  }

  function finalizeBox(dv, di) {
    const st = dv.resultState || {};
    if (['finalized', 'ceremony_ready', 'published'].includes(st.status)) {
      return `<div class="panel-body"><div class="alert alert-info"><i data-lucide="lock"></i><div>ผลของช่วงชั้นนี้ยืนยันแล้ว (${esc(st.statusLabel)}) — จัดการ/เผยแพร่ได้ที่ <a href="#results">จัดการผลการแข่งขัน</a> หากต้องคำนวณใหม่ให้ "เปิดแก้ไขผล" ที่นั่นก่อน</div></div></div>`;
    }
    const ties = dv.proposal.unresolvedTies;
    const perms = (ids) => ids.length > 4 ? [ids] : (function p(a) { return a.length <= 1 ? [a] : a.flatMap((x, i) => p(a.slice(0, i).concat(a.slice(i + 1))).map((rest) => [x].concat(rest))); })(ids);
    const nameOf = (id) => { const r = dv.rows.find((x) => x.contestantId === id); return '#' + r.contestantNumber + ' ' + r.studentName; };
    return `<div class="panel-body" id="fz-${di}" style="border-top:1px solid var(--border)">
      ${ties.length ? `<div class="alert alert-warn"><i data-lucide="scale"></i><div><b>คะแนนเท่ากันหลังใช้เกณฑ์ตัดสินครบแล้ว</b> — ระบบไม่สุ่มผู้ชนะ กรุณาเลือกลำดับตามมติคณะกรรมการ
        ${ties.map((t) => `<div style="margin-top:8px"><b>${esc(t.label)}</b><select class="form-control" data-tie style="margin-top:4px"><option value="">— เลือกลำดับ —</option><option value="__share__">ให้รางวัลร่วม (ได้รางวัลเดียวกันทั้งหมด)</option>${perms(t.contestantIds).map((p) => `<option value="${esc(p.join(','))}">${esc(p.map(nameOf).join(' > '))}</option>`).join('')}</select></div>`).join('')}</div></div>` : ''}
      <div class="toolbar" style="justify-content:space-between"><div><button type="button" class="btn btn-sm btn-outline" data-sp-add><i data-lucide="star"></i> เพิ่มรางวัลพิเศษ</button><div data-sp-list style="margin-top:6px"></div></div>
        <button type="button" class="btn btn-gold" data-finalize><i data-lucide="${dv.usingAvailable ? 'megaphone' : 'badge-check'}"></i> ${dv.usingAvailable ? 'ประกาศรางวัลตอนนี้ (ใช้คะแนนที่มีอยู่)' : 'ยืนยันผลและประกาศรางวัล'}</button></div></div>`;
  }

  /* ======================= คะแนนภาพรวม ======================= */
  const num = (v) => (v === null || v === undefined || v === '' ? '—' : (Math.round(v * 100) / 100).toLocaleString('th-TH', { maximumFractionDigits: 2 }));
  async function viewScores() {
    loading();
    let d;
    try { d = await PKApi.post('getFashionScoreOverview'); } catch (err) { if (err.code === 'FASHION_NOT_CONFIGURED') return notConfigured(); return errorState(err, viewScores); }
    const submitted = d.judges.filter((j) => j.submitted).length;
    A.view().innerHTML = `<div class="alert alert-info"><i data-lucide="list-ordered"></i><div><b>คะแนนภาพรวม — ${esc(d.competitionName)}</b><br>
        อันดับจากคะแนนเฉลี่ยของกรรมการที่ให้คะแนนครบทุกเกณฑ์แล้ว ณ ตอนนี้ (นับทั้งที่ส่งแล้วและยังไม่ส่ง) · กรรมการส่งคะแนนแล้ว ${submitted}/${d.judges.length} คน · อัปเดต ${esc(fmtDT(d.loadedAt))}</div>
        <button class="btn btn-sm btn-outline" id="screload" style="margin-left:auto"><i data-lucide="refresh-cw"></i> รีเฟรช</button></div>
      ${d.divisions.map((dv) => `<section class="panel"><div class="panel-head"><h2>${esc(dv.label)}</h2>
          ${dv.resultStatus && !['none', 'draft'].includes(dv.resultStatus) ? `<span class="status-chip ${esc(dv.resultStatus)}">ผล: ${esc(dv.resultStatusLabel)}</span>` : '<span class="status-chip draft">ยังไม่ประกาศ</span>'}
          <span class="member-line">คะแนนเต็ม ${esc(dv.maxTotal)} ต่อกรรมการ</span></div>
        <div class="table-wrap"><table class="table score-overview"><thead><tr><th>อันดับ</th><th>#</th><th>${d.classroomMode ? 'ห้อง' : 'ผู้เข้าประกวด'}</th>
          ${dv.criteria.map((k) => `<th class="num">${esc(k.name)}<div class="member-line">เต็ม ${esc(k.maxScore)}</div></th>`).join('')}
          ${d.judges.map((j) => `<th class="num">${esc(j.judgeName)}<div class="member-line">${j.submitted ? 'ส่งแล้ว' : 'ยังไม่ส่ง'}</div></th>`).join('')}
          <th class="num">คะแนนเฉลี่ย</th><th>กรรมการ</th><th>รางวัล</th></tr></thead><tbody>
          ${dv.rows.map((r) => `<tr class="${r.rank && r.rank <= 3 ? 'top-rank' : ''}"><td><b>${r.rank ? esc(r.rank) : '—'}</b>${r.tie ? ' <span class="status-chip needs_review">เท่ากัน</span>' : ''}</td>
            <td>${esc(r.contestantNumber)}</td><td><b>${esc(r.name)}</b>${d.classroomMode ? '' : `<div class="member-line">${esc(r.classroomName)}</div>`}</td>
            ${dv.criteria.map((k) => `<td class="num">${num(r.criteria[k.name])}</td>`).join('')}
            ${d.judges.map((j) => `<td class="num">${num(r.judgeScores[j.judgeId])}</td>`).join('')}
            <td class="num"><b style="font-size:1.05rem">${num(r.averageScore)}</b>${r.percentScore !== null ? `<div class="member-line">${num(r.percentScore)}%</div>` : ''}</td>
            <td>${esc(r.completedJudgeCount)}/${esc(r.requiredJudgeCount)}</td><td>${esc(r.awardNameTH || '')}</td></tr>`).join('') || `<tr><td colspan="${6 + dv.criteria.length + d.judges.length}" class="muted text-center" style="padding:24px">ยังไม่มีผู้เข้าประกวด</td></tr>`}
        </tbody></table></div>
        <p class="form-hint" style="padding:0 16px 12px">ช่องคะแนนกรรมการ "—" = ยังให้คะแนนห้องนั้นไม่ครบทุกเกณฑ์ (ไม่นำมาคิด) · คะแนนรายเกณฑ์เป็นค่าเฉลี่ยของกรรมการที่ให้ครบ</p></section>`).join('')}`;
    icons();
    document.getElementById('screload').onclick = viewScores;
  }

  /* ======================= ล้างคะแนนเริ่มใหม่ทั้งหมด ======================= */
  function viewReset() {
    A.view().innerHTML = `<section class="panel reset-zone" style="max-width:760px"><div class="panel-head"><h2><i data-lucide="eraser"></i> ล้างคะแนนเริ่มใหม่ทั้งหมด</h2></div><div class="panel-body">
      <p style="margin-top:0">ใช้หลังซ้อม หรือเมื่อต้องการให้กรรมการให้คะแนนใหม่ทั้งหมด</p>
      <ul><li>คะแนนของ<b>กรรมการทุกคน ทุกห้อง/ทุกระดับชั้น</b>กลับเป็นช่องว่าง</li><li>สถานะ "ส่งคะแนนแล้ว" ของกรรมการถูกรีเซ็ต — ส่งใหม่ได้</li>
        <li>ผลรางวัลที่ประกาศแล้วถูกดึงออกจากเวทีและหน้าประกาศผล</li><li>คะแนนเก่าที่ค้างในโทรศัพท์กรรมการจะไม่ถูกส่งกลับเข้ามา</li></ul>
      <p class="form-hint">ข้อมูลเดิมไม่ถูกลบจริง — เก็บไว้ใน Google Sheets เป็นประวัติ (สถานะ void) · ห้อง/ผู้เข้าประกวด เกณฑ์ และรายชื่อกรรมการยังอยู่ครบ</p>
      <div class="form-group"><label>เหตุผล</label><input class="form-control" id="rs-reason" placeholder="เช่น ซ้อมเสร็จแล้ว เริ่มประกวดจริง"></div>
      <div class="form-group"><label>พิมพ์คำว่า <b>ล้างคะแนน</b> เพื่อยืนยัน</label><input class="form-control" id="rs-confirm" autocomplete="off"></div>
      <button class="btn btn-danger" id="rs-go"><i data-lucide="eraser"></i> ล้างคะแนนเริ่มใหม่ทั้งหมด</button></div></section>`;
    icons();
    document.getElementById('rs-go').onclick = async (e) => {
      const reason = document.getElementById('rs-reason').value.trim(), confirmText = document.getElementById('rs-confirm').value.trim();
      if (!reason) return Swal.fire({ icon: 'warning', title: 'กรุณาระบุเหตุผล', confirmButtonColor: '#790D20' });
      if (confirmText !== 'ล้างคะแนน') return Swal.fire({ icon: 'warning', title: 'กรุณาพิมพ์คำว่า "ล้างคะแนน" ให้ถูกต้อง', confirmButtonColor: '#790D20' });
      const ok = await Swal.fire({ icon: 'warning', title: 'ล้างคะแนนทั้งหมดตอนนี้?', text: 'คะแนนของกรรมการทุกคนจะกลับเป็นช่องว่าง', confirmButtonColor: '#C41E3A', showCancelButton: true, confirmButtonText: 'ล้างคะแนน', cancelButtonText: 'ยกเลิก', focusCancel: true });
      if (!ok.isConfirmed) return;
      withBusy(e.currentTarget, async () => {
        try {
          const res = await PKApi.post('resetFashionScores', { divisionId: '', reason, confirmText });
          await Swal.fire({ icon: 'success', title: 'ล้างคะแนนแล้ว', confirmButtonColor: '#790D20',
            html: `ล้างคะแนน ${res.clearedScores} รายการ · รีเซ็ตการส่งคะแนนของกรรมการ ${res.resetJudges} คน · ดึงผลรางวัลออก ${res.clearedResults} รายการ<br>กรรมการเปิดหน้าให้คะแนนใหม่ ระบบจะเริ่มจากช่องว่างให้เอง` });
          location.hash = '#fashion-scores';
        } catch (err) { showApiError(err); }
      });
    };
  }

  Object.assign(A.views, {
    'fashion-scores': viewScores, 'fashion-reset': viewReset,
    fashion: viewFashion, contestants: viewContestants, judges: viewJudges, criteria: viewCriteria,
    'live-scores': () => viewLive(false), ranking: () => viewRanking(false), finalize: () => viewRanking(true)
  });
})();
