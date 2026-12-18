/**
 * PK Christmas 2026 — admin-results.js
 * เมนู "จัดการผลการแข่งขัน" (ข้อ 14): เลือกรายการ → ช่วงชั้น → เลือกผู้ได้รับรางวัลจากผู้สมัครที่ยืนยันแล้ว (Searchable Dropdown)
 * → บันทึกร่าง → ยืนยันผล → เปิดให้เวทีประกาศรางวัล → เผยแพร่  (เปิดแก้ไขผล = สร้างเวอร์ชันใหม่)
 */
(function () {
  const A = window.PKAdmin;
  const { esc, icons, fmtDT, toast, showApiError, loading, errorState, withBusy } = A;
  const FLOW = [['draft', 'ฉบับร่าง'], ['finalized', 'ยืนยันผลแล้ว'], ['ceremony_ready', 'พร้อมประกาศบนเวที'], ['published', 'เผยแพร่แล้ว']];
  const medalCls = (rank) => (rank <= 3 ? 'r' + rank : rank === 4 ? 'r4' : 'r9');
  const medalTxt = (rank) => (rank <= 3 ? rank : rank === 4 ? 'ช' : '★');
  const MAX_PICK = 10;   // ตัวเลือกจำนวนผู้ได้รับต่อรางวัล (Backend รับได้สูงสุด 50)

  async function viewResults() {
    loading();
    let ov;
    try { ov = await PKApi.post('getResultsOverview'); } catch (err) { return errorState(err, viewResults); }
    A.setTitle('จัดการผลการแข่งขัน');
    A.view().innerHTML = `<div class="alert alert-info"><i data-lucide="info"></i><div>ประกาศผลแยก <b>มัธยมศึกษาตอนต้น</b> และ <b>มัธยมศึกษาตอนปลาย</b> · เลือกผู้ได้รับรางวัลจากใบสมัครที่ "ยืนยันแล้ว" เท่านั้น · หน้าเว็บสาธารณะแสดงเฉพาะผลที่ "เผยแพร่แล้ว"</div></div>
      <section class="panel"><div class="table-wrap"><table class="table"><thead><tr><th>รายการแข่งขัน</th><th>ช่วงชั้น</th><th>ผู้สมัครที่ยืนยัน</th><th>สถานะผล</th><th></th></tr></thead><tbody>
      ${ov.flatMap((c) => c.divisions.map((d, i) => `<tr>
        ${i === 0 ? `<td rowspan="${c.divisions.length}"><strong>${esc(c.nameTH)}</strong><div class="member-line">${c.competitionType === 'team' ? 'ประเภททีม' : 'ประเภทเดี่ยว'}${c.status !== 'published' ? ' · ' + esc(c.status === 'draft' ? 'ร่าง (ยังไม่เผยแพร่รายการ)' : c.status) : ''}</div></td>` : ''}
        <td>${esc(d.educationLevelNameTH)}</td><td>${d.confirmedEntries}</td>
        <td><span class="status-chip ${esc(d.status)}">${esc(d.statusLabel)}</span>${d.needsReview ? ' <span class="status-chip needs_review">ต้องตรวจสอบใหม่</span>' : ''}${d.version > 1 ? ` <span class="member-line">v${d.version}</span>` : ''}</td>
        <td><button class="btn btn-sm ${d.status === 'none' ? 'btn-primary' : 'btn-outline'}" data-div="${esc(d.divisionId)}"><i data-lucide="${d.status === 'none' ? 'plus' : 'pencil'}"></i> ${d.status === 'none' ? 'กรอกผล' : 'จัดการผล'}</button></td>
      </tr>`)).join('') || '<tr><td colspan="5" class="muted text-center" style="padding:30px">ยังไม่มีรายการแข่งขัน</td></tr>'}
      </tbody></table></div></section>`;
    icons();
    A.view().querySelectorAll('[data-div]').forEach((b) => b.onclick = () => openEditor(b.dataset.div));
  }

  /* ---------------- Searchable dropdown ---------------- */
  function picker(slotKey, candidates, selectedId, usedElsewhere, locked) {
    const sel = candidates.find((c) => c.registrationId === selectedId);
    if (locked) return `<div class="locked-field">${sel ? esc(sel.label) : '<span class="muted">—</span>'}</div>`;
    return `<div class="searchable" data-slot="${esc(slotKey)}">
      <button type="button" class="form-control" data-open style="text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${sel ? esc(sel.label) : '<span class="muted">— เลือกผู้ได้รับรางวัล —</span>'}</button>
      <div class="opts" role="listbox"><div style="padding:8px"><input class="form-control" data-q placeholder="พิมพ์ค้นหาชื่อ/ทีม/ห้อง/รหัส..." style="min-height:38px"></div>
        <button type="button" data-pick="">— ไม่เลือก —</button>
        ${candidates.map((c) => `<button type="button" data-pick="${esc(c.registrationId)}" data-text="${esc((c.label + ' ' + c.registrationCode).toLowerCase())}" ${usedElsewhere[c.registrationId] && c.registrationId !== selectedId ? `disabled title="ได้รับ ${esc(usedElsewhere[c.registrationId])} แล้ว"` : ''}>
          ${esc(c.label)} <span class="muted">${esc(c.registrationCode || '')}</span>${usedElsewhere[c.registrationId] && c.registrationId !== selectedId ? ` · <i>${esc(usedElsewhere[c.registrationId])}</i>` : ''}</button>`).join('')}
      </div></div>`;
  }

  /* ---------------- Editor ---------------- */
  async function openEditor(divisionId) {
    loading();
    let d;
    try { d = await PKApi.post('getResultsEditor', { divisionId }); } catch (err) { return errorState(err, () => openEditor(divisionId)); }
    const st = { types: [], slots: {} };
    let tempN = 0, locked = false;
    const sync = () => {
      st.types = d.awardTypes.map((t) => Object.assign({}, t));
      st.slots = {};
      st.types.forEach((t) => { st.slots[t.awardTypeId] = d.entries.filter((e) => e.awardTypeId === t.awardTypeId).map((e) => ({ registrationId: e.registrationId, score: e.score })); });
    };
    sync();

    const used = () => {
      const u = {};
      st.types.filter((t) => !t.allowDuplicateRecipient).forEach((t) => (st.slots[t.awardTypeId] || []).forEach((s) => { if (s.registrationId) u[s.registrationId] = t.awardNameTH; }));
      return u;
    };

    const render = () => {
      locked = d.state.status !== 'none' && d.state.status !== 'draft';
      A.setTitle('ผลการแข่งขัน: ' + d.competition.nameTH);
      const idx = FLOW.findIndex((f) => f[0] === d.state.status);
      const u = used();
      A.view().innerHTML = `
        <p><button class="btn btn-sm btn-outline" id="back"><i data-lucide="arrow-left"></i> ทุกรายการ</button></p>
        <section class="panel"><div class="panel-head"><h2>${esc(d.competition.nameTH)} — ${esc(d.division.educationLevelNameTH)}</h2>
          <div class="flow">${FLOW.map((f, i) => `<span class="${i < idx ? 'done' : i === idx ? 'on' : ''}">${f[1]}</span>`).join('<i data-lucide="chevron-right" style="width:14px"></i>')}</div></div>
          <div class="panel-body">
            ${d.state.needsReview ? '<div class="alert alert-danger"><i data-lucide="alert-octagon"></i><div><b>ผลนี้ต้องตรวจสอบใหม่</b> — มีการแก้ไขใบสมัครหลังยืนยันผล ระบบไม่อนุญาตให้นำไปประกาศบนเวที กรุณา "เปิดแก้ไขผล" ตรวจสอบ แล้วยืนยันอีกครั้ง</div></div>' : ''}
            ${locked ? `<div class="alert alert-info"><i data-lucide="lock"></i><div>ผลเวอร์ชัน ${d.state.version} ถูกล็อก (${esc(d.state.statusLabel)}${d.state.finalizedAt ? ' · ยืนยันเมื่อ ' + fmtDT(d.state.finalizedAt) : ''}${d.state.publishedAt ? ' · เผยแพร่เมื่อ ' + fmtDT(d.state.publishedAt) : ''}) — ต้อง "เปิดแก้ไขผล" เพื่อแก้</div></div>` : ''}
            ${!d.candidates.length ? '<div class="alert alert-warn"><i data-lucide="alert-triangle"></i><div>ยังไม่มีใบสมัครที่ยืนยันแล้วในช่วงชั้นนี้ — ยืนยันใบสมัครที่เมนู "จัดการผู้สมัคร" ก่อน</div></div>' : ''}
            <div id="awards">${st.types.map((t) => {
              const slots = st.slots[t.awardTypeId] || [];
              const n = Math.max(t.maxRecipients, slots.length);
              return `<div class="award-row" data-type="${esc(t.awardTypeId)}">
                <div class="aw-name"><span class="medal ${medalCls(t.awardRank)}">${medalTxt(t.awardRank)}</span><div>${esc(t.awardNameTH)}<div class="member-line">${esc(t.awardNameEN || '')}</div>
                  ${locked ? `<div class="member-line">ประกาศ ${t.maxRecipients} ${t.maxRecipients > 1 ? 'รางวัล (รางวัลร่วม)' : 'รางวัล'}</div>`
                    : `<label class="aw-count-pick">ประกาศ <select class="form-control" data-count="${esc(t.awardTypeId)}" aria-label="จำนวนผู้ได้รับ ${esc(t.awardNameTH)}">${Array.from({ length: Math.max(MAX_PICK, t.maxRecipients) }, (_, k) => `<option value="${k + 1}" ${k + 1 === t.maxRecipients ? 'selected' : ''}>${k + 1}</option>`).join('')}</select> คน/ทีม</label>`}</div></div>
                <div style="display:grid;gap:8px">${Array.from({ length: n }, (_, i) => {
                  const s = slots[i] || {};
                  const cand = d.candidates.find((c) => c.registrationId === s.registrationId);
                  return `<div>${picker(t.awardTypeId + '|' + i, d.candidates, s.registrationId, u, locked)}
                    ${cand && cand.members.length > 1 ? `<div class="member-line" style="margin-top:4px">${cand.members.map((m) => esc(m.studentName + ' (' + m.classroomName + ')')).join(' · ')}</div>` : ''}</div>`;
                }).join('')}</div>
                <div style="display:grid;gap:8px">${Array.from({ length: n }, (_, i) => `<input class="form-control" type="number" step="0.01" placeholder="คะแนน" data-score="${esc(t.awardTypeId)}|${i}" value="${esc((slots[i] || {}).score ?? '')}" ${locked ? 'disabled' : ''} aria-label="คะแนน">`).join('')}</div>
              </div>`;
            }).join('')}</div>
            ${!locked ? '<p style="margin-top:14px"><button type="button" class="btn btn-sm btn-outline" id="addspecial"><i data-lucide="sparkles"></i> เพิ่มรางวัลพิเศษ</button></p>' : ''}
          </div>
          <div class="sticky-actions">
            ${!locked ? `<button class="btn btn-outline" id="savedraft"><i data-lucide="save"></i> บันทึกร่าง</button>
              <button class="btn btn-primary" id="finalize" ${d.state.status === 'draft' ? '' : 'disabled title="บันทึกร่างก่อน"'}><i data-lucide="badge-check"></i> ตรวจสอบและยืนยันผล</button>` : ''}
            ${d.state.status === 'finalized' && !d.state.needsReview ? '<button class="btn btn-outline" id="ceremony"><i data-lucide="award"></i> เปิดให้เวทีประกาศรางวัล</button>' : ''}
            ${(d.state.status === 'finalized' || d.state.status === 'ceremony_ready') && !d.state.needsReview ? '<button class="btn btn-gold" id="publish"><i data-lucide="globe"></i> เผยแพร่บนเว็บไซต์</button>' : ''}
            ${locked ? '<button class="btn btn-outline" id="reopen"><i data-lucide="unlock"></i> เปิดแก้ไขผล</button>' : ''}
          </div></section>`;
      icons();
      bind();
    };

    const collect = () => {
      const entries = [];
      st.types.forEach((t) => (st.slots[t.awardTypeId] || []).forEach((s) => { if (s.registrationId) entries.push({ awardTypeId: t.awardTypeId, registrationId: s.registrationId, score: s.score === undefined ? '' : s.score }); }));
      return { divisionId, entries, awardTypes: st.types.map((t, i) => ({ awardTypeId: t.tempId ? undefined : t.awardTypeId, tempId: t.tempId, awardNameTH: t.awardNameTH, awardNameEN: t.awardNameEN,
        awardRank: t.awardRank, maxRecipients: t.maxRecipients, allowDuplicateRecipient: t.allowDuplicateRecipient, sortOrder: i + 1 })) };
    };
    const act = (btn, fn, msg) => withBusy(btn, async () => { try { d = await fn(); sync(); render(); toast('success', msg); } catch (err) { showApiError(err); } });

    function bind() {
      const v = A.view();
      v.querySelector('#back').onclick = viewResults;
      v.querySelectorAll('.searchable').forEach((box) => {
        const [tid, i] = box.dataset.slot.split('|');
        box.querySelector('[data-open]').onclick = () => {
          v.querySelectorAll('.searchable.open').forEach((o) => o !== box && o.classList.remove('open'));
          box.classList.toggle('open');
          const q = box.querySelector('[data-q]'); q.value = ''; q.focus();
          box.querySelectorAll('[data-pick]').forEach((b) => { b.hidden = false; });
        };
        box.querySelector('[data-q]').oninput = (e) => {
          const term = e.target.value.toLowerCase().trim();
          box.querySelectorAll('[data-pick]').forEach((b) => { b.hidden = !!term && !(b.dataset.text || '').includes(term); });
        };
        box.querySelectorAll('[data-pick]').forEach((b) => b.onclick = () => {
          const slots = st.slots[tid] = st.slots[tid] || [];
          slots[Number(i)] = Object.assign(slots[Number(i)] || {}, { registrationId: b.dataset.pick });
          render();
        });
      });
      document.onclick = (e) => { if (!e.target.closest('.searchable')) v.querySelectorAll('.searchable.open').forEach((o) => o.classList.remove('open')); };
      v.querySelectorAll('[data-score]').forEach((inp) => inp.oninput = () => {
        const [tid, i] = inp.dataset.score.split('|');
        const slots = st.slots[tid] = st.slots[tid] || [];
        slots[Number(i)] = Object.assign(slots[Number(i)] || {}, { score: inp.value });
      });
      v.querySelectorAll('[data-count]').forEach((sel) => sel.onchange = async () => {
        const t = st.types.find((x) => x.awardTypeId === sel.dataset.count);
        const n = Number(sel.value);
        const slots = st.slots[t.awardTypeId] || [];
        const dropped = slots.slice(n).filter((x) => x.registrationId).length;
        if (dropped) {
          const r = await Swal.fire({ icon: 'warning', title: `ลดเหลือ ${n} คน/ทีม?`, text: `จะนำผู้ได้รับรางวัลลำดับท้าย ${dropped} รายการออกจาก "${t.awardNameTH}"`, showCancelButton: true, confirmButtonText: 'ลดจำนวน', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20' });
          if (!r.isConfirmed) { sel.value = String(t.maxRecipients); return; }
        }
        t.maxRecipients = n;
        st.slots[t.awardTypeId] = slots.slice(0, n);
        render();
      });
      const add = v.querySelector('#addspecial');
      if (add) add.onclick = async () => {
        const r = await Swal.fire({ title: 'เพิ่มรางวัลพิเศษ', html: '<input id="sp-th" class="swal2-input" placeholder="ชื่อรางวัล (ไทย) เช่น รางวัลความคิดสร้างสรรค์"><input id="sp-en" class="swal2-input" placeholder="English name เช่น Best Creativity Award">',
          showCancelButton: true, confirmButtonText: 'เพิ่ม', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20',
          preConfirm: () => { const th = document.getElementById('sp-th').value.trim(); if (!th) { Swal.showValidationMessage('กรุณาระบุชื่อรางวัล'); return false; } return { th, en: document.getElementById('sp-en').value.trim() }; } });
        if (!r.value) return;
        const id = 'new-' + (++tempN);
        st.types.push({ awardTypeId: id, tempId: id, awardNameTH: r.value.th, awardNameEN: r.value.en, awardRank: 90 + tempN, maxRecipients: 1, allowDuplicateRecipient: true });
        st.slots[id] = [];
        render();
      };
      const sd = v.querySelector('#savedraft');
      if (sd) sd.onclick = () => act(sd, () => PKApi.post('saveResultDraft', collect()), 'บันทึกร่างแล้ว');
      const fin = v.querySelector('#finalize');
      if (fin) fin.onclick = async () => {
        const summary = st.types.map((t) => `<li><b>${esc(t.awardNameTH)}</b>: ${(st.slots[t.awardTypeId] || []).filter((s) => s.registrationId).map((s) => esc((d.candidates.find((c) => c.registrationId === s.registrationId) || {}).label || '')).join(', ') || '<span style="color:#999">—</span>'}</li>`).join('');
        const r = await Swal.fire({ title: 'ตรวจสอบและยืนยันผล', width: 720, icon: 'question', showCancelButton: true, confirmButtonText: 'ยืนยันผล', cancelButtonText: 'กลับไปแก้ไข', confirmButtonColor: '#790D20',
          html: `<p style="text-align:left">${esc(d.competition.nameTH)} — ${esc(d.division.educationLevelNameTH)}</p><ul style="text-align:left">${summary}</ul><p style="font-size:.85rem;color:#8C1D18">ระบบจะบันทึกร่างล่าสุดก่อนยืนยัน หลังยืนยันจะแก้ไขไม่ได้จนกว่าจะเปิดแก้ไขผล</p>` });
        if (!r.isConfirmed) return;
        act(fin, async () => { await PKApi.post('saveResultDraft', collect()); return PKApi.post('finalizeResultsByDivision', { divisionId }); }, 'ยืนยันผลแล้ว');
      };
      const cer = v.querySelector('#ceremony');
      if (cer) cer.onclick = () => act(cer, () => PKApi.post('enableCeremonyResults', { divisionId }), 'พร้อมประกาศบนเวทีแล้ว');
      const pub = v.querySelector('#publish');
      if (pub) pub.onclick = async () => {
        const r = await Swal.fire({ title: 'เผยแพร่ผลบนเว็บไซต์?', text: 'ทุกคนจะเห็นผลรางวัลในหน้าประกาศผลทันที', icon: 'question', showCancelButton: true, confirmButtonText: 'เผยแพร่', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20' });
        if (r.isConfirmed) act(pub, () => PKApi.post('publishResults', { divisionId }), 'เผยแพร่แล้ว');
      };
      const ro = v.querySelector('#reopen');
      if (ro) ro.onclick = async () => {
        const r = await Swal.fire({ title: 'เปิดแก้ไขผล?', text: 'ระบบจะสร้างเวอร์ชันใหม่เป็นฉบับร่าง ผลเดิมถูกเก็บเป็นประวัติ และหากเผยแพร่อยู่จะถูกซ่อนจากเว็บไซต์จนกว่าจะเผยแพร่ใหม่',
          input: 'text', inputPlaceholder: 'เหตุผล (จำเป็น)', inputValidator: (x) => !x.trim() && 'กรุณาระบุเหตุผล', icon: 'warning', showCancelButton: true, confirmButtonText: 'เปิดแก้ไข', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#C41E3A' });
        if (r.isConfirmed) act(ro, () => PKApi.post('reopenResults', { divisionId, reason: r.value }), 'เปิดแก้ไขแล้ว (เวอร์ชันใหม่)');
      };
    }
    render();
  }

  A.views.results = viewResults;
})();
