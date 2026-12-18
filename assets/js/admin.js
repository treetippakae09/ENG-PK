/**
 * PK Christmas 2026 — admin.js
 * Admin Dashboard แบบ Single Page (hash routing)
 * Phase 1: ภาพรวม, ระดับชั้นและห้องเรียน, ตั้งค่าเว็บไซต์, ประวัติการแก้ไข, เปลี่ยนรหัสผ่าน, ออกจากระบบ
 * Phase 3: เมนูจัดการ (ข่าว ปฏิทิน รายการแข่งขัน ผู้สมัคร ผลการแข่งขัน) อยู่ในไฟล์ admin-*.js ที่ลงทะเบียนผ่าน PKAdmin.views
 * เมนูอื่นแสดงสถานะ Phase ที่จะพัฒนา (Backend จะตอบ NOT_IMPLEMENTED จนกว่าจะพัฒนา)
 */
(function () {
  const view = document.getElementById('view');
  const titleEl = document.getElementById('page-title');
  const Session = PKApi.Session;

  /* ---------------- Helpers ---------------- */
  const esc = (v) => String(v === null || v === undefined ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const icons = () => window.lucide && lucide.createIcons();
  const fmtDT = (iso) => {
    if (!iso) return '-';
    const d = new Date(iso);
    return isNaN(d) ? esc(iso) : new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' }).format(d);
  };
  const toLocalInput = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d).reduce((a, x) => (a[x.type] = x.value, a), {});
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  };
  const toast = (icon, title) => Swal.fire({ toast: true, position: 'top-end', icon, title, showConfirmButton: false, timer: 2500, timerProgressBar: true });
  const alertError = (err) => Swal.fire({ icon: 'error', title: 'ไม่สำเร็จ', text: err.message, confirmButtonColor: '#790D20' });
  const loading = () => { view.innerHTML = '<div class="kpi-grid">' + '<div class="skeleton" style="height:84px"></div>'.repeat(4) + '</div><div class="skeleton" style="height:320px"></div>'; };
  const errorState = (err, retry) => {
    view.innerHTML = `<div class="state-box error"><img src="../assets/images/decor/snowman.svg" alt=""><h3>โหลดข้อมูลไม่สำเร็จ</h3><p>${esc(err.message)}</p><button class="btn btn-outline btn-sm" id="retry"><i data-lucide="rotate-cw"></i> ลองใหม่</button></div>`;
    document.getElementById('retry').onclick = retry;
    icons();
  };
  const withBusy = async (btn, fn) => {
    if (btn.disabled) return;
    btn.disabled = true; btn.classList.add('is-loading');
    try { return await fn(); } finally { btn.disabled = false; btn.classList.remove('is-loading'); }
  };

  /** Drawer ด้านขวาสำหรับฟอร์มแก้ไข — คืน { el, body, close } */
  function drawer(title, html, opts) {
    opts = opts || {};
    const wrap = document.createElement('div');
    wrap.className = 'drawer-backdrop';
    wrap.innerHTML = `<aside class="drawer ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="drawer-head"><h2>${esc(title)}</h2><button type="button" class="modal-close" data-close aria-label="ปิด"><i data-lucide="x"></i></button></header>
      <div class="drawer-body">${html}</div>${opts.footer ? `<footer class="drawer-foot">${opts.footer}</footer>` : ''}</aside>`;
    let dirty = false;
    const close = async (force) => {
      if (dirty && force !== true) {
        const r = await Swal.fire({ title: 'ปิดโดยไม่บันทึก?', text: 'ข้อมูลที่แก้ไขจะหายไป', icon: 'warning', showCancelButton: true, confirmButtonText: 'ปิด', cancelButtonText: 'กลับไปแก้ไข', confirmButtonColor: '#790D20' });
        if (!r.isConfirmed) return;
      }
      wrap.remove(); document.removeEventListener('keydown', onKey);
    };
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.swal2-container')) close(); };
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
    wrap.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
    wrap.addEventListener('input', () => { dirty = true; });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(wrap);
    icons();
    return { el: wrap, body: wrap.querySelector('.drawer-body'), close, markClean: () => { dirty = false; } };
  }

  /** อ่านไฟล์เป็น base64 แล้วอัปโหลดผ่าน uploadImage — คืน URL */
  async function uploadFile(file, purpose) {
    if (!file) return '';
    if (file.size > 5 * 1024 * 1024) throw new Error('ไฟล์ต้องมีขนาดไม่เกิน 5 MB');
    const base64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(file); });
    const out = await PKApi.post('uploadImage', { purpose, fileName: file.name, mimeType: file.type, base64 });
    return out.url;
  }

  /** โครงสร้างโรงเรียน (รวม inactive) cache ต่อหน้า */
  let structureCache = null;
  async function adminStructure(force) {
    if (!structureCache || force) structureCache = await PKApi.post('getAdminStructure');
    return structureCache;
  }

  /** แสดง error ของ API (รวม data.errors หลายข้อ) */
  function showApiError(err) {
    const list = err.data && err.data.errors ? err.data.errors : null;
    return Swal.fire({ icon: 'error', title: 'ไม่สำเร็จ', confirmButtonColor: '#790D20',
      html: list ? `<ul style="text-align:left;margin:0;padding-left:20px">${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : esc(err.message) });
  }

  const dtLocal = (iso) => toLocalInput(iso);
  window.PKAdmin = { views: {}, esc, icons, fmtDT, toLocalInput, dtLocal, toast, alertError, showApiError, loading, errorState, withBusy, drawer, uploadFile, adminStructure,
    view: () => view, setTitle: (t) => { titleEl.textContent = t; } };

  /* ---------------- Guard ---------------- */
  if (!Session.token) { location.replace('index.html'); return; }
  document.addEventListener('pk:session-expired', () => { Session.clear(); location.replace('index.html?expired=1'); });

  /* ---------------- Menu (ข้อ 28) ---------------- */
  const MENU = [
    { group: 'Overview' },
    { id: 'overview', th: 'ภาพรวม Dashboard', icon: 'layout-dashboard' },
    { group: 'Content' },
    { id: 'announcements', th: 'จัดการข่าวประชาสัมพันธ์', icon: 'megaphone' },
    { id: 'calendar', th: 'จัดการปฏิทิน', icon: 'calendar-days' },
    { group: 'Competitions' },
    { id: 'competitions', th: 'จัดการรายการแข่งขัน', icon: 'trophy' },
    { id: 'registrations', th: 'จัดการผู้สมัคร', icon: 'users' },
    { id: 'results', th: 'จัดการผลการแข่งขัน', icon: 'medal' },
    { group: 'Fashion Show' },
    { id: 'fashion', th: 'World Culture Fashion Show', icon: 'sparkles' },
    { id: 'contestants', th: 'จัดการผู้เข้าประกวด', icon: 'contact' },
    { id: 'judges', th: 'จัดการกรรมการ', icon: 'gavel' },
    { id: 'criteria', th: 'จัดการเกณฑ์คะแนน', icon: 'list-checks' },
    { id: 'live-scores', th: 'ติดตามคะแนนสด', icon: 'activity' },
    { id: 'ranking', th: 'ประมวลผลและจัดอันดับ', icon: 'bar-chart-3' },
    { id: 'fashion-scores', th: 'คะแนนภาพรวม', icon: 'list-ordered' },
    { id: 'finalize', th: 'จัดอันดับและประกาศรางวัล', icon: 'megaphone' },
    { id: 'fashion-reset', th: 'ล้างคะแนนเริ่มใหม่', icon: 'eraser' },
    { group: 'Ceremony & Reports' },
    { id: 'ceremony', th: 'ตั้งค่าเวทีประกาศรางวัล', icon: 'award' },
    { id: 'reports', th: 'รายงานและส่งออกเอกสาร', icon: 'file-down' },
    { id: 'certificates', th: 'จัดการเกียรติบัตร', icon: 'scroll-text' },
    { group: 'System' },
    { id: 'structure', th: 'จัดการระดับชั้นและห้องเรียน', icon: 'school' },
    { id: 'settings', th: 'ตั้งค่าเว็บไซต์', icon: 'settings' },
    { id: 'logs', th: 'ประวัติการแก้ไข', icon: 'history' },
    { id: 'password', th: 'เปลี่ยนรหัสผ่าน', icon: 'key-round' },
    { id: 'logout', th: 'ออกจากระบบ', icon: 'log-out' }
  ];

  function renderMenu(active) {
    document.getElementById('sb-nav').innerHTML = MENU.map((m) => m.group
      ? `<li class="sb-group">${esc(m.group)}</li>`
      : `<li><a href="#${m.id}" class="${m.id === active ? 'active' : ''}"><i data-lucide="${m.icon}"></i><span>${esc(m.th)}</span>${m.phase ? `<span class="phase">P${m.phase}</span>` : ''}</a></li>`).join('');
    icons();
  }

  document.getElementById('sb-toggle').onclick = () => document.body.classList.toggle('sb-open');
  const info = Session.info();
  document.getElementById('who-name').textContent = (info.admin && info.admin.username) || '';

  /* ---------------- Router ---------------- */
  const VIEWS = { overview: viewOverview, structure: viewStructure, settings: viewSettings, logs: viewLogs };
  let chart = null;

  async function route() {
    const id = (location.hash || '#overview').slice(1);
    document.body.classList.remove('sb-open');
    if (id === 'logout') return logout();
    if (id === 'password') { renderMenu(id); openPasswordDialog(false); return; }
    const item = MENU.find((m) => m.id === id) || MENU[1];
    renderMenu(item.id);
    titleEl.textContent = item.th;
    document.title = item.th + ' — Admin · PK Christmas 2026';
    if (chart) { chart.destroy(); chart = null; }
    if (VIEWS[item.id]) return VIEWS[item.id]();
    if (window.PKAdmin.views[item.id]) return window.PKAdmin.views[item.id]();
    viewPlanned(item);
  }
  window.addEventListener('hashchange', route);

  function viewPlanned(item) {
    view.innerHTML = `<div class="state-box" style="max-width:640px;margin:20px auto">
      <img src="../assets/images/decor/gift.svg" alt=""><h3>${esc(item.th)}</h3>
      <p>เมนูนี้จะพัฒนาใน <strong>Phase ${item.phase}</strong> โดยใช้โครงสร้างฐานข้อมูลและชื่อ API ที่กำหนดไว้แล้ว (ดู API_DOCUMENTATION.md)</p>
      <a class="btn btn-outline btn-sm" href="#overview">กลับภาพรวม</a></div>`;
    icons();
  }

  /* ---------------- Overview ---------------- */
  async function viewOverview() {
    loading();
    let d;
    try { d = await PKApi.post('getAdminDashboard'); } catch (err) { return errorState(err, viewOverview); }
    const s = d.statistics, c = d.counts, sys = d.system;
    const kpi = (icon, cls, v, l) => `<div class="kpi"><span class="ic ${cls}"><i data-lucide="${icon}"></i></span><div><div class="v">${Number(v || 0).toLocaleString('th-TH')}</div><div class="l">${esc(l)}</div></div></div>`;
    const check = (ok, text) => `<li><i data-lucide="${ok ? 'check-circle-2' : 'alert-circle'}" style="color:${ok ? 'var(--success)' : 'var(--warning)'}"></i>${esc(text)}</li>`;
    view.innerHTML = `
      ${info.mustChangePassword ? `<div class="alert alert-warn"><i data-lucide="shield-alert"></i><div><strong>กรุณาเปลี่ยนรหัสผ่านเริ่มต้น</strong> ก่อนเปิดใช้งานจริง ระบบจะไม่อนุญาตให้แก้ไขข้อมูลจนกว่าจะเปลี่ยนรหัสผ่าน <a href="#password">เปลี่ยนรหัสผ่าน</a></div></div>` : ''}
      <div class="kpi-grid">
        ${kpi('trophy', '', c.competitionsAll, 'รายการแข่งขัน (ไม่รวม Archive)')}
        ${kpi('door-open', 'green', s.openCompetitions, 'รายการที่เปิดรับสมัคร')}
        ${kpi('user', 'blue', s.individualParticipants, 'ผู้สมัครประเภทเดี่ยว')}
        ${kpi('users', 'gold', s.teamCount, 'จำนวนทีม')}
        ${kpi('clipboard-list', '', c.registrations, 'ใบสมัครทั้งหมด')}
        ${kpi('medal', 'gold', s.publishedResultDivisions, 'ผลที่เผยแพร่ (ช่วงชั้น)')}
        ${kpi('gavel', 'blue', c.judges, 'กรรมการ (ใช้งาน)')}
        ${kpi('sparkles', 'green', c.fashionContestants, 'ผู้เข้าประกวด Fashion Show')}
      </div>
      <div class="grid-2">
        <section class="panel"><div class="panel-head"><h2>สถานะใบสมัคร</h2></div>
          <div class="panel-body">${c.registrations ? '<canvas id="reg-chart" height="220" aria-label="กราฟสถานะใบสมัคร"></canvas>' : '<p class="muted">ยังไม่มีใบสมัคร</p>'}</div></section>
        <section class="panel"><div class="panel-head"><h2>ความพร้อมของระบบ</h2></div>
          <div class="panel-body"><ul class="check-list">
            ${check(sys.initialized, sys.initialized ? 'ฐานข้อมูลพร้อม (' + 'Schema v' + sys.schemaVersion + ')' : 'ขาดชีต: ' + sys.missingSheets.join(', '))}
            ${check(sys.storageReady, sys.storageReady ? 'Google Drive Storage พร้อม' : 'ยังไม่ได้รัน setupStorage()')}
            ${check(!info.mustChangePassword, info.mustChangePassword ? 'ยังใช้รหัสผ่านเริ่มต้น' : 'เปลี่ยนรหัสผ่านแล้ว')}
            ${check(c.classrooms > 0, 'ห้องเรียนที่ใช้งาน ' + c.classrooms + ' ห้อง / ' + c.grades + ' ระดับชั้น')}
            ${check(c.competitionsAll > 0, c.competitionsAll ? 'มีรายการแข่งขันแล้ว ' + c.competitionsAll + ' รายการ (ร่าง ' + c.competitionsDraft + ')' : 'ยังไม่มีรายการแข่งขัน — เพิ่มได้ที่เมนู "จัดการรายการแข่งขัน"')}
            ${check(!c.registrationsByStatus.pending, c.registrationsByStatus.pending ? 'ใบสมัครรอตรวจสอบ ' + c.registrationsByStatus.pending + ' ใบ' : 'ไม่มีใบสมัครค้างตรวจสอบ')}
          </ul></div></section>
      </div>
      <section class="panel"><div class="panel-head"><h2>กิจกรรมล่าสุด</h2><a class="btn btn-sm btn-outline" href="#logs">ดูทั้งหมด</a></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>เวลา</th><th>ผู้ดำเนินการ</th><th>การกระทำ</th><th>ข้อมูล</th></tr></thead>
        <tbody>${d.recentLogs.map((l) => `<tr><td>${fmtDT(l.timestamp)}</td><td>${esc(l.actorType)}</td><td><code>${esc(l.action)}</code></td><td>${esc(l.targetType)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">ยังไม่มีประวัติ</td></tr>'}</tbody></table></div></section>`;
    icons();
    const cv = document.getElementById('reg-chart');
    if (cv && window.Chart) {
      const b = c.registrationsByStatus;
      chart = new Chart(cv, {
        type: 'doughnut',
        data: { labels: ['รอตรวจสอบ', 'ยืนยันแล้ว', 'ต้องแก้ไข', 'ยกเลิก'],
          datasets: [{ data: [b.pending, b.confirmed, b.needs_fix, b.cancelled], backgroundColor: ['#D4AF37', '#1E7B4F', '#C41E3A', '#9E9E9E'], borderWidth: 2 }] },
        options: { plugins: { legend: { position: 'bottom', labels: { font: { family: 'Prompt' } } } }, cutout: '62%' }
      });
    }
  }

  /* ---------------- Structure (ข้อ 5) ---------------- */
  async function viewStructure() {
    loading();
    let levels;
    try { levels = await PKApi.post('getAdminStructure'); } catch (err) { return errorState(err, viewStructure); }
    view.innerHTML = `<div class="alert alert-info"><i data-lucide="info"></i><div>ข้อมูลนี้ใช้กับทุก Dropdown/Filter ในเว็บไซต์ การปิดใช้งานจะไม่ลบข้อมูลเดิม (ผู้สมัครและคะแนนที่อ้างอิงยังคงอยู่)</div></div>` +
      levels.map((lv) => `
      <section class="level-block">
        <div class="level-head"><h3>${esc(lv.nameTH)} <span class="en muted" style="font-size:.85rem">${esc(lv.nameEN)}</span></h3>
          <button class="btn btn-sm btn-outline" data-add-grade="${esc(lv.educationLevelId)}"><i data-lucide="plus"></i> เพิ่มระดับชั้น</button></div>
        ${lv.grades.map((g) => `
          <div class="grade-row">
            <div class="grade-name ${g.status === 'inactive' ? 'muted' : ''}">${esc(g.gradeName)} ${g.status === 'inactive' ? '<span class="badge badge-gray">ปิด</span>' : ''}</div>
            <div class="room-chips">${g.classrooms.map((r) => `
              <span class="room-chip ${r.status === 'inactive' ? 'inactive' : ''}">${esc(r.classroomName)}
                <button title="แก้ไขชื่อห้อง" data-edit-room='${esc(JSON.stringify(r))}'><i data-lucide="pencil"></i></button>
                <button title="${r.status === 'inactive' ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}" data-toggle-room='${esc(JSON.stringify(r))}'><i data-lucide="${r.status === 'inactive' ? 'eye' : 'eye-off'}"></i></button>
              </span>`).join('') || '<span class="muted">ยังไม่มีห้องเรียน</span>'}</div>
            <div class="toolbar">
              <button class="btn btn-sm btn-primary" data-add-room='${esc(JSON.stringify({ gradeId: g.gradeId, gradeName: g.gradeName, count: g.classrooms.length }))}'><i data-lucide="plus"></i> ห้อง</button>
              <button class="btn btn-sm btn-outline" data-edit-grade='${esc(JSON.stringify(g))}'><i data-lucide="pencil"></i></button>
            </div>
          </div>`).join('')}
      </section>`).join('');
    icons();

    const save = async (action, item) => {
      try { await PKApi.post(action, { items: [item] }); toast('success', 'บันทึกแล้ว'); viewStructure(); }
      catch (err) { alertError(err); }
    };
    view.querySelectorAll('[data-add-room]').forEach((b) => b.onclick = async () => {
      const g = JSON.parse(b.dataset.addRoom);
      const next = g.count + 1;
      const { value } = await Swal.fire({ title: 'เพิ่มห้องเรียน ' + g.gradeName, input: 'text', inputValue: `${g.gradeName}/${next}`,
        inputLabel: 'ชื่อห้องเรียน', showCancelButton: true, confirmButtonText: 'เพิ่ม', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20',
        inputValidator: (v) => !v.trim() && 'กรุณากรอกชื่อห้อง' });
      if (value) save('updateClassrooms', { gradeId: g.gradeId, classroomName: value.trim(), roomNumber: next, sortOrder: next, status: 'active' });
    });
    view.querySelectorAll('[data-edit-room]').forEach((b) => b.onclick = async () => {
      const r = JSON.parse(b.dataset.editRoom);
      const { value } = await Swal.fire({ title: 'แก้ไขชื่อห้องเรียน', input: 'text', inputValue: r.classroomName, showCancelButton: true,
        confirmButtonText: 'บันทึก', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20', inputValidator: (v) => !v.trim() && 'กรุณากรอกชื่อห้อง' });
      if (value && value.trim() !== r.classroomName) save('updateClassrooms', Object.assign({}, r, { classroomName: value.trim() }));
    });
    view.querySelectorAll('[data-toggle-room]').forEach((b) => b.onclick = async () => {
      const r = JSON.parse(b.dataset.toggleRoom);
      const to = r.status === 'inactive' ? 'active' : 'inactive';
      const ok = await Swal.fire({ title: (to === 'inactive' ? 'ปิดใช้งาน ' : 'เปิดใช้งาน ') + r.classroomName + '?',
        text: to === 'inactive' ? 'ห้องนี้จะไม่แสดงในแบบฟอร์มสมัคร แต่ข้อมูลเดิมยังอยู่ครบ' : '', icon: 'question',
        showCancelButton: true, confirmButtonText: 'ยืนยัน', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20' });
      if (ok.isConfirmed) save('updateClassrooms', Object.assign({}, r, { status: to }));
    });
    view.querySelectorAll('[data-add-grade]').forEach((b) => b.onclick = async () => {
      const { value } = await Swal.fire({ title: 'เพิ่มระดับชั้น', input: 'text', inputPlaceholder: 'เช่น ม.7', showCancelButton: true,
        confirmButtonText: 'เพิ่ม', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20', inputValidator: (v) => !v.trim() && 'กรุณากรอกชื่อระดับชั้น' });
      if (value) save('updateGradeLevels', { educationLevelId: b.dataset.addGrade, gradeName: value.trim(), sortOrder: 99, status: 'active' });
    });
    view.querySelectorAll('[data-edit-grade]').forEach((b) => b.onclick = async () => {
      const g = JSON.parse(b.dataset.editGrade);
      const { value } = await Swal.fire({
        title: 'แก้ไขระดับชั้น',
        html: `<input id="sw-name" class="swal2-input" value="${esc(g.gradeName)}" aria-label="ชื่อระดับชั้น">
               <label style="display:flex;gap:8px;justify-content:center;align-items:center;margin-top:10px"><input type="checkbox" id="sw-active" ${g.status !== 'inactive' ? 'checked' : ''}> เปิดใช้งาน</label>`,
        showCancelButton: true, confirmButtonText: 'บันทึก', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20',
        preConfirm: () => {
          const n = document.getElementById('sw-name').value.trim();
          if (!n) { Swal.showValidationMessage('กรุณากรอกชื่อระดับชั้น'); return false; }
          return { gradeName: n, status: document.getElementById('sw-active').checked ? 'active' : 'inactive' };
        }
      });
      if (value) save('updateGradeLevels', Object.assign({}, g, value));
    });
  }

  /* ---------------- Settings (ข้อ 29) ---------------- */
  const SETTING_GROUPS = [
    ['ข้อมูลงาน', ['eventName', 'slogan', 'schoolName', 'schoolNameEN', 'eventStart', 'eventEnd', 'eventVenue', 'welcomeMessage', 'statusOverride']],
    ['ภาพและโลโก้', ['logoUrl', 'heroImageUrl', 'showHeroBanner']],
    ['ข้อมูลติดต่อ', ['contactPhone', 'contactEmail', 'contactLine', 'contactFacebook', 'schoolWebsite', 'contactAddress']],
    ['เปิด/ปิดโมดูล', ['module_news', 'module_calendar', 'module_competitions', 'module_registration', 'module_participants', 'module_results', 'module_ceremony', 'module_fashionShow', 'module_judges', 'module_certificates']],
    ['การแสดงผลและความเป็นส่วนตัว (PDPA)', ['animationEnabled', 'soundEnabled', 'showStatistics', 'participantDisclosure', 'showScoresPublic', 'registrationAutoConfirm']],
    ['ระบบกรรมการและเวทีประกาศรางวัล', ['judgeMode', 'ceremonyAccessMode', 'ceremonyDefaultOrder', 'fashionStageDisplay', 'ceremonyFashionOnly', 'fashionStageScoreboard']]
  ];
  const IMAGE_SETTINGS = {
    logoUrl: { def: '../assets/images/school-logo.png', hint: 'PNG พื้นหลังโปร่งใส แนะนำ 512×512 px ขึ้นไป · ไม่เกิน 5 MB · ใช้ทั้งเมนู ส่วนท้าย หน้า Login เวทีประกาศรางวัล และเอกสาร' },
    heroImageUrl: { def: '../assets/images/hero-banner.webp', wide: true, hint: 'แนวนอน อัตราส่วนประมาณ 3:1 เช่น 2000×667 px · JPG/PNG/WebP ไม่เกิน 5 MB · ลิงก์ต้องขึ้นต้นด้วย https:// และเปิดดูได้แบบสาธารณะ' }
  };
  const SELECT_LABELS = {
    full: 'แสดงชื่อ–นามสกุลเต็ม', initial: 'ชื่อ + อักษรย่อนามสกุล', hidden: 'ไม่เปิดเผยรายชื่อ',
    secure: 'Secure Link (แนะนำ)', simple: 'Simple (เลือกชื่ออย่างเดียว)',
    public: 'Public — แสดงผลที่ Ceremony Ready', token: 'Token — ต้องใช้ลิงก์เฉพาะกิจ',
    grade: 'เฉพาะระดับชั้น (เช่น ม.5)', classroom: 'ระดับชั้น/ห้อง (เช่น ม.5/3)'
  };

  async function viewSettings() {
    loading();
    let d;
    try { d = await PKApi.post('getAdminSettings'); } catch (err) { return errorState(err, viewSettings); }
    const defs = {}; d.definitions.forEach((x) => defs[x.key] = x);
    const v = d.values;
    const field = (key) => {
      const def = defs[key]; if (!def) return '';
      const id = 'set-' + key;
      if (def.type === 'bool') {
        return `<div class="form-group"><label class="switch"><input type="checkbox" id="${id}" name="${key}" ${v[key] ? 'checked' : ''}><span class="track"></span><span>${esc(def.description)}</span></label></div>`;
      }
      if (IMAGE_SETTINGS[key]) {
        const im = IMAGE_SETTINGS[key];
        const cur = v[key] || '';
        return `<div class="form-group full img-setting" data-img="${key}"><label class="form-label" for="${id}">${esc(def.description)}</label>
          <div class="img-setting-box ${im.wide ? 'wide' : ''}"><img class="img-setting-pv" src="${esc(cur ? (/^assets\//.test(cur) ? '../' + cur : cur) : im.def)}" alt="ตัวอย่าง" onerror="this.onerror=null;this.src='${im.def}'">
          <div class="img-setting-ctl"><input class="form-control" type="text" id="${id}" name="${key}" value="${esc(cur)}" placeholder="วางลิงก์ภาพ https://... หรือเว้นว่างเพื่อใช้ค่าเริ่มต้น">
            <div class="toolbar"><label class="btn btn-sm btn-primary"><i data-lucide="upload"></i> อัปโหลดรูปใหม่<input type="file" accept="image/png,image/jpeg,image/webp" data-upload-setting="${key}" hidden></label>
              <button type="button" class="btn btn-sm btn-outline" data-reset-setting="${key}"><i data-lucide="rotate-ccw"></i> ใช้ค่าเริ่มต้น</button></div>
            <div class="form-hint">${im.hint}</div></div></div></div>`;
      }
      let input;
      if (def.type === 'textarea') input = `<textarea class="form-control" id="${id}" name="${key}">${esc(v[key])}</textarea>`;
      else if (def.type === 'datetime') input = `<input class="form-control" type="datetime-local" id="${id}" name="${key}" value="${esc(toLocalInput(v[key]))}">`;
      else if (def.type.indexOf('select:') === 0) {
        input = `<select class="form-control" id="${id}" name="${key}">${def.type.slice(7).split(',').map((o) => `<option value="${o}" ${v[key] === o ? 'selected' : ''}>${esc(SELECT_LABELS[o] || o)}</option>`).join('')}</select>`;
      } else input = `<input class="form-control" type="${def.type === 'url' ? 'url' : 'text'}" id="${id}" name="${key}" value="${esc(v[key])}" ${def.type === 'url' ? 'placeholder="https://"' : ''}>`;
      return `<div class="form-group ${def.type === 'textarea' ? 'full' : ''}"><label class="form-label" for="${id}">${esc(def.description)}</label>${input}
        ${key === 'judgeMode' && v[key] === 'simple' ? '<div class="form-hint" style="color:var(--danger)">โหมด Simple ไม่สามารถยืนยันตัวบุคคลหรือป้องกันการสวมสิทธิ์ได้ ใช้เฉพาะเมื่อครูควบคุมอุปกรณ์เอง</div>' : ''}
      </div>`;
    };
    view.innerHTML = `<form class="panel" id="settings-form" novalidate><div class="panel-body"><div class="settings-form">
      ${SETTING_GROUPS.map(([t, keys]) => `<div class="settings-section-title">${esc(t)}</div>${keys.map(field).join('')}`).join('')}
      </div></div><div class="sticky-actions"><button type="button" class="btn btn-outline" id="reset-btn">ยกเลิกการแก้ไข</button>
      <button class="btn btn-primary" id="save-btn"><i data-lucide="save"></i> บันทึกการตั้งค่า</button></div></form>`;
    icons();
    const form = document.getElementById('settings-form');
    document.getElementById('reset-btn').onclick = viewSettings;
    // รูปภาพ: อัปโหลดแล้วบันทึกทันที / วางลิงก์แล้วดูตัวอย่าง / กลับเป็นค่าเริ่มต้น
    const saveImage = async (key, value) => {
      await PKApi.post('updateSettings', { settings: { [key]: value } });
      v[key] = value;
      toast('success', value ? 'บันทึกรูปแล้ว — หน้าเว็บจะแสดงรูปใหม่ทันที' : 'กลับไปใช้รูปเริ่มต้นแล้ว');
    };
    const pvOf = (key) => form.querySelector(`[data-img="${key}"] .img-setting-pv`);
    const showPv = (key, val) => { pvOf(key).src = val ? (/^assets\//.test(val) ? '../' + val : val) : IMAGE_SETTINGS[key].def; };
    form.querySelectorAll('[data-upload-setting]').forEach((inp) => inp.onchange = async () => {
      const key = inp.dataset.uploadSetting, file = inp.files[0];
      if (!file) return;
      const box = inp.closest('.img-setting');
      box.classList.add('is-uploading');
      try {
        const url = await uploadFile(file, 'settings');
        form.elements[key].value = url; showPv(key, url);
        await saveImage(key, url);
      } catch (err) { showApiError(err); }
      finally { box.classList.remove('is-uploading'); inp.value = ''; }
    });
    form.querySelectorAll('[data-reset-setting]').forEach((b) => b.onclick = () => withBusy(b, async () => {
      const key = b.dataset.resetSetting;
      form.elements[key].value = ''; showPv(key, '');
      try { await saveImage(key, ''); } catch (err) { showApiError(err); }
    }));
    Object.keys(IMAGE_SETTINGS).forEach((key) => { const el = form.elements[key]; if (el) el.addEventListener('change', () => showPv(key, el.value.trim())); });
    form.onsubmit = (e) => {
      e.preventDefault();
      const out = {};
      Object.keys(defs).forEach((k) => {
        const el = form.elements[k]; if (!el) return;
        const val = defs[k].type === 'bool' ? el.checked : el.value;
        const orig = defs[k].type === 'datetime' ? toLocalInput(v[k]) : v[k];
        if (String(val) !== String(orig === undefined ? '' : orig)) out[k] = val;
      });
      if (!Object.keys(out).length) return toast('info', 'ไม่มีการเปลี่ยนแปลง');
      withBusy(document.getElementById('save-btn'), async () => {
        try { const r = await PKApi.post('updateSettings', { settings: out }); toast('success', `บันทึกแล้ว ${r.changed} รายการ`); viewSettings(); }
        catch (err) { if (err.code === 'PASSWORD_CHANGE_REQUIRED') openPasswordDialog(true); else alertError(err); }
      });
    };
  }

  /* ---------------- Audit logs ---------------- */
  const logState = { page: 1, action: '', search: '' };
  async function viewLogs() {
    loading();
    let d;
    try { d = await PKApi.post('getAuditLogs', { page: logState.page, pageSize: 25, action: logState.action, search: logState.search }); }
    catch (err) { return errorState(err, viewLogs); }
    view.innerHTML = `<section class="panel"><div class="panel-head"><h2>ประวัติการแก้ไขทั้งหมด (${d.total.toLocaleString('th-TH')})</h2>
      <form class="toolbar" id="log-filter"><select class="form-control" name="action" aria-label="กรองตามการกระทำ"><option value="">ทุกการกระทำ</option>
        ${d.actions.map((a) => `<option ${a === logState.action ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select>
        <input class="form-control" name="search" placeholder="ค้นหา..." value="${esc(logState.search)}" aria-label="ค้นหา">
        <button class="btn btn-sm btn-primary"><i data-lucide="search"></i></button></form></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>เวลา</th><th>ผู้ดำเนินการ</th><th>การกระทำ</th><th>เป้าหมาย</th><th>เหตุผล</th><th></th></tr></thead><tbody>
      ${d.items.map((l, i) => `<tr><td style="white-space:nowrap">${fmtDT(l.timestamp)}</td><td>${esc(l.actorType)}<br><small class="muted">${esc(String(l.actorId).slice(0, 8))}</small></td>
        <td><code>${esc(l.action)}</code></td><td>${esc(l.targetType)}<br><small class="muted">${esc(String(l.targetId).slice(0, 8))}</small></td><td>${esc(l.reason)}</td>
        <td>${l.oldValue || l.newValue ? `<button class="btn btn-sm btn-outline" data-log="${i}">ดู</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="muted text-center">ไม่พบข้อมูล</td></tr>'}
      </tbody></table></div>
      <div class="pager"><span class="muted">หน้า ${d.page} / ${d.totalPages}</span>
        <button class="btn btn-sm btn-outline" id="pg-prev" ${d.page <= 1 ? 'disabled' : ''}>ก่อนหน้า</button>
        <button class="btn btn-sm btn-outline" id="pg-next" ${d.page >= d.totalPages ? 'disabled' : ''}>ถัดไป</button></div></section>`;
    icons();
    document.getElementById('log-filter').onsubmit = (e) => { e.preventDefault(); logState.action = e.target.action.value; logState.search = e.target.search.value; logState.page = 1; viewLogs(); };
    document.getElementById('pg-prev').onclick = () => { logState.page--; viewLogs(); };
    document.getElementById('pg-next').onclick = () => { logState.page++; viewLogs(); };
    view.querySelectorAll('[data-log]').forEach((b) => b.onclick = () => {
      const l = d.items[Number(b.dataset.log)];
      const pretty = (s) => { try { return JSON.stringify(JSON.parse(s), null, 2); } catch (e) { return s; } };
      Swal.fire({ title: l.action, width: 760, confirmButtonColor: '#790D20', confirmButtonText: 'ปิด',
        html: `<div style="text-align:left;font-size:.85rem"><strong>ก่อนแก้ไข</strong><pre style="background:#f7f1e8;padding:10px;border-radius:8px;max-height:220px;overflow:auto">${esc(pretty(l.oldValue) || '-')}</pre>
               <strong>หลังแก้ไข</strong><pre style="background:#f7f1e8;padding:10px;border-radius:8px;max-height:220px;overflow:auto">${esc(pretty(l.newValue) || '-')}</pre></div>` });
    });
  }

  /* ---------------- Password ---------------- */
  async function openPasswordDialog(forced) {
    const { value } = await Swal.fire({
      title: 'เปลี่ยนรหัสผ่าน',
      html: `${forced || info.mustChangePassword ? '<p style="font-size:.9rem;color:#8C1D18">ต้องเปลี่ยนรหัสผ่านเริ่มต้นก่อนแก้ไขข้อมูล</p>' : ''}
        <input id="pw-cur" type="password" class="swal2-input" placeholder="รหัสผ่านปัจจุบัน" autocomplete="current-password">
        <input id="pw-new" type="password" class="swal2-input" placeholder="รหัสผ่านใหม่ (≥ 8 ตัว มีตัวอักษรและตัวเลข)" autocomplete="new-password">
        <input id="pw-new2" type="password" class="swal2-input" placeholder="ยืนยันรหัสผ่านใหม่" autocomplete="new-password">`,
      showCancelButton: true, confirmButtonText: 'บันทึก', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20', showLoaderOnConfirm: true,
      preConfirm: async () => {
        const cur = document.getElementById('pw-cur').value, n1 = document.getElementById('pw-new').value, n2 = document.getElementById('pw-new2').value;
        if (!cur || !n1) return Swal.showValidationMessage('กรุณากรอกข้อมูลให้ครบ');
        if (n1 !== n2) return Swal.showValidationMessage('รหัสผ่านใหม่ไม่ตรงกัน');
        try { await PKApi.post('changeAdminPassword', { currentPassword: cur, newPassword: n1 }); return true; }
        catch (err) { Swal.showValidationMessage(err.message); return false; }
      },
      allowOutsideClick: () => !Swal.isLoading()
    });
    if (value) {
      info.mustChangePassword = false;
      Session.set(Session.token, info);
      toast('success', 'เปลี่ยนรหัสผ่านเรียบร้อย');
    }
    if (location.hash === '#password') location.hash = '#overview';
  }

  async function logout() {
    const r = await Swal.fire({ title: 'ออกจากระบบ?', icon: 'question', showCancelButton: true, confirmButtonText: 'ออกจากระบบ', cancelButtonText: 'ยกเลิก', confirmButtonColor: '#790D20' });
    if (!r.isConfirmed) { history.back(); return; }
    try { await PKApi.post('adminLogout'); } catch (e) { /* token อาจหมดอายุแล้ว */ }
    Session.clear();
    location.replace('index.html');
  }

  /* ---------------- Boot ---------------- */
  (async function boot() {
    try {
      const s = await PKApi.post('getAdminSession');
      Object.assign(info, { admin: s.admin, mustChangePassword: s.mustChangePassword, expiresAt: s.expiresAt });
      Session.set(Session.token, info);
      document.getElementById('who-name').textContent = s.admin.username;
    } catch (err) {
      if (err.code !== 'SESSION_EXPIRED' && err.code !== 'UNAUTHORIZED') return errorState(err, boot);
      return;
    }
    route();
    if (info.mustChangePassword) openPasswordDialog(true);
  })();
})();
