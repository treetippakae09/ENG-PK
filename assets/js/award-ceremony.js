/**
 * PK Christmas 2026 — award-ceremony.js (เวทีประกาศรางวัลออนไลน์)
 * ไม่ต้อง Login · การควบคุมเปลี่ยนเฉพาะการแสดงผลบนอุปกรณ์นี้ (ไม่แก้ผลในฐานข้อมูล)
 *
 * State (ข้อ 15.3):
 *  1 cover        หน้าปกรายการแข่งขันและช่วงชั้น
 *  2 award/hidden แสดงประเภทรางวัลโดยยังไม่เปิดเผยชื่อ
 *  3 award/revealed เปิดเผยชื่อพร้อม Animation (เมื่อกด Reveal เท่านั้น)
 *  4 รอคำสั่งถัดไป (อยู่ใน revealed จนกดถัดไป)
 *  5 summary      สรุปผลรางวัลทั้งหมดของช่วงชั้น
 *  6 cover ถัดไป  เปลี่ยนไปยังช่วงชั้น/รายการถัดไป · end เมื่อจบทั้งหมด
 * ปุ่ม/แป้น: Space = เปิดชื่อ/ถัดไป · → ถัดไป · ← ก่อนหน้า · H ซ่อนชื่อ · A แสดงทั้งหมด · R เริ่มใหม่ · M เสียง · N Animation · F เต็มจอ · Esc ออกเต็มจอ
 */
window.PKPages = window.PKPages || {};
window.PKPages['award-ceremony'] = function () {
  const { esc, safeUrl, fmt, icons, BASE } = PK;
  const FX = window.PKCeremonyFX;
  const root = document.getElementById('cer-root');
  const CACHE_KEY = 'pk_ceremony_cache_v1';
  const TOKEN_KEY = 'pk_ceremony_token';
  const GROUP_LABEL = { special: 'รางวัลพิเศษ', honorable: 'รางวัลชมเชย', 3: 'รองชนะเลิศอันดับ 2', 2: 'รองชนะเลิศอันดับ 1', 1: 'ชนะเลิศ' };
  const S = {
    data: null, fromCache: false, selected: [], order: null, useDivisionOrder: true,
    sound: true, animation: !PK.reducedMotion, showScore: true, showPhoto: true,
    steps: [], pos: 0, revealed: new Set(), suspenseTimer: null, idleTimer: null
  };

  /* ====================== data ====================== */
  function token() {
    const q = new URLSearchParams(location.search).get('ct');
    if (q) {
      try { sessionStorage.setItem(TOKEN_KEY, q); } catch (e) { /* ignore */ }
      history.replaceState(null, '', location.pathname);   // ไม่ทิ้ง Token ไว้ใน URL
      return q;
    }
    try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }
  function saveCache(data) { try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch (e) { /* ignore */ } }
  function readCache() { try { return JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null'); } catch (e) { return null; } }

  /** โหลดผลที่อนุญาตทั้งหมดครั้งเดียว + preload ภาพ เพื่อใช้งานต่อได้เมื่อเน็ตหลุด */
  async function load() {
    root.innerHTML = '<div class="cer-setup"><div class="skeleton" style="height:120px;margin-bottom:16px"></div><div class="skeleton" style="height:360px"></div></div>';
    try {
      const data = await PKApi.post('getCeremonyResults', { token: token() }, { auth: false });
      S.data = data; S.fromCache = false; saveCache(data);
    } catch (err) {
      const cached = readCache();
      if (cached && ['NETWORK_ERROR', 'TIMEOUT'].includes(err.code)) { S.data = cached; S.fromCache = true; }
      else { renderError(err); return; }
    }
    [BASE + 'assets/images/decor/trophy.svg', BASE + 'assets/images/decor/tree.svg', BASE + 'assets/images/decor/gift.svg', BASE + 'assets/images/decor/snowman.svg', BASE + 'assets/images/decor/bell.svg', logoSrc()]
      .concat(S.data.divisions.flatMap((d) => d.awards.flatMap((a) => a.winners.map((w) => w.photoUrl).filter(Boolean))))
      .forEach((src) => { const i = new Image(); i.src = src; });
    S.selected = S.data.divisions.map((d) => d.divisionId);
    autoStage();
  }

  /** เปิดหน้าเวทีแล้วพร้อมประกาศทันที — ไม่ต้องตั้งค่า (มีผลแล้ว → เข้าเวทีเลย · ยังไม่มี → ปุ่มประกาศรางวัลปุ่มเดียว) */
  function autoStage() {
    if (S.data.divisions.length) { S.selected = S.data.divisions.map((d) => d.divisionId); S.useDivisionOrder = true; start(true); }
    else renderReady();
  }

  function renderReady() {
    exitStage();
    document.body.classList.add('setup-mode');
    const d = S.data;
    root.innerHTML = `<div class="cer-setup cer-ready">
      <div class="hero-card"><img src="${BASE}assets/images/decor/trophy.svg" alt="" aria-hidden="true">
        <div><h1>เวทีประกาศรางวัล</h1><p class="en">LIVE AWARD CEREMONY · ${esc(d.event.eventName || 'PK Christmas 2026')}</p></div>
        <button class="btn btn-ghost-light btn-sm" id="reload" style="margin-left:auto"><i data-lucide="refresh-cw"></i> โหลดใหม่</button></div>
      <p class="watch-line" aria-live="polite"><span class="dot"></span> ตรวจหาผลอัตโนมัติทุก 15 วินาที — เมื่อมีผล หน้านี้จะเข้าสู่เวทีให้เอง</p>
      ${fashionPendingHtml(d) || `<div style="margin-top:20px">${PK.stateBox('empty', 'ยังไม่มีผลการประกวดชุด', 'รอกรรมการให้คะแนน แล้วกดประกาศรางวัลจากหน้านี้')}</div>`}
    </div>`;
    icons();
    root.querySelector('#reload').onclick = load;
    bindFashionPending();
  }

  const isFashion = (d) => !!d && d.displayMode === 'fashion_grade';
  /** ชื่อรายการบนเวที: ตัดวงเล็บ (เช่น "(1 ห้องส่งได้ไม่เกิน 2 ทีม)") ออก */
  const stageName = (n) => String(n || '').replace(/\s*[（(][^)）]*[)）]/g, ' ').replace(/\s+/g, ' ').trim();
  /** ป้ายบนเวที: การประกวดชุดไม่แสดงช่วงชั้น */
  const stageLabel = (d) => isFashion(d) ? esc(stageName(d.competitionNameTH)) : `${esc(stageName(d.competitionNameTH))} · <em>${esc(d.educationLevelNameTH)}</em>`;
  const logoSrc = () => safeUrl(S.data && S.data.event.logoUrl) || BASE + (window.PK_CONFIG.LOGO_PATH || 'assets/images/school-logo.png');

  function renderError(err) {
    document.body.classList.add('setup-mode');
    const tokenIssue = /CEREMONY_TOKEN/.test(err.code || '');
    root.innerHTML = `<div class="cer-setup">${PK.stateBox('error', tokenIssue ? 'ต้องเปิดผ่านลิงก์เฉพาะกิจ' : 'โหลดผลไม่สำเร็จ', err.message, !tokenIssue)}</div>`;
    const b = root.querySelector('[data-retry]'); if (b) b.onclick = load;
    icons();
  }

  /* ============ การประกวดชุดที่ยังไม่ขึ้นเวที: กดประกาศจากคะแนนตอนนี้ ============ */
  function fashionPendingHtml(d) {
    const list = d.fashionPending || [];
    if (!list.length) return '';
    const admin = d.stageAnnounceOpen !== false || !!(PKApi.Session && PKApi.Session.token);
    return `<section class="panel fz-pending"><div class="panel-head"><h2><i data-lucide="sparkles"></i> การประกวดชุด — รอประกาศรางวัล</h2></div><div class="panel-body">
      ${list.map((p) => `<div class="fzp-row">
        <div class="fzp-info"><b>${esc(stageName(p.competitionNameTH))}</b>${p.combined ? '' : ' — ' + esc(p.educationLevelNameTH)}
          <div class="fzp-meta">ให้คะแนนแล้ว ${esc(p.scoredContestants)}/${esc(p.contestantCount)} คน · กรรมการส่งคะแนนครบ ${esc(p.judgesSubmitted)}/${esc(p.judgesTotal)} คน${p.needsReview ? ' · ผลเดิมต้องคำนวณใหม่' : ''}</div></div>
        <button class="btn btn-gold" data-announce="${esc(p.divisionId)}" ${p.canAnnounce ? '' : 'disabled'}><i data-lucide="megaphone"></i> ${p.canAnnounce ? 'ประกาศรางวัลตอนนี้' : 'ยังไม่มีคะแนน'}</button></div>`).join('')}
      <p class="form-hint">ใช้คะแนนเฉลี่ยของกรรมการที่ให้คะแนนครบทุกเกณฑ์แล้ว ณ ตอนกด · คะแนนเท่ากันได้รางวัลร่วม · ประกาศ รองชนะเลิศอันดับ 2 → รองชนะเลิศอันดับ 1 → ชนะเลิศ${p0(list).combined ? ' · แข่งรวมทุกระดับชั้น' : ''}${admin ? '' : ' · <b>ต้องเข้าสู่ระบบแอดมิน</b> (ระบบจะถามเมื่อกดปุ่ม)'}</p></div></section>`;
  }

  const p0 = (list) => ({ combined: list.some((p) => p.combined) });

  async function adminLoginPrompt() {
    const r = await Swal.fire({ title: 'เข้าสู่ระบบแอดมิน', text: 'การประกาศรางวัลต้องใช้สิทธิ์ผู้ดูแลระบบ', confirmButtonColor: '#790D20', showCancelButton: true, confirmButtonText: 'เข้าสู่ระบบ', cancelButtonText: 'ยกเลิก',
      html: '<input id="lg-u" class="swal2-input" placeholder="ชื่อผู้ใช้" autocomplete="username"><input id="lg-p" type="password" class="swal2-input" placeholder="รหัสผ่าน" autocomplete="current-password">',
      preConfirm: async () => {
        try {
          const data = await PKApi.post('adminLogin', { username: document.getElementById('lg-u').value.trim(), password: document.getElementById('lg-p').value }, { auth: false });
          PKApi.Session.set(data.token, { admin: data.admin, expiresAt: data.expiresAt, mustChangePassword: data.mustChangePassword });
          return true;
        } catch (err) { Swal.showValidationMessage(err.message); return false; }
      } });
    return !!r.value;
  }

  function bindFashionPending() {
    root.querySelectorAll('[data-announce]').forEach((b) => b.onclick = async () => {
      const p = (S.data.fashionPending || []).find((x) => x.divisionId === b.dataset.announce);
      if (!p) return;
      // ไม่ถามรหัสแอดมิน — ถามเฉพาะเมื่อแอดมินปิดสวิตช์ "ประกาศได้โดยไม่ต้องใส่รหัส" ไว้
      const hasAdmin = !!(PKApi.Session && PKApi.Session.token);
      const ok = await Swal.fire({ icon: 'question', title: `ประกาศรางวัล${p.combined ? '' : ' ' + p.educationLevelNameTH}?`, confirmButtonColor: '#790D20', showCancelButton: true, confirmButtonText: 'ประกาศรางวัลตอนนี้', cancelButtonText: 'ยกเลิก',
        html: `ใช้คะแนนจากกรรมการที่ให้คะแนนแล้ว (ให้คะแนนแล้ว ${esc(p.scoredContestants)}/${esc(p.contestantCount)} คน · กรรมการส่งครบ ${esc(p.judgesSubmitted)}/${esc(p.judgesTotal)} คน)<br><small>คะแนนที่กรอกหลังจากนี้จะไม่ถูกนำมาคิด</small>` });
      if (!ok.isConfirmed) return;
      b.disabled = true;
      try {
        try {
          await PKApi.post('announceFashionFromStage', { divisionId: p.divisionId, token: token() }, { auth: false });
        } catch (e1) {
          if (e1.code === 'UNKNOWN_ACTION') {
            b.disabled = false;
            Swal.fire({ icon: 'warning', title: 'ระบบหลังบ้านยังเป็นเวอร์ชันเก่า', confirmButtonColor: '#790D20',
              html: 'Apps Script ยังไม่ได้อัปเดต จึงประกาศโดยไม่ใส่รหัสไม่ได้<br><small>วางโค้ด ALL_IN_ONE.gs ใหม่ → Deploy → Manage deployments → ✏️ → <b>New version</b> → Deploy</small>' });
            return;
          }
          if (e1.code !== 'UNAUTHORIZED') throw e1;
          // แอดมินปิดการประกาศโดยไม่ใส่รหัส → ใช้สิทธิ์แอดมิน
          if (!hasAdmin && !(await adminLoginPrompt())) { b.disabled = false; return; }
          await PKApi.post('announceFashionNow', { divisionId: p.divisionId });
        }
        if (!S.selected.includes(p.divisionId)) S.selected.push(p.divisionId);
        PK.toast('success', 'ผลพร้อมขึ้นเวทีแล้ว');
        await load();
      } catch (err) {
        b.disabled = false;
        if (/UNAUTHORIZED|SESSION|TOKEN/.test(err.code || '')) { PKApi.Session.clear(); Swal.fire({ icon: 'warning', title: 'กรุณาเข้าสู่ระบบแอดมินใหม่', text: err.message, confirmButtonColor: '#790D20' }); }
        else Swal.fire({ icon: 'error', title: 'ประกาศไม่สำเร็จ', text: err.message, confirmButtonColor: '#790D20' });
      }
    });
  }

  /* ====================== setup screen ====================== */
  function renderSetup() {
    exitStage();
    document.body.classList.add('setup-mode');
    const d = S.data;
    const first = d.divisions.find((x) => S.selected.includes(x.divisionId));
    if (!S.order) S.order = (first ? first.settings.announcementOrder : ['special', 'honorable', '3', '2', '1']).slice();
    if (S._initSettings !== true && first) {
      S.sound = first.settings.soundEnabled; S.animation = first.settings.animationEnabled && !PK.reducedMotion;
      S._initSettings = true;
    }
    const byComp = {};
    d.divisions.forEach((x) => { (byComp[x.competitionId] = byComp[x.competitionId] || { name: x.competitionNameTH, list: [] }).list.push(x); });
    root.innerHTML = `<div class="cer-setup">
      <div class="hero-card"><img src="${BASE}assets/images/decor/trophy.svg" alt="" aria-hidden="true">
        <div><h1>เวทีประกาศรางวัล</h1><p class="en">LIVE AWARD CEREMONY · ${esc(d.event.eventName || 'PK Christmas 2026')}</p>
        <p style="font-size:.85rem;margin-top:6px">${S.fromCache ? '⚠️ ออฟไลน์ — ใช้ชุดผลที่โหลดไว้เมื่อ ' : 'โหลดผลแล้วเมื่อ '}${esc(fmt.dateTime(d.loadedAt))} · ใช้งานต่อได้แม้อินเทอร์เน็ตขัดข้อง</p></div>
        <button class="btn btn-ghost-light btn-sm" id="reload" style="margin-left:auto"><i data-lucide="refresh-cw"></i> โหลดผลใหม่</button></div>

      <p class="watch-line" aria-live="polite"><span class="dot"></span> ตรวจหาผลใหม่อัตโนมัติทุก 15 วินาที — เมื่อกรรมการส่งคะแนนครบ ผลจะขึ้นในรายการนี้เอง</p>
      ${fashionPendingHtml(d)}
      ${!d.divisions.length ? `<div style="margin-top:20px">${PK.stateBox('empty', 'ยังไม่มีผลที่พร้อมประกาศ', 'รอกรรมการส่งคะแนนครบ ระบบจะเพิ่มผลให้อัตโนมัติ (หรือผู้ดูแลกด "เปิดให้เวทีประกาศรางวัล" ในเมนูจัดการผลการแข่งขัน)')}</div>` : `
      <section class="panel" style="margin-top:18px"><div class="panel-head"><h2>1. เลือกรายการและช่วงชั้นที่จะประกาศ</h2>
        <div class="toolbar"><button class="btn btn-sm btn-outline" id="selall">เลือกทั้งหมด</button><button class="btn btn-sm btn-outline" id="selnone">ล้าง</button></div></div>
        <div class="panel-body"><div class="div-pick">${Object.keys(byComp).map((cid) => byComp[cid].list.map((x) => `<label>
          <input type="checkbox" data-div="${esc(x.divisionId)}" ${S.selected.includes(x.divisionId) ? 'checked' : ''}>
          <span><b>${esc(x.competitionNameTH)}</b> — ${esc(x.educationLevelNameTH)}</span>
          <span class="meta">${x.awards.reduce((n, a) => n + a.winners.length, 0)} รางวัล · ${x.resultStatus === 'published' ? 'เผยแพร่แล้ว' : 'พร้อมประกาศ (ยังไม่เผยแพร่)'}${isFashion(x) ? ' · ประกาศเฉพาะระดับชั้น' : ''}</span></label>`).join('')).join('')}</div>
          <p class="form-hint">ประกาศตามลำดับในรายการนี้ · เลือกหลายช่วงชั้นเพื่อประกาศต่อเนื่อง (เช่น ม.ต้น แล้วต่อด้วย ม.ปลาย)</p></div></section>

      <section class="panel"><div class="panel-head"><h2>2. ลำดับการประกาศรางวัล</h2></div><div class="panel-body">
        <label class="inline-check" style="margin-bottom:10px"><input type="checkbox" id="useDiv" ${S.useDivisionOrder ? 'checked' : ''}> ใช้ลำดับที่ผู้ดูแลกำหนดของแต่ละช่วงชั้น</label>
        <ol class="order-list" id="orderList" ${S.useDivisionOrder ? 'style="opacity:.5;pointer-events:none"' : ''}>${S.order.map((g, i) => `<li><span>${esc(GROUP_LABEL[g])}</span>
          <button type="button" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="เลื่อนขึ้น">↑</button><button type="button" data-down="${i}" ${i === S.order.length - 1 ? 'disabled' : ''} aria-label="เลื่อนลง">↓</button></li>`).join('')}</ol>
        <p class="form-hint">ค่าเริ่มต้น: รางวัลชมเชย → อันดับ 3 → อันดับ 2 → อันดับ 1</p></div></section>

      <section class="panel"><div class="panel-head"><h2>3. การแสดงผล</h2></div><div class="panel-body"><div class="toggle-row">
        <label class="switch"><input type="checkbox" id="tSound" ${S.sound ? 'checked' : ''}><span class="track"></span><span>เสียง (Drum roll / ปรบมือ)</span></label>
        <label class="switch"><input type="checkbox" id="tAnim" ${S.animation ? 'checked' : ''}><span class="track"></span><span>Animation</span></label>
        <label class="switch"><input type="checkbox" id="tScore" ${S.showScore ? 'checked' : ''}><span class="track"></span><span>แสดงคะแนน (ถ้าผู้ดูแลอนุญาต)</span></label>
        <label class="switch"><input type="checkbox" id="tPhoto" ${S.showPhoto ? 'checked' : ''}><span class="track"></span><span>แสดงภาพผู้ได้รับรางวัล (ถ้ามี)</span></label>
      </div></div></section>

      <button class="btn btn-gold btn-lg btn-block" id="start"><i data-lucide="play"></i> Start Ceremony — เริ่มพิธีประกาศรางวัล</button>
      <section class="panel" style="margin-top:18px"><div class="panel-head"><h2>ปุ่มลัดแป้นพิมพ์</h2></div><div class="panel-body kbd-help">
        <div><kbd>Space</kbd>เปิดชื่อ / ถัดไป</div><div><kbd>→</kbd>รางวัลถัดไป</div><div><kbd>←</kbd>ย้อนกลับ</div><div><kbd>H</kbd>ซ่อนชื่อ</div>
        <div><kbd>A</kbd>แสดงผลทั้งหมด</div><div><kbd>R</kbd>เริ่มใหม่</div><div><kbd>M</kbd>เปิด/ปิดเสียง</div><div><kbd>N</kbd>เปิด/ปิด Animation</div>
        <div><kbd>F</kbd>เต็มจอ</div><div><kbd>Esc</kbd>ออกจากเต็มจอ / กลับหน้าตั้งค่า</div></div></section>`}
    </div>`;
    icons();
    const q = (s) => root.querySelector(s);
    q('#reload').onclick = () => { S.order = null; load(); };
    bindFashionPending();
    if (!d.divisions.length) return;
    root.querySelectorAll('[data-div]').forEach((cb) => cb.onchange = () => {
      S.selected = [...root.querySelectorAll('[data-div]:checked')].map((x) => x.dataset.div);
    });
    q('#selall').onclick = () => { S.selected = d.divisions.map((x) => x.divisionId); renderSetup(); };
    q('#selnone').onclick = () => { S.selected = []; renderSetup(); };
    q('#useDiv').onchange = (e) => { S.useDivisionOrder = e.target.checked; renderSetup(); };
    root.querySelectorAll('[data-up]').forEach((b) => b.onclick = () => { const i = +b.dataset.up; [S.order[i - 1], S.order[i]] = [S.order[i], S.order[i - 1]]; renderSetup(); });
    root.querySelectorAll('[data-down]').forEach((b) => b.onclick = () => { const i = +b.dataset.down; [S.order[i + 1], S.order[i]] = [S.order[i], S.order[i + 1]]; renderSetup(); });
    q('#tSound').onchange = (e) => { S.sound = e.target.checked; };
    q('#tAnim').onchange = (e) => { S.animation = e.target.checked; };
    q('#tScore').onchange = (e) => { S.showScore = e.target.checked; };
    q('#tPhoto').onchange = (e) => { S.showPhoto = e.target.checked; };
    q('#start').onclick = start;
  }

  /* ====================== steps ====================== */
  function buildSteps() {
    const steps = [];
    const divs = S.selected.map((id) => S.data.divisions.find((d) => d.divisionId === id)).filter(Boolean);
    divs.forEach((d, di) => {
      steps.push({ type: 'cover', d, divIndex: di });
      // การประกวดชุด: ประกาศ รองชนะเลิศอันดับ 2 → รองชนะเลิศอันดับ 1 → ชนะเลิศ
      const order = isFashion(d) ? ['3', '2', '1'] : S.useDivisionOrder ? d.settings.announcementOrder : S.order;
      const seen = new Set();
      order.forEach((g) => {
        d.awards.filter((a) => a.group === g).sort((a, b) => a.awardRank - b.awardRank).forEach((a) => {
          seen.add(a.awardTypeId);
          a.winners.forEach((w, i) => steps.push({ type: 'award', d, award: a, winner: w, index: i, count: a.winners.length }));
        });
      });
      // รางวัลที่ไม่อยู่ในลำดับ (ไม่ควรเกิด) ประกาศก่อนสรุป
      if (!isFashion(d)) d.awards.filter((a) => !seen.has(a.awardTypeId)).forEach((a) => a.winners.forEach((w, i) => steps.push({ type: 'award', d, award: a, winner: w, index: i, count: a.winners.length })));
      steps.push({ type: 'summary', d });
      if (d.scoreboard && d.scoreboard.rows.length) steps.push({ type: 'scores', d });
    });
    steps.push({ type: 'end' });
    return steps;
  }

  /* ====================== stage ====================== */
  function start(auto) {
    if (!S.selected.length) { Swal.fire({ icon: 'warning', title: 'กรุณาเลือกอย่างน้อย 1 ช่วงชั้น', confirmButtonColor: '#790D20' }); return; }
    if (auto !== true) { FX.unlock(); S.unlocked = true; }
    FX.setEnabled(S.sound);
    S.steps = buildSteps(); S.pos = 0; S.revealed = new Set();
    document.body.classList.remove('setup-mode');
    renderStageShell();
    goto(0);
    if (auto !== true) requestFullscreen();
  }

  function renderStageShell() {
    const ev = S.data.event;
    const snow = Array.from({ length: 22 }, (_, i) => `<b style="left:${(i * 47) % 100}%;animation-duration:${9 + (i % 7) * 1.7}s;animation-delay:-${(i * 1.3) % 12}s;opacity:${0.35 + (i % 5) * 0.12}"></b>`).join('');
    const stars = Array.from({ length: 26 }, (_, i) => `<i style="left:${(i * 37 + 11) % 100}%;top:${(i * 23 + 5) % 60}%;animation-delay:-${(i * 0.37) % 3}s"></i>`).join('');
    root.innerHTML = `<div class="stage-wrap" id="stageWrap">
      <div class="stage ${S.animation ? '' : 'no-anim'}" id="stage" role="region" aria-label="เวทีประกาศรางวัล" aria-live="polite">
        <div class="sky">${stars}</div><div class="floor"></div>
        <div class="spot l"></div><div class="spot r"></div><div class="spot c"></div>
        <div class="curtain left"></div><div class="curtain right"></div><div class="valance"></div>
        <header class="st-head"><img class="logo" src="${esc(logoSrc())}" alt="" onerror="this.onerror=null;this.src='${BASE}${window.PK_CONFIG.LOGO_FALLBACK}'">
          <div class="ev"><b>${esc(ev.eventName || 'PK Christmas 2026')}</b><span>“${esc(ev.slogan || 'Give love on Christmas Day')}”</span></div>
          <div class="live">LIVE AWARD CEREMONY</div></header>
        <div class="st-label" id="stLabel"></div>
        <main class="st-content" id="stContent"></main>
        <div class="sparkles" id="sparkles"></div>
        <img class="decor tree" src="${BASE}assets/images/decor/tree.svg" alt=""><img class="decor gift" src="${BASE}assets/images/decor/gift.svg" alt="">
        <img class="decor snowman" src="${BASE}assets/images/decor/snowman.svg" alt=""><img class="decor bell" src="${BASE}assets/images/decor/bell.svg" alt="">
        <div class="snowfall">${snow}</div>
        <div class="st-progress" id="stProgress" aria-hidden="true"></div>
        <canvas class="fireworks" id="fireworks"></canvas>
        <canvas class="confetti" id="confetti"></canvas>
      </div>
      <div class="cer-controls" id="controls" role="toolbar" aria-label="ปุ่มควบคุมเวที">
        <button id="cPrev" title="ย้อนกลับ (←)"><i data-lucide="chevron-left"></i><span class="lbl">ก่อนหน้า</span></button>
        <button id="cMain" class="primary"><i data-lucide="sparkles"></i><span id="cMainLbl">Reveal Winner</span></button>
        <button id="cNext" title="รางวัลถัดไป (→)"><span class="lbl">ถัดไป</span><i data-lucide="chevron-right"></i></button>
        <span class="sep"></span>
        <button id="cHide" title="ซ่อนชื่อ (H)"><i data-lucide="eye-off"></i><span class="lbl">ซ่อน</span></button>
        <button id="cAll" title="แสดงผลทั้งหมด (A)"><i data-lucide="layout-grid"></i><span class="lbl">ทั้งหมด</span></button>
        <button id="cRestart" title="เริ่มใหม่ (R)"><i data-lucide="rotate-ccw"></i><span class="lbl">เริ่มใหม่</span></button>
        ${S.steps.some((x) => x.type === 'scores') ? '<button id="cScores" title="คะแนนภาพรวม (S)"><i data-lucide="list-ordered"></i><span class="lbl">คะแนน</span></button>' : ''}
        <select id="cJump" aria-label="เปลี่ยนรายการ/ช่วงชั้น"></select>
        <span class="sep"></span>
        <button id="cSound" aria-pressed="${S.sound}" title="เสียง (M)"><i data-lucide="${S.sound ? 'volume-2' : 'volume-x'}"></i></button>
        <button id="cAnim" aria-pressed="${S.animation}" title="Animation (N)"><i data-lucide="wand-sparkles"></i></button>
        <button id="cFull" title="เต็มจอ (F)"><i data-lucide="maximize"></i></button>
        <button id="cSetup" title="ตั้งค่า"><i data-lucide="settings"></i></button>
      </div>
      <div class="cer-offline" id="netState"></div>
    </div>`;
    icons();
    const q = (s) => document.getElementById(s);
    q('cPrev').onclick = prev; q('cNext').onclick = next; q('cMain').onclick = primary;
    q('cHide').onclick = hide; q('cAll').onclick = showAll; q('cRestart').onclick = restart;
    q('cSound').onclick = toggleSound; q('cAnim').onclick = toggleAnim; q('cFull').onclick = toggleFullscreen;
    q('cSetup').onclick = () => { FX.stop(); renderSetup(); };
    if (q('cScores')) q('cScores').onclick = showScores;
    const jump = q('cJump');
    jump.innerHTML = S.steps.map((s, i) => s.type === 'cover' ? `<option value="${i}">${stageLabel(s.d).replace(/<[^>]+>/g, '')}</option>` : '').join('');
    jump.hidden = S.steps.filter((s) => s.type === 'cover').length < 2;
    jump.onchange = () => goto(+jump.value);
    updateNet();
  }

  function goto(i) {
    clearTimeout(S.suspenseTimer); S.suspenseTimer = null;
    const stage = document.getElementById('stage');
    if (!stage) return;
    stage.classList.remove('suspense');
    S.pos = Math.max(0, Math.min(S.steps.length - 1, i));
    FX.clearConfetti(document.getElementById('confetti'));
    FX.stopFireworks(document.getElementById('fireworks'));
    render(false);
  }

  /* ====================== render one step ====================== */
  const medalSvg = (g) => {
    const c = { 1: ['#FFF0C2', '#D4AF37', '#8A6A12'], 2: ['#FFFFFF', '#C9C9C9', '#7E7E7E'], 3: ['#F6D7B8', '#C98B4E', '#7A4318'], honorable: ['#FFD2DA', '#C41E3A', '#7A0E22'], special: ['#D8F5E5', '#2F8F5B', '#174D3B'] }[g] || ['#FFF0C2', '#D4AF37', '#8A6A12'];
    const label = g === 'honorable' ? '★' : g === 'special' ? '✦' : g;
    return `<svg viewBox="0 0 120 160" aria-hidden="true"><defs><linearGradient id="mg${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset=".55" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient></defs>
      <path d="M30 0 h22 l14 52 h-22z" fill="#C41E3A"/><path d="M90 0 h-22 l-14 52 h22z" fill="#9E1530"/>
      <circle cx="60" cy="100" r="50" fill="url(#mg${g})" stroke="${c[0]}" stroke-width="4"/><circle cx="60" cy="100" r="38" fill="none" stroke="${c[2]}" stroke-opacity=".5" stroke-width="2"/>
      <text x="60" y="117" text-anchor="middle" font-family="Playfair Display, serif" font-size="46" font-weight="700" fill="${c[2]}">${label}</text>
      <path d="M28 80 q10 -26 34 -30" stroke="#fff" stroke-opacity=".55" stroke-width="5" fill="none" stroke-linecap="round"/></svg>`;
  };

  function awardTitle(s) {
    return `<h2 class="aw-title">${esc(s.award.awardNameTH)}</h2>${s.award.awardNameEN ? `<div class="aw-en">${esc(s.award.awardNameEN)}</div>` : ''}${s.count > 1 ? `<div class="aw-count">รางวัลที่ ${s.index + 1} จาก ${s.count}</div>` : ''}`;
  }


  /** การประกวดชุด: ประกาศเฉพาะระดับชั้น ตัวอักษรใหญ่ + เอฟเฟกต์เต็มเวที */
  function fashionWinnerHtml(s) {
    const text = s.winner.headline || '—';
    const size = text.length <= 3 ? 'xl' : text.length <= 6 ? 'lg' : 'md';
    return `<div class="fz-win g-${esc(s.award.group)}">
      <div class="fz-rays" aria-hidden="true"></div>
      <div class="fz-ring" aria-hidden="true"></div><div class="fz-ring r2" aria-hidden="true"></div><div class="fz-ring r3" aria-hidden="true"></div>
      <div class="fz-grade ${size}" data-text="${esc(text)}">${esc(text)}</div>
      <div class="fz-caption">${s.winner.classroomName ? 'ระดับชั้น / ห้องเรียน' : 'ระดับชั้น'} · Grade Level</div>
    </div>`;
  }

  function winnerHtml(s) {
    if (isFashion(s.d)) return fashionWinnerHtml(s);
    const w = s.winner;
    const isTeam = !!w.teamName;
    const mainName = isTeam ? w.teamName : (w.members[0] || {}).name || '';
    const art = s.award.group === '1' ? `<img class="trophy" src="${BASE}assets/images/decor/trophy.svg" alt="">` : medalSvg(s.award.group);
    return `<div class="winner">
      <div class="win-art">${art}</div>
      ${S.showPhoto && w.photoUrl ? `<img class="win-photo" src="${esc(safeUrl(w.photoUrl))}" alt="">` : ''}
      <div class="win-text">
        ${w.contestantNumber ? `<div class="win-meta">หมายเลข ${esc(w.contestantNumber)}${w.country ? ' · ' + esc(w.country) : ''}</div>` : ''}
        <div class="win-name ${mainName.length > 22 ? 'long' : ''}">${esc(mainName)}</div>
        ${isTeam ? `<div class="win-members">${w.members.map((m) => `${esc(m.name)} <span>${esc(m.classroomName)}</span>`).join(' · ')}</div>` : `<div class="win-class">${esc((w.members[0] || {}).classroomName || '')}</div>`}
        ${S.showScore && typeof w.score === 'number' ? `<div class="win-score">${esc(w.score)} คะแนน</div>` : ''}
      </div></div>`;
  }

  function render(justRevealed) {
    const s = S.steps[S.pos];
    const stage = document.getElementById('stage');
    const content = document.getElementById('stContent');
    const label = document.getElementById('stLabel');
    stage.classList.remove('focus');
    stage.className = 'stage' + (S.animation ? '' : ' no-anim') + (isFashion(s.d) ? ' fashion' : '');
    label.style.visibility = s.type === 'end' ? 'hidden' : '';
    if (s.d) label.innerHTML = stageLabel(s.d);
    const mainLbl = document.getElementById('cMainLbl');
    let html = '';
    if (s.type === 'cover') {
      const multi = S.steps.filter((x) => x.type === 'cover').length > 1;
      html = `<div class="cv-kicker">${s.divIndex > 0 ? 'Next Category · ประกาศต่อ' : 'Live Award Ceremony'}</div>
        <img class="cv-trophy" src="${BASE}assets/images/decor/trophy.svg" alt="">
        <h1 class="cv-title">${esc(stageName(s.d.competitionNameTH))}</h1>${s.d.competitionNameEN ? `<div class="cv-sub">${esc(stageName(s.d.competitionNameEN))}</div>` : ''}
        ${isFashion(s.d) ? '' : `<div><span class="cv-level">${esc(s.d.educationLevelNameTH)}</span></div>`}
        <div class="cv-hint">${multi ? `ช่วงชั้นที่ ${s.divIndex + 1} · ` : ''}กด Space หรือ → เพื่อเริ่มประกาศรางวัล</div>`;
      mainLbl.textContent = 'Start Ceremony';
    } else if (s.type === 'award') {
      const shown = S.revealed.has(S.pos);
      if (!shown) {
        html = isFashion(s.d)
          ? `${awardTitle(s)}<div class="mystery fz-mystery"><b>ม.?</b><small>And the award goes to…</small></div>`
          : `${awardTitle(s)}<div class="mystery"><b>?</b><small>And the award goes to…</small></div>`;
        mainLbl.textContent = 'Reveal Winner';
      } else {
        stage.classList.add('focus');
        if (S.animation && justRevealed) stage.classList.add('anim', 'g-' + s.award.group);
        html = `${awardTitle(s)}${winnerHtml(s)}`;
        mainLbl.textContent = 'Next Award';
      }
    } else if (s.type === 'summary') {
      const ord = { 1: 0, 2: 1, 3: 2, honorable: 3, special: 4 };
      const cards = s.d.awards.filter((a) => !isFashion(s.d) || ['1', '2', '3'].includes(a.group)).sort((a, b) => ord[a.group] - ord[b.group]).flatMap((a) => a.winners.map((w) => {
        const m = { 1: 'm1', 2: 'm2', 3: 'm3', honorable: 'mh', special: 'ms' }[a.group];
        if (isFashion(s.d)) return `<div class="sum-card fz-sum ${a.group === '1' ? 'r1' : ''}"><div class="t"><span class="dot-medal ${m}"></span>${esc(a.awardNameTH)}</div><div class="fz-sum-grade">${esc(w.headline || '—')}</div></div>`;
        return `<div class="sum-card ${a.group === '1' ? 'r1' : ''}"><div class="t"><span class="dot-medal ${m}"></span>${esc(a.awardNameTH)}</div>
          <div class="n">${esc(w.teamName || (w.members[0] || {}).name || '')}</div><div class="c">${w.teamName ? esc(w.members.map((x) => x.name).join(', ')) : esc((w.members[0] || {}).classroomName || '')}</div></div>`;
      })).join('');
      html = `<h2 class="sum-title">สรุปผลรางวัล${isFashion(s.d) ? '' : ' · ' + esc(s.d.educationLevelNameTH)}</h2><div class="sum-grid">${cards}</div>`;
      mainLbl.textContent = S.steps[S.pos + 1] && S.steps[S.pos + 1].type === 'scores' ? 'คะแนนภาพรวม' : S.pos + 1 < S.steps.length - 1 ? 'ช่วงชั้นถัดไป' : 'ปิดพิธี';
    } else if (s.type === 'scores') {
      const sb = s.d.scoreboard;
      const fmtScore = (v) => (v === null || v === undefined ? '—' : (Math.round(v * 100) / 100).toLocaleString('th-TH', { maximumFractionDigits: 2 }));
      html = `<h2 class="sum-title">คะแนนภาพรวม</h2><div class="score-board"><table><thead><tr><th>อันดับ</th><th>หมายเลข</th><th>ชื่อ–นามสกุล</th><th>ชั้น/ห้อง</th><th>คะแนนเฉลี่ย${sb.maxScore ? ` <small>(เต็ม ${esc(sb.maxScore)})</small>` : ''}</th><th>รางวัล</th></tr></thead><tbody>
        ${sb.rows.map((r) => `<tr class="${r.rank && r.rank <= 3 ? 'top r' + r.rank : ''}"><td class="rk">${r.rank ? esc(r.rank) : '—'}</td><td>${esc(r.contestantNumber || '')}</td>
          <td class="nm">${esc(r.studentName)}${r.country ? ` <span>· ${esc(r.country)}</span>` : ''}</td><td>${esc(r.classroomName || r.gradeName)}</td>
          <td class="sc">${fmtScore(r.averageScore)}</td><td class="aw">${esc(r.awardNameTH || '')}</td></tr>`).join('')}</tbody></table></div>`;
      mainLbl.textContent = S.pos + 1 < S.steps.length - 1 ? 'ถัดไป' : 'ปิดพิธี';
    } else {
      html = `<img class="cv-trophy" src="${BASE}assets/images/decor/trophy.svg" alt=""><h1 class="end-title">ขอแสดงความยินดี</h1>
        <div class="cv-sub">กับผู้ได้รับรางวัลทุกท่าน</div><div class="cv-sub" style="margin-top:1.4cqw;font-style:italic">“${esc(S.data.event.slogan || 'Give love on Christmas Day')}”</div>`;
      mainLbl.textContent = 'จบพิธี';
    }
    content.innerHTML = html;
    // progress dots ของช่วงชั้นปัจจุบัน
    const prog = document.getElementById('stProgress');
    const di = s.d ? s.d.divisionId : null;
    const idxs = S.steps.map((x, i) => (x.d && x.d.divisionId === di && x.type === 'award' ? i : -1)).filter((i) => i >= 0);
    prog.innerHTML = idxs.map((i) => `<i class="${i === S.pos ? 'on' : S.revealed.has(i) ? 'done' : ''}"></i>`).join('');
    document.getElementById('cPrev').disabled = S.pos === 0;
    document.getElementById('cNext').disabled = S.pos >= S.steps.length - 1;
    const jump = document.getElementById('cJump');
    const coverIdx = S.steps.map((x, i) => (x.type === 'cover' ? i : -1)).filter((i) => i >= 0 && i <= S.pos).pop();
    if (coverIdx !== undefined) jump.value = String(coverIdx);
    if (justRevealed && S.animation && isFashion(s.d)) {
      // การประกวดชุด: พลุเต็มฟ้า + โปรยกระดาษทุกรางวัล (อันดับ 1 จัดเต็มที่สุด)
      const top = s.award.group === '1';
      FX.fireworks(document.getElementById('fireworks'), { bursts: top ? 16 : s.award.group === '2' || s.award.group === '3' ? 11 : 7, duration: top ? 7500 : 5500 });
      FX.confetti(document.getElementById('confetti'), { count: top ? 320 : 180 });
      sparkles(top ? 40 : 26);
    } else if (justRevealed && S.animation) {
      if (s.award.group === '1') FX.confetti(document.getElementById('confetti'));
      else if (s.award.group === '2' || s.award.group === '3') FX.confetti(document.getElementById('confetti'), { count: 90, colors: s.award.group === '2' ? ['#FFFFFF', '#C9C9C9', '#F5D28C'] : ['#F6D7B8', '#C98B4E', '#F5D28C'] });
      sparkles(s.award.group === 'honorable' || s.award.group === 'special' ? 26 : 14);
    }
  }

  function sparkles(n) {
    const box = document.getElementById('sparkles');
    if (!box) return;
    box.innerHTML = Array.from({ length: n }, () => `<i style="left:${18 + Math.random() * 64}%;top:${28 + Math.random() * 55}%;animation-delay:${Math.random() * 0.9}s"></i>`).join('');
    setTimeout(() => { if (box) box.innerHTML = ''; }, 2600);
  }

  /* ====================== actions ====================== */
  function reveal() {
    const s = S.steps[S.pos];
    if (s.type !== 'award' || S.revealed.has(S.pos)) return;
    const stage = document.getElementById('stage');
    if (S.suspenseTimer) { finishReveal(); return; }      // กดซ้ำระหว่างลุ้น = เปิดทันที
    const suspense = S.animation ? (S.sound ? 1700 : 700) : 0;
    if (!suspense) { finishReveal(); return; }
    stage.classList.add('suspense');
    FX.drumroll(suspense / 1000);
    S.suspenseTimer = setTimeout(finishReveal, suspense);
  }
  function finishReveal() {
    clearTimeout(S.suspenseTimer); S.suspenseTimer = null;
    const s = S.steps[S.pos];
    FX.stop();
    S.revealed.add(S.pos);
    render(true);
    FX.celebrate(s.award.group);
  }
  function firstGesture() {
    if (S.unlocked) return;
    S.unlocked = true; FX.unlock(); FX.setEnabled(S.sound); requestFullscreen();
  }
  function showScores() { const i = S.steps.findIndex((x) => x.type === 'scores'); if (i >= 0) { FX.stop(); goto(i); } }
  function primary() {
    firstGesture();
    const s = S.steps[S.pos];
    if (s.type === 'award' && !S.revealed.has(S.pos)) reveal();
    else next();
  }
  function next() {
    firstGesture();
    const s = S.steps[S.pos];
    if (s.type === 'award' && !S.revealed.has(S.pos)) { reveal(); return; }   // ไม่ข้ามผู้ชนะโดยไม่เปิดชื่อ
    if (S.pos < S.steps.length - 1) { FX.stop(); goto(S.pos + 1); }
  }
  function prev() { if (S.pos > 0) { FX.stop(); goto(S.pos - 1); } }
  function hide() { if (S.revealed.delete(S.pos)) { FX.stop(); goto(S.pos); } }
  function showAll() {
    const s = S.steps[S.pos];
    if (!s.d) return;
    const i = S.steps.findIndex((x) => x.type === 'summary' && x.d.divisionId === s.d.divisionId);
    S.steps.forEach((x, k) => { if (x.type === 'award' && x.d.divisionId === s.d.divisionId) S.revealed.add(k); });
    FX.stop(); goto(i);
  }
  async function restart() {
    const r = await Swal.fire({ title: 'เริ่มพิธีใหม่ตั้งแต่ต้น?', icon: 'question', showCancelButton: true, confirmButtonText: 'เริ่มใหม่', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20' });
    if (!r.isConfirmed) return;
    S.revealed = new Set(); FX.stop(); goto(0);
  }
  function toggleSound() {
    S.sound = !S.sound; FX.setEnabled(S.sound); if (S.sound) FX.unlock();
    const b = document.getElementById('cSound'); b.setAttribute('aria-pressed', S.sound); b.innerHTML = `<i data-lucide="${S.sound ? 'volume-2' : 'volume-x'}"></i>`; icons();
  }
  function toggleAnim() {
    S.animation = !S.animation;
    document.getElementById('cAnim').setAttribute('aria-pressed', S.animation);
    document.getElementById('stage').classList.toggle('no-anim', !S.animation);
    if (!S.animation) { FX.clearConfetti(document.getElementById('confetti')); FX.stopFireworks(document.getElementById('fireworks')); }
  }
  function requestFullscreen() {
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => { /* ผู้ใช้/เบราว์เซอร์ไม่อนุญาต */ });
  }
  function toggleFullscreen() { if (document.fullscreenElement) document.exitFullscreen(); else requestFullscreen(); }
  function exitStage() { FX.stop(); FX.stopFireworks(document.getElementById('fireworks')); clearTimeout(S.suspenseTimer); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }

  /* ====================== keyboard / idle / network ====================== */
  document.addEventListener('keydown', (e) => {
    if (!document.getElementById('stage') || document.querySelector('.swal2-container')) return;
    if (e.target.closest && e.target.closest('select, input, textarea')) return;
    const k = e.key;
    if (k === ' ' || k === 'Spacebar') { e.preventDefault(); primary(); }
    else if (k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); next(); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); prev(); }
    else if (k === 'f' || k === 'F') toggleFullscreen();
    else if (k === 'h' || k === 'H') hide();
    else if (k === 'a' || k === 'A') showAll();
    else if (k === 'r' || k === 'R') restart();
    else if (k === 'm' || k === 'M') toggleSound();
    else if (k === 'n' || k === 'N') toggleAnim();
    else if (k === 's' || k === 'S') showScores();
    showControls();
  });
  function showControls() {
    const c = document.getElementById('controls'), n = document.getElementById('netState');
    if (!c) return;
    c.classList.remove('hide'); if (n) n.classList.remove('hide');
    document.body.classList.remove('idle');
    clearTimeout(S.idleTimer);
    S.idleTimer = setTimeout(() => {
      if (c.matches(':hover') || document.activeElement === document.getElementById('cJump')) return showControls();
      c.classList.add('hide'); if (n) n.classList.add('hide'); document.body.classList.add('idle');
    }, 2800);
  }
  ['mousemove', 'touchstart', 'pointerdown'].forEach((ev) => document.addEventListener(ev, showControls, { passive: true }));
  function updateNet() {
    const n = document.getElementById('netState');
    if (!n) return;
    n.textContent = navigator.onLine === false ? '● ออฟไลน์ — ประกาศต่อได้ (ใช้ผลที่โหลดไว้)' : S.fromCache ? '● ใช้ผลที่โหลดไว้ล่วงหน้า' : `● โหลดผลแล้ว ${fmt.time(S.data.loadedAt)}`;
  }
  window.addEventListener('online', updateNet);
  window.addEventListener('offline', updateNet);
  document.addEventListener('fullscreenchange', () => { const b = document.getElementById('cFull'); if (b) { b.innerHTML = `<i data-lucide="${document.fullscreenElement ? 'minimize' : 'maximize'}"></i>`; icons(); } });

  document.body.classList.add('ceremony');
  /* ตรวจหาผลใหม่เป็นระยะ (เฉพาะหน้าเลือกรายการ — ไม่รบกวนตอนกำลังประกาศบนเวที) */
  const sig = (data) => (data ? data.divisions.map((x) => x.divisionId + ':' + x.resultStatus + ':' + x.awards.reduce((n, a) => n + a.winners.length, 0)).join('|')
    + '#' + (data.fashionPending || []).map((p) => p.divisionId + ':' + p.scoredContestants + ':' + p.judgesSubmitted + ':' + p.canAnnounce).join('|') : '');
  async function poll() {
    if (!document.body.classList.contains('setup-mode') || !S.data || S.fromCache || document.hidden) return;
    let data;
    try { data = await PKApi.post('getCeremonyResults', { token: token() }, { auth: false }); } catch (e) { return; }
    if (!document.body.classList.contains('setup-mode') || sig(data) === sig(S.data)) return;
    const known = new Set(S.data.divisions.map((x) => x.divisionId));
    const added = data.divisions.filter((x) => !known.has(x.divisionId));
    S.data = data; saveCache(data);
    S.selected = S.selected.filter((id) => data.divisions.some((x) => x.divisionId === id)).concat(added.map((x) => x.divisionId));
    if (root.querySelector('.cer-ready')) { autoStage(); return; }
    renderSetup();
    if (added.length) PK.toast('success', 'ผลพร้อมประกาศแล้ว: ' + added.map((x) => x.competitionNameTH + ' ' + x.educationLevelNameTH).join(', '));
  }
  setInterval(poll, 15000);
  load();
};
