/**
 * PK Christmas 2026 — judge-scoring.js (หน้ากรรมการให้คะแนน)
 * Tab ม.1–ม.6 (เฉพาะที่ได้รับมอบหมาย) · คะแนนบันทึกอัตโนมัติทุกครั้งที่แก้ — ไม่มีปุ่มบันทึกรายคน/รายชั้น
 * ส่งคะแนนครั้งสุดท้าย "ครั้งเดียว" ที่หน้าตรวจสอบคะแนน (judge-review.html)
 */
window.PKPages = window.PKPages || {};
window.PKPages['judge-scoring'] = function () {
  const J = window.PKJudge;
  const { esc } = J;
  const root = document.getElementById('judge-root');
  const S = { bundle: null, store: null, saver: null, gradeId: null, cid: null, locked: false, statusOf: {}, savedAt: {} };
  const STATUS_TEXT = {
    saving: ['loader', 'กำลังบันทึก...'], saved: ['check-circle-2', 'บันทึกอัตโนมัติแล้ว'], pending: ['clock', 'รอส่งข้อมูล'],
    offline: ['wifi-off', 'ออฟไลน์ — เก็บไว้ในเครื่องแล้ว จะส่งเมื่อกลับมาออนไลน์'], retrying: ['refresh-cw', 'กำลังลองใหม่'],
    error: ['alert-circle', 'บันทึกไม่สำเร็จ'], stale: ['info', 'ใช้คะแนนล่าสุดจาก Server'], locked: ['lock', 'ส่งคะแนนครั้งสุดท้ายแล้ว'], idle: ['', '']
  };

  const contestantsOf = (gid) => S.bundle.contestants.filter((c) => c.gradeId === gid);
  const current = () => S.bundle.contestants.find((c) => c.contestantId === S.cid);
  const critOf = (c) => S.bundle.criteria[c.divisionId];
  const fmtTime = (d) => d ? new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(d)) : '';
  const canEdit = () => !S.locked && S.bundle.judging.isOpenNow;

  /* ---------------- validation ---------------- */
  function parseScore(k, raw) {
    const s = String(raw).trim();
    if (s === '') return { value: null };                              // ว่าง = ยังไม่ให้คะแนน (ไม่แปลงเป็น 0)
    if (!/^\d+(\.\d+)?$/.test(s)) return { error: 'กรอกตัวเลขเท่านั้น' };
    const n = Number(s);
    if (n < k.minScore) return { error: `ต่ำสุด ${k.minScore}` };
    if (n > k.maxScore) return { error: `สูงสุด ${k.maxScore}` };
    const dec = (s.split('.')[1] || '').length;
    if (dec > k.decimalPlaces) return { error: k.decimalPlaces ? `ทศนิยมไม่เกิน ${k.decimalPlaces} ตำแหน่ง` : 'กรอกจำนวนเต็ม' };
    return { value: n };
  }

  /* ---------------- render: shell ---------------- */
  function renderShell() {
    const b = S.bundle;
    root.innerHTML = `
      <header class="jbar">
        <div class="jbar-main">
          <div><div class="jbar-name"><i data-lucide="user-check"></i> ${esc(b.judge.judgeName)}</div><div class="jbar-sub">${esc(b.competition.nameTH)}</div></div>
          <div class="jbar-actions">
            <span class="sync-pill" id="sync-pill" aria-live="polite"></span>
            <a class="btn btn-gold btn-sm" href="judge-review.html"><i data-lucide="list-checks"></i> ตรวจสอบและส่งคะแนน</a>
            <button class="btn btn-sm btn-ghost-light" id="jlogout" title="เปลี่ยนกรรมการ"><i data-lucide="log-out"></i></button>
          </div>
        </div>
        <div class="jprogress"><div class="jprogress-bar"><span id="gbar"></span></div><span id="gtext"></span></div>
      </header>
      ${S.locked ? `<div class="alert alert-info jbanner"><i data-lucide="lock"></i><div><b>ส่งคะแนนครั้งสุดท้ายแล้ว</b> ${b.finalSubmission.submittedAt ? 'เมื่อ ' + esc(PK.fmt.dateTime(b.finalSubmission.submittedAt)) : ''} — ดูคะแนนได้อย่างเดียว หากต้องแก้ไขกรุณาติดต่อผู้ดูแลระบบ</div></div>` : ''}
      ${!S.locked && b.finalSubmission.status === 'unlocked' ? `<div class="alert alert-warn jbanner"><i data-lucide="unlock"></i><div><b>ผู้ดูแลระบบปลดล็อกให้แก้ไขคะแนน</b>${b.finalSubmission.unlockReason ? ' (' + esc(b.finalSubmission.unlockReason) + ')' : ''} — แก้ไขแล้วต้องยืนยันส่งคะแนนทุกระดับชั้นอีกครั้ง</div></div>` : ''}
      ${!b.judging.isOpenNow && !S.locked ? `<div class="alert alert-warn jbanner"><i data-lucide="clock"></i><div>${esc(b.judging.message)} — ดูข้อมูลได้แต่ยังบันทึกคะแนนไม่ได้</div></div>` : ''}
      ${!S.store.persistent ? '<div class="alert alert-danger jbanner"><i data-lucide="alert-triangle"></i><div>เบราว์เซอร์นี้ไม่อนุญาตให้เก็บข้อมูลในเครื่อง หากอินเทอร์เน็ตหลุดคะแนนที่ยังไม่ส่งอาจหายเมื่อปิดหน้า</div></div>' : ''}
      <nav class="gtabs" id="gtabs" role="tablist" aria-label="ระดับชั้น"></nav>
      <div id="cstrip" class="cstrip"></div>
      <section id="panel" class="jpanel" aria-live="polite"></section>`;
    root.querySelector('#jlogout').onclick = async () => {
      if (S.saver.pendingCount()) { const ok = await PK.confirmDialog('ยังมีคะแนนรอส่ง', 'คะแนนที่รอส่งจะยังเก็บอยู่ในอุปกรณ์นี้', 'ออกจากระบบ'); if (!ok) return; }
      J.logout();
    };
    renderTabs(); renderStrip(); renderPanel(); renderProgress();
    PK.icons();
  }

  function renderTabs() {
    const el = document.getElementById('gtabs');
    let lastLevel = '';
    el.innerHTML = S.bundle.grades.map((g) => {
      const st = J.gradeState(S.bundle, g.gradeId);
      const head = g.educationLevelId !== lastLevel ? `<span class="glevel">${esc(g.educationLevelNameTH.replace('มัธยมศึกษา', 'ม.'))}</span>` : '';
      lastLevel = g.educationLevelId;
      return `${head}<button class="gtab ${st.state}" role="tab" data-g="${esc(g.gradeId)}" aria-selected="${g.gradeId === S.gradeId}">
        ${esc(g.gradeName)} <b>${st.total ? `${st.done}/${st.total}` : '—'}</b></button>`;
    }).join('') || '<p class="muted">ยังไม่ได้รับมอบหมายระดับชั้น กรุณาติดต่อผู้ดูแลระบบ</p>';
    el.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => selectGrade(b.dataset.g));
  }

  function chipState(c) {
    const s = S.bundle.scores[c.contestantId];
    if (S.saver.isPending(c.contestantId)) return 'pending';
    if (!s || !s.filledCount) return 'none';
    return s.complete ? 'complete' : 'partial';
  }

  function renderStrip() {
    const list = contestantsOf(S.gradeId);
    const el = document.getElementById('cstrip');
    if (!list.length) { el.innerHTML = ''; return; }
    el.innerHTML = list.map((c) => `<button class="cchip ${chipState(c)}" data-c="${esc(c.contestantId)}" aria-current="${c.contestantId === S.cid}" title="${esc(c.studentName)}">${esc(c.contestantNumber)}</button>`).join('') +
      `<select class="form-control cjump" id="cjump" aria-label="ข้ามไปยังหมายเลข">${list.map((c) => `<option value="${esc(c.contestantId)}" ${c.contestantId === S.cid ? 'selected' : ''}>#${esc(c.contestantNumber)} ${esc(c.studentName)}</option>`).join('')}</select>`;
    el.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => selectContestant(b.dataset.c));
    el.querySelector('#cjump').onchange = (e) => selectContestant(e.target.value);
  }

  /* ---------------- render: panel ---------------- */
  function renderPanel() {
    const panel = document.getElementById('panel');
    const c = current();
    if (!c) {
      const g = S.bundle.grades.find((x) => x.gradeId === S.gradeId);
      panel.innerHTML = PK.stateBox('empty', g ? `${g.gradeName} ไม่มีผู้เข้าประกวด` : 'เลือกระดับชั้น', g ? 'ระดับชั้นนี้ไม่นับเป็นงานค้าง' : '');
      PK.icons(); return;
    }
    const crit = critOf(c);
    if (!crit) { panel.innerHTML = PK.stateBox('empty', 'ยังไม่มีเกณฑ์การให้คะแนน', 'ผู้ดูแลระบบยังไม่ได้เผยแพร่เกณฑ์ของช่วงชั้นนี้'); PK.icons(); return; }
    const st = S.bundle.scores[c.contestantId] || J.computeState(crit, {});
    const list = contestantsOf(S.gradeId);
    const idx = list.findIndex((x) => x.contestantId === c.contestantId);
    const dis = canEdit() ? '' : 'disabled';
    panel.innerHTML = `
      <div class="ccard">
        ${c.photoUrl ? `<img class="cphoto" src="${esc(c.photoUrl)}" alt="ภาพผู้เข้าประกวดหมายเลข ${esc(c.contestantNumber)}" loading="lazy">` : `<div class="cphoto ph"><img src="assets/images/decor/star.svg" alt=""></div>`}
        <div class="cinfo"><div class="cno">#${esc(c.contestantNumber)}</div>
          <h2>${esc(c.studentName)}</h2>
          <div class="cmeta">${esc(c.classroomName)}${c.runwayOrder ? ` · ลำดับขึ้นเวที ${esc(c.runwayOrder)}` : ''}</div>
          ${c.country || c.cultureName ? `<div class="cmeta"><i data-lucide="globe-2" style="width:15px;vertical-align:-3px"></i> ${esc([c.country, c.cultureName].filter(Boolean).join(' · '))}</div>` : ''}
          ${c.costumeName ? `<div class="cmeta">ชุด: ${esc(c.costumeName)}</div>` : ''}</div>
      </div>
      <div class="crit-list">${crit.criteria.map((k, i) => {
        const v = st.scores[k.criterionId];
        return `<div class="crit" data-k="${esc(k.criterionId)}">
          <div class="crit-head"><label for="sc-${i}">${i + 1}. ${esc(k.criterionName)}</label><span class="crit-max">เต็ม ${esc(k.maxScore)}</span></div>
          ${k.description ? `<div class="crit-desc">${esc(k.description)}</div>` : ''}
          <div class="score-ctl">
            <button type="button" class="step" data-step="-1" aria-label="ลดคะแนน" ${dis}>−</button>
            <input id="sc-${i}" class="score-in" type="text" inputmode="decimal" autocomplete="off" enterkeyhint="next" value="${v === null || v === undefined ? '' : esc(v)}" placeholder="—" aria-describedby="er-${i}" ${dis}>
            <button type="button" class="step" data-step="1" aria-label="เพิ่มคะแนน" ${dis}>+</button>
          </div>
          <div class="crit-err" id="er-${i}" role="alert"></div></div>`;
      }).join('')}</div>
      <div class="total-bar"><div><span class="muted">คะแนนรวม</span><div class="total" id="total"></div></div><div class="save-line" id="save-line" aria-live="polite"></div></div>
      <div class="cnav">
        <button class="btn btn-outline" id="prev" ${idx <= 0 ? 'disabled' : ''}><i data-lucide="chevron-left"></i> คนก่อนหน้า</button>
        <button class="btn btn-primary" id="next">${idx < list.length - 1 ? 'คนถัดไป <i data-lucide="chevron-right"></i>' : 'ระดับชั้นถัดไป <i data-lucide="chevrons-right"></i>'}</button>
      </div>`;
    updateTotal(); updateSaveLine();
    bindPanel(c, crit);
    PK.icons();
  }

  function bindPanel(c, crit) {
    const panel = document.getElementById('panel');
    const inputs = [...panel.querySelectorAll('.score-in')];
    const commit = () => {
      const scores = {};
      let invalid = false;
      inputs.forEach((inp, i) => {
        const k = crit.criteria[i];
        const r = parseScore(k, inp.value);
        panel.querySelector('#er-' + i).textContent = r.error || '';
        inp.classList.toggle('is-invalid', !!r.error);
        if (r.error) invalid = true; else scores[k.criterionId] = r.value;
      });
      if (invalid) { setStatus(c.contestantId, 'error', { message: 'มีคะแนนไม่ถูกต้อง — ยังไม่บันทึกช่องที่ผิด' }); }
      // บันทึกเฉพาะช่องที่ถูกต้อง (ช่องผิดคงค่าเดิม)
      const prev = (S.bundle.scores[c.contestantId] || {}).scores || {};
      const merged = Object.assign({}, prev, scores);
      S.bundle.scores[c.contestantId] = Object.assign({}, S.bundle.scores[c.contestantId] || {}, J.computeState(crit, merged));
      S.saver.change(c.contestantId, merged, crit.version);
      updateTotal(); renderStrip(); renderTabs(); renderProgress();
    };
    inputs.forEach((inp, i) => {
      inp.addEventListener('input', () => { if (canEdit()) commit(); });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); (inputs[i + 1] || panel.querySelector('#next')).focus(); }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); bump(inp, crit.criteria[i], e.key === 'ArrowUp' ? 1 : -1); commit(); }
      });
      inp.addEventListener('focus', () => inp.select());
    });
    panel.querySelectorAll('.step').forEach((b) => b.onclick = () => {
      const crEl = b.closest('.crit');
      const i = [...panel.querySelectorAll('.crit')].indexOf(crEl);
      bump(inputs[i], crit.criteria[i], Number(b.dataset.step));
      commit();
    });
    panel.querySelector('#prev').onclick = () => move(-1);
    panel.querySelector('#next').onclick = () => move(1);
  }

  function bump(inp, k, dir) {
    const cur = inp.value.trim() === '' ? (dir > 0 ? k.minScore - k.scoreStep : k.maxScore + k.scoreStep) : Number(inp.value);
    let n = Math.min(k.maxScore, Math.max(k.minScore, (isNaN(cur) ? 0 : cur) + dir * k.scoreStep));
    n = Math.round(n * Math.pow(10, k.decimalPlaces)) / Math.pow(10, k.decimalPlaces);
    inp.value = n;
  }

  function updateTotal() {
    const c = current(); if (!c) return;
    const st = S.bundle.scores[c.contestantId] || J.computeState(critOf(c), {});
    const el = document.getElementById('total');
    if (el) el.innerHTML = `<b>${esc(st.totalScore)}</b> / ${esc(critOf(c).maxTotal)} คะแนน <span class="fill ${st.complete ? 'ok' : ''}">${st.complete ? 'ครบทุกเกณฑ์' : `กรอกแล้ว ${st.filledCount}/${st.criteriaCount}`}</span>`;
  }

  /* ---------------- status ---------------- */
  function setStatus(cid, status, info) {
    S.statusOf[cid] = { status, info: info || {} };
    if (status === 'saved' && info && info.at) S.savedAt[cid] = info.at;
    if (cid === S.cid) updateSaveLine();
    updateSyncPill();
  }

  function updateSaveLine() {
    const el = document.getElementById('save-line');
    if (!el) return;
    if (S.locked) { el.innerHTML = `<span class="st locked"><i data-lucide="lock"></i> ${STATUS_TEXT.locked[1]}</span>`; PK.icons(); return; }
    const s = S.statusOf[S.cid];
    const st = s ? s.status : (S.saver.isPending(S.cid) ? 'pending' : 'idle');
    const [icon, text] = STATUS_TEXT[st] || STATUS_TEXT.idle;
    let extra = '';
    if (st === 'saved' && S.savedAt[S.cid]) extra = ' · ' + fmtTime(S.savedAt[S.cid]);
    if (st === 'idle') { const sv = S.bundle.scores[S.cid]; if (sv && sv.lastAutoSavedAt) extra = 'บันทึกล่าสุด ' + fmtTime(sv.lastAutoSavedAt); }
    if (s && s.info && s.info.error) extra = ' — ' + s.info.error.message;
    if (s && s.info && s.info.message) extra = ' — ' + s.info.message;
    el.innerHTML = `<span class="st ${st}">${icon ? `<i data-lucide="${icon}"></i> ` : ''}${esc(text)}${esc(extra)}</span>`;
    PK.icons();
  }

  function updateSyncPill() {
    const el = document.getElementById('sync-pill');
    if (!el) return;
    const n = S.saver.pendingCount();
    const off = navigator.onLine === false;
    el.className = 'sync-pill ' + (off ? 'off' : n ? 'wait' : 'ok');
    el.innerHTML = off ? `<i data-lucide="wifi-off"></i> ออฟไลน์${n ? ' · รอส่ง ' + n : ''}` : n ? `<i data-lucide="upload-cloud"></i> รอส่ง ${n}` : '<i data-lucide="cloud-check"></i> บันทึกครบ';
    PK.icons();
  }

  function renderProgress() {
    const g = J.globalState(S.bundle);
    const bar = document.getElementById('gbar'), txt = document.getElementById('gtext');
    if (bar) bar.style.width = g.percent + '%';
    if (txt) txt.textContent = `ให้คะแนนครบ ${g.done}/${g.total} คน (${g.percent}%)`;
  }

  /* ---------------- navigation ---------------- */
  function selectGrade(gid, pickLast) {
    if (S.cid) S.saver.flush(S.cid);
    S.gradeId = gid;
    const list = contestantsOf(gid);
    const firstOpen = list.find((c) => chipState(c) !== 'complete');
    S.cid = list.length ? (pickLast ? list[list.length - 1] : (firstOpen || list[0])).contestantId : null;
    remember(); renderTabs(); renderStrip(); renderPanel();
  }
  function selectContestant(cid) {
    if (S.cid && S.cid !== cid) S.saver.flush(S.cid);   // ส่งคะแนนที่ค้างทันทีเมื่อเปลี่ยนคน (ไม่ล้างคะแนน)
    S.cid = cid; remember(); renderStrip(); renderPanel();
    const first = document.querySelector('.score-in');
    if (first && window.matchMedia('(pointer:fine)').matches) first.focus();
  }
  function move(dir) {
    const list = contestantsOf(S.gradeId);
    const i = list.findIndex((c) => c.contestantId === S.cid);
    if (list[i + dir]) return selectContestant(list[i + dir].contestantId);
    const gi = S.bundle.grades.findIndex((g) => g.gradeId === S.gradeId);
    const ng = S.bundle.grades[gi + dir];
    if (ng) selectGrade(ng.gradeId, dir < 0);
    else if (dir > 0) location.href = 'judge-review.html';
  }
  const remember = () => { try { sessionStorage.setItem('pk_judge_pos', JSON.stringify({ g: S.gradeId, c: S.cid })); } catch (e) { /* ignore */ } };

  /* ---------------- boot ---------------- */
  async function boot() {
    root.innerHTML = '<div class="skeleton" style="height:90px;margin-bottom:14px"></div><div class="skeleton" style="height:420px"></div>';
    PK.applySettings({ animationEnabled: false });
    if (!PKApi.isConfigured()) { root.innerHTML = PK.stateBox('error', 'ระบบยังไม่ได้เชื่อมต่อฐานข้อมูล', 'กรุณาให้ผู้ดูแลตั้งค่า API_URL'); PK.icons(); return; }
    await J.resolveAuth(root);
    let bundle;
    try { bundle = await J.load(root); }
    catch (err) { PK.showError(root, err, boot); return; }
    S.bundle = bundle;
    S.locked = bundle.finalSubmission.status === 'committed';
    S.store = window.PKDraftStore(bundle.judge.judgeId, bundle.competition.competitionId);
    if (S.locked) S.store.clearAll();
    S.saver = window.PKAutoSaver({
      store: S.store, debounceMs: 1000,
      send: (cid, entry, requestId) => J.api('autoSaveScore', { contestantId: cid, criteriaVersion: entry.criteriaVersion, scores: entry.scores, clientRevision: entry.clientRevision, requestId }),
      onStatus: (cid, status, info) => {
        if ((status === 'saved' || status === 'stale') && info.submission) {
          const keepLocal = S.saver && S.saver.isPending(cid);
          if (!keepLocal) S.bundle.scores[cid] = info.submission;
          if (status === 'stale' && cid === S.cid) renderPanel();
          renderStrip(); renderTabs(); renderProgress();
        }
        if (status === 'locked') { S.locked = true; renderShell(); }
        if (status === 'error' && info.error && info.error.code === 'CRITERIA_CHANGED') {
          Swal.fire({ icon: 'info', title: 'เกณฑ์การให้คะแนนถูกปรับปรุง', text: 'ระบบจะโหลดข้อมูลใหม่', confirmButtonColor: '#790D20' }).then(() => location.reload());
        }
        setStatus(cid, status, info);
      }
    });
    const merge = J.mergeLocal(bundle, S.store);
    const fromConflicts = await J.resolveConflicts(bundle, S.store, merge.conflicts);
    if (merge.dropped) PK.toast('info', 'ล้างคะแนนร่างเก่าที่ใช้เกณฑ์เวอร์ชันเดิมแล้ว');
    let pos = {};
    try { pos = JSON.parse(sessionStorage.getItem('pk_judge_pos') || '{}'); } catch (e) { /* ignore */ }
    const want = new URLSearchParams(location.search).get('c');
    const wanted = want && bundle.contestants.find((c) => c.contestantId === want);
    S.gradeId = wanted ? wanted.gradeId : (bundle.grades.some((g) => g.gradeId === pos.g) ? pos.g : (bundle.grades.find((g) => J.gradeState(bundle, g.gradeId).state !== 'complete' && J.gradeState(bundle, g.gradeId).state !== 'empty') || bundle.grades[0] || {}).gradeId);
    const list = contestantsOf(S.gradeId);
    S.cid = wanted ? wanted.contestantId : (list.some((c) => c.contestantId === pos.c) ? pos.c : (list.find((c) => chipState(c) !== 'complete') || list[0] || {}).contestantId);
    renderShell();
    updateSyncPill();
    merge.toSync.concat(fromConflicts).forEach((cid) => S.saver.flush(cid));
    window.addEventListener('online', updateSyncPill);
    window.addEventListener('offline', updateSyncPill);
    window.addEventListener('beforeunload', (e) => { if (S.saver.pendingCount()) { S.saver.flushAll(); e.preventDefault(); e.returnValue = ''; } });
  }
  boot();
};
