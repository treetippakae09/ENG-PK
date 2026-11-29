/**
 * PK Christmas 2026 — news.js (ประชาสัมพันธ์)
 * รายการข่าว: ค้นหา + กรองประเภท + แบ่งหน้า | รายละเอียด: news.html?id=<announcementId>
 */
window.PKPages = window.PKPages || {};
window.PKPages.news = function () {
  const { esc, fmt, safeUrl, icons, stateBox, BASE, debounce, param, paginationHtml, bindPagination } = PK;
  const root = document.getElementById('news-root');
  const PAGE_SIZE = 9;
  const CATS = [['', 'ทั้งหมด'], ['general', 'ข่าวทั่วไป'], ['registration', 'เปิดรับสมัคร'], ['participants', 'ประกาศรายชื่อ'],
    ['schedule', 'กำหนดการแข่งขัน'], ['results', 'ประกาศผล'], ['special', 'กิจกรรมพิเศษ']];
  const state = { q: '', cat: '', page: 1, list: [] };

  const cover = (a, big) => {
    const img = safeUrl(a.imageUrl);
    return img ? `<img class="cover" src="${esc(img)}" alt="" ${big ? '' : 'loading="lazy"'}>`
      : `<div class="ph"><img src="${BASE}assets/images/decor/${PK.decoFor(a.category)}.svg" alt="" aria-hidden="true"></div>`;
  };

  function renderList() {
    const q = state.q.trim().toLowerCase();
    const items = state.list.filter((a) => (!state.cat || a.category === state.cat) &&
      (!q || (a.title + ' ' + a.description).toLowerCase().includes(q)));
    const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
    state.page = Math.min(state.page, totalPages);
    const pageItems = items.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    const out = document.getElementById('news-list');
    document.getElementById('news-count').textContent = `พบ ${items.length} ข่าว`;
    if (!items.length) {
      out.innerHTML = stateBox('empty', state.list.length ? 'ไม่พบข่าวที่ตรงกับการค้นหา' : 'ยังไม่มีข่าวประชาสัมพันธ์', state.list.length ? 'ลองเปลี่ยนคำค้นหาหรือประเภทข่าว' : 'ข่าวสารจะแสดงเมื่อผู้จัดงานเผยแพร่');
      icons(); return;
    }
    out.innerHTML = `<div class="news-grid">${pageItems.map((a) => `
      <article class="card card-hover news-card">
        <a class="news-cover" href="?id=${encodeURIComponent(a.announcementId)}" tabindex="-1" aria-hidden="true">${cover(a)}
          ${a.isPinned ? '<span class="badge badge-gold pin"><i data-lucide="pin" style="width:13px"></i> ปักหมุด</span>' : ''}</a>
        <div class="card-body">
          <div class="meta"><span class="badge badge-red">${esc(a.categoryLabel)}</span><span>${esc(fmt.date(a.publishStart))}</span></div>
          <h3><a href="?id=${encodeURIComponent(a.announcementId)}" style="color:inherit">${esc(a.title)}</a></h3>
          <p>${esc(a.description)}</p>
          ${a.eventStart ? `<div class="meta"><i data-lucide="calendar-days" style="width:15px"></i>${esc(fmt.range(a.eventStart, a.eventEnd))}</div>` : ''}
          <a class="more" href="?id=${encodeURIComponent(a.announcementId)}">อ่านเพิ่มเติม <i data-lucide="arrow-right" style="width:16px"></i></a>
        </div></article>`).join('')}</div>${paginationHtml(state.page, totalPages)}`;
    bindPagination(out, (p) => { state.page = p; renderList(); });
    icons();
  }

  function renderShell() {
    root.innerHTML = `
      <div class="filter-bar">
        <label class="search"><i data-lucide="search"></i><span class="sr-only">ค้นหาข่าว</span>
          <input class="form-control" type="search" id="news-q" placeholder="ค้นหาข่าว..." autocomplete="off"></label>
        <div class="chips" role="group" aria-label="ประเภทข่าว">${CATS.map(([v, l]) => `<button type="button" class="chip" data-cat="${v}" aria-pressed="${v === state.cat}">${esc(l)}</button>`).join('')}</div>
      </div>
      <p class="result-count" id="news-count" aria-live="polite"></p>
      <div id="news-list"></div>`;
    document.getElementById('news-q').addEventListener('input', debounce((e) => { state.q = e.target.value; state.page = 1; renderList(); }, 200));
    root.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => {
      state.cat = b.dataset.cat; state.page = 1;
      root.querySelectorAll('[data-cat]').forEach((x) => x.setAttribute('aria-pressed', x === b));
      renderList();
    }));
    icons();
  }

  function renderDetail(a) {
    document.title = a.title + ' — PK Christmas 2026';
    document.getElementById('page-title').textContent = 'ประชาสัมพันธ์';
    const att = safeUrl(a.attachmentUrl);
    root.innerHTML = `<article class="article">
      <p><a href="news.html" class="btn btn-outline btn-sm"><i data-lucide="arrow-left"></i> ข่าวทั้งหมด</a></p>
      <div class="article-cover">${cover(a, true)}</div>
      <div class="meta" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><span class="badge badge-red">${esc(a.categoryLabel)}</span>
        ${a.isPinned ? '<span class="badge badge-gold">ปักหมุด</span>' : ''}<span class="muted">เผยแพร่ ${esc(fmt.date(a.publishStart) || '-')}</span></div>
      <h2 style="margin-top:12px">${esc(a.title)}</h2>
      ${a.eventStart || a.location ? `<div class="info-strip">
        ${a.eventStart ? `<span><i data-lucide="calendar-days"></i>${esc(fmt.range(a.eventStart, a.eventEnd))}</span>` : ''}
        ${a.location ? `<span><i data-lucide="map-pin"></i>${esc(a.location)}</span>` : ''}</div>` : ''}
      <div class="body">${esc(a.description)}</div>
      ${att ? `<p style="margin-top:22px"><a class="btn btn-primary" href="${esc(att)}" target="_blank" rel="noopener"><i data-lucide="paperclip"></i> เปิดไฟล์แนบ / ลิงก์</a></p>` : ''}
    </article>`;
    icons();
  }

  async function load() {
    const id = param('id');
    root.innerHTML = '<div class="news-grid">' + '<div class="skeleton sk-card"></div>'.repeat(3) + '</div>';
    try {
      const [settings, list] = await Promise.all([PK.loadSettings(), PKApi.get('getPublicAnnouncements', id ? { announcementId: id } : {})]);
      PK.applySettings(settings);
      if (!PK.requireModule(settings, 'module_news', root, 'ระบบประชาสัมพันธ์')) return;
      if (id) {
        if (!list.length) { root.innerHTML = stateBox('empty', 'ไม่พบข่าวนี้', 'ข่าวอาจหมดอายุการเผยแพร่แล้ว') + '<p class="text-center" style="margin-top:16px"><a class="btn btn-outline" href="news.html">ดูข่าวทั้งหมด</a></p>'; icons(); return; }
        return renderDetail(list[0]);
      }
      state.list = list;
      renderShell();
      renderList();
    } catch (err) {
      PK.applySettings(null);
      PK.showError(root, err, load);
    }
  }
  load();
};
