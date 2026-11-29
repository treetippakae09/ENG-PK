/**
 * PK Christmas 2026 — main.js
 * Layout ร่วม (Navigation, Footer, หิมะ), Helper (XSS escape, วันที่ไทย, Modal, Toast)
 * ทุกหน้าสาธารณะใส่ <body data-page="..."> และ <html data-base=""> (หน้าในโฟลเดอร์ย่อยใช้ data-base="../")
 */
(function () {
  const cfg = window.PK_CONFIG || {};
  const BASE = document.documentElement.dataset.base || '';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- Helpers ---------------- */
  const esc = (v) => String(v === null || v === undefined ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  /** อนุญาตเฉพาะลิงก์ https และไฟล์ภายในโปรเจกต์ (กัน javascript: URL) */
  const safeUrl = (u) => {
    const s = String(u || '').trim();
    if (/^https:\/\//i.test(s)) return s;
    if (/^(assets\/|\.\.\/assets\/)/.test(s)) return s;
    return '';
  };

  const fmt = {
    date(iso, opts) {
      if (!iso) return '';
      const d = new Date(iso);
      if (isNaN(d)) return '';
      return new Intl.DateTimeFormat('th-TH', Object.assign({ timeZone: cfg.TIMEZONE, day: 'numeric', month: 'long', year: 'numeric' }, opts)).format(d);
    },
    time(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      return isNaN(d) ? '' : new Intl.DateTimeFormat('th-TH', { timeZone: cfg.TIMEZONE, hour: '2-digit', minute: '2-digit' }).format(d) + ' น.';
    },
    dateTime(iso) { return iso ? fmt.date(iso) + ' ' + fmt.time(iso) : ''; },
    range(start, end) {
      if (!start) return '';
      const sameDay = end && fmt.date(start) === fmt.date(end);
      if (!end || start === end) return fmt.dateTime(start);
      return sameDay ? fmt.date(start) + ' ' + fmt.time(start) + ' – ' + fmt.time(end) : fmt.dateTime(start) + ' – ' + fmt.dateTime(end);
    },
    dayNum(iso) { return new Intl.DateTimeFormat('th-TH', { timeZone: cfg.TIMEZONE, day: 'numeric' }).format(new Date(iso)); },
    monthShort(iso) { return new Intl.DateTimeFormat('th-TH', { timeZone: cfg.TIMEZONE, month: 'short', year: '2-digit' }).format(new Date(iso)); },
    num(n) { return Number(n || 0).toLocaleString('th-TH'); }
  };

  const icons = () => { if (window.lucide) window.lucide.createIcons({ attrs: { 'stroke-width': 2 } }); };

  const logoSrc = (settings) => safeUrl(settings && settings.logoUrl) || BASE + (cfg.LOGO_PATH || 'assets/images/school-logo.png');
  const logoImg = (cls, settings) =>
    `<img class="${cls || ''}" src="${esc(logoSrc(settings))}" alt="ตราโรงเรียนพิทยาลงกรณ์พิทยาคม" onerror="this.onerror=null;this.src='${BASE}${cfg.LOGO_FALLBACK}'">`;

  const toast = (icon, title) => {
    if (window.Swal) {
      Swal.fire({ toast: true, position: 'top-end', icon, title, showConfirmButton: false, timer: 2600, timerProgressBar: true });
    } else alert(title);
  };

  const confirmDialog = async (title, text, confirmText) => {
    if (!window.Swal) return confirm(title + '\n' + (text || ''));
    const r = await Swal.fire({
      title, text, icon: 'question', showCancelButton: true, reverseButtons: true,
      confirmButtonText: confirmText || 'ยืนยัน', cancelButtonText: 'ยกเลิก',
      confirmButtonColor: '#790D20', cancelButtonColor: '#8A8A8A'
    });
    return r.isConfirmed;
  };

  /** Modal แบบง่าย — content เป็น HTML ที่ escape แล้ว */
  const modal = (title, html) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head"><h3>${esc(title)}</h3><button class="modal-close" aria-label="ปิด"><i data-lucide="x"></i></button></div>
      <div class="modal-body">${html}</div></div>`;
    const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('.modal-close')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(wrap);
    icons();
    wrap.querySelector('.modal-close').focus();
    return { close, el: wrap };
  };

  const stateBox = (type, title, text, retry) => {
    const img = type === 'error' ? 'snowman' : 'gift';
    return `<div class="state-box ${type === 'error' ? 'error' : ''}">
      <img src="${BASE}assets/images/decor/${img}.svg" alt="" aria-hidden="true">
      <h3>${esc(title)}</h3><p>${esc(text || '')}</p>
      ${retry ? '<button class="btn btn-outline btn-sm" data-retry><i data-lucide="rotate-cw"></i> ลองใหม่</button>' : ''}</div>`;
  };

  /* ---------------- Navigation ---------------- */
  const NAV = [
    { href: 'index.html', th: 'หน้าแรก', icon: 'home' },
    { href: 'news.html', th: 'ประชาสัมพันธ์', icon: 'megaphone', module: 'module_news' },
    { href: 'calendar.html', th: 'ปฏิทินกิจกรรม', icon: 'calendar-days', module: 'module_calendar' },
    { href: 'competitions.html', th: 'รายการแข่งขัน', icon: 'trophy', module: 'module_competitions' },
    { href: 'registration.html', th: 'สมัครแข่งขัน', icon: 'pen-line', module: 'module_registration' },
    { href: 'participants.html', th: 'รายชื่อผู้สมัคร', icon: 'users', module: 'module_participants', more: true },
    { href: 'results.html', th: 'ประกาศผล', icon: 'medal', module: 'module_results', more: true },
    { href: 'fashion-show.html', th: 'World Culture Fashion Show', icon: 'sparkles', module: 'module_fashionShow', more: true },
    { href: 'judge-scoring.html', th: 'ระบบกรรมการ', icon: 'clipboard-check', module: 'module_judges', more: true },
    { href: 'contact.html', th: 'ติดต่อสอบถาม', icon: 'phone', more: true },
    { href: 'admin/index.html', th: 'Admin Login', icon: 'lock', more: true }
  ];
  const CEREMONY = { href: 'award-ceremony.html', th: 'เวทีประกาศรางวัล', module: 'module_ceremony' };

  function renderNav(settings) {
    const el = document.getElementById('site-nav');
    if (!el) return;
    const current = location.pathname.split('/').pop() || 'index.html';
    const visible = (n) => !n.module || !settings || settings[n.module] !== false;
    const link = (n, cls) => `<li class="${cls || ''}"><a href="${BASE}${n.href}" ${n.href === current ? 'aria-current="page"' : ''}>${esc(n.th)}</a></li>`;
    const main = NAV.filter((n) => !n.more && visible(n));
    const more = NAV.filter((n) => n.more && visible(n));
    el.innerHTML = `<div class="container">
      <a class="brand" href="${BASE}index.html">${logoImg('', settings)}
        <span class="brand-text"><strong>${esc((settings && settings.eventName) || 'PK Christmas 2026')}</strong>
        <small>${esc((settings && settings.schoolName) || 'โรงเรียนพิทยาลงกรณ์พิทยาคม')}</small></span></a>
      <button class="nav-toggle" aria-label="เปิดเมนู" aria-expanded="false"><i data-lucide="menu"></i></button>
      <ul class="nav-links" id="nav-links">
        ${main.map((n) => link(n)).join('')}
        <li class="nav-more"><button type="button" aria-haspopup="true" aria-expanded="false">เพิ่มเติม <i data-lucide="chevron-down" style="width:16px;height:16px"></i></button>
          <ul class="nav-more-menu">${more.map((n) => link(n)).join('')}</ul></li>
        ${visible(CEREMONY) ? link(CEREMONY, 'nav-cta') : ''}
      </ul></div>`;
    const toggle = el.querySelector('.nav-toggle');
    toggle.addEventListener('click', () => {
      const open = document.body.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', open);
    });
    const moreEl = el.querySelector('.nav-more');
    moreEl.querySelector('button').addEventListener('click', (e) => {
      e.stopPropagation();
      const open = moreEl.classList.toggle('open');
      e.currentTarget.setAttribute('aria-expanded', open);
    });
    document.addEventListener('click', () => moreEl.classList.remove('open'));
    icons();
  }

  function renderFooter(settings) {
    const el = document.getElementById('site-footer');
    if (!el) return;
    const s = settings || {};
    const contact = [
      s.contactPhone && `<li><i data-lucide="phone" style="width:15px"></i> ${esc(s.contactPhone)}</li>`,
      s.contactEmail && `<li><i data-lucide="mail" style="width:15px"></i> ${esc(s.contactEmail)}</li>`,
      s.contactLine && `<li><i data-lucide="message-circle" style="width:15px"></i> LINE: ${esc(s.contactLine)}</li>`,
      safeUrl(s.contactFacebook) && `<li><a href="${esc(safeUrl(s.contactFacebook))}" target="_blank" rel="noopener">Facebook</a></li>`,
      safeUrl(s.schoolWebsite) && `<li><a href="${esc(safeUrl(s.schoolWebsite))}" target="_blank" rel="noopener">เว็บไซต์โรงเรียน</a></li>`
    ].filter(Boolean).join('') || '<li class="muted">ดูรายละเอียดที่หน้า <a href="' + BASE + 'contact.html">ติดต่อสอบถาม</a></li>';
    const verifyLink = s.module_certificates ? `<li><a href="${BASE}verify.html">ตรวจสอบเกียรติบัตร</a></li>` : '';
    el.innerHTML = `<div class="container"><div class="footer-grid">
      <div><div class="footer-brand">${logoImg('', s)}<div><strong>${esc(s.eventName || 'PK Christmas 2026')}</strong>
        <span class="display" style="font-style:italic">“${esc(s.slogan || 'Give love on Christmas Day')}”</span></div></div>
        <p>${esc(s.schoolName || 'โรงเรียนพิทยาลงกรณ์พิทยาคม')}</p></div>
      <div><h4>เมนูหลัก <span class="en" style="opacity:.7;font-size:.8rem">Menu</span></h4><ul>
        ${NAV.slice(0, 6).map((n) => `<li><a href="${BASE}${n.href}">${esc(n.th)}</a></li>`).join('')}</ul></div>
      <div><h4>ติดต่อ <span class="en" style="opacity:.7;font-size:.8rem">Contact</span></h4><ul>${contact}${verifyLink}</ul></div>
      </div><div class="footer-bottom">© 2026 ${esc(s.schoolName || 'โรงเรียนพิทยาลงกรณ์พิทยาคม')} · ${esc(s.eventName || 'PK Christmas 2026')}</div></div>`;
    icons();
  }

  function renderSetupBanner() {
    if (window.PKApi && PKApi.isConfigured()) return;
    const b = document.createElement('div');
    b.className = 'setup-banner';
    b.innerHTML = '<div class="container"><strong>โหมดติดตั้ง:</strong> ยังไม่ได้เชื่อมต่อฐานข้อมูล — ใส่ Web App URL ใน <code>assets/js/config.js</code> (ดู SETUP_GUIDE.md)</div>';
    document.body.prepend(b);
  }

  /* ---------------- Snow ---------------- */
  function startSnow() {
    if (reducedMotion || document.getElementById('snow-canvas')) return;
    const c = document.createElement('canvas');
    c.id = 'snow-canvas';
    c.setAttribute('aria-hidden', 'true');
    document.body.appendChild(c);
    const ctx = c.getContext('2d');
    let w, h, flakes, raf;
    const resize = () => {
      w = c.width = innerWidth; h = c.height = innerHeight;
      const n = Math.min(70, Math.round(w / 22));
      flakes = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, r: Math.random() * 2.4 + .8, s: Math.random() * .6 + .3, d: Math.random() * Math.PI * 2 }));
    };
    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const f of flakes) {
        f.y += f.s; f.d += .01; f.x += Math.sin(f.d) * .4;
        if (f.y > h + 5) { f.y = -5; f.x = Math.random() * w; }
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    resize(); tick();
    addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(raf); else tick(); });
  }

  function setupReveal() {
    const els = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    }), { threshold: .12 });
    els.forEach((e) => io.observe(e));
  }

  /** เรียกจากแต่ละหน้า หลังโหลด settings แล้ว */
  function applySettings(settings) {
    renderNav(settings);
    renderFooter(settings);
    if (settings && settings.animationEnabled === false) document.body.classList.add('no-animation');
    else startSnow();
    setupReveal();
  }

  /** โหลด settings สาธารณะ (ใช้ซ้ำทุกหน้าที่ไม่ได้ใช้ getHomeData) */
  async function loadSettings() {
    if (!window.PKApi || !PKApi.isConfigured()) return null;
    try { return await PKApi.get('getPublicSettings'); } catch (e) { return null; }
  }

  /* ---------------- Shared helpers (Phase 2) ---------------- */
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms || 250); }; };
  const param = (name) => new URLSearchParams(location.search).get(name);

  /** ปุ่มเลขหน้า: คืน HTML; ใช้คู่กับ bindPagination */
  const paginationHtml = (page, totalPages) => {
    if (totalPages <= 1) return '';
    const btn = (p, label, dis, cur) => `<button type="button" data-page="${p}" ${dis ? 'disabled' : ''} ${cur ? 'aria-current="page"' : ''} aria-label="หน้า ${p}">${label}</button>`;
    const out = [btn(page - 1, '‹', page <= 1)];
    for (let p = 1; p <= totalPages; p++) {
      if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) out.push(btn(p, p, false, p === page));
      else if (Math.abs(p - page) === 2) out.push('<span style="align-self:center">…</span>');
    }
    out.push(btn(page + 1, '›', page >= totalPages));
    return `<nav class="pagination" aria-label="เลือกหน้า">${out.join('')}</nav>`;
  };
  const bindPagination = (root, onPage) => root.querySelectorAll('.pagination [data-page]').forEach((b) =>
    b.addEventListener('click', () => { onPage(Number(b.dataset.page)); root.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' }); }));

  /** โครงสร้างโรงเรียนจาก API (cache ใน sessionStorage 10 นาที) — ห้าม Hardcode ห้องเรียนในหน้าเว็บ */
  async function structure() {
    const KEY = 'pk_structure_v1';
    try {
      const c = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (c && Date.now() - c.t < 600000) return c.d;
    } catch (e) { /* ignore */ }
    const d = await PKApi.get('getSchoolStructure');
    try { sessionStorage.setItem(KEY, JSON.stringify({ t: Date.now(), d })); } catch (e) { /* ignore */ }
    return d;
  }
  /** แปลงโครงสร้างเป็น lookup: grades[gradeId], rooms[classroomId], levels[educationLevelId] */
  const indexStructure = (levels) => {
    const idx = { levels: {}, grades: {}, rooms: {} };
    levels.forEach((l) => { idx.levels[l.educationLevelId] = l; l.grades.forEach((g) => { idx.grades[g.gradeId] = g; g.classrooms.forEach((c) => { idx.rooms[c.classroomId] = c; }); }); });
    return idx;
  };

  const REG_STATE = {
    open: { th: 'เปิดรับสมัคร', cls: 'open' }, upcoming: { th: 'เร็ว ๆ นี้', cls: 'upcoming' },
    closed: { th: 'ปิดรับสมัคร', cls: 'closed' }, not_scheduled: { th: 'รอกำหนดการ', cls: 'closed' }, full: { th: 'เต็มแล้ว', cls: 'full' }
  };
  /** สถานะรวมของรายการจากทุก Division */
  const compState = (comp) => {
    const ds = comp.divisions || [];
    const openDivs = ds.filter((d) => d.registrationState === 'open');
    if (openDivs.length) return openDivs.every((d) => d.remaining === 0) ? 'full' : 'open';
    if (ds.some((d) => d.registrationState === 'upcoming')) return 'upcoming';
    if (ds.length && ds.every((d) => d.registrationState === 'not_scheduled')) return 'not_scheduled';
    return 'closed';
  };
  const DECOS = ['trophy', 'gift', 'star', 'bell', 'snowman', 'tree'];
  const decoFor = (key) => { let h = 0; String(key || '').split('').forEach((ch) => { h = (h * 31 + ch.charCodeAt(0)) >>> 0; }); return DECOS[h % DECOS.length]; };
  const typeLabel = (t) => (t === 'team' ? 'ประเภททีม' : 'ประเภทเดี่ยว');

  /** หน้าที่ต้องเปิดโมดูลก่อน: คืน false และแสดงข้อความถ้าโมดูลปิด */
  const requireModule = (settings, key, container, label) => {
    if (settings && settings[key] === false) {
      container.innerHTML = stateBox('empty', `${label}ยังไม่เปิดให้บริการ`, 'ผู้จัดงานจะเปิดเมื่อถึงกำหนดการ ติดตามข่าวสารได้ที่หน้าแรก');
      icons();
      return false;
    }
    return true;
  };

  /** แสดง error พร้อมปุ่มลองใหม่ */
  const showError = (container, err, retry) => {
    const msg = err.code === 'CONFIG_MISSING' ? 'ระบบยังไม่ได้เชื่อมต่อฐานข้อมูล กรุณาให้ผู้ดูแลตั้งค่า API_URL' : err.message;
    container.innerHTML = stateBox('error', 'โหลดข้อมูลไม่สำเร็จ', msg, !!retry && err.code !== 'CONFIG_MISSING');
    const b = container.querySelector('[data-retry]');
    if (b) b.addEventListener('click', retry);
    icons();
  };

  window.PK = {
    BASE, esc, safeUrl, fmt, icons, toast, confirmDialog, modal, stateBox, logoImg, logoSrc, applySettings, loadSettings, reducedMotion,
    debounce, param, paginationHtml, bindPagination, structure, indexStructure, REG_STATE, compState, decoFor, typeLabel, requireModule, showError
  };

  document.addEventListener('DOMContentLoaded', () => {
    renderSetupBanner();
    renderNav(null);
    renderFooter(null);
    icons();
    const page = document.body.dataset.page;
    if (page && window.PKPages && PKPages[page]) PKPages[page]();
    else loadSettings().then(applySettings);
  });
})();
