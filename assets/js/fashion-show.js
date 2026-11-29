/**
 * PK Christmas 2026 — fashion-show.js (หน้า World Culture Fashion Show)
 * Contestant Card จากข้อมูลผู้เข้าประกวด (ไม่มีข้อมูลติดต่อ) แยกช่วงชั้น เรียงตามลำดับการขึ้นเวที
 */
window.PKPages = window.PKPages || {};
window.PKPages['fashion-show'] = function () {
  const { esc, icons, stateBox, BASE, safeUrl } = PK;
  const root = document.getElementById('fs-root');
  const S = { data: null, level: '', q: '' };

  function render() {
    const list = S.data.contestants;
    const levels = [...new Map(list.map((c) => [c.educationLevelId, c.educationLevelNameTH])).entries()];
    const q = S.q.trim().toLowerCase();
    const shown = list.filter((c) => (!S.level || c.educationLevelId === S.level) && (!q || [c.name, c.country, c.cultureName, c.costumeName, String(c.contestantNumber)].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => (a.runwayOrder || 999) - (b.runwayOrder || 999));
    root.innerHTML = `<div class="filter-bar">
        <label class="search"><i data-lucide="search"></i><span class="sr-only">ค้นหา</span><input class="form-control" id="fsq" type="search" placeholder="ค้นหาชื่อ ประเทศ หรือหมายเลข..." value="${esc(S.q)}"></label>
        <div class="tabs" role="tablist"><button class="tab" data-lv="" aria-selected="${!S.level}">ทั้งหมด (${list.length})</button>${levels.map(([id, n]) => `<button class="tab" data-lv="${esc(id)}" aria-selected="${S.level === id}">${esc(n)}</button>`).join('')}</div></div>
      ${shown.length ? `<div class="fs-grid">${shown.map((c) => { const img = safeUrl(c.photoUrl); return `<article class="fs-card">
        <div class="fs-photo">${img ? `<img class="real" src="${esc(img)}" alt="ผู้เข้าประกวดหมายเลข ${esc(c.contestantNumber)}" loading="lazy">` : `<img class="ph" src="${BASE}assets/images/decor/star.svg" alt="" aria-hidden="true">`}
          <span class="fs-no">${esc(c.contestantNumber)}</span>${c.runwayOrder ? `<span class="badge badge-gold fs-order">ลำดับที่ ${esc(c.runwayOrder)}</span>` : ''}</div>
        <div class="fs-body">${c.country || c.cultureName ? `<div class="fs-country">${esc([c.country, c.cultureName].filter(Boolean).join(' · '))}</div>` : ''}
          <h3>${esc(c.name)}</h3><div class="member-line muted" style="font-size:.85rem">${esc(c.educationLevelNameTH)} · ${esc(c.classroomName)}</div>
          ${c.costumeName ? `<div style="font-size:.88rem;margin-top:4px">ชุด: <b>${esc(c.costumeName)}</b></div>` : ''}${c.inspiration ? `<p>${esc(c.inspiration)}</p>` : ''}</div></article>`; }).join('')}</div>`
        : stateBox('empty', list.length ? 'ไม่พบผู้เข้าประกวดที่ค้นหา' : 'ยังไม่มีรายชื่อผู้เข้าประกวด', 'รายชื่อจะแสดงเมื่อผู้จัดงานยืนยันผู้เข้าประกวด')}`;
    root.querySelectorAll('[data-lv]').forEach((b) => b.onclick = () => { S.level = b.dataset.lv; render(); });
    root.querySelector('#fsq').onchange = (e) => { S.q = e.target.value; render(); };
    icons();
  }

  async function load() {
    root.innerHTML = '<div class="fs-grid">' + '<div class="skeleton" style="height:380px"></div>'.repeat(4) + '</div>';
    try {
      const [settings, data] = await Promise.all([PK.loadSettings(), PKApi.get('getFashionContestants')]);
      PK.applySettings(settings);
      if (!PK.requireModule(settings, 'module_fashionShow', root, 'World Culture Fashion Show')) return;
      if (!data.configured) { root.innerHTML = stateBox('empty', 'เร็ว ๆ นี้', 'ข้อมูลผู้เข้าประกวดจะแสดงเมื่อผู้จัดงานเปิดเผย'); icons(); return; }
      S.data = data;
      render();
    } catch (err) { PK.applySettings(null); PK.showError(root, err, load); }
  }
  load();
};
