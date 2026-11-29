/**
 * PK Christmas 2026 — competitions.js (รายการแข่งขัน)
 * Card Grid + ค้นหา + กรองช่วงชั้น/หมวดหมู่/ประเภท/สถานะ + Modal รายละเอียด (competitions.html?id=...)
 */
window.PKPages = window.PKPages || {};
window.PKPages.competitions = function () {
  const { esc, safeUrl, icons, stateBox, modal, BASE, debounce, param, REG_STATE, compState, decoFor, typeLabel } = PK;
  const root = document.getElementById('comp-root');
  const state = { q: '', level: '', cat: '', type: '', st: '', list: [], idx: null, levels: [] };

  function divRow(c, d) {
    const max = d.maxEntries;
    const pct = max ? Math.min(100, Math.round(d.entryCount / max * 100)) : 0;
    const unit = c.competitionType === 'team' ? 'ทีม' : 'คน';
    const ds = d.registrationState === 'open' && d.remaining === 0 ? 'full' : d.registrationState;
    return `<div class="div-row">
      <div class="top"><strong>${esc(d.educationLevelNameTH)}</strong>
        <span>${max ? `สมัครแล้ว <b>${d.entryCount}</b>/${max} ${unit} · เหลือ <b>${d.remaining}</b>` : `สมัครแล้ว <b>${d.entryCount}</b> ${unit}`}</span></div>
      ${max ? `<div class="progress ${pct >= 100 ? 'full' : ''}" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(d.educationLevelNameTH)} ${pct}%"><span style="width:${pct}%"></span></div>` : ''}
      <div style="margin-top:6px"><span class="state-dot ${REG_STATE[ds].cls}" style="background:none;padding:0">${REG_STATE[ds].th}</span></div>
    </div>`;
  }

  function card(c) {
    const st = compState(c);
    const cover = safeUrl(c.coverImageUrl);
    const canReg = st === 'open';
    return `<article class="card card-hover comp-card">
      <div class="comp-cover">${cover ? `<img class="cover" src="${esc(cover)}" alt="" loading="lazy">` : ''}
        ${c.category ? `<span class="badge badge-gold cat">${esc(c.category)}</span>` : ''}
        ${c.nameEN ? `<div class="title-en">${esc(c.nameEN)}</div>` : ''}
        <span class="state-dot state ${REG_STATE[st].cls}">${REG_STATE[st].th}</span>
        ${cover ? '' : `<img class="deco" src="${BASE}assets/images/decor/${decoFor(c.competitionId)}.svg" alt="" aria-hidden="true">`}</div>
      <div class="card-body">
        <h3>${esc(c.nameTH)}</h3>
        <div class="comp-meta"><span class="badge ${c.competitionType === 'team' ? 'badge-blue' : 'badge-red'}"><i data-lucide="${c.competitionType === 'team' ? 'users' : 'user'}" style="width:13px"></i> ${typeLabel(c.competitionType)}${c.competitionType === 'team' ? ` ${PKComp.memberRange(c, c.divisions[0]).min}–${PKComp.memberRange(c, c.divisions[0]).max} คน` : ''}</span>
          ${c.divisions.map((d) => `<span class="badge">${esc(d.educationLevelNameTH)}</span>`).join('')}</div>
        ${c.divisions.map((d) => divRow(c, d)).join('') || '<p class="muted">ยังไม่ได้กำหนดช่วงชั้น</p>'}
        <div class="comp-actions">
          <button type="button" class="btn btn-outline btn-sm" data-detail="${esc(c.competitionId)}"><i data-lucide="info"></i> รายละเอียด</button>
          ${canReg ? `<a class="btn btn-primary btn-sm" href="registration.html?competitionId=${encodeURIComponent(c.competitionId)}"><i data-lucide="pen-line"></i> สมัครแข่งขัน</a>`
            : `<button type="button" class="btn btn-primary btn-sm" disabled>${REG_STATE[st].th}</button>`}
          <a class="btn btn-outline btn-sm" href="participants.html?competitionId=${encodeURIComponent(c.competitionId)}"><i data-lucide="users"></i> รายชื่อ</a>
        </div>
      </div></article>`;
  }

  function openDetail(c) {
    const st = compState(c);
    const att = safeUrl(c.attachmentUrl);
    const m = modal(c.nameTH, `
      ${c.nameEN ? `<p class="en muted" style="margin-top:-6px">${esc(c.nameEN)}</p>` : ''}
      <div class="comp-meta" style="margin-bottom:14px"><span class="badge">${typeLabel(c.competitionType)}</span>${c.category ? `<span class="badge badge-gold">${esc(c.category)}</span>` : ''}
        <span class="state-dot ${REG_STATE[st].cls}" style="border:1px solid var(--border)">${REG_STATE[st].th}</span></div>
      ${c.divisions.map((d) => `<h4 style="color:var(--burgundy);margin:16px 0 8px">${esc(d.educationLevelNameTH)}</h4>
        ${PKComp.scheduleHtml(d)}<div style="margin-top:10px">${PKComp.conditionHtml(c, d, state.idx)}</div>
        ${d.rulesOverride ? `<div class="rules-box" style="margin-top:10px">${esc(d.rulesOverride)}</div>` : ''}`).join('')}
      ${c.rules ? `<h4 style="color:var(--burgundy);margin:18px 0 8px">กติกาและเกณฑ์การตัดสิน</h4><div class="rules-box">${esc(c.rules)}</div>` : ''}
      ${c.coordinator || c.contactInfo ? `<h4 style="color:var(--burgundy);margin:18px 0 8px">ผู้รับผิดชอบ</h4><p style="margin:0">${esc(c.coordinator)}${c.contactInfo ? '<br><span class="muted">' + esc(c.contactInfo) + '</span>' : ''}</p>` : ''}
      <div class="comp-actions" style="margin-top:20px">
        ${att ? `<a class="btn btn-outline btn-sm" href="${esc(att)}" target="_blank" rel="noopener"><i data-lucide="paperclip"></i> เอกสารประกอบ</a>` : ''}
        ${st === 'open' ? `<a class="btn btn-primary btn-sm" href="registration.html?competitionId=${encodeURIComponent(c.competitionId)}"><i data-lucide="pen-line"></i> สมัครแข่งขัน</a>` : ''}
        <a class="btn btn-outline btn-sm" href="participants.html?competitionId=${encodeURIComponent(c.competitionId)}"><i data-lucide="users"></i> ดูรายชื่อผู้สมัคร</a>
      </div>`);
    m.el.querySelector('.modal').style.maxWidth = '720px';
  }

  function render() {
    const q = state.q.trim().toLowerCase();
    const items = state.list.filter((c) =>
      (!q || (c.nameTH + ' ' + (c.nameEN || '') + ' ' + (c.category || '')).toLowerCase().includes(q)) &&
      (!state.level || c.divisions.some((d) => d.educationLevelId === state.level)) &&
      (!state.cat || c.category === state.cat) &&
      (!state.type || c.competitionType === state.type) &&
      (!state.st || compState(c) === state.st));
    document.getElementById('comp-count').textContent = `แสดง ${items.length} จาก ${state.list.length} รายการ`;
    const out = document.getElementById('comp-list');
    out.innerHTML = items.length ? `<div class="comp-grid">${items.map(card).join('')}</div>`
      : stateBox('empty', state.list.length ? 'ไม่พบรายการที่ตรงกับตัวกรอง' : 'ยังไม่มีรายการแข่งขัน', state.list.length ? 'ลองล้างตัวกรองหรือเปลี่ยนคำค้นหา' : 'รายการแข่งขันจะแสดงเมื่อผู้จัดงานเผยแพร่');
    out.querySelectorAll('[data-detail]').forEach((b) => b.onclick = () => openDetail(state.list.find((c) => c.competitionId === b.dataset.detail)));
    icons();
  }

  function renderShell() {
    const cats = [...new Set(state.list.map((c) => c.category).filter(Boolean))].sort();
    root.innerHTML = `
      <div class="filter-bar">
        <label class="search"><i data-lucide="search"></i><span class="sr-only">ค้นหารายการแข่งขัน</span>
          <input class="form-control" type="search" id="f-q" placeholder="ค้นหารายการแข่งขัน..." autocomplete="off"></label>
        <select class="form-control" id="f-level" aria-label="ช่วงชั้น"><option value="">ทุกช่วงชั้น</option>
          ${state.levels.map((l) => `<option value="${esc(l.educationLevelId)}">${esc(l.nameTH)}</option>`).join('')}</select>
        <select class="form-control" id="f-cat" aria-label="หมวดหมู่"><option value="">ทุกหมวดหมู่</option>${cats.map((c) => `<option>${esc(c)}</option>`).join('')}</select>
        <select class="form-control" id="f-type" aria-label="ประเภท"><option value="">เดี่ยวและทีม</option><option value="individual">ประเภทเดี่ยว</option><option value="team">ประเภททีม</option></select>
        <select class="form-control" id="f-st" aria-label="สถานะ"><option value="">ทุกสถานะ</option><option value="open">เปิดรับสมัคร</option><option value="upcoming">เร็ว ๆ นี้</option><option value="full">เต็มแล้ว</option><option value="closed">ปิดรับสมัคร</option></select>
      </div>
      <p class="result-count" id="comp-count" aria-live="polite"></p>
      <div id="comp-list"></div>`;
    document.getElementById('f-q').addEventListener('input', debounce((e) => { state.q = e.target.value; render(); }, 200));
    [['f-level', 'level'], ['f-cat', 'cat'], ['f-type', 'type'], ['f-st', 'st']].forEach(([id, k]) =>
      document.getElementById(id).addEventListener('change', (e) => { state[k] = e.target.value; render(); }));
    icons();
  }

  async function load() {
    root.innerHTML = '<div class="comp-grid">' + '<div class="skeleton sk-card" style="height:380px"></div>'.repeat(3) + '</div>';
    try {
      const [settings, list, levels] = await Promise.all([PK.loadSettings(), PKApi.get('getPublicCompetitions'), PK.structure()]);
      PK.applySettings(settings);
      if (!PK.requireModule(settings, 'module_competitions', root, 'หน้ารายการแข่งขัน')) return;
      state.list = list; state.levels = levels; state.idx = PK.indexStructure(levels);
      renderShell();
      render();
      const id = param('id');
      const c = id && list.find((x) => x.competitionId === id);
      if (c) openDetail(c);
    } catch (err) {
      PK.applySettings(null);
      PK.showError(root, err, load);
    }
  }
  load();
};
