/**
 * PK Christmas 2026 — participants.js (ประกาศรายชื่อผู้สมัคร)
 * ภาพรวม: การ์ดรายการแข่งขัน → รายละเอียด: Tab ม.ต้น / ม.ปลาย → กรองระดับชั้น/ห้อง/ค้นหา/เรียง/แบ่งหน้า
 * ประเภทเดี่ยว = ตาราง, ประเภททีม = Team Card (ทีมคละชั้นนับเป็น 1 ทีม)
 * ไม่มีเบอร์โทร/อีเมล/รหัสการสมัครในข้อมูลที่ได้รับ (กรองที่ Backend ตามนโยบาย PDPA)
 */
window.PKPages = window.PKPages || {};
window.PKPages.participants = function () {
  const { esc, icons, stateBox, BASE, debounce, param, paginationHtml, bindPagination, decoFor, typeLabel } = PK;
  const root = document.getElementById('part-root');
  const PAGE_SIZE = 12;
  const S = { idx: null, data: null, comp: null, divId: null, grade: '', room: '', q: '', sort: 'no', page: 1 };

  const unit = (c) => (c.competitionType === 'team' ? 'ทีม' : 'คน');

  /* ---------------- Overview ---------------- */
  function renderOverview(data) {
    document.getElementById('page-title').textContent = 'รายชื่อผู้สมัคร';
    if (!data.competitions.length) { root.innerHTML = stateBox('empty', 'ยังไม่มีรายการแข่งขัน', ''); icons(); return; }
    root.innerHTML = `
      <div class="filter-bar"><label class="search"><i data-lucide="search"></i><span class="sr-only">ค้นหารายการ</span>
        <input class="form-control" type="search" id="ov-q" placeholder="ค้นหารายการแข่งขัน..."></label></div>
      <div class="overview-grid" id="ov-grid">${data.competitions.map((c) => {
        const total = c.divisions.reduce((s, d) => s + d.entryCount, 0);
        return `<button type="button" class="ov-card" data-comp="${esc(c.competitionId)}" data-name="${esc((c.nameTH + ' ' + (c.nameEN || '')).toLowerCase())}">
          <div style="display:flex;gap:12px;align-items:center"><img src="${BASE}assets/images/decor/${decoFor(c.competitionId)}.svg" alt="" style="width:44px" aria-hidden="true">
            <div><h3>${esc(c.nameTH)}</h3><small class="muted">${typeLabel(c.competitionType)} · รวม ${total} ${unit(c)}</small></div></div>
          <div class="ov-stats">${c.divisions.map((d) => `<div class="ov-stat"><span>${esc(d.educationLevelNameTH)}</span>
            <b>${d.entryCount}${d.maxEntries ? `<small style="font-size:.75rem;color:var(--text-muted)">/${d.maxEntries}</small>` : ''}</b>
            ${c.competitionType === 'team' ? `<span>${d.participantCount} คน</span>` : ''}</div>`).join('')}</div>
          <span class="more" style="font-weight:600;color:var(--burgundy)">ดูรายชื่อ <i data-lucide="arrow-right" style="width:15px;vertical-align:-3px"></i></span>
        </button>`;
      }).join('')}</div>`;
    root.querySelectorAll('[data-comp]').forEach((b) => b.onclick = () => {
      history.pushState(null, '', '?competitionId=' + encodeURIComponent(b.dataset.comp));
      loadDetail(b.dataset.comp);
    });
    document.getElementById('ov-q').addEventListener('input', debounce((e) => {
      const q = e.target.value.trim().toLowerCase();
      root.querySelectorAll('.ov-card').forEach((c) => { c.hidden = q && !c.dataset.name.includes(q); });
    }, 150));
    icons();
  }

  /* ---------------- Detail ---------------- */
  const currentDiv = () => S.comp.divisions.find((d) => d.divisionId === S.divId);

  function filtered() {
    const d = currentDiv();
    const q = S.q.trim().toLowerCase();
    let list = d.entries.filter((e) =>
      (!S.grade || e.members.some((m) => m.gradeId === S.grade)) &&
      (!S.room || e.members.some((m) => m.classroomId === S.room)) &&
      (!q || (e.teamName + ' ' + e.members.map((m) => m.name).join(' ')).toLowerCase().includes(q)));
    if (S.sort === 'name') list = list.slice().sort((a, b) => (a.teamName || a.members[0].name).localeCompare(b.teamName || b.members[0].name, 'th'));
    else if (S.sort === 'room') list = list.slice().sort((a, b) => (a.members[0].classroomName || '').localeCompare(b.members[0].classroomName || '', 'th', { numeric: true }));
    return list;
  }

  function entriesHtml(list) {
    if (S.comp.competitionType === 'team') {
      return `<div class="team-grid">${list.map((e) => `<article class="team-card">
        <div class="th"><span class="no">${e.entryNo}</span><div><h4>${esc(e.teamName || 'ทีม ' + e.entryNo)}</h4>
          <div class="tags"><span class="badge">${e.memberCount} คน</span><span class="status-pill ${esc(e.status)}" style="font-size:.72rem;padding:2px 10px">${esc(e.statusLabel)}</span>
          ${e.isMixedGrades ? '<span class="badge badge-blue">คละระดับชั้น</span>' : e.isMixedClassrooms ? '<span class="badge badge-green">คละห้องเรียน</span>' : ''}</div></div></div>
        <ol>${e.members.map((m) => `<li ${S.room && m.classroomId === S.room ? 'style="font-weight:600"' : ''}>${esc(m.name)}${m.classroomName ? ` <span>· ${esc(m.classroomName)}</span>` : ''}</li>`).join('')}</ol>
      </article>`).join('')}</div>`;
    }
    return `<table class="part-table"><thead><tr><th>ลำดับ</th><th>ชื่อ–นามสกุล</th><th>ระดับชั้น / ห้อง</th><th>สถานะ</th></tr></thead><tbody>
      ${list.map((e) => { const m = e.members[0] || {}; return `<tr><td class="no">${e.entryNo}</td><td>${esc(m.name)}</td><td>${esc(m.classroomName)}</td>
        <td><span class="status-pill ${esc(e.status)}" style="font-size:.78rem">${esc(e.statusLabel)}</span></td></tr>`; }).join('')}</tbody></table>`;
  }

  function renderEntries() {
    const out = document.getElementById('entries');
    const d = currentDiv();
    if (S.data.disclosure === 'hidden') {
      out.innerHTML = stateBox('empty', 'ผู้จัดงานยังไม่เปิดเผยรายชื่อ', 'แสดงเฉพาะจำนวนผู้สมัครตามนโยบายคุ้มครองข้อมูลส่วนบุคคล');
      icons(); return;
    }
    const list = filtered();
    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    S.page = Math.min(S.page, totalPages);
    document.getElementById('entry-count').textContent = list.length === d.entries.length
      ? `ทั้งหมด ${list.length} ${unit(S.comp)}` : `แสดง ${list.length} จาก ${d.entries.length} ${unit(S.comp)}`;
    out.innerHTML = list.length
      ? entriesHtml(list.slice((S.page - 1) * PAGE_SIZE, S.page * PAGE_SIZE)) + paginationHtml(S.page, totalPages)
      : stateBox('empty', d.entries.length ? 'ไม่พบรายชื่อที่ตรงกับตัวกรอง' : 'ยังไม่มีผู้สมัครในช่วงชั้นนี้', d.entries.length ? 'ลองล้างตัวกรอง' : '');
    bindPagination(out, (p) => { S.page = p; renderEntries(); });
    icons();
  }

  function renderDivision() {
    const d = currentDiv();
    root.querySelectorAll('[data-divtab]').forEach((t) => t.setAttribute('aria-selected', t.dataset.divtab === S.divId));
    const level = S.idx.levels[d.educationLevelId];
    const grades = level ? level.grades.filter((g) => g.status !== 'inactive') : [];
    const rooms = (S.grade ? grades.filter((g) => g.gradeId === S.grade) : grades).flatMap((g) => g.classrooms.filter((c) => c.status !== 'inactive'));
    const team = S.comp.competitionType === 'team';
    document.getElementById('div-body').innerHTML = `
      <div class="count-strip">
        <div class="c"><b>${d.entryCount}</b><span>${team ? 'จำนวนทีม' : 'ผู้สมัคร'}</span></div>
        <div class="c"><b>${d.participantCount}</b><span>${team ? 'สมาชิกทั้งหมด (คน)' : 'ผู้เข้าแข่งขัน (คน)'}</span></div>
        <div class="c"><b>${d.maxEntries || '–'}</b><span>จำนวนที่รับ (${unit(S.comp)})</span></div>
        <div class="c"><b>${d.remaining === null ? '–' : d.remaining}</b><span>จำนวนที่เหลือ</span></div>
      </div>
      ${S.data.disclosure === 'hidden' ? '' : `<div class="filter-bar">
        <label class="search"><i data-lucide="search"></i><span class="sr-only">ค้นหา</span><input class="form-control" type="search" id="p-q" value="${esc(S.q)}" placeholder="${team ? 'ค้นหาชื่อทีม/ชื่อสมาชิก' : 'ค้นหาชื่อ'}..."></label>
        <select class="form-control" id="p-grade" aria-label="ระดับชั้น"><option value="">ทุกระดับชั้น</option>${grades.map((g) => `<option value="${esc(g.gradeId)}" ${g.gradeId === S.grade ? 'selected' : ''}>${esc(g.gradeName)}</option>`).join('')}</select>
        <select class="form-control" id="p-room" aria-label="ห้องเรียน"><option value="">ทุกห้อง</option>${rooms.map((c) => `<option value="${esc(c.classroomId)}" ${c.classroomId === S.room ? 'selected' : ''}>${esc(c.classroomName)}</option>`).join('')}</select>
        <select class="form-control" id="p-sort" aria-label="เรียงลำดับ"><option value="no">เรียงตามลำดับการสมัคร</option><option value="name" ${S.sort === 'name' ? 'selected' : ''}>เรียงตามชื่อ</option><option value="room" ${S.sort === 'room' ? 'selected' : ''}>เรียงตามห้อง</option></select>
      </div>
      ${team ? '<p class="form-hint" style="margin:-10px 0 12px">กรองตามห้อง: แสดงทีมที่มีสมาชิกอย่างน้อย 1 คนอยู่ในห้องนั้น · ทีมคละระดับชั้นนับเป็น 1 ทีม</p>' : ''}
      <p class="result-count" id="entry-count" aria-live="polite"></p>`}
      <div id="entries"></div>`;
    const on = (id, ev, fn) => { const el = document.getElementById(id); if (el) el.addEventListener(ev, fn); };
    on('p-q', 'input', debounce((e) => { S.q = e.target.value; S.page = 1; renderEntries(); }, 200));
    on('p-grade', 'change', (e) => { S.grade = e.target.value; S.room = ''; S.page = 1; renderDivision(); });
    on('p-room', 'change', (e) => { S.room = e.target.value; S.page = 1; renderEntries(); });
    on('p-sort', 'change', (e) => { S.sort = e.target.value; renderEntries(); });
    renderEntries();
  }

  function renderDetail() {
    const c = S.comp;
    document.getElementById('page-title').textContent = c.nameTH;
    document.title = 'รายชื่อผู้สมัคร: ' + c.nameTH + ' — PK Christmas 2026';
    if (!c.divisions.length) { root.innerHTML = stateBox('empty', 'รายการนี้ยังไม่ได้กำหนดช่วงชั้น', ''); icons(); return; }
    S.divId = S.divId && c.divisions.some((d) => d.divisionId === S.divId) ? S.divId : c.divisions[0].divisionId;
    root.innerHTML = `
      <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:18px">
        <a class="btn btn-outline btn-sm" href="participants.html" id="back-ov"><i data-lucide="arrow-left"></i> ทุกรายการ</a>
        <div class="comp-meta"><span class="badge">${typeLabel(c.competitionType)}</span>${c.category ? `<span class="badge badge-gold">${esc(c.category)}</span>` : ''}
          ${S.data.disclosure === 'initial' ? '<span class="badge badge-gray">แสดงนามสกุลแบบย่อ (PDPA)</span>' : ''}</div>
      </div>
      <div class="tabs" role="tablist" aria-label="ช่วงชั้น">${c.divisions.map((d) => `<button class="tab" role="tab" data-divtab="${esc(d.divisionId)}">
        ${esc(d.educationLevelNameTH)} <span class="count">${d.entryCount}</span></button>`).join('')}</div>
      <div id="div-body"></div>`;
    document.getElementById('back-ov').onclick = (e) => { e.preventDefault(); history.pushState(null, '', 'participants.html'); loadOverview(); };
    root.querySelectorAll('[data-divtab]').forEach((t) => t.onclick = () => {
      S.divId = t.dataset.divtab; S.grade = ''; S.room = ''; S.q = ''; S.page = 1; renderDivision();
    });
    renderDivision();
  }

  /* ---------------- Loaders ---------------- */
  let settingsApplied = false;
  async function withSettings(promise) {
    if (settingsApplied) return [null, await promise];
    const r = await Promise.all([PK.loadSettings(), promise]);
    PK.applySettings(r[0]); settingsApplied = true;
    return r;
  }
  async function loadOverview() {
    root.innerHTML = '<div class="overview-grid">' + '<div class="skeleton" style="height:190px"></div>'.repeat(3) + '</div>';
    try {
      const [, data] = await withSettings(PKApi.get('getPublicParticipants'));
      renderOverview(data);
    } catch (err) {
      if (!settingsApplied) { PK.applySettings(null); settingsApplied = true; }
      if (err.code === 'MODULE_DISABLED') { root.innerHTML = stateBox('empty', 'ยังไม่เปิดเผยรายชื่อผู้สมัคร', 'ผู้จัดงานจะประกาศรายชื่อเมื่อถึงกำหนดการ'); icons(); return; }
      PK.showError(root, err, loadOverview);
    }
  }
  async function loadDetail(id) {
    root.innerHTML = '<div class="skeleton" style="height:48px;max-width:360px;margin-bottom:18px"></div><div class="skeleton" style="height:420px"></div>';
    try {
      const [, res] = await withSettings(Promise.all([PKApi.get('getPublicParticipants', { competitionId: id }), PK.structure()]));
      S.data = res[0]; S.idx = PK.indexStructure(res[1]); S.comp = res[0].competitions[0];
      S.grade = ''; S.room = ''; S.q = ''; S.page = 1; S.divId = param('divisionId');
      renderDetail();
    } catch (err) {
      if (!settingsApplied) { PK.applySettings(null); settingsApplied = true; }
      if (err.code === 'MODULE_DISABLED') { root.innerHTML = stateBox('empty', 'ยังไม่เปิดเผยรายชื่อผู้สมัคร', 'ผู้จัดงานจะประกาศรายชื่อเมื่อถึงกำหนดการ'); icons(); return; }
      PK.showError(root, err, () => loadDetail(id));
    }
  }
  const route = () => { const id = param('competitionId'); if (id) loadDetail(id); else loadOverview(); };
  window.addEventListener('popstate', route);
  route();
};
