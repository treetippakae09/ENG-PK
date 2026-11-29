/**
 * PK Christmas 2026 — admin-content.js
 * เมนู "จัดการข่าวประชาสัมพันธ์" และ "จัดการปฏิทิน"
 */
(function () {
  const A = window.PKAdmin;
  const { esc, icons, fmtDT, toast, showApiError, loading, errorState, withBusy, drawer, uploadFile, dtLocal } = A;
  const CATS = { general: 'ข่าวทั่วไป', registration: 'เปิดรับสมัคร', participants: 'ประกาศรายชื่อ', schedule: 'กำหนดการแข่งขัน', results: 'ประกาศผล', special: 'กิจกรรมพิเศษ' };
  const ANN_ST = { active: 'แสดงผล', hidden: 'ซ่อน', archived: 'เก็บถาวร' };
  const EV_TYPES = { registration: 'เปิดรับสมัคร', participants: 'ประกาศรายชื่อ', competition: 'การแข่งขัน', award: 'ประกาศรางวัล', special: 'กิจกรรมพิเศษ' };

  /* ======================= Announcements ======================= */
  let anns = [], annFilter = { q: '', st: '' };

  async function viewAnnouncements() {
    loading();
    try { anns = await PKApi.post('getAdminAnnouncements'); } catch (err) { return errorState(err, viewAnnouncements); }
    renderAnns();
  }

  function renderAnns() {
    const q = annFilter.q.toLowerCase();
    const list = anns.filter((a) => (!annFilter.st || a.status === annFilter.st) && (!q || (a.title + ' ' + a.description).toLowerCase().includes(q)));
    const expired = anns.filter((a) => a.status === 'active' && a.isExpired).length;
    A.view().innerHTML = `<section class="panel">
      <div class="panel-head"><h2>ข่าวประชาสัมพันธ์ (${anns.length})</h2>
        <div class="toolbar">
          <input class="form-control" id="aq" placeholder="ค้นหา..." value="${esc(annFilter.q)}" aria-label="ค้นหาข่าว">
          <select class="form-control" id="ast" aria-label="สถานะ"><option value="">ทุกสถานะ</option>${Object.keys(ANN_ST).map((k) => `<option value="${k}" ${annFilter.st === k ? 'selected' : ''}>${ANN_ST[k]}</option>`).join('')}</select>
          ${expired ? `<button class="btn btn-sm btn-outline" id="aarch"><i data-lucide="archive"></i> เก็บข่าวหมดอายุ (${expired})</button>` : ''}
          <button class="btn btn-sm btn-primary" id="aadd"><i data-lucide="plus"></i> เพิ่มข่าว</button></div></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>ลำดับ</th><th>ข่าว</th><th>ประเภท</th><th>ช่วงเผยแพร่</th><th>สถานะ</th><th></th></tr></thead><tbody>
      ${list.map((a, i) => `<tr>
        <td style="white-space:nowrap"><button class="btn btn-sm btn-outline" data-up="${esc(a.announcementId)}" ${i === 0 ? 'disabled' : ''} aria-label="เลื่อนขึ้น"><i data-lucide="arrow-up"></i></button>
          <button class="btn btn-sm btn-outline" data-down="${esc(a.announcementId)}" ${i === list.length - 1 ? 'disabled' : ''} aria-label="เลื่อนลง"><i data-lucide="arrow-down"></i></button></td>
        <td>${a.isPinned ? '📌 ' : ''}<strong>${esc(a.title)}</strong><div class="member-line">${esc(String(a.description || '').slice(0, 80))}</div>
          ${a.showInCalendar ? `<div class="member-line">📅 ${esc(fmtDT(a.eventStart))}</div>` : ''}</td>
        <td>${esc(CATS[a.category] || '')}</td>
        <td style="white-space:nowrap">${fmtDT(a.publishStart)}<div class="member-line">ถึง ${a.publishEnd ? fmtDT(a.publishEnd) : 'ไม่กำหนด'}</div></td>
        <td><span class="status-chip ${esc(a.status)}">${esc(ANN_ST[a.status] || a.status)}</span>
          ${a.status === 'active' ? (a.isVisibleNow ? '<div class="member-line">กำลังแสดง</div>' : a.isExpired ? '<div class="member-line" style="color:var(--danger)">หมดอายุ</div>' : '<div class="member-line">รอเผยแพร่</div>') : ''}</td>
        <td><div class="row-actions">
          <button class="btn btn-sm btn-outline" data-pin="${esc(a.announcementId)}" title="${a.isPinned ? 'เลิกปักหมุด' : 'ปักหมุด'}"><i data-lucide="${a.isPinned ? 'pin-off' : 'pin'}"></i></button>
          <button class="btn btn-sm btn-outline" data-toggle="${esc(a.announcementId)}" title="${a.status === 'active' ? 'ซ่อน' : 'แสดง'}"><i data-lucide="${a.status === 'active' ? 'eye-off' : 'eye'}"></i></button>
          <button class="btn btn-sm btn-outline" data-edit="${esc(a.announcementId)}" title="แก้ไข"><i data-lucide="pencil"></i></button>
          <button class="btn btn-sm btn-outline" data-del="${esc(a.announcementId)}" title="ลบ"><i data-lucide="trash-2"></i></button></div></td>
      </tr>`).join('') || '<tr><td colspan="6" class="text-center muted" style="padding:30px">ยังไม่มีข่าว</td></tr>'}
      </tbody></table></div></section>`;
    icons();
    const v = A.view();
    v.querySelector('#aq').onchange = (e) => { annFilter.q = e.target.value; renderAnns(); };
    v.querySelector('#ast').onchange = (e) => { annFilter.st = e.target.value; renderAnns(); };
    v.querySelector('#aadd').onclick = () => annEditor(null);
    const arch = v.querySelector('#aarch');
    if (arch) arch.onclick = () => withBusy(arch, async () => { try { const r = await PKApi.post('archiveExpiredAnnouncements'); toast('success', `เก็บถาวร ${r.archived} ข่าว`); viewAnnouncements(); } catch (err) { showApiError(err); } });
    const quick = async (id, payload, msg) => { try { await PKApi.post('updateAnnouncement', Object.assign({ announcementId: id }, payload)); toast('success', msg); viewAnnouncements(); } catch (err) { showApiError(err); } };
    v.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => annEditor(anns.find((a) => a.announcementId === b.dataset.edit)));
    v.querySelectorAll('[data-pin]').forEach((b) => b.onclick = () => { const a = anns.find((x) => x.announcementId === b.dataset.pin); quick(a.announcementId, { isPinned: !a.isPinned }, a.isPinned ? 'เลิกปักหมุดแล้ว' : 'ปักหมุดแล้ว'); });
    v.querySelectorAll('[data-toggle]').forEach((b) => b.onclick = () => { const a = anns.find((x) => x.announcementId === b.dataset.toggle); quick(a.announcementId, { status: a.status === 'active' ? 'hidden' : 'active' }, 'บันทึกแล้ว'); });
    v.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
      const r = await Swal.fire({ title: 'ลบข่าวนี้?', text: 'ข่าวจะหายจากเว็บไซต์และปฏิทิน (เก็บประวัติในระบบ กู้คืนได้จากชีต)', icon: 'warning', showCancelButton: true, confirmButtonText: 'ลบ', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#C41E3A' });
      if (r.isConfirmed) quick(b.dataset.del, { status: 'deleted' }, 'ลบแล้ว');
    });
    const move = async (id, dir) => {
      const order = anns.map((a) => a.announcementId);
      const i = order.indexOf(id), j = i + dir;
      if (j < 0 || j >= order.length) return;
      [order[i], order[j]] = [order[j], order[i]];
      try { await PKApi.post('reorderAnnouncements', { order }); viewAnnouncements(); } catch (err) { showApiError(err); }
    };
    v.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => move(b.dataset.up, -1));
    v.querySelectorAll('[data-down]').forEach((b) => b.onclick = () => move(b.dataset.down, 1));
  }

  function annEditor(a) {
    const x = a || { category: 'general', status: 'active' };
    const dr = drawer(a ? 'แก้ไขข่าว' : 'เพิ่มข่าว', `<form id="aform" novalidate><div class="form-grid">
      <div class="form-group full"><label class="form-label">หัวข้อ <span class="req">*</span></label><input class="form-control" name="title" value="${esc(x.title || '')}" maxlength="300"></div>
      <div class="form-group"><label class="form-label">ประเภทข่าว</label><select class="form-control" name="category">${Object.keys(CATS).map((k) => `<option value="${k}" ${x.category === k ? 'selected' : ''}>${CATS[k]}</option>`).join('')}</select></div>
      <div class="form-group"><label class="form-label">สถานะ</label><select class="form-control" name="status">${Object.keys(ANN_ST).map((k) => `<option value="${k}" ${x.status === k ? 'selected' : ''}>${ANN_ST[k]}</option>`).join('')}</select></div>
      <div class="form-group full"><label class="form-label">รายละเอียด</label><textarea class="form-control" name="description" rows="6">${esc(x.description || '')}</textarea></div>
      <div class="form-group full"><label class="form-label">ภาพประชาสัมพันธ์</label><div class="img-field">
        <img class="preview" id="apv" src="${esc(x.imageUrl || '../assets/images/decor/gift.svg')}" alt="">
        <input class="form-control" name="imageUrl" value="${esc(x.imageUrl || '')}" placeholder="https://...">
        <label class="btn btn-sm btn-outline" style="flex-shrink:0"><i data-lucide="upload"></i> อัปโหลด<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" data-up="imageUrl" hidden></label></div></div>
      <div class="form-group full"><label class="form-label">ไฟล์แนบ PDF หรือลิงก์</label><div class="img-field">
        <input class="form-control" name="attachmentUrl" value="${esc(x.attachmentUrl || '')}" placeholder="https://...">
        <label class="btn btn-sm btn-outline" style="flex-shrink:0"><i data-lucide="upload"></i> PDF<input type="file" accept="application/pdf" data-up="attachmentUrl" hidden></label></div></div>
      <div class="form-group"><label class="form-label">เริ่มเผยแพร่</label><input class="form-control" type="datetime-local" name="publishStart" value="${esc(dtLocal(x.publishStart))}"><div class="form-hint">ว่าง = ทันที</div></div>
      <div class="form-group"><label class="form-label">สิ้นสุดการเผยแพร่</label><input class="form-control" type="datetime-local" name="publishEnd" value="${esc(dtLocal(x.publishEnd))}"><div class="form-hint">ว่าง = ไม่หมดอายุ · หมดอายุแล้วซ่อนจากหน้าแรกอัตโนมัติ</div></div>
      <div class="form-group full"><label class="inline-check"><input type="checkbox" name="isPinned" ${x.isPinned ? 'checked' : ''}> ปักหมุดข่าวสำคัญ</label></div>
      <div class="form-group full"><label class="inline-check"><input type="checkbox" name="showInCalendar" ${x.showInCalendar ? 'checked' : ''}> แสดงในปฏิทินกิจกรรม (ใช้วันจัดกิจกรรม แยกจากวันเผยแพร่)</label></div>
      <div class="form-group"><label class="form-label">วันเวลาเริ่มกิจกรรม</label><input class="form-control" type="datetime-local" name="eventStart" value="${esc(dtLocal(x.eventStart))}"></div>
      <div class="form-group"><label class="form-label">วันเวลาสิ้นสุดกิจกรรม</label><input class="form-control" type="datetime-local" name="eventEnd" value="${esc(dtLocal(x.eventEnd))}"></div>
      <div class="form-group full"><label class="form-label">สถานที่</label><input class="form-control" name="location" value="${esc(x.location || '')}"></div>
    </div></form>`, { footer: '<button type="button" class="btn btn-outline" data-close>ยกเลิก</button><button type="button" class="btn btn-primary" id="asave"><i data-lucide="save"></i> บันทึก</button>' });
    const f = dr.el.querySelector('#aform');
    f.querySelectorAll('[data-up]').forEach((inp) => inp.onchange = async () => {
      const file = inp.files[0]; if (!file) return;
      try {
        f.elements[inp.dataset.up].value = await uploadFile(file, 'announcements');
        if (inp.dataset.up === 'imageUrl') dr.el.querySelector('#apv').src = f.elements.imageUrl.value;
        toast('success', 'อัปโหลดแล้ว');
      } catch (err) { showApiError(err); } finally { inp.value = ''; }
    });
    dr.el.querySelector('#asave').onclick = (ev) => withBusy(ev.currentTarget, async () => {
      const g = (n) => f.elements[n].value;
      const announcement = { title: g('title'), category: g('category'), status: g('status'), description: g('description'), imageUrl: g('imageUrl').trim(),
        attachmentUrl: g('attachmentUrl').trim(), publishStart: g('publishStart'), publishEnd: g('publishEnd'), isPinned: f.elements.isPinned.checked,
        showInCalendar: f.elements.showInCalendar.checked, eventStart: g('eventStart'), eventEnd: g('eventEnd'), location: g('location'), sortOrder: x.sortOrder || 0 };
      try {
        if (a) await PKApi.post('updateAnnouncement', { announcementId: a.announcementId, announcement });
        else await PKApi.post('createAnnouncement', { announcement });
        dr.close(true); toast('success', 'บันทึกข่าวแล้ว'); viewAnnouncements();
      } catch (err) { showApiError(err); }
    });
  }

  /* ======================= Calendar ======================= */
  async function viewCalendar() {
    loading();
    let d;
    try { d = await PKApi.post('getAdminCalendar'); } catch (err) { return errorState(err, viewCalendar); }
    const now = Date.now();
    A.view().innerHTML = `
      <section class="panel"><div class="panel-head"><h2>กิจกรรมที่เพิ่มเอง (${d.manual.length})</h2>
        <button class="btn btn-sm btn-primary" id="eadd"><i data-lucide="plus"></i> เพิ่มกิจกรรม</button></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>กิจกรรม</th><th>ประเภท</th><th>วันเวลา</th><th>สถานะ</th><th></th></tr></thead><tbody>
        ${d.manual.map((e) => `<tr><td><strong>${esc(e.title)}</strong><div class="member-line">${esc(e.location || '')}</div></td>
          <td><span class="status-chip" style="background:${esc(d.colors[e.eventType] || '#ccc')}22;color:${esc(d.colors[e.eventType] || '#333')}">${esc(EV_TYPES[e.eventType] || e.eventType)}</span></td>
          <td style="white-space:nowrap">${fmtDT(e.eventStart)}<div class="member-line">ถึง ${fmtDT(e.eventEnd || e.eventStart)}</div></td>
          <td><span class="status-chip ${e.status === 'hidden' ? 'hidden' : 'active'}">${e.status === 'hidden' ? 'ซ่อน' : e.computedStatus === 'ongoing' ? 'NOW' : e.computedStatus === 'ended' ? 'สิ้นสุดแล้ว' : 'กำลังจะมาถึง'}</span></td>
          <td><div class="row-actions"><button class="btn btn-sm btn-outline" data-eedit="${esc(e.eventId)}"><i data-lucide="pencil"></i></button>
            <button class="btn btn-sm btn-outline" data-edel="${esc(e.eventId)}"><i data-lucide="trash-2"></i></button></div></td></tr>`).join('') || '<tr><td colspan="5" class="muted text-center" style="padding:24px">ยังไม่มี</td></tr>'}
        </tbody></table></div></section>
      <section class="panel"><div class="panel-head"><h2>กิจกรรมอัตโนมัติจากข่าวและรายการแข่งขัน (${d.generated.length})</h2></div>
        <div class="panel-body" style="padding-top:8px"><p class="form-hint">สร้างจากข้อมูลข่าว (แสดงในปฏิทิน) และกำหนดการของแต่ละช่วงชั้น — แก้ไขที่ต้นทาง หรือซ่อนเฉพาะในปฏิทินได้ที่นี่</p></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>กิจกรรม</th><th>ที่มา</th><th>วันเวลา</th><th>แสดงในปฏิทิน</th></tr></thead><tbody>
        ${d.generated.map((e, i) => `<tr ${e.hidden ? 'style="opacity:.55"' : ''}><td><strong>${esc(e.title)}</strong></td>
          <td>${e.sourceType === 'announcement' ? 'ข่าว' : 'รายการแข่งขัน'} · ${esc(EV_TYPES[e.eventType] || '')}</td>
          <td style="white-space:nowrap">${fmtDT(e.eventStart)}${new Date(e.eventEnd) < now ? ' <span class="status-chip archived">สิ้นสุดแล้ว</span>' : ''}</td>
          <td><label class="switch"><input type="checkbox" data-gen="${i}" ${e.hidden ? '' : 'checked'}><span class="track"></span></label></td></tr>`).join('') || '<tr><td colspan="4" class="muted text-center" style="padding:24px">ยังไม่มี</td></tr>'}
        </tbody></table></div></section>`;
    icons();
    const v = A.view();
    v.querySelector('#eadd').onclick = () => eventEditor(null);
    v.querySelectorAll('[data-eedit]').forEach((b) => b.onclick = () => eventEditor(d.manual.find((e) => e.eventId === b.dataset.eedit)));
    v.querySelectorAll('[data-edel]').forEach((b) => b.onclick = async () => {
      const r = await Swal.fire({ title: 'ลบกิจกรรมนี้?', icon: 'warning', showCancelButton: true, confirmButtonText: 'ลบ', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#C41E3A' });
      if (!r.isConfirmed) return;
      try { await PKApi.post('updateCalendarEvent', { eventId: b.dataset.edel, status: 'deleted' }); toast('success', 'ลบแล้ว'); viewCalendar(); } catch (err) { showApiError(err); }
    });
    v.querySelectorAll('[data-gen]').forEach((cb) => cb.onchange = async () => {
      const e = d.generated[Number(cb.dataset.gen)];
      try {
        await PKApi.post('updateCalendarEvent', { sourceType: e.sourceType, sourceId: e.sourceId, eventType: e.eventType, hidden: !cb.checked, eventStart: e.eventStart });
        toast('success', cb.checked ? 'แสดงในปฏิทินแล้ว' : 'ซ่อนจากปฏิทินแล้ว');
        cb.closest('tr').style.opacity = cb.checked ? '' : '.55';
      } catch (err) { cb.checked = !cb.checked; showApiError(err); }
    });
  }

  function eventEditor(e) {
    const x = e || { eventType: 'special', status: 'active' };
    const dr = drawer(e ? 'แก้ไขกิจกรรม' : 'เพิ่มกิจกรรม', `<form id="eform" novalidate><div class="form-grid">
      <div class="form-group full"><label class="form-label">ชื่อกิจกรรม <span class="req">*</span></label><input class="form-control" name="title" value="${esc(x.title || '')}"></div>
      <div class="form-group"><label class="form-label">ประเภท (สีในปฏิทิน)</label><select class="form-control" name="eventType">${Object.keys(EV_TYPES).map((k) => `<option value="${k}" ${x.eventType === k ? 'selected' : ''}>${EV_TYPES[k]}</option>`).join('')}</select></div>
      <div class="form-group"><label class="form-label">สถานะ</label><select class="form-control" name="status"><option value="active">แสดง</option><option value="hidden" ${x.status === 'hidden' ? 'selected' : ''}>ซ่อน</option></select></div>
      <div class="form-group"><label class="form-label">เริ่ม <span class="req">*</span></label><input class="form-control" type="datetime-local" name="eventStart" value="${esc(dtLocal(x.eventStart))}"></div>
      <div class="form-group"><label class="form-label">สิ้นสุด</label><input class="form-control" type="datetime-local" name="eventEnd" value="${esc(dtLocal(x.eventEnd))}"></div>
      <div class="form-group full"><label class="form-label">สถานที่</label><input class="form-control" name="location" value="${esc(x.location || '')}"></div>
      <div class="form-group full"><label class="form-label">รายละเอียด</label><textarea class="form-control" name="description" rows="4">${esc(x.description || '')}</textarea></div>
    </div></form>`, { footer: '<button type="button" class="btn btn-outline" data-close>ยกเลิก</button><button type="button" class="btn btn-primary" id="esave"><i data-lucide="save"></i> บันทึก</button>' });
    const f = dr.el.querySelector('#eform');
    dr.el.querySelector('#esave').onclick = (ev) => withBusy(ev.currentTarget, async () => {
      const event = ['title', 'eventType', 'status', 'eventStart', 'eventEnd', 'location', 'description'].reduce((o, k) => (o[k] = f.elements[k].value, o), {});
      try {
        if (e) await PKApi.post('updateCalendarEvent', { eventId: e.eventId, event });
        else await PKApi.post('createCalendarEvent', { event });
        dr.close(true); toast('success', 'บันทึกแล้ว'); viewCalendar();
      } catch (err) { showApiError(err); }
    });
  }

  A.views.announcements = viewAnnouncements;
  A.views.calendar = viewCalendar;
})();
