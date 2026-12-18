/**
 * PK Christmas 2026 — judge-scoring.js (หน้ากรรมการให้คะแนน)
 * Tab ม.1–ม.6 (เฉพาะที่ได้รับมอบหมาย) · คะแนนบันทึกอัตโนมัติทุกครั้งที่แก้ — ไม่มีปุ่มบันทึกรายคน/รายชั้น
 * ส่งคะแนนครั้งสุดท้าย "ครั้งเดียว" ที่หน้าตรวจสอบคะแนน (judge-review.html)
 * มุมมอง: "ตารางคะแนน" (ค่าเริ่มต้น — เห็นทุกคน × ทุกเกณฑ์ แตะช่องแล้วเลือกตัวเลข) | "ทีละคน" (การ์ดเดิม)
 * ทุกครั้งที่เลือกตัวเลข: เก็บลงเครื่องทันที (localStorage) แล้วส่งเข้าระบบอัตโนมัติ — รีเฟรช/ปิดหน้า/เน็ตหลุด คะแนนไม่หาย
 */
window.PKPages = window.PKPages || {};
window.PKPages['judge-scoring'] = function () {
  const J = window.PKJudge;
  const { esc } = J;
  const root = document.getElementById('judge-root');
  const VIEW_KEY = 'pk_judge_view';
  const S = { bundle: null, store: null, saver: null, gradeId: null, cid: null, locked: false, statusOf: {}, savedAt: {},
    view: (() => { try { return localStorage.getItem(VIEW_KEY) || 'table'; } catch (e) { return 'table'; } })(), pick: null };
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
            <a class="btn btn-gold btn-sm" href="judge-review.html"><i data-lucide="list-checks"></i> <span class="lg">ตรวจสอบและส่งคะแนน</span><span class="sm">ส่งคะแนน</span></a>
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
      <div class="vtoggle" role="group" aria-label="รูปแบบการให้คะแนน">
        <button type="button" data-view="table" aria-pressed="${S.view === 'table'}"><i data-lucide="table-2"></i> ตารางคะแนน</button>
        <button type="button" data-view="card" aria-pressed="${S.view === 'card'}"><i data-lucide="user-round"></i> ทีละคน</button>
      </div>
      <div id="cstrip" class="cstrip" ${S.view === 'table' ? 'hidden' : ''}></div>
      <section id="panel" class="jpanel ${S.view === 'table' ? 'is-table' : ''}" aria-live="polite"></section>
      <div class="npick-backdrop" id="npick-bd" hidden></div>
      <div class="npick" id="npick" role="dialog" aria-modal="true" aria-labelledby="npick-title" hidden></div>`;
    root.querySelector('#jlogout').onclick = async () => {
      if (S.saver.pendingCount()) { const ok = await PK.confirmDialog('ยังมีคะแนนรอส่ง', 'คะแนนที่รอส่งจะยังเก็บอยู่ในอุปกรณ์นี้', 'ออกจากระบบ'); if (!ok) return; }
      J.logout();
    };
    root.querySelectorAll('[data-view]').forEach((b) => b.onclick = () => setView(b.dataset.view));
    document.getElementById('npick-bd').onclick = closePicker;
    renderTabs(); renderStrip(); renderPanel(); renderProgress();
    PK.icons();
  }

  function setView(v) {
    if (v === S.view) return;
    closePicker();
    S.view = v;
    try { localStorage.setItem(VIEW_KEY, v); } catch (e) { /* ignore */ }
    root.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
    document.getElementById('cstrip').hidden = v === 'table';
    document.getElementById('panel').classList.toggle('is-table', v === 'table');
    renderStrip(); renderPanel();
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

  /* ---------------- ตารางคะแนน ---------------- */
  /** ค่าที่เลือกได้ของเกณฑ์ (ไม่เกิน 61 ปุ่ม — เกินนั้นใช้ช่องพิมพ์) */
  function valuesOf(k) {
    const step = k.scoreStep > 0 ? k.scoreStep : 1;
    const n = Math.floor((k.maxScore - k.minScore) / step + 1e-9) + 1;
    if (n > 61) return null;
    const f = Math.pow(10, k.decimalPlaces || 0);
    return Array.from({ length: n }, (_, i) => Math.round((k.minScore + i * step) * f) / f);
  }
  const fmtVal = (v) => (v === null || v === undefined ? '' : String(v));

  /** บันทึกคะแนน 1 ช่อง: อัปเดตหน้าจอ → เก็บในเครื่องทันที → ส่งเข้าระบบอัตโนมัติ */
  function setScore(c, crit, kid, value) {
    if (!canEdit()) return;
    const prev = (S.bundle.scores[c.contestantId] || {}).scores || {};
    const merged = Object.assign({}, prev, { [kid]: value });
    S.bundle.scores[c.contestantId] = Object.assign({}, S.bundle.scores[c.contestantId] || {}, J.computeState(crit, merged));
    S.saver.change(c.contestantId, merged, crit.version, { scoreGeneration: (S.bundle.scoreGeneration || {})[c.divisionId] || 0 });
    if (S.view === 'table') updateRow(c.contestantId); else updateTotal();
    renderTabs(); renderProgress(); renderStrip(); updateSyncPill();
  }

  function rowStatusHtml(cid) {
    const st = (S.statusOf[cid] || {}).status;
    const s = S.bundle.scores[cid];
    if (S.locked) return '<span class="rs locked"><i data-lucide="lock"></i> ส่งแล้ว</span>';
    if (st === 'saving' || st === 'retrying') return '<span class="rs saving"><i data-lucide="loader"></i> กำลังบันทึก</span>';
    if (st === 'offline') return '<span class="rs offline"><i data-lucide="wifi-off"></i> เก็บในเครื่องแล้ว</span>';
    if (st === 'error') return '<span class="rs error"><i data-lucide="alert-circle"></i> ลองใหม่</span>';
    if (S.saver.isPending(cid)) return '<span class="rs pending"><i data-lucide="clock"></i> รอส่ง</span>';
    if (!s || !s.filledCount) return '<span class="rs none">ยังไม่ให้คะแนน</span>';
    const at = S.savedAt[cid] || s.lastAutoSavedAt;
    return `<span class="rs saved"><i data-lucide="check-circle-2"></i> บันทึกแล้ว${at ? ' ' + esc(fmtTime(at).slice(0, 5)) : ''}</span>`;
  }

  function renderTable() {
    const panel = document.getElementById('panel');
    const list = contestantsOf(S.gradeId);
    const g = S.bundle.grades.find((x) => x.gradeId === S.gradeId);
    if (!list.length) { panel.innerHTML = PK.stateBox('empty', g ? `${g.gradeName} ไม่มีผู้เข้าประกวด` : 'เลือกระดับชั้น', g ? 'ระดับชั้นนี้ไม่นับเป็นงานค้าง' : ''); PK.icons(); return; }
    const crit = critOf(list[0]);
    if (!crit) { panel.innerHTML = PK.stateBox('empty', 'ยังไม่มีเกณฑ์การให้คะแนน', 'ผู้ดูแลระบบยังไม่ได้เผยแพร่เกณฑ์ของช่วงชั้นนี้'); PK.icons(); return; }
    const dis = canEdit() ? '' : 'disabled';
    panel.innerHTML = `
      <details class="crit-guide" ${window.matchMedia('(max-width: 640px)').matches ? '' : 'open'}>
        <summary class="cg-head"><i data-lucide="clipboard-list"></i> เกณฑ์การให้คะแนน · ${esc(g ? g.gradeName : '')} <span>รวม ${esc(crit.maxTotal)} คะแนน</span><i data-lucide="chevron-down" class="cg-caret"></i></summary>
        <ol class="cg-list">${crit.criteria.map((k) => `<li><b>${esc(k.criterionName)}</b> <span class="cg-max">${esc(k.minScore)}–${esc(k.maxScore)}</span>${k.description ? `<small>${esc(k.description)}</small>` : ''}</li>`).join('')}</ol>
        <p class="cg-tip"><i data-lucide="mouse-pointer-click"></i> แตะช่องคะแนน แล้วเลือกตัวเลข — ระบบบันทึกทันทีและเลื่อนไปช่องถัดไปให้เอง</p>
      </details>
      <div class="stable-wrap"><table class="stable" style="--n:${Math.min(5, crit.criteria.length)}">
        <thead><tr><th class="sc-no">#</th><th class="sc-who">ผู้เข้าประกวด</th>
          ${crit.criteria.map((k, i) => `<th class="sc-k" title="${esc(k.description || '')}"><span>${i + 1}. ${esc(k.criterionName)}</span><small>เต็ม ${esc(k.maxScore)}</small></th>`).join('')}
          <th class="sc-total">รวม<small>/${esc(crit.maxTotal)}</small></th><th class="sc-st">สถานะ</th></tr></thead>
        <tbody>${list.map((c) => {
          const st = S.bundle.scores[c.contestantId] || J.computeState(crit, {});
          return `<tr data-row="${esc(c.contestantId)}" class="${st.complete ? 'done' : ''}">
            <td class="sc-no">${esc(c.contestantNumber)}</td>
            <td class="sc-who"><div class="who">${c.photoUrl ? `<img src="${esc(c.photoUrl)}" alt="" loading="lazy">` : ''}<div><b>${esc(c.studentName)}</b><small>${esc([c.classroomName === c.studentName ? '' : c.classroomName, c.country].filter(Boolean).join(' · '))}</small></div></div></td>
            ${crit.criteria.map((k, ki) => { const v = st.scores[k.criterionId]; return `<td class="sc-k" data-label="${ki + 1}. ${esc(k.criterionName)}" data-max="/${esc(k.maxScore)}"><button type="button" class="cell ${v === null || v === undefined ? 'empty' : ''}" data-c="${esc(c.contestantId)}" data-k="${esc(k.criterionId)}" aria-label="${esc(c.contestantNumber)} ${esc(k.criterionName)}" ${dis}>${v === null || v === undefined ? '—' : esc(v)}</button></td>`; }).join('')}
            <td class="sc-total" data-label="รวม"><b data-total>${esc(st.totalScore)}</b><small class="m-max">/${esc(crit.maxTotal)}</small></td>
            <td class="sc-st" data-st>${rowStatusHtml(c.contestantId)}</td></tr>`;
        }).join('')}</tbody></table></div>
      <div class="table-foot"><span class="muted"><i data-lucide="shield-check"></i> คะแนนเก็บในอุปกรณ์นี้ทันทีที่เลือก และส่งเข้าระบบอัตโนมัติ — รีเฟรชหรือเน็ตหลุดก็ไม่หาย</span>
        <a class="btn btn-primary" href="judge-review.html"><i data-lucide="list-checks"></i> ตรวจสอบและส่งคะแนน</a></div>`;
    panel.querySelectorAll('.cell').forEach((b) => {
      b.onclick = () => openPicker(b.dataset.c, b.dataset.k);
      b.onkeydown = (e) => moveFocus(e, b);
    });
    PK.icons();
  }

  function updateRow(cid) {
    const tr = document.querySelector(`tr[data-row="${CSS.escape(cid)}"]`);
    if (!tr) return;
    const c = S.bundle.contestants.find((x) => x.contestantId === cid);
    const crit = critOf(c);
    const st = S.bundle.scores[cid] || J.computeState(crit, {});
    tr.querySelectorAll('.cell').forEach((b) => {
      const v = st.scores[b.dataset.k];
      b.textContent = v === null || v === undefined ? '—' : v;
      b.classList.toggle('empty', v === null || v === undefined);
    });
    tr.querySelector('[data-total]').textContent = st.totalScore;
    tr.classList.toggle('done', !!st.complete);
    tr.querySelector('[data-st]').innerHTML = rowStatusHtml(cid);
    PK.icons();
  }

  /** ลูกศรเลื่อนช่อง · Enter/Space เปิดตัวเลือก · พิมพ์ตัวเลขเพื่อเปิดตัวเลือกพร้อมค่าที่พิมพ์ */
  function moveFocus(e, b) {
    const cells = [...document.querySelectorAll('.stable .cell')];
    const cols = document.querySelectorAll('.stable thead .sc-k').length;
    const i = cells.indexOf(b);
    const go = (j) => { if (cells[j]) { e.preventDefault(); cells[j].focus(); } };
    if (e.key === 'ArrowRight') go(i + 1); else if (e.key === 'ArrowLeft') go(i - 1);
    else if (e.key === 'ArrowDown') go(i + cols); else if (e.key === 'ArrowUp') go(i - cols);
    else if (/^[0-9]$/.test(e.key)) { e.preventDefault(); openPicker(b.dataset.c, b.dataset.k, e.key); }
  }

  /* ---------- ตัวเลือกตัวเลข (Bottom sheet บนมือถือ / กล่องกลางจอบนคอมพิวเตอร์) ---------- */
  function openPicker(cid, kid, typed) {
    if (!canEdit()) return;
    const c = S.bundle.contestants.find((x) => x.contestantId === cid);
    const crit = critOf(c);
    const k = crit.criteria.find((x) => x.criterionId === kid);
    if (!c || !k) return;
    S.pick = { cid, kid, buf: typed || '', timer: null };
    document.querySelectorAll('.stable .cell.active').forEach((x) => x.classList.remove('active'));
    const cell = document.querySelector(`.cell[data-c="${CSS.escape(cid)}"][data-k="${CSS.escape(kid)}"]`);
    if (cell) { cell.classList.add('active'); cell.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    const cur = ((S.bundle.scores[cid] || {}).scores || {})[kid];
    const vals = valuesOf(k);
    const ki = crit.criteria.indexOf(k);
    const box = document.getElementById('npick');
    box.innerHTML = `
      <div class="np-head">
        <div><div class="np-who">#${esc(c.contestantNumber)} ${esc(c.studentName)} · ข้อ ${ki + 1}/${crit.criteria.length}</div>
          <div class="np-title" id="npick-title">${ki + 1}. ${esc(k.criterionName)} <span>(${esc(k.minScore)}–${esc(k.maxScore)})</span></div>
          ${k.description ? `<div class="np-desc">${esc(k.description)}</div>` : ''}</div>
        <button type="button" class="np-x" data-np="close" aria-label="ปิด"><i data-lucide="x"></i></button></div>
      ${vals ? `<div class="np-grid ${vals.length > 21 ? 'dense' : ''}">${vals.map((v) => `<button type="button" class="np-v ${cur === v ? 'on' : ''}" data-v="${v}">${v}</button>`).join('')}</div>`
        : `<div class="np-typed"><input class="score-in" id="np-in" inputmode="decimal" value="${esc(fmtVal(cur))}" placeholder="${esc(k.minScore)}–${esc(k.maxScore)}"><button type="button" class="btn btn-primary" data-np="ok">บันทึก</button></div><div class="crit-err" id="np-err"></div>`}
      <div class="np-foot">
        <button type="button" class="btn btn-outline btn-sm" data-np="clear" ${cur === null || cur === undefined ? 'disabled' : ''}><i data-lucide="eraser"></i> ล้างช่องนี้</button>
        <span class="np-buf" id="np-buf" aria-live="polite"></span>
        <label class="np-auto"><input type="checkbox" id="np-adv" ${S.autoAdvance === false ? '' : 'checked'}> เลื่อนช่องถัดไปอัตโนมัติ</label></div>`;
    box.hidden = false; document.getElementById('npick-bd').hidden = false;
    document.body.classList.add('np-open');
    box.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => choose(Number(b.dataset.v)));
    box.querySelector('[data-np=close]').onclick = closePicker;
    box.querySelector('[data-np=clear]').onclick = () => choose(null);
    box.querySelector('#np-adv').onchange = (e) => { S.autoAdvance = e.target.checked; };
    const inp = box.querySelector('#np-in');
    if (inp) {
      const ok = () => { const r = parseScore(k, inp.value); if (r.error) { box.querySelector('#np-err').textContent = r.error; return; } choose(r.value); };
      box.querySelector('[data-np=ok]').onclick = ok;
      inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } };
      setTimeout(() => { inp.focus(); inp.select(); }, 30);
    } else {
      const on = box.querySelector('.np-v.on') || box.querySelector('.np-v');
      if (on) setTimeout(() => on.focus({ preventScroll: true }), 30);
    }
    PK.icons();
    if (typed) typeDigit(typed, true);
  }

  /** พิมพ์ตัวเลขบนแป้นพิมพ์เพื่อเลือก (เช่น 2 แล้ว 5 = 25) */
  function typeDigit(d, initial) {
    const p = S.pick; if (!p) return;
    if (!initial) p.buf += d;
    const c = S.bundle.contestants.find((x) => x.contestantId === p.cid);
    const k = critOf(c).criteria.find((x) => x.criterionId === p.kid);
    const vals = valuesOf(k);
    const el = document.getElementById('np-buf'); if (el) el.textContent = p.buf ? 'พิมพ์: ' + p.buf : '';
    clearTimeout(p.timer);
    if (!vals) return;
    const n = Number(p.buf);
    const longer = vals.some((v) => String(v).startsWith(p.buf) && String(v) !== p.buf);
    if (vals.includes(n) && !longer) { choose(n); return; }
    p.timer = setTimeout(() => { if (S.pick === p) { if (vals.includes(Number(p.buf))) choose(Number(p.buf)); else { p.buf = ''; if (el) el.textContent = 'ไม่มีค่านี้'; } } }, 800);
  }

  function choose(value) {
    const p = S.pick; if (!p) return;
    clearTimeout(p.timer);
    const c = S.bundle.contestants.find((x) => x.contestantId === p.cid);
    const crit = critOf(c);
    setScore(c, crit, p.kid, value);
    const cell = document.querySelector(`.cell[data-c="${CSS.escape(p.cid)}"][data-k="${CSS.escape(p.kid)}"]`);
    if (cell) { cell.classList.remove('flash'); void cell.offsetWidth; cell.classList.add('flash'); }
    if (value !== null && S.autoAdvance !== false) {
      const cells = [...document.querySelectorAll('.stable .cell')];
      const nextCell = cells[cells.indexOf(cell) + 1];
      if (nextCell) { openPicker(nextCell.dataset.c, nextCell.dataset.k); return; }
    }
    closePicker();
    if (cell) cell.focus({ preventScroll: true });
  }

  function closePicker() {
    if (S.pick) clearTimeout(S.pick.timer);
    S.pick = null;
    const box = document.getElementById('npick'); if (box) box.hidden = true;
    const bd = document.getElementById('npick-bd'); if (bd) bd.hidden = true;
    document.body.classList.remove('np-open');
    document.querySelectorAll('.stable .cell.active').forEach((x) => x.classList.remove('active'));
  }

  document.addEventListener('keydown', (e) => {
    if (!S.pick) return;
    if (e.key === 'Escape') { e.preventDefault(); closePicker(); return; }
    if (e.target && e.target.id === 'np-in') return;
    if (/^[0-9.]$/.test(e.key)) { e.preventDefault(); typeDigit(e.key); }
    else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); choose(null); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const btns = [...document.querySelectorAll('#npick .np-v')];
      const i = btns.indexOf(document.activeElement);
      const j = i < 0 ? 0 : i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1);
      if (btns[j]) { e.preventDefault(); btns[j].focus(); }
    }
  });

  /* ---------------- render: panel ---------------- */
  function renderPanel() {
    if (S.view === 'table') return renderTable();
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
          <div class="cmeta">${c.classroomName === c.studentName ? '' : esc(c.classroomName)}${c.runwayOrder ? ` · ลำดับขึ้นเวที ${esc(c.runwayOrder)}` : ''}</div>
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
      S.saver.change(c.contestantId, merged, crit.version, { scoreGeneration: (S.bundle.scoreGeneration || {})[c.divisionId] || 0 });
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
    if (S.view === 'table') updateRow(cid);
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
    closePicker();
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
      baseRevisionOf: (cid) => (S.bundle.scores[cid] || {}).revision,   // คะแนนที่เห็นจาก Server ล่าสุด — กันแจ้ง "คะแนนไม่ตรงกัน" ผิด ๆ
      send: (cid, entry, requestId) => J.api('autoSaveScore', { contestantId: cid, criteriaVersion: entry.criteriaVersion, scoreGeneration: entry.scoreGeneration || 0, scores: entry.scores, clientRevision: entry.clientRevision, requestId }),
      onStatus: (cid, status, info) => {
        if ((status === 'saved' || status === 'stale') && info.submission) {
          const keepLocal = S.saver && S.saver.isPending(cid);
          if (!keepLocal) S.bundle.scores[cid] = info.submission;
          if (status === 'stale' && cid === S.cid) renderPanel();
          renderStrip(); renderTabs(); renderProgress();
        }
        if (status === 'stale' && info.reset && !S.resetNotified) {
          S.resetNotified = true;   // ผู้ดูแลล้างคะแนนแล้ว → ทิ้งร่างเก่าในเครื่องและโหลดใหม่
          S.store.clearAll();
          Swal.fire({ icon: 'info', title: 'ผู้ดูแลระบบล้างคะแนนแล้ว', text: 'เริ่มให้คะแนนใหม่ได้เลย ระบบจะโหลดหน้าใหม่', confirmButtonColor: '#790D20' }).then(() => location.reload());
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
    if (merge.dropped) PK.toast('info', 'ล้างคะแนนร่างเก่าในเครื่องแล้ว (เกณฑ์เปลี่ยนหรือผู้ดูแลล้างคะแนน)');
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
