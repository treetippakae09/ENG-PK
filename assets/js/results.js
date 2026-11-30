/**
 * PK Christmas 2026 — results.js (ประกาศผลการแข่งขัน)
 * แสดงเฉพาะผลที่ Published · แยก ม.ต้น / ม.ปลาย · Winner Podium (ทอง/เงิน/บรอนซ์) + Award Showcase (ชมเชย/พิเศษ)
 */
window.PKPages = window.PKPages || {};
window.PKPages.results = function () {
  const { esc, icons, stateBox, BASE, param, fmt } = PK;
  const root = document.getElementById('results-root');
  const S = { data: null, comp: param('competitionId') || '', level: '' };

  const winnerHtml = (w, compact) => `${w.teamName ? `<h4>${esc(w.teamName)}</h4>` : ''}
    <ul>${w.members.map((m) => `<li>${w.teamName ? '' : '<strong>'}${esc(m.name)}${w.teamName ? '' : '</strong>'}${m.classroomName ? ` <span>· ${esc(m.classroomName)}</span>` : ''}</li>`).join('')}</ul>
    ${w.score !== null && w.score !== undefined ? `<span class="score-tag">${esc(w.score)} คะแนน</span>` : ''}`;

  function podium(awards) {
    const byRank = (r) => awards.find((a) => a.awardRank === r);
    const col = (r, cls) => {
      const a = byRank(r);
      if (!a) return `<div class="podium-col ${cls}" aria-hidden="true"></div>`;
      return `<div class="podium-col ${cls}"><div class="podium-card">
        <div class="medal-big">${r}</div>
        ${r === 1 ? `<img class="trophy" src="${BASE}assets/images/decor/trophy.svg" alt="" aria-hidden="true">` : ''}
        <div class="award-name">${esc(a.awardNameTH)}</div>
        ${a.winners.map((w) => winnerHtml(w)).join('<hr style="border:0;border-top:1px dashed var(--border);margin:8px 0">')}
      </div><div class="podium-base">${r}</div></div>`;
    };
    if (!byRank(1) && !byRank(2) && !byRank(3)) return '';
    return `<div class="podium">${col(2, 'p2')}${col(1, 'p1')}${col(3, 'p3')}</div>`;
  }

  function others(awards) {
    const list = awards.filter((a) => a.awardRank > 3);
    if (!list.length) return '';
    return `<div class="award-list">${list.flatMap((a) => a.winners.map((w) => `<div class="award-card ${a.awardRank >= 90 ? 'special' : ''}">
      <div class="an">${a.awardRank >= 90 ? '★ ' : ''}${esc(a.awardNameTH)}${a.awardNameEN ? ` <span class="en" style="font-weight:400;opacity:.8">${esc(a.awardNameEN)}</span>` : ''}</div>
      ${winnerHtml(w, true)}</div>`)).join('')}</div>`;
  }

  function render() {
    const comps = S.data.competitions;
    const levels = [...new Map(comps.flatMap((c) => c.divisions.map((d) => [d.educationLevelId, d.educationLevelNameTH]))).entries()];
    const shown = comps.filter((c) => !S.comp || c.competitionId === S.comp)
      .map((c) => Object.assign({}, c, { divisions: c.divisions.filter((d) => !S.level || d.educationLevelId === S.level) }))
      .filter((c) => c.divisions.length);
    root.innerHTML = `
      <div class="ceremony-cta"><img src="${BASE}assets/images/decor/trophy.svg" alt="" aria-hidden="true">
        <div><h2>เวทีประกาศรางวัล</h2><p class="en">LIVE AWARD CEREMONY</p></div>
        <a class="btn btn-gold btn-lg" href="award-ceremony.html"><i data-lucide="sparkles"></i> เข้าสู่เวทีประกาศรางวัล</a></div>
      ${comps.length ? `<div class="filter-bar">
        <select class="form-control" id="r-comp" aria-label="รายการแข่งขัน" style="flex:1 1 260px"><option value="">ทุกรายการ (${comps.length})</option>${comps.map((c) => `<option value="${esc(c.competitionId)}" ${c.competitionId === S.comp ? 'selected' : ''}>${esc(c.nameTH)}</option>`).join('')}</select>
        <div class="tabs" role="tablist" aria-label="ช่วงชั้น"><button class="tab" role="tab" data-lv="" aria-selected="${!S.level}">ทุกช่วงชั้น</button>
          ${levels.map(([id, name]) => `<button class="tab" role="tab" data-lv="${esc(id)}" aria-selected="${S.level === id}">${esc(name)}</button>`).join('')}</div>
      </div>` : ''}
      ${shown.length ? shown.map((c) => c.divisions.map((d) => `<section class="result-block card" style="padding:22px">
        <h2>${esc(c.nameTH)}</h2>
        <div class="comp-meta"><span class="badge badge-gold">${esc(d.educationLevelNameTH)}</span>${c.nameEN ? `<span class="badge en">${esc(c.nameEN)}</span>` : ''}
          ${d.publishedAt ? `<span class="muted" style="font-size:.82rem">ประกาศเมื่อ ${esc(fmt.date(d.publishedAt))}</span>` : ''}</div>
        ${podium(d.awards)}${others(d.awards)}
      </section>`).join('')).join('')
        : stateBox('empty', comps.length ? 'ไม่พบผลตามตัวกรอง' : 'ยังไม่มีการประกาศผล', 'ผลการแข่งขันจะแสดงเมื่อคณะกรรมการยืนยันและเผยแพร่')}`;
    const sel = document.getElementById('r-comp');
    if (sel) sel.onchange = () => { S.comp = sel.value; history.replaceState(null, '', S.comp ? '?competitionId=' + encodeURIComponent(S.comp) : location.pathname); render(); };
    root.querySelectorAll('[data-lv]').forEach((t) => t.onclick = () => { S.level = t.dataset.lv; render(); });
    icons();
  }

  async function load() {
    root.innerHTML = '<div class="skeleton" style="height:90px;margin-bottom:20px"></div><div class="skeleton" style="height:420px"></div>';
    try {
      const [settings, data] = await Promise.all([PK.loadSettings(), PKApi.get('getPublishedResults')]);
      PK.applySettings(settings);
      if (!PK.requireModule(settings, 'module_results', root, 'หน้าประกาศผล')) return;
      S.data = data;
      render();
    } catch (err) {
      PK.applySettings(null);
      if (err.code === 'MODULE_DISABLED') { root.innerHTML = stateBox('empty', 'ยังไม่เปิดหน้าประกาศผล', ''); icons(); return; }
      PK.showError(root, err, load);
    }
  }
  load();
};
