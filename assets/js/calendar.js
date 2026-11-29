/**
 * PK Christmas 2026 — calendar.js (ปฏิทินกิจกรรม)
 * 3 มุมมอง: Monthly Calendar · Timeline · Upcoming List
 * ข้อมูลจาก getPublicCalendar (รวมข่าว + รายการแข่งขัน + กิจกรรมที่แอดมินเพิ่ม กันซ้ำที่ Backend แล้ว)
 */
window.PKPages = window.PKPages || {};
window.PKPages.calendar = function () {
  const { esc, fmt, icons, stateBox, modal } = PK;
  const root = document.getElementById('calendar-root');
  const TZ = 'Asia/Bangkok';
  const TYPES = [
    ['registration', 'เปิดรับสมัคร', 'var(--ev-registration)'], ['participants', 'ประกาศรายชื่อ', 'var(--ev-participants)'],
    ['competition', 'การแข่งขัน', 'var(--ev-competition)'], ['award', 'ประกาศรางวัล', 'var(--ev-award)'],
    ['special', 'กิจกรรมพิเศษ', 'var(--ev-special)'], ['ended', 'สิ้นสุดแล้ว', 'var(--ev-ended)']
  ];
  const TYPE_LABEL = Object.fromEntries(TYPES.map((t) => [t[0], t[1]]));
  const TYPE_COLOR = Object.fromEntries(TYPES.map((t) => [t[0], t[2]]));
  const STATUS_LABEL = { upcoming: 'กำลังจะมาถึง', ongoing: 'กำลังดำเนินอยู่', ended: 'สิ้นสุดแล้ว' };
  const DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

  const dayKey = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
  const todayKey = dayKey(new Date().toISOString());
  const [ty, tm] = todayKey.split('-').map(Number);
  const state = { view: 'month', y: ty, m: tm - 1, types: new Set(TYPES.slice(0, 5).map((t) => t[0])), events: [] };

  const visible = () => state.events.filter((e) => state.types.has(e.eventType));
  const colorOf = (e) => TYPE_COLOR[e.eventType] || TYPE_COLOR.special;

  function openEvent(e) {
    modal(e.title, `<dl class="detail-list">
      <div><dt>ประเภท</dt><dd><span class="badge" style="border-color:${colorOf(e)}">${esc(TYPE_LABEL[e.eventType] || 'กิจกรรม')}</span></dd></div>
      <div><dt>สถานะ</dt><dd>${e.status === 'ongoing' ? '<span class="now-badge">NOW</span> ' : ''}${esc(STATUS_LABEL[e.status] || '')}</dd></div>
      <div><dt>วันที่</dt><dd>${esc(fmt.date(e.eventStart))}${dayKey(e.eventStart) !== dayKey(e.eventEnd || e.eventStart) ? ' – ' + esc(fmt.date(e.eventEnd)) : ''}</dd></div>
      <div><dt>เวลา</dt><dd>${esc(fmt.time(e.eventStart))} – ${esc(fmt.time(e.eventEnd || e.eventStart))}</dd></div>
      ${e.location ? `<div><dt>สถานที่</dt><dd>${esc(e.location)}</dd></div>` : ''}
      ${e.description ? `<div><dt>รายละเอียด</dt><dd style="white-space:pre-line">${esc(e.description)}</dd></div>` : ''}
    </dl>
    ${e.sourceType === 'announcement' ? `<p style="margin:18px 0 0"><a class="btn btn-outline btn-sm" href="news.html?id=${encodeURIComponent(e.sourceId)}">อ่านข่าวที่เกี่ยวข้อง</a></p>` : ''}
    ${e.competitionId ? `<p style="margin:18px 0 0"><a class="btn btn-outline btn-sm" href="competitions.html?id=${encodeURIComponent(e.competitionId)}">ดูรายการแข่งขัน</a></p>` : ''}`);
  }

  /* ---------- Month ---------- */
  function renderMonth(out) {
    const first = new Date(Date.UTC(state.y, state.m, 1));
    const daysInMonth = new Date(Date.UTC(state.y, state.m + 1, 0)).getUTCDate();
    const lead = first.getUTCDay();
    const cells = Math.ceil((lead + daysInMonth) / 7) * 7;
    const byDay = {};
    visible().forEach((e) => {
      const s = new Date(dayKey(e.eventStart) + 'T00:00:00Z');
      const end = new Date(dayKey(e.eventEnd || e.eventStart) + 'T00:00:00Z');
      // กิจกรรมยาวกว่า 3 วัน (เช่นช่วงรับสมัคร) แสดงเฉพาะวันเริ่ม วันสิ้นสุด และวันนี้ เพื่อไม่ให้ปฏิทินรก
      const sKey = s.toISOString().slice(0, 10), eKey = end.toISOString().slice(0, 10);
      const long = (end - s) / 86400000 > 3;
      for (let d = new Date(s), n = 0; d <= end && n < 62; d.setUTCDate(d.getUTCDate() + 1), n++) {
        const k = d.toISOString().slice(0, 10);
        if (long && k !== sKey && k !== eKey && k !== todayKey) continue;
        (byDay[k] = byDay[k] || []).push(e);
      }
    });
    let html = DOW.map((d) => `<div class="cal-dow">${d}</div>`).join('');
    for (let i = 0; i < cells; i++) {
      const d = new Date(Date.UTC(state.y, state.m, 1 - lead + i));
      const k = d.toISOString().slice(0, 10);
      const evs = byDay[k] || [];
      const other = d.getUTCMonth() !== state.m;
      html += `<div class="cal-cell ${other ? 'other' : ''} ${k === todayKey ? 'today' : ''}">
        <span class="dn" ${k === todayKey ? 'aria-label="วันนี้"' : ''}>${d.getUTCDate()}</span>
        ${evs.slice(0, 3).map((e) => `<button type="button" class="cal-ev ${e.status}" style="--c:${colorOf(e)}" data-ev="${state.events.indexOf(e)}" title="${esc(e.title)}">${e.status === 'ongoing' ? '● ' : ''}${esc(e.title)}</button>`).join('')}
        ${evs.length > 3 ? `<button type="button" class="cal-more" data-day="${k}">+${evs.length - 3} เพิ่มเติม</button>` : ''}
      </div>`;
    }
    const monthName = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(first);
    out.innerHTML = `<div class="cal-toolbar"><div class="cal-nav">
        <button class="icon-btn" id="cal-prev" aria-label="เดือนก่อนหน้า"><i data-lucide="chevron-left"></i></button>
        <h2 aria-live="polite">${esc(monthName)}</h2>
        <button class="icon-btn" id="cal-next" aria-label="เดือนถัดไป"><i data-lucide="chevron-right"></i></button></div>
        <button class="btn btn-outline btn-sm" id="cal-today">วันนี้</button></div>
      <div class="cal-grid" role="grid" aria-label="ปฏิทิน ${esc(monthName)}">${html}</div>`;
    out.querySelector('#cal-prev').onclick = () => { state.m--; if (state.m < 0) { state.m = 11; state.y--; } render(); };
    out.querySelector('#cal-next').onclick = () => { state.m++; if (state.m > 11) { state.m = 0; state.y++; } render(); };
    out.querySelector('#cal-today').onclick = () => { state.y = ty; state.m = tm - 1; render(); };
    out.querySelectorAll('[data-day]').forEach((b) => b.onclick = () => {
      const evs = byDay[b.dataset.day];
      const m = modal('กิจกรรมวันที่ ' + fmt.date(b.dataset.day + 'T12:00:00+07:00'), `<div class="event-list">${evs.map((e) => rowHtml(e)).join('')}</div>`);
      bindRows(m.el, () => m.close());
    });
  }

  /* ---------- Timeline / Upcoming ---------- */
  function rowHtml(e) {
    return `<button type="button" class="event-row" data-ev="${state.events.indexOf(e)}" style="--ev-color:${e.status === 'ended' ? 'var(--ev-ended)' : colorOf(e)}">
      <div class="event-date"><div class="d">${esc(fmt.dayNum(e.eventStart))}</div><div class="m">${esc(fmt.monthShort(e.eventStart))}</div></div>
      <div><div class="title">${esc(e.title)}</div>
        <div class="meta"><span><i data-lucide="clock"></i>${esc(fmt.range(e.eventStart, e.eventEnd))}</span>
        ${e.location ? `<span><i data-lucide="map-pin"></i>${esc(e.location)}</span>` : ''}</div></div>
      ${e.status === 'ongoing' ? '<span class="now-badge">NOW</span>' : `<span class="badge ${e.status === 'ended' ? 'badge-gray' : ''}" style="border-color:${colorOf(e)}">${esc(e.status === 'ended' ? 'สิ้นสุดแล้ว' : TYPE_LABEL[e.eventType] || '')}</span>`}
    </button>`;
  }
  function bindRows(scope, before) {
    scope.querySelectorAll('[data-ev]').forEach((b) => b.addEventListener('click', () => { if (before) before(); openEvent(state.events[Number(b.dataset.ev)]); }));
  }

  function renderTimeline(out) {
    const evs = visible();
    if (!evs.length) { out.innerHTML = stateBox('empty', 'ยังไม่มีกิจกรรม', 'กำหนดการจะแสดงเมื่อผู้จัดงานเพิ่มข้อมูล'); return; }
    let lastMonth = '';
    out.innerHTML = `<div class="timeline">${evs.map((e) => {
      const mo = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric', timeZone: TZ }).format(new Date(e.eventStart));
      const head = mo !== lastMonth ? `<div class="tl-month">${esc(mo)}</div>` : '';
      lastMonth = mo;
      return `${head}<div class="tl-item ${e.status}" style="--c:${colorOf(e)}">${rowHtml(e)}</div>`;
    }).join('')}</div>`;
  }

  function renderUpcoming(out) {
    const now = visible().filter((e) => e.status === 'ongoing');
    const next = visible().filter((e) => e.status === 'upcoming');
    out.innerHTML = `
      ${now.length ? `<h3 style="color:var(--xmas-red);display:flex;gap:8px;align-items:center"><span class="now-badge">HAPPENING NOW</span> กำลังดำเนินอยู่</h3>
        <div class="event-list" style="margin-bottom:28px">${now.map((e) => rowHtml(e).replace('class="event-row"', 'class="event-row" style="border:2px solid var(--xmas-red);border-left-width:5px"')).join('')}</div>` : ''}
      <h3 style="color:var(--burgundy)">กิจกรรมที่กำลังจะมาถึง</h3>
      ${next.length ? `<div class="event-list">${next.map(rowHtml).join('')}</div>` : stateBox('empty', 'ยังไม่มีกิจกรรมที่กำลังจะมาถึง', '')}`;
  }

  function render() {
    const out = document.getElementById('cal-view');
    root.querySelectorAll('[data-view]').forEach((t) => t.setAttribute('aria-selected', t.dataset.view === state.view));
    if (state.view === 'month') renderMonth(out);
    else if (state.view === 'timeline') renderTimeline(out);
    else renderUpcoming(out);
    bindRows(out);
    icons();
  }

  function renderShell() {
    root.innerHTML = `
      <div class="cal-toolbar">
        <div class="tabs" role="tablist" aria-label="มุมมองปฏิทิน">
          <button class="tab" role="tab" data-view="month"><i data-lucide="calendar-days" style="width:16px"></i> รายเดือน</button>
          <button class="tab" role="tab" data-view="timeline"><i data-lucide="git-commit-vertical" style="width:16px"></i> Timeline</button>
          <button class="tab" role="tab" data-view="upcoming"><i data-lucide="list" style="width:16px"></i> กิจกรรมที่กำลังจะมาถึง</button>
        </div>
      </div>
      <div class="filter-bar" style="padding:10px 14px">
        <span class="muted" style="font-size:.88rem">แสดงประเภท:</span>
        <div class="chips" role="group" aria-label="กรองประเภทกิจกรรม">${TYPES.slice(0, 5).map(([v, l, c]) => `<button type="button" class="chip" data-type="${v}" aria-pressed="true"><span class="dot" style="--c:${c}"></span>${esc(l)}</button>`).join('')}</div>
      </div>
      <div class="legend" aria-hidden="true">${TYPES.map(([, l, c]) => `<span><i style="--c:${c}"></i>${esc(l)}</span>`).join('')}
        <span><i style="--c:#fff;box-shadow:0 0 0 2px var(--xmas-red)"></i>กำลังดำเนินอยู่ (NOW)</span></div>
      <div id="cal-view"></div>`;
    root.querySelectorAll('[data-view]').forEach((t) => t.onclick = () => { state.view = t.dataset.view; render(); });
    root.querySelectorAll('[data-type]').forEach((b) => b.onclick = () => {
      const t = b.dataset.type;
      if (state.types.has(t)) state.types.delete(t); else state.types.add(t);
      b.setAttribute('aria-pressed', state.types.has(t));
      render();
    });
  }

  async function load() {
    root.innerHTML = '<div class="skeleton" style="height:520px"></div>';
    try {
      const [settings, cal] = await Promise.all([PK.loadSettings(), PKApi.get('getPublicCalendar')]);
      PK.applySettings(settings);
      if (!PK.requireModule(settings, 'module_calendar', root, 'ปฏิทินกิจกรรม')) return;
      state.events = cal.events;
      if (window.matchMedia('(max-width: 640px)').matches) state.view = 'upcoming';
      renderShell();
      render();
    } catch (err) {
      PK.applySettings(null);
      PK.showError(root, err, load);
    }
  }
  load();
};
