/**
 * PK Christmas 2026 — home.js (หน้าแรก)
 * ดึงข้อมูลทั้งหมดจาก getHomeData ใน 1 Request: settings, สถิติ, ข่าว, สถานะงาน, กิจกรรมที่กำลังจะมาถึง
 */
window.PKPages = window.PKPages || {};
window.PKPages.home = function () {
  const { esc, fmt, safeUrl, icons, modal, stateBox, BASE } = window.PK;
  const $ = (id) => document.getElementById(id);
  let countdownTimer = null;

  const EVENT_LABELS = {
    registration: 'เปิดรับสมัคร', participants: 'ประกาศรายชื่อ', competition: 'การแข่งขัน',
    award: 'ประกาศรางวัล', special: 'กิจกรรมพิเศษ'
  };

  function renderHero(s) {
    document.title = `${s.eventName || 'PK Christmas 2026'} — ${s.schoolName || ''}`;
    $('hero-title').textContent = s.eventName || 'PK Christmas 2026';
    $('hero-slogan').textContent = `“${s.slogan || 'Give love on Christmas Day'}”`;
    $('hero-school').textContent = s.schoolName || 'โรงเรียนพิทยาลงกรณ์พิทยาคม';
    if (s.logoUrl) {
      const logo = $('hero-logo');
      logo.onerror = () => { logo.onerror = null; logo.src = BASE + (window.PK_CONFIG.LOGO_FALLBACK || ''); };
      logo.src = PK.logoSrc(s);
    }
    // แบนเนอร์: ใช้รูปที่แอดมินกำหนด (อัปโหลด/ลิงก์) หรือรูปเริ่มต้น · ปิดได้ด้วย showHeroBanner
    const banner = $('hero-banner'), bannerImg = $('hero-banner-img'), hero = document.querySelector('.hero');
    if (s.showHeroBanner === false) {
      banner.hidden = true; hero.classList.remove('has-banner');
    } else {
      const custom = safeUrl(s.heroImageUrl);
      if (custom && bannerImg.getAttribute('src') !== custom) {
        bannerImg.onerror = () => { bannerImg.onerror = null; bannerImg.src = BASE + 'assets/images/hero-banner.webp'; };  // ลิงก์เสีย → กลับไปรูปเริ่มต้น
        bannerImg.src = custom;
      }
      banner.hidden = false; hero.classList.add('has-banner');
    }
    if (s.welcomeMessage) { $('hero-welcome').textContent = s.welcomeMessage; $('hero-welcome').classList.remove('hidden'); }

    const dateEl = $('hero-date');
    if (s.eventStart) {
      dateEl.innerHTML = `<i data-lucide="calendar-heart"></i> ${esc(fmt.range(s.eventStart, s.eventEnd))}${s.eventVenue ? ' · ' + esc(s.eventVenue) : ''}`;
      dateEl.classList.remove('hidden');
      startCountdown(s.eventStart, s.eventEnd);
    } else {
      $('countdown').classList.add('hidden');
      $('cd-note').textContent = 'รอประกาศวันจัดงาน · Event date to be announced';
      $('cd-note').classList.remove('hidden');
    }
    document.querySelectorAll('[data-module]').forEach((el) => {
      if (s[el.dataset.module] === false) el.classList.add('hidden');
    });
  }

  function startCountdown(startIso, endIso) {
    const target = new Date(startIso).getTime();
    const end = endIso ? new Date(endIso).getTime() : target + 86400000;
    const box = $('countdown');
    const note = $('cd-note');
    const tick = () => {
      const now = Date.now();
      if (now >= target) {
        clearInterval(countdownTimer);
        box.classList.add('hidden');
        note.textContent = now <= end ? '🎄 งานกำลังดำเนินอยู่ · Happening now' : 'ขอบคุณที่ร่วมเฉลิมฉลองกับเรา · Thank you for celebrating with us';
        note.classList.remove('hidden');
        return;
      }
      let diff = Math.floor((target - now) / 1000);
      const d = Math.floor(diff / 86400); diff -= d * 86400;
      const h = Math.floor(diff / 3600); diff -= h * 3600;
      const m = Math.floor(diff / 60); const sec = diff - m * 60;
      box.innerHTML = [[d, 'วัน'], [h, 'ชั่วโมง'], [m, 'นาที'], [sec, 'วินาที']]
        .map(([v, l]) => `<div class="cd-box"><b>${String(v).padStart(2, '0')}</b><span>${l}</span></div>`).join('');
    };
    tick();
    countdownTimer = setInterval(tick, 1000);
  }

  function renderStatus(cs) {
    $('status-value').textContent = cs.labelTH;
    $('status-value-en').textContent = cs.labelEN || '';
    const list = $('now-list');
    if (!cs.happeningNow.length) {
      list.innerHTML = '<p class="muted" style="margin:0">ขณะนี้ยังไม่มีกิจกรรมที่กำลังดำเนินอยู่ ติดตามกำหนดการได้ที่ <a href="calendar.html">ปฏิทินกิจกรรม</a></p>';
      return;
    }
    list.innerHTML = cs.happeningNow.map((e) => `
      <div class="now-item"><span class="now-badge">NOW</span>
        <div><div class="title">${esc(e.title)}</div>
        <div class="meta">${esc(EVENT_LABELS[e.eventType] || '')} · ${esc(fmt.range(e.eventStart, e.eventEnd))}${e.location ? ' · ' + esc(e.location) : ''}</div></div></div>`).join('');
  }

  function renderStats(st) {
    const sec = $('stats-section');
    if (!st) { sec.classList.add('hidden'); return; }
    const items = [
      [st.totalCompetitions, 'รายการแข่งขันทั้งหมด', 'Competitions'],
      [st.openCompetitions, 'รายการที่เปิดรับสมัคร', 'Open for registration'],
      [st.individualParticipants, 'ผู้สมัครประเภทเดี่ยว', 'Individual entrants'],
      [st.teamCount, 'จำนวนทีม', `Teams · สมาชิก ${fmt.num(st.teamMembers)} คน`],
      [st.publishedResultCompetitions, 'รายการที่ประกาศผลแล้ว', 'Results published']
    ];
    $('stats-grid').innerHTML = items.map(([n, l, sub]) => `
      <div class="stat-card reveal"><div class="num" data-count="${Number(n) || 0}">0</div><div class="lbl">${esc(l)}</div><div class="sub en">${esc(sub)}</div></div>`).join('');
    animateCounts();
  }

  function animateCounts() {
    document.querySelectorAll('[data-count]').forEach((el) => {
      const target = Number(el.dataset.count);
      if (PK.reducedMotion || target === 0) { el.textContent = fmt.num(target); return; }
      const t0 = performance.now();
      const step = (t) => {
        const p = Math.min(1, (t - t0) / 1200);
        el.textContent = fmt.num(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  function renderNews(list) {
    const grid = $('news-grid');
    if (!list.length) {
      grid.innerHTML = `<div style="grid-column:1/-1">${stateBox('empty', 'ยังไม่มีข่าวประชาสัมพันธ์', 'ข่าวสารล่าสุดจะแสดงที่นี่เมื่อผู้จัดงานเผยแพร่')}</div>`;
      return;
    }
    grid.innerHTML = list.map((a) => {
      const img = safeUrl(a.imageUrl);
      return `<article class="card card-hover news-card reveal">
        <div class="news-cover">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<div class="ph"><img src="${BASE}assets/images/decor/gift.svg" alt=""></div>`}
          ${a.isPinned ? '<span class="badge badge-gold pin"><i data-lucide="pin" style="width:13px"></i> ปักหมุด</span>' : ''}</div>
        <div class="card-body">
          <div class="meta"><span class="badge badge-red">${esc(a.categoryLabel)}</span><span>${esc(fmt.date(a.publishStart))}</span></div>
          <h3>${esc(a.title)}</h3><p>${esc(a.description)}</p>
          <a class="more" href="news.html?id=${encodeURIComponent(a.announcementId)}">อ่านเพิ่มเติม <i data-lucide="arrow-right" style="width:16px"></i></a>
        </div></article>`;
    }).join('');
  }

  function renderUpcoming(events, colors) {
    const el = $('event-list');
    if (!events.length) {
      el.innerHTML = stateBox('empty', 'ยังไม่มีกิจกรรมที่กำลังจะมาถึง', 'กำหนดการจะแสดงเมื่อผู้จัดงานเพิ่มข้อมูลในระบบ');
      return;
    }
    el.innerHTML = events.map((e, i) => `
      <button type="button" class="event-row reveal" data-i="${i}" style="--ev-color:${esc(colors[e.eventType] || e.color || '#D4AF37')}">
        <div class="event-date"><div class="d">${esc(fmt.dayNum(e.eventStart))}</div><div class="m">${esc(fmt.monthShort(e.eventStart))}</div></div>
        <div><div class="title">${esc(e.title)}</div>
          <div class="meta"><span><i data-lucide="clock"></i>${esc(fmt.range(e.eventStart, e.eventEnd))}</span>
          ${e.location ? `<span><i data-lucide="map-pin"></i>${esc(e.location)}</span>` : ''}</div></div>
        <span class="badge" style="border-color:${esc(colors[e.eventType] || '#ccc')}">${esc(EVENT_LABELS[e.eventType] || 'กิจกรรม')}</span>
      </button>`).join('');
    el.querySelectorAll('.event-row').forEach((row) => row.addEventListener('click', () => {
      const e = events[Number(row.dataset.i)];
      modal(e.title, `<dl class="detail-list">
        <div><dt>ประเภท</dt><dd>${esc(EVENT_LABELS[e.eventType] || 'กิจกรรม')}</dd></div>
        <div><dt>วันเวลา</dt><dd>${esc(fmt.range(e.eventStart, e.eventEnd))}</dd></div>
        ${e.location ? `<div><dt>สถานที่</dt><dd>${esc(e.location)}</dd></div>` : ''}
        ${e.description ? `<div><dt>รายละเอียด</dt><dd>${esc(e.description)}</dd></div>` : ''}
        <div><dt>สถานะ</dt><dd>กำลังจะมาถึง</dd></div></dl>
        <p style="margin:18px 0 0"><a class="btn btn-outline btn-sm" href="calendar.html">ดูปฏิทินทั้งหมด</a></p>`);
    }));
  }

  function renderError(err) {
    const msg = err.code === 'CONFIG_MISSING'
      ? 'ระบบยังไม่ได้เชื่อมต่อฐานข้อมูล กรุณาให้ผู้ดูแลตั้งค่า API_URL'
      : err.message;
    ['news-grid', 'event-list'].forEach((id) => { $(id).innerHTML = `<div style="grid-column:1/-1">${stateBox('error', 'โหลดข้อมูลไม่สำเร็จ', msg, err.code !== 'CONFIG_MISSING')}</div>`; });
    $('stats-grid').innerHTML = '';
    $('status-value').textContent = '—';
    $('now-list').innerHTML = `<p class="muted" style="margin:0">${esc(msg)}</p>`;
    document.querySelectorAll('[data-retry]').forEach((b) => b.addEventListener('click', load));
    icons();
  }

  async function load() {
    try {
      const data = await PKApi.get('getHomeData');
      renderHero(data.settings);
      renderStatus(data.currentStatus);
      renderStats(data.statistics);
      renderNews(data.announcements);
      renderUpcoming(data.upcomingEvents, data.eventColors || {});
      PK.applySettings(data.settings);
    } catch (err) {
      renderError(err);
      PK.applySettings(null);
      $('cd-note').textContent = 'รอประกาศวันจัดงาน · Event date to be announced';
      $('cd-note').classList.remove('hidden');
      $('countdown').classList.add('hidden');
    }
    icons();
  }

  load();
};
