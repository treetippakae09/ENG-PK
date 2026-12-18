/**
 * PK Christmas 2026 — judge-review.js (ตรวจสอบคะแนนทั้งหมด + ส่งคะแนนครั้งสุดท้าย)
 * ปุ่มหลักเพียงปุ่มเดียว "ยืนยันและส่งคะแนนทุกระดับชั้น" (ข้อ 21) — ไม่มีปุ่มส่งแยก Tab / แยก ม.ต้น ม.ปลาย
 */
window.PKPages = window.PKPages || {};
window.PKPages['judge-review'] = function () {
  const J = window.PKJudge;
  const { esc } = J;
  const root = document.getElementById('judge-root');
  const S = { bundle: null, store: null, saver: null, submitting: false };
  const idemKey = () => {
    try {
      let k = sessionStorage.getItem('pk_final_idem');
      if (!k) { k = (crypto.randomUUID ? crypto.randomUUID() : 'f' + Date.now() + Math.random().toString(36).slice(2)); sessionStorage.setItem('pk_final_idem', k); }
      return k;
    } catch (e) { return 'f' + Date.now(); }
  };

  function syncLabel(cid) {
    if (S.bundle.finalSubmission.status === 'committed') return '<span class="st locked">ส่งแล้ว</span>';
    return S.saver.isPending(cid) ? '<span class="st pending">รอส่งข้อมูล</span>' : '<span class="st saved">บันทึกแล้ว</span>';
  }

  function render() {
    const b = S.bundle;
    const g = J.globalState(b);
    const committed = b.finalSubmission.status === 'committed';
    const pending = S.saver.pendingCount();
    root.innerHTML = `
      <header class="jbar"><div class="jbar-main">
        <div><div class="jbar-name"><i data-lucide="user-check"></i> ${esc(b.judge.judgeName)}</div><div class="jbar-sub">ตรวจสอบคะแนนทั้งหมด · Review All Scores</div></div>
        <div class="jbar-actions"><a class="btn btn-sm btn-ghost-light" href="judge-scoring.html"><i data-lucide="arrow-left"></i> <span class="lg">กลับไปให้คะแนน</span><span class="sm">กลับ</span></a></div></div>
        <div class="jprogress"><div class="jprogress-bar"><span style="width:${g.percent}%"></span></div><span>ให้คะแนนครบ ${g.done}/${g.total} คน (${g.percent}%)</span></div></header>
      ${committed ? receiptHtml() : ''}
      <section class="panel" style="margin-top:16px"><div class="panel-head"><h2>ความคืบหน้ารวมทุกระดับชั้น</h2></div><div class="panel-body">
        <div class="gp-grid">${b.grades.map((gr) => { const st = J.gradeState(b, gr.gradeId); return `<div class="gp ${st.state}"><b>${esc(gr.gradeName)}</b><span>${st.total ? `${st.done}/${st.total} คน` : 'ไม่มีผู้เข้าประกวด'}</span></div>`; }).join('')}
          <div class="gp total"><b>รวม</b><span>${g.done}/${g.total} คน · ${g.percent}%</span></div></div></div></section>
      ${b.grades.map((gr) => {
        const list = b.contestants.filter((c) => c.gradeId === gr.gradeId);
        if (!list.length) return '';
        const crit = b.criteria[list[0].divisionId];
        if (!crit) return '';
        return `<section class="panel"><div class="panel-head"><h2>${esc(gr.gradeName)}</h2><span class="muted">${esc(gr.educationLevelNameTH)}</span></div>
          <div class="table-wrap"><table class="table rv-table" style="--n:${Math.min(5, crit.criteria.length)}"><thead><tr><th>#</th><th>ชื่อ–นามสกุล</th>${crit.criteria.map((k, i) => `<th title="${esc(k.criterionName)}">${i + 1}<div class="muted" style="font-weight:400">/${esc(k.maxScore)}</div></th>`).join('')}<th>รวม</th><th>สถานะ</th><th>Sync</th></tr></thead><tbody>
          ${list.map((c) => {
            const s = b.scores[c.contestantId] || J.computeState(crit, {});
            return `<tr class="${s.complete ? '' : 'incomplete'}">
              <td class="rv-no"><b>${esc(c.contestantNumber)}</b></td>
              <td class="rv-name">${committed ? esc(c.studentName) : `<a href="judge-scoring.html?c=${encodeURIComponent(c.contestantId)}">${esc(c.studentName)}</a>`}</td>
              ${crit.criteria.map((k, ki) => { const v = s.scores ? s.scores[k.criterionId] : null; return `<td class="rv-k ${v === null || v === undefined ? 'blank' : ''}" data-label="ข้อ ${ki + 1}">${v === null || v === undefined ? '—' : esc(v)}</td>`; }).join('')}
              <td class="rv-total"><b>${esc(s.totalScore || 0)}</b>/${esc(crit.maxTotal)}</td>
              <td class="rv-st">${s.complete ? '<span class="st saved">ครบ</span>' : `<span class="st error">ขาด ${s.criteriaCount - s.filledCount} เกณฑ์</span>`}</td>
              <td class="rv-sync">${syncLabel(c.contestantId)}</td></tr>`;
          }).join('')}</tbody></table></div>
          <p class="form-hint" style="padding:0 18px 12px">${crit.criteria.map((k, i) => `${i + 1} = ${esc(k.criterionName)}`).join(' · ')}</p></section>`;
      }).join('')}
      ${committed ? '' : `<div class="submit-zone">
        ${pending ? `<div class="alert alert-warn"><i data-lucide="upload-cloud"></i><div>มีคะแนนรอส่ง ${pending} รายการ — ระบบกำลังส่งให้อัตโนมัติ${navigator.onLine === false ? ' (ขณะนี้ออฟไลน์)' : ''}</div></div>` : ''}
        <div id="check-box"></div>
        <button class="btn btn-gold btn-lg btn-block" id="submit-all"><i data-lucide="send"></i> ยืนยันและส่งคะแนนทุกระดับชั้น<span class="en" style="font-weight:400;font-size:.85rem;margin-left:6px">Confirm &amp; Submit All Grades</span></button>
        <p class="form-hint text-center">ส่งครั้งเดียวครอบคลุมทุกระดับชั้นที่ได้รับมอบหมาย หลังส่งแล้วแก้ไขไม่ได้ เว้นแต่ผู้ดูแลระบบอนุญาต</p></div>`}`;
    PK.icons();
    const btn = document.getElementById('submit-all');
    if (btn) btn.onclick = () => submit(btn);
  }

  function receiptHtml() {
    const f = S.bundle.finalSubmission;
    return `<div class="card card-gold-top receipt"><div class="success-card">
      <img src="assets/images/decor/trophy.svg" alt="" style="width:80px;margin:0 auto 6px">
      <h2 style="color:var(--burgundy)">ส่งคะแนนครั้งสุดท้ายเรียบร้อยแล้ว</h2>
      <dl class="summary-list" style="text-align:left;max-width:440px;margin:14px auto 0">
        <div><dt>กรรมการ</dt><dd>${esc(S.bundle.judge.judgeName)}</dd></div>
        <div><dt>ระดับชั้นที่ประเมิน</dt><dd>${esc(S.bundle.grades.length)} ระดับชั้น</dd></div>
        <div><dt>ผู้เข้าประกวดทั้งหมด</dt><dd>${esc(S.bundle.contestants.length)} คน</dd></div>
        <div><dt>วันเวลาส่ง</dt><dd>${esc(PK.fmt.dateTime(f.submittedAt))}</dd></div>
        ${f.version > 1 ? `<div><dt>ครั้งที่ส่ง</dt><dd>${esc(f.version)}</dd></div>` : ''}
      </dl><p class="muted" style="margin-top:14px">ดูคะแนนได้แบบอ่านอย่างเดียว หากต้องแก้ไขกรุณาติดต่อผู้ดูแลระบบ</p></div></div>`;
  }

  function missingHtml(missing, issues) {
    const byGrade = {};
    missing.forEach((m) => { (byGrade[m.gradeName] = byGrade[m.gradeName] || []).push(m); });
    return `<div class="error-summary" role="alert"><b>ยังส่งคะแนนไม่ได้</b><ul>${issues.filter((i) => i.type !== 'incomplete').map((i) => `<li>${esc(i.message)}</li>`).join('')}
      ${Object.keys(byGrade).map((gname) => `<li><b>${esc(gname)}</b>: ${byGrade[gname].map((m) => `<a href="judge-scoring.html?c=${encodeURIComponent(m.contestantId)}">#${esc(m.contestantNumber)} ${esc(m.studentName)}</a> <span class="muted">(ขาด: ${esc(m.missingCriteria.join(', '))})</span>`).join('; ')}</li>`).join('')}</ul></div>`;
  }

  async function submit(btn) {
    if (S.submitting) return;
    const box = document.getElementById('check-box');
    box.innerHTML = '';
    S.submitting = true; btn.disabled = true; btn.classList.add('is-loading');
    try {
      if (S.saver.pendingCount()) {
        const ok = await S.saver.drain(15000);
        if (!ok) { box.innerHTML = `<div class="error-summary">ยังมีคะแนนรอส่ง ${S.saver.pendingCount()} รายการ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง</div>`; return; }
      }
      const v = await J.api('validateGlobalFinalSubmission');
      if (!v.ok) { box.innerHTML = missingHtml(v.missing, v.issues); return; }
      const r = await Swal.fire({ icon: 'warning', title: 'ยืนยันส่งคะแนนทุกระดับชั้น', width: 620, confirmButtonColor: '#790D20', cancelButtonColor: '#8A8A8A',
        showCancelButton: true, reverseButtons: true, confirmButtonText: 'ยืนยันและส่งคะแนน', cancelButtonText: 'กลับไปตรวจสอบ',
        html: `<p>คุณกำลังยืนยันคะแนนผู้เข้าประกวดทั้งหมดในทุกระดับชั้นที่ได้รับมอบหมาย เมื่อส่งแล้วจะไม่สามารถแก้ไขคะแนนได้อีก เว้นแต่ผู้ดูแลระบบจะอนุญาต</p>
          <dl class="summary-list" style="text-align:left;max-width:380px;margin:12px auto 0"><div><dt>กรรมการ</dt><dd>${esc(S.bundle.judge.judgeName)}</dd></div>
          <div><dt>จำนวนระดับชั้น</dt><dd>${esc(v.gradeCount)}</dd></div><div><dt>ผู้เข้าประกวดทั้งหมด</dt><dd>${esc(v.expectedContestantCount)} คน</dd></div></dl>` });
      if (!r.isConfirmed) return;
      const res = await J.api('submitAllGradeScores', { idempotencyKey: idemKey(), clientPendingCount: S.saver.pendingCount() });
      try { sessionStorage.removeItem('pk_final_idem'); } catch (e) { /* ignore */ }
      S.store.clearAll();
      S.bundle.finalSubmission = res.finalSubmission;
      render();
      window.scrollTo({ top: 0 });
    } catch (err) {
      if (err.code === 'INCOMPLETE' && err.data) box.innerHTML = missingHtml(err.data.missing || [], err.data.issues || []);
      else box.innerHTML = `<div class="error-summary" role="alert">${esc(err.message)}</div>`;
    } finally {
      S.submitting = false;
      const b2 = document.getElementById('submit-all');
      if (b2) { b2.disabled = false; b2.classList.remove('is-loading'); }
    }
  }

  async function boot() {
    root.innerHTML = '<div class="skeleton" style="height:90px;margin-bottom:14px"></div><div class="skeleton" style="height:420px"></div>';
    PK.applySettings({ animationEnabled: false });
    if (!PKApi.isConfigured()) { root.innerHTML = PK.stateBox('error', 'ระบบยังไม่ได้เชื่อมต่อฐานข้อมูล', ''); PK.icons(); return; }
    await J.resolveAuth(root);
    try { S.bundle = await J.load(root); } catch (err) { PK.showError(root, err, boot); return; }
    S.store = window.PKDraftStore(S.bundle.judge.judgeId, S.bundle.competition.competitionId);
    S.saver = window.PKAutoSaver({
      store: S.store, baseRevisionOf: (cid) => (S.bundle.scores[cid] || {}).revision,
      send: (cid, entry, requestId) => J.api('autoSaveScore', { contestantId: cid, criteriaVersion: entry.criteriaVersion, scoreGeneration: entry.scoreGeneration || 0, scores: entry.scores, clientRevision: entry.clientRevision, requestId }),
      onStatus: (cid, status, info) => { if (info && info.submission && status === 'saved') S.bundle.scores[cid] = info.submission; if (['saved', 'stale', 'offline', 'error'].includes(status)) render(); }
    });
    const merge = J.mergeLocal(S.bundle, S.store);
    const more = await J.resolveConflicts(S.bundle, S.store, merge.conflicts);
    render();
    merge.toSync.concat(more).forEach((cid) => S.saver.flush(cid));
  }
  boot();
};
