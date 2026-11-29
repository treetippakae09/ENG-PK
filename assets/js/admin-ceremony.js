/**
 * PK Christmas 2026 — admin-ceremony.js
 * เมนู "ตั้งค่าเวทีประกาศรางวัล": โหมดการเข้าถึง (สาธารณะ/ลิงก์เฉพาะกิจ), สร้าง/ยกเลิกลิงก์ + QR,
 * ค่าเริ่มต้นต่อช่วงชั้น (ลำดับประกาศ แสดงคะแนน แสดงภาพ เสียง Animation)
 */
(function () {
  const A = window.PKAdmin;
  const { esc, icons, fmtDT, toast, showApiError, loading, errorState, withBusy, drawer } = A;
  const GROUP_LABEL = { special: 'รางวัลพิเศษ', honorable: 'รางวัลชมเชย', 3: 'อันดับ 3 (รองชนะเลิศอันดับ 2)', 2: 'อันดับ 2 (รองชนะเลิศอันดับ 1)', 1: 'อันดับ 1 (ชนะเลิศ)' };
  const SHORT = { special: 'พิเศษ', honorable: 'ชมเชย', 3: '3', 2: '2', 1: '1' };

  async function viewCeremony() {
    loading();
    let d;
    try { d = await PKApi.post('getCeremonySettings'); } catch (err) { return errorState(err, viewCeremony); }
    const ready = d.divisions.filter((x) => x.ready).length;
    A.view().innerHTML = `
      <div class="kpi-grid">
        <div class="kpi"><span class="ic gold"><i data-lucide="award"></i></span><div><div class="v">${ready}</div><div class="l">ช่วงชั้นที่พร้อมขึ้นเวที</div></div></div>
        <div class="kpi"><span class="ic ${d.accessMode === 'token' ? 'green' : 'blue'}"><i data-lucide="${d.accessMode === 'token' ? 'lock' : 'globe'}"></i></span><div><div class="v" style="font-size:1.05rem">${d.accessMode === 'token' ? 'ลิงก์เฉพาะกิจ' : 'สาธารณะ'}</div><div class="l">การเข้าถึงเวที</div></div></div>
      </div>
      <section class="panel"><div class="panel-head"><h2>การเข้าถึงเวทีประกาศรางวัล</h2>
        <a class="btn btn-sm btn-gold" href="../award-ceremony.html" target="_blank" rel="noopener"><i data-lucide="external-link"></i> เปิดเวที</a></div>
        <div class="panel-body">
          <div class="toggle-row" style="display:flex;gap:18px;flex-wrap:wrap">
            <label class="inline-check"><input type="radio" name="am" value="public" ${d.accessMode !== 'token' ? 'checked' : ''}> <b>สาธารณะ</b> — ใครเปิดหน้าเวทีก็เห็นผลที่ "พร้อมประกาศบนเวที"</label>
            <label class="inline-check"><input type="radio" name="am" value="token" ${d.accessMode === 'token' ? 'checked' : ''}> <b>ลิงก์เฉพาะกิจ</b> — เก็บผลเป็นความลับก่อนพิธี (แนะนำ)</label>
          </div>
          <p class="form-hint">ผลที่ "พร้อมประกาศบนเวที" แต่ยังไม่ "เผยแพร่" จะไม่แสดงในหน้าประกาศผลของเว็บไซต์ · ผลที่ต้องตรวจสอบใหม่จะไม่ถูกส่งไปที่เวทีเลย</p>
          <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-sm btn-primary" id="gen"><i data-lucide="link"></i> สร้างลิงก์เฉพาะกิจ</button>
            ${d.tokens.length ? '<button class="btn btn-sm btn-outline" id="revall"><i data-lucide="x-circle"></i> ยกเลิกลิงก์ทั้งหมด</button>' : ''}</div>
          ${d.tokens.length ? `<div class="table-wrap" style="margin-top:12px"><table class="table"><thead><tr><th>ชื่อลิงก์</th><th>สร้างเมื่อ</th><th>หมดอายุ</th><th></th></tr></thead><tbody>
            ${d.tokens.map((t) => `<tr><td>${esc(t.label)}</td><td>${fmtDT(t.createdAt)}</td><td>${t.valid ? fmtDT(t.expiresAt) : '<span class="status-chip cancelled">หมดอายุ</span>'}</td>
              <td><button class="btn btn-sm btn-outline" data-rev="${esc(t.id)}">ยกเลิก</button></td></tr>`).join('')}</tbody></table></div>` : ''}
        </div></section>
      <section class="panel"><div class="panel-head"><h2>ค่าเริ่มต้นของแต่ละช่วงชั้น</h2></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>รายการ / ช่วงชั้น</th><th>สถานะผล</th><th>ลำดับประกาศ</th><th>คะแนน</th><th>ภาพ</th><th>เสียง</th><th>Animation</th><th></th></tr></thead><tbody>
        ${d.divisions.map((x, i) => `<tr ${x.ready ? '' : 'style="opacity:.7"'}>
          <td><strong>${esc(x.competitionNameTH)}</strong><div class="member-line">${esc(x.educationLevelNameTH)}</div></td>
          <td>${x.ready ? (x.resultStatus === 'published' ? '<span class="status-chip published">เผยแพร่แล้ว · ขึ้นเวทีได้</span>' : '<span class="status-chip ceremony_ready">พร้อมขึ้นเวที (ยังไม่เผยแพร่)</span>') : x.needsReview ? '<span class="status-chip needs_review">ต้องตรวจสอบใหม่</span>' : `<span class="status-chip ${esc(x.resultStatus)}">${esc(x.resultStatusLabel)}</span>`}</td>
          <td style="white-space:nowrap">${x.settings.announcementOrder.map((g) => SHORT[g]).join(' → ')}</td>
          <td>${x.settings.showScore ? '✓' : '—'}</td><td>${x.settings.showPhoto ? '✓' : '—'}</td><td>${x.settings.soundEnabled ? '✓' : '—'}</td><td>${x.settings.animationEnabled ? '✓' : '—'}</td>
          <td><button class="btn btn-sm btn-outline" data-edit="${i}"><i data-lucide="pencil"></i></button></td></tr>`).join('') || '<tr><td colspan="8" class="muted text-center" style="padding:24px">ยังไม่มีรายการแข่งขัน</td></tr>'}
        </tbody></table></div>
        <div class="panel-body"><p class="form-hint" style="margin:0">ทำให้ผล "พร้อมขึ้นเวที" ได้ที่เมนู <a href="#results">จัดการผลการแข่งขัน</a> → "เปิดให้เวทีประกาศรางวัล" (Fashion Show: ยืนยันผลพร้อมติ๊ก Ceremony Ready) · ผู้ดำเนินรายการปรับลำดับ/ปิดเสียงเฉพาะเครื่องของตนได้ที่หน้าเวที</p></div></section>`;
    icons();
    const v = A.view();
    v.querySelectorAll('[name=am]').forEach((r) => r.onchange = async () => {
      try { await PKApi.post('updateSettings', { settings: { ceremonyAccessMode: r.value } }); toast('success', 'บันทึกแล้ว'); viewCeremony(); } catch (err) { showApiError(err); }
    });
    v.querySelector('#gen').onclick = generate;
    const ra = v.querySelector('#revall');
    if (ra) ra.onclick = async () => {
      const ok = await Swal.fire({ title: 'ยกเลิกลิงก์เวทีทั้งหมด?', text: 'อุปกรณ์ที่โหลดผลไว้แล้วยังแสดงผลต่อได้จนกว่าจะปิดหน้า', icon: 'warning', showCancelButton: true, confirmButtonText: 'ยกเลิกทั้งหมด', cancelButtonText: 'ไม่', confirmButtonColor: '#C41E3A' });
      if (ok.isConfirmed) { try { await PKApi.post('revokeCeremonyToken', {}); toast('success', 'ยกเลิกแล้ว'); viewCeremony(); } catch (err) { showApiError(err); } }
    };
    v.querySelectorAll('[data-rev]').forEach((b) => b.onclick = async () => { try { await PKApi.post('revokeCeremonyToken', { id: b.dataset.rev }); toast('success', 'ยกเลิกแล้ว'); viewCeremony(); } catch (err) { showApiError(err); } });
    v.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => editDivision(d.divisions[+b.dataset.edit]));
  }

  async function generate() {
    const r = await Swal.fire({ title: 'สร้างลิงก์เฉพาะกิจ', confirmButtonColor: '#790D20', showCancelButton: true, confirmButtonText: 'สร้าง', cancelButtonText: 'ยกเลิก',
      html: `<input id="tl" class="swal2-input" placeholder="ชื่อลิงก์ เช่น จอเวทีหลัก" value="จอเวทีหลัก">
        <label>อายุลิงก์ <select id="th" class="swal2-select" style="display:inline-block;width:auto"><option value="6">6 ชั่วโมง</option><option value="24" selected>1 วัน</option><option value="72">3 วัน</option></select></label>`,
      preConfirm: () => ({ label: document.getElementById('tl').value, expiresHours: +document.getElementById('th').value }) });
    if (!r.value) return;
    let t;
    try { t = await PKApi.post('generateCeremonyToken', r.value); } catch (err) { return showApiError(err); }
    const url = new URL('../' + t.path, location.href).toString();
    await Swal.fire({ title: 'ลิงก์เวทีประกาศรางวัล', width: 520, confirmButtonColor: '#790D20', confirmButtonText: 'เสร็จสิ้น',
      html: `<div id="cqr" style="display:flex;justify-content:center;margin:6px 0 12px"></div><input class="swal2-input" id="cql" value="${esc(url)}" readonly style="font-size:.8rem">
        <p style="font-size:.85rem">ใช้ได้ถึง ${esc(fmtDT(t.expiresAt))}<br><b>แสดงครั้งเดียว</b> — ใช้กับเครื่องที่ต่อจอเวทีเท่านั้น ห้ามเผยแพร่${''}</p>
        <button type="button" class="btn btn-outline btn-sm" id="cqc">คัดลอกลิงก์</button>`,
      didOpen: () => {
        if (window.QRCode) new QRCode(document.getElementById('cqr'), { text: url, width: 200, height: 200, colorDark: '#650D1C', colorLight: '#FFFFFF', correctLevel: QRCode.CorrectLevel.M });
        document.getElementById('cqc').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('success', 'คัดลอกแล้ว'); } catch (e) { document.getElementById('cql').select(); } };
      } });
    viewCeremony();
  }

  function editDivision(x) {
    const st = { order: x.settings.announcementOrder.slice() };
    const dr = drawer(`เวที: ${x.competitionNameTH} — ${x.educationLevelNameTH}`, `<form id="cerf">
      <div class="form-group"><span class="form-label">ลำดับการประกาศ</span><ol class="order-list" id="ol" style="list-style:none;padding:0;display:grid;gap:6px;max-width:420px"></ol>
        <p class="form-hint">ค่าเริ่มต้น: ชมเชย → 3 → 2 → 1 (รางวัลพิเศษประกาศก่อนถ้าไม่ได้จัดลำดับ)</p></div>
      <div style="display:grid;gap:10px">
        <label class="switch"><input type="checkbox" name="showScore" ${x.settings.showScore ? 'checked' : ''}><span class="track"></span><span>แสดงคะแนนบนเวที</span></label>
        <label class="switch"><input type="checkbox" name="showPhoto" ${x.settings.showPhoto ? 'checked' : ''}><span class="track"></span><span>แสดงภาพผู้ได้รับรางวัล (เฉพาะ Fashion Show ที่มีภาพ)</span></label>
        <label class="switch"><input type="checkbox" name="soundEnabled" ${x.settings.soundEnabled ? 'checked' : ''}><span class="track"></span><span>เปิดเสียงเป็นค่าเริ่มต้น</span></label>
        <label class="switch"><input type="checkbox" name="animationEnabled" ${x.settings.animationEnabled ? 'checked' : ''}><span class="track"></span><span>เปิด Animation เป็นค่าเริ่มต้น</span></label>
      </div></form>`, { footer: '<button type="button" class="btn btn-outline" data-close>ยกเลิก</button><button type="button" class="btn btn-primary" id="cers"><i data-lucide="save"></i> บันทึก</button>' });
    const ol = dr.el.querySelector('#ol');
    const draw = () => {
      ol.innerHTML = st.order.map((g, i) => `<li style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:var(--surface-2);border:1px solid var(--border)">
        <span style="flex:1;font-weight:600">${i + 1}. ${esc(GROUP_LABEL[g])}</span>
        <button type="button" class="btn btn-sm btn-outline" data-u="${i}" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" class="btn btn-sm btn-outline" data-d="${i}" ${i === st.order.length - 1 ? 'disabled' : ''}>↓</button></li>`).join('');
      ol.querySelectorAll('[data-u]').forEach((b) => b.onclick = () => { const i = +b.dataset.u; [st.order[i - 1], st.order[i]] = [st.order[i], st.order[i - 1]]; draw(); });
      ol.querySelectorAll('[data-d]').forEach((b) => b.onclick = () => { const i = +b.dataset.d; [st.order[i + 1], st.order[i]] = [st.order[i], st.order[i + 1]]; draw(); });
    };
    draw();
    const f = dr.el.querySelector('#cerf');
    dr.el.querySelector('#cers').onclick = (e) => withBusy(e.currentTarget, async () => {
      try {
        await PKApi.post('updateCeremonySettings', { divisionId: x.divisionId, announcementOrder: st.order.join(','), showScore: f.showScore.checked, showPhoto: f.showPhoto.checked,
          soundEnabled: f.soundEnabled.checked, animationEnabled: f.animationEnabled.checked });
        dr.close(true); toast('success', 'บันทึกแล้ว'); viewCeremony();
      } catch (err) { showApiError(err); }
    });
  }

  A.views.ceremony = viewCeremony;
})();
