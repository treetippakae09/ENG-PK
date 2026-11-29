/**
 * PK Christmas 2026 — admin-certificates.js
 * เมนู "จัดการเกียรติบัตร" (ข้อ 27): เทมเพลต (ภาพพื้นหลัง + ตำแหน่งข้อความ) · ออกเลขที่ · PDF รายบุคคล/หลายรายการ · ตรวจสอบด้วยเลขที่
 * วาดเกียรติบัตรบน <canvas> ด้วยฟอนต์ Prompt (ภาษาไทยถูกต้อง) แล้วรวมเป็น PDF A4 แนวนอนด้วย jsPDF
 */
(function () {
  const A = window.PKAdmin;
  const { esc, icons, fmtDT, toast, showApiError, loading, errorState, withBusy, uploadFile } = A;
  const FIELD_LABEL = { name: 'ชื่อผู้รับ', award: 'รางวัล', competition: 'รายการแข่งขัน', level: 'ช่วงชั้น', date: 'วันที่ให้ไว้', number: 'เลขที่เกียรติบัตร' };
  const W = 2339, H = 1654;   // A4 แนวนอน ~200 dpi
  const S = { data: null, tpl: null, bg: null, divisionId: '', type: 'award', selected: new Set() };
  const SAMPLE = { name: 'เด็กหญิงตัวอย่าง ใจดี', awardNameTH: 'รางวัลชนะเลิศ', competitionNameTH: 'การประกวดร้องเพลงคริสต์มาส', educationLevelNameTH: 'มัธยมศึกษาตอนต้น', certificateNumber: 'PK26-A-000000', issuedAt: new Date().toISOString(), type: 'award' };

  const thaiDate = (iso) => new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
  const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

  async function loadBg() {
    S.bg = null;
    if (!S.tpl.fileId) return;
    try { const r = await PKApi.post('getCertificateTemplateImage'); if (r.dataUrl) S.bg = await loadImg(r.dataUrl); } catch (e) { toast('warning', 'โหลดภาพเทมเพลตไม่สำเร็จ — ใช้แบบเริ่มต้น'); }
  }

  /** แบบเริ่มต้นเมื่อไม่มีภาพเทมเพลต */
  async function defaultDesign(g) {
    g.fillStyle = '#FFF8ED'; g.fillRect(0, 0, W, H);
    const grad = g.createLinearGradient(0, 0, W, H); grad.addColorStop(0, '#B8912A'); grad.addColorStop(0.5, '#F5D28C'); grad.addColorStop(1, '#A8811F');
    g.strokeStyle = '#790D20'; g.lineWidth = 46; g.strokeRect(40, 40, W - 80, H - 80);
    g.strokeStyle = grad; g.lineWidth = 14; g.strokeRect(92, 92, W - 184, H - 184);
    g.strokeStyle = grad; g.lineWidth = 3; g.strokeRect(118, 118, W - 236, H - 236);
    const logo = await loadImg('../' + (window.PK_CONFIG.LOGO_PATH || 'assets/images/school-logo.png')) || await loadImg('../' + window.PK_CONFIG.LOGO_FALLBACK);
    if (logo) g.drawImage(logo, W / 2 - 95, 150, 190, 190);
    const star = await loadImg('../assets/images/decor/star.svg');
    if (star) { [[200, 200], [W - 320, 200], [200, H - 320], [W - 320, H - 320]].forEach(([x, y]) => g.drawImage(star, x, y, 120, 120)); }
    g.textAlign = 'center'; g.fillStyle = '#790D20';
    g.font = '700 118px Prompt'; g.fillText('เกียรติบัตร', W / 2, 455);
    g.font = '500 44px Prompt'; g.fillStyle = '#2B1A1D'; g.fillText((S.data.schoolName || 'โรงเรียนพิทยาลงกรณ์พิทยาคม') + ' · PK Christmas 2026', W / 2, 530);
  }

  async function drawCert(canvas, c) {
    const g = canvas.getContext('2d');
    canvas.width = W; canvas.height = H;
    await document.fonts.load('700 60px Prompt'); await document.fonts.load('400 40px Prompt');
    if (S.bg) g.drawImage(S.bg, 0, 0, W, H); else await defaultDesign(g);
    const f = S.tpl.fields;
    const put = (key, text) => {
      const o = f[key]; if (!o || o.show === false || !text) return;
      g.fillStyle = o.color; g.textAlign = o.align; g.textBaseline = 'middle';
      let size = o.size / 100 * W; g.font = `${o.weight} ${size}px Prompt`;
      while (g.measureText(text).width > W * 0.8 && size > 10) { size -= 2; g.font = `${o.weight} ${size}px Prompt`; }
      g.fillText(text, o.x / 100 * W, o.y / 100 * H);
    };
    if (S.tpl.title && f.name.show !== false) {
      g.fillStyle = '#2B1A1D'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `400 ${1.9 / 100 * W}px Prompt`;
      g.fillText(S.tpl.title, f.name.x / 100 * W, (f.name.y - 7) / 100 * H);
    }
    put('name', c.name);
    put('award', c.type === 'award' ? c.awardNameTH : 'ได้เข้าร่วมการแข่งขัน');
    put('competition', c.competitionNameTH);
    put('level', c.educationLevelNameTH);
    put('date', S.tpl.issueDateText || ('ให้ไว้ ณ วันที่ ' + thaiDate(c.issuedAt)));
    put('number', 'เลขที่ ' + c.certificateNumber);
    if (!S.bg && (S.tpl.signers || []).length) {
      const n = S.tpl.signers.length;
      S.tpl.signers.forEach((s, i) => {
        const x = W * (i + 1) / (n + 1), y = H * 0.86;
        g.strokeStyle = '#2B1A1D'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 230, y - 40); g.lineTo(x + 230, y - 40); g.stroke();
        g.fillStyle = '#2B1A1D'; g.textAlign = 'center'; g.font = '500 38px Prompt'; g.fillText(s.name ? `(${s.name})` : '', x, y + 5); g.font = '400 34px Prompt'; g.fillText(s.position || '', x, y + 52);
      });
    }
  }

  async function viewCertificates() {
    loading();
    try { S.data = await PKApi.post('getCertificateAdmin', { divisionId: S.divisionId, type: S.type }); S.tpl = S.data.template; await loadBg(); }
    catch (err) { return errorState(err, viewCertificates); }
    render();
  }

  function render() {
    const d = S.data, t = S.tpl;
    A.view().innerHTML = `
      ${d.enabled ? '' : `<div class="alert alert-warn"><i data-lucide="power"></i><div>ระบบเกียรติบัตรปิดอยู่ (หน้าตรวจสอบสาธารณะและการออกเลขที่ใช้ไม่ได้) <button class="btn btn-sm btn-primary" id="enable" style="margin-left:8px">เปิดระบบเกียรติบัตร</button></div></div>`}
      <div class="grid-2">
        <section class="panel"><div class="panel-head"><h2>เทมเพลต</h2></div><form class="panel-body" id="tf">
          <div class="form-group"><label class="form-label">ภาพพื้นหลัง (PNG/JPG แนวนอน A4 เช่น 3508×2480 px)</label>
            <div class="toolbar"><label class="btn btn-sm btn-outline"><i data-lucide="upload"></i> อัปโหลดเทมเพลต<input type="file" id="tup" accept="image/png,image/jpeg" hidden></label>
            ${t.fileId ? '<button type="button" class="btn btn-sm btn-outline" id="tclear">ใช้แบบเริ่มต้นแทน</button>' : '<span class="muted" style="font-size:.85rem">ยังไม่มี — ใช้แบบเริ่มต้นของระบบ</span>'}</div></div>
          <div class="form-group"><label class="form-label">ข้อความเหนือชื่อ</label><input class="form-control" name="title" value="${esc(t.title)}"></div>
          <div class="form-group"><label class="form-label">ข้อความวันที่ (ว่าง = "ให้ไว้ ณ วันที่ ..." อัตโนมัติ)</label><input class="form-control" name="issueDateText" value="${esc(t.issueDateText)}" placeholder="เช่น ให้ไว้ ณ วันที่ 24 ธันวาคม พ.ศ. 2569"></div>
          <div class="form-group"><span class="form-label">ผู้ลงนาม (แสดงเฉพาะแบบเริ่มต้น)</span>${[0, 1].map((i) => `<div class="form-row-2" style="margin-bottom:6px">
            <input class="form-control" name="sname${i}" placeholder="ชื่อ" value="${esc((t.signers[i] || {}).name || '')}"><input class="form-control" name="spos${i}" placeholder="ตำแหน่ง" value="${esc((t.signers[i] || {}).position || '')}"></div>`).join('')}</div>
          <div class="table-wrap"><table class="table"><thead><tr><th>ข้อความ</th><th>แสดง</th><th>X%</th><th>Y%</th><th>ขนาด</th><th>สี</th><th>จัด</th></tr></thead><tbody>
          ${Object.keys(FIELD_LABEL).map((k) => { const o = t.fields[k]; return `<tr><td>${FIELD_LABEL[k]}</td><td><input type="checkbox" data-k="${k}" data-p="show" ${o.show !== false ? 'checked' : ''}></td>
            <td><input class="form-control" style="width:70px;min-height:34px" type="number" step="0.5" data-k="${k}" data-p="x" value="${o.x}"></td>
            <td><input class="form-control" style="width:70px;min-height:34px" type="number" step="0.5" data-k="${k}" data-p="y" value="${o.y}"></td>
            <td><input class="form-control" style="width:70px;min-height:34px" type="number" step="0.1" data-k="${k}" data-p="size" value="${o.size}"></td>
            <td><input type="color" data-k="${k}" data-p="color" value="${o.color}"></td>
            <td><select class="form-control" style="min-height:34px" data-k="${k}" data-p="align">${['left', 'center', 'right'].map((a) => `<option ${o.align === a ? 'selected' : ''}>${a}</option>`).join('')}</select></td></tr>`; }).join('')}
          </tbody></table></div>
          <button class="btn btn-primary" id="tsave" style="margin-top:12px"><i data-lucide="save"></i> บันทึกเทมเพลต</button>
        </form></section>
        <section class="panel"><div class="panel-head"><h2>ตัวอย่าง</h2></div><div class="panel-body"><canvas id="pvc" style="width:100%;border:1px solid var(--border);border-radius:8px"></canvas>
          <p class="form-hint">ตำแหน่ง X/Y เป็นร้อยละของความกว้าง/สูง · ขนาดเป็นร้อยละของความกว้าง · ข้อความยาวเกินจะย่อเองอัตโนมัติ</p></div></section>
      </div>
      <section class="panel"><div class="panel-head"><h2>ออกเกียรติบัตร</h2>
        <div class="toolbar">
          <select class="form-control" id="cdiv" aria-label="ช่วงชั้น"><option value="">— เลือกรายการ/ช่วงชั้น —</option>${d.divisions.map((x) => `<option value="${esc(x.divisionId)}" ${x.divisionId === S.divisionId ? 'selected' : ''}>${esc(x.competitionNameTH)} — ${esc(x.educationLevelNameTH)}${S.type === 'award' && !x.awardReady ? ' (ผลยังไม่เผยแพร่)' : ''}</option>`).join('')}</select>
          <select class="form-control" id="ctype" aria-label="ประเภท"><option value="award" ${S.type === 'award' ? 'selected' : ''}>เกียรติบัตรรางวัล</option><option value="participation" ${S.type === 'participation' ? 'selected' : ''}>เกียรติบัตรผู้เข้าร่วม</option></select>
        </div></div>
        ${!S.divisionId ? '<div class="panel-body muted">เลือกรายการ/ช่วงชั้นเพื่อดูรายชื่อผู้มีสิทธิ์</div>' : !d.candidates.length ? `<div class="panel-body">${PK && PK.stateBox ? '' : ''}<p class="muted">${S.type === 'award' ? 'ไม่มีผู้มีสิทธิ์ — ออกเกียรติบัตรรางวัลได้เมื่อผลได้รับการยืนยันและเผยแพร่แล้วเท่านั้น' : 'ไม่มีใบสมัครที่ยืนยันแล้ว'}</p></div>` : `
        <div class="table-wrap"><table class="table"><thead><tr><th><input type="checkbox" id="call" aria-label="เลือกทั้งหมด"></th><th>ชื่อ–นามสกุล</th><th>ห้อง / ทีม</th><th>รางวัล</th><th>เลขที่</th><th></th></tr></thead><tbody>
        ${d.candidates.map((c, i) => `<tr><td><input type="checkbox" data-sel="${esc(c.participantId)}" ${S.selected.has(c.participantId) ? 'checked' : ''}></td>
          <td>${esc(c.name)}</td><td>${esc(c.classroomName)}${c.teamName ? ' · ' + esc(c.teamName) : ''}</td><td>${esc(c.awardNameTH)}</td>
          <td>${c.certificateNumber ? `<code>${esc(c.certificateNumber)}</code><div class="member-line">${fmtDT(c.issuedAt)}</div>` : '<span class="muted">ยังไม่ออก</span>'}</td>
          <td><button class="btn btn-sm btn-outline" data-one="${i}" title="ดาวน์โหลด PDF"><i data-lucide="download"></i></button></td></tr>`).join('')}</tbody></table></div>
        <div class="sticky-actions"><span class="muted" style="margin-right:auto;align-self:center">ออกซ้ำได้ — ผู้ที่เคยออกแล้วได้เลขที่เดิม</span>
          <button class="btn btn-outline" id="gsel"><i data-lucide="download"></i> PDF ที่เลือก</button><button class="btn btn-gold" id="gall"><i data-lucide="files"></i> ออกและดาวน์โหลดทั้งหมด (PDF)</button></div>`}
      </section>
      <div class="alert alert-info"><i data-lucide="search-check"></i><div>ผู้รับตรวจสอบความถูกต้องได้ที่ <a href="../verify.html" target="_blank" rel="noopener">หน้าตรวจสอบเกียรติบัตร</a> ด้วยเลขที่บนเกียรติบัตร · ยกเลิกเกียรติบัตรรายใบได้ที่ปุ่มด้านล่าง</div>
        <button class="btn btn-sm btn-outline" id="revoke" style="margin-left:auto">ยกเลิกเกียรติบัตร</button></div>`;
    icons();
    preview();
    bind();
  }

  function readTemplate() {
    const f = document.getElementById('tf');
    const t = JSON.parse(JSON.stringify(S.tpl));
    t.title = f.title.value; t.issueDateText = f.issueDateText.value;
    t.signers = [0, 1].map((i) => ({ name: f['sname' + i].value, position: f['spos' + i].value })).filter((s) => s.name || s.position);
    f.querySelectorAll('[data-k]').forEach((el) => { const o = t.fields[el.dataset.k]; o[el.dataset.p] = el.type === 'checkbox' ? el.checked : (el.type === 'number' ? Number(el.value) : el.value); });
    return t;
  }
  let pvTimer = null;
  const preview = () => { clearTimeout(pvTimer); pvTimer = setTimeout(() => { const c = document.getElementById('pvc'); if (c) drawCert(c, Object.assign({}, SAMPLE, { type: S.type })); }, 120); };

  async function makePdf(list, name) {
    if (!window.jspdf) throw new Error('โหลดไลบรารี PDF ไม่สำเร็จ (ต้องต่ออินเทอร์เน็ต)');
    const pdf = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
    const cv = document.createElement('canvas');
    for (let i = 0; i < list.length; i++) {
      await drawCert(cv, list[i]);
      if (i) pdf.addPage();
      pdf.addImage(cv.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 297, 210);
    }
    pdf.save(name);
  }

  async function issue(ids, label) {
    const r = await PKApi.post('generateCertificate', { divisionId: S.divisionId, type: S.type, participantIds: ids });
    S.tpl = r.template;
    toast('info', `กำลังสร้าง PDF ${r.certificates.length} ใบ...`);
    await makePdf(r.certificates, `เกียรติบัตร-${label}-${new Date().toISOString().slice(0, 10)}.pdf`);
    toast('success', `ดาวน์โหลดแล้ว ${r.certificates.length} ใบ${r.newlyIssued ? ` (ออกเลขที่ใหม่ ${r.newlyIssued})` : ''}`);
    S.data = await PKApi.post('getCertificateAdmin', { divisionId: S.divisionId, type: S.type });
    render();
  }

  function bind() {
    const v = A.view();
    const en = v.querySelector('#enable');
    if (en) en.onclick = () => withBusy(en, async () => { try { await PKApi.post('updateSettings', { settings: { module_certificates: true } }); toast('success', 'เปิดระบบเกียรติบัตรแล้ว'); viewCertificates(); } catch (err) { showApiError(err); } });
    const tf = v.querySelector('#tf');
    tf.addEventListener('input', () => { S.tpl = readTemplate(); preview(); });
    tf.onsubmit = (e) => { e.preventDefault(); withBusy(v.querySelector('#tsave'), async () => { try { S.tpl = await PKApi.post('saveCertificateTemplate', { template: readTemplate() }); toast('success', 'บันทึกเทมเพลตแล้ว'); } catch (err) { showApiError(err); } }); };
    v.querySelector('#tup').onchange = async (e) => {
      const file = e.target.files[0]; if (!file) return;
      try {
        const url = await uploadFile(file, 'certificates');
        const m = url.match(/\/d\/([A-Za-z0-9_-]+)/);
        S.tpl = readTemplate(); S.tpl.fileId = m ? m[1] : '';
        S.tpl = await PKApi.post('saveCertificateTemplate', { template: S.tpl });
        await loadBg(); toast('success', 'อัปโหลดเทมเพลตแล้ว'); render();
      } catch (err) { showApiError(err); }
    };
    const tc = v.querySelector('#tclear');
    if (tc) tc.onclick = async () => { S.tpl = readTemplate(); S.tpl.fileId = ''; try { S.tpl = await PKApi.post('saveCertificateTemplate', { template: S.tpl }); S.bg = null; render(); } catch (err) { showApiError(err); } };
    v.querySelector('#cdiv').onchange = (e) => { S.divisionId = e.target.value; S.selected = new Set(); viewCertificates(); };
    v.querySelector('#ctype').onchange = (e) => { S.type = e.target.value; S.selected = new Set(); viewCertificates(); };
    v.querySelectorAll('[data-sel]').forEach((cb) => cb.onchange = () => { if (cb.checked) S.selected.add(cb.dataset.sel); else S.selected.delete(cb.dataset.sel); });
    const all = v.querySelector('#call');
    if (all) all.onchange = () => v.querySelectorAll('[data-sel]').forEach((cb) => { cb.checked = all.checked; cb.onchange(); });
    v.querySelectorAll('[data-one]').forEach((b) => b.onclick = () => withBusy(b, async () => { const c = S.data.candidates[+b.dataset.one]; try { await issue([c.participantId], c.name); } catch (err) { showApiError(err); } }));
    const gs = v.querySelector('#gsel');
    if (gs) gs.onclick = () => withBusy(gs, async () => { if (!S.selected.size) return toast('info', 'กรุณาเลือกรายชื่อ'); try { await issue([...S.selected], 'ที่เลือก'); } catch (err) { showApiError(err); } });
    const ga = v.querySelector('#gall');
    if (ga) ga.onclick = () => withBusy(ga, async () => { try { await issue([], 'ทั้งหมด'); } catch (err) { showApiError(err); } });
    v.querySelector('#revoke').onclick = async () => {
      const r = await Swal.fire({ title: 'ยกเลิกเกียรติบัตร', confirmButtonColor: '#C41E3A', showCancelButton: true, confirmButtonText: 'ยกเลิกเกียรติบัตร', cancelButtonText: 'ปิด',
        html: '<input id="rv-no" class="swal2-input" placeholder="เลขที่ เช่น PK26-A-000001"><input id="rv-why" class="swal2-input" placeholder="เหตุผล (จำเป็น)">',
        preConfirm: () => { const no = document.getElementById('rv-no').value.trim(), why = document.getElementById('rv-why').value.trim(); if (!no || !why) { Swal.showValidationMessage('กรุณากรอกให้ครบ'); return false; } return { certificateNumber: no, reason: why }; } });
      if (!r.value) return;
      try { await PKApi.post('revokeCertificate', r.value); toast('success', 'ยกเลิกแล้ว — หน้าตรวจสอบจะแสดงว่าไม่มีผล'); viewCertificates(); } catch (err) { showApiError(err); }
    };
  }

  A.views.certificates = viewCertificates;
})();
