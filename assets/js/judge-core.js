/**
 * PK Christmas 2026 — judge-core.js
 * ส่วนกลางของหน้ากรรมการ (ให้คะแนน + ตรวจสอบคะแนน)
 * - เข้าใช้งาน: ลิงก์ ?t=TOKEN (Secure Link) หรือเลือกชื่อครั้งเดียว (Simple Mode) — ไม่มี Username/Password
 * - โหลดข้อมูลทั้งหมดใน 1 Request (getJudgeAssignments)
 * - รวมคะแนนร่างบนอุปกรณ์กับ Server ตาม revision และถามกรรมการเมื่อขัดแย้ง
 */
window.PKJudge = (function () {
  const AUTH_KEY = 'pk_judge_auth';
  const esc = (v) => String(v === null || v === undefined ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const Auth = {
    get() { try { return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null'); } catch (e) { return null; } },
    set(a) { try { localStorage.setItem(AUTH_KEY, JSON.stringify(a)); } catch (e) { /* ignore */ } },
    clear() { try { localStorage.removeItem(AUTH_KEY); } catch (e) { /* ignore */ } }
  };
  let auth = null;
  const api = (action, payload) => PKApi.post(action, payload || {}, { judge: auth && (auth.token ? { token: auth.token } : { judgeId: auth.judgeId }) });

  const AUTH_ERRORS = ['JUDGE_TOKEN_INVALID', 'JUDGE_TOKEN_EXPIRED', 'JUDGE_UNAUTHORIZED', 'JUDGE_SECURE_REQUIRED'];

  /** หน้าจอเลือกชื่อกรรมการ (Simple Mode) หรือแจ้งให้ใช้ลิงก์ (Secure Mode) */
  function chooser(root, message) {
    return new Promise(async (resolve) => {
      root.innerHTML = '<div class="skeleton" style="height:320px;max-width:560px;margin:40px auto"></div>';
      let data;
      try { data = await PKApi.get('getAvailableJudges'); }
      catch (err) { root.innerHTML = PK.stateBox('error', 'เข้าสู่ระบบกรรมการไม่ได้', err.message); PK.icons(); return; }
      if (!data.configured) { root.innerHTML = PK.stateBox('empty', 'ยังไม่เปิดระบบกรรมการ', 'ผู้ดูแลระบบยังไม่ได้ตั้งค่า World Culture Fashion Show'); PK.icons(); return; }
      if (data.mode !== 'simple') {
        root.innerHTML = `<div class="judge-gate">${message ? `<div class="alert alert-warn"><i data-lucide="alert-triangle"></i><div>${esc(message)}</div></div>` : ''}
          <img src="assets/images/decor/star.svg" alt="" style="width:72px;margin:0 auto 10px">
          <h2>เข้าสู่ระบบกรรมการด้วยลิงก์เฉพาะบุคคล</h2>
          <p class="muted">กรุณาสแกน QR Code หรือเปิดลิงก์ที่ได้รับจากผู้ดูแลระบบ<br>ระบบนี้ไม่ต้องใช้ชื่อผู้ใช้หรือรหัสผ่าน</p></div>`;
        PK.icons();
        return;
      }
      root.innerHTML = `<div class="judge-gate">${message ? `<div class="alert alert-warn"><i data-lucide="alert-triangle"></i><div>${esc(message)}</div></div>` : ''}
        <img src="assets/images/decor/star.svg" alt="" style="width:72px;margin:0 auto 10px">
        <h2>เลือกชื่อกรรมการ</h2><p class="muted">${esc(data.competitionNameTH || '')} · เลือกเพียงครั้งเดียว ระบบจะจำไว้ในอุปกรณ์นี้</p>
        <div class="judge-pick">${data.judges.map((j) => `<button type="button" data-j="${esc(j.judgeId)}" data-n="${esc(j.judgeName)}"><span class="no">${esc(j.judgeNumber || '')}</span>${esc(j.judgeName)}</button>`).join('') || '<p class="muted">ยังไม่มีรายชื่อกรรมการ</p>'}</div>
        <p class="form-hint" style="margin-top:16px">โหมดเลือกชื่อ: ใช้เฉพาะอุปกรณ์ที่ผู้จัดงานควบคุม</p></div>`;
      PK.icons();
      root.querySelectorAll('[data-j]').forEach((b) => b.onclick = async () => {
        const ok = await PK.confirmDialog(`ยืนยันว่าคุณคือ "${b.dataset.n}"`, 'คะแนนทั้งหมดจะบันทึกในชื่อนี้', 'ใช่ ฉันคือกรรมการท่านนี้');
        if (!ok) return;
        const a = { judgeId: b.dataset.j, judgeName: b.dataset.n };
        Auth.set(a);
        resolve(a);
      });
    });
  }

  /** หา auth: ?t=TOKEN → ที่บันทึกไว้ → หน้าเลือกชื่อ */
  async function resolveAuth(root, message) {
    const t = new URLSearchParams(location.search).get('t');
    if (t) {
      Auth.set({ token: t });
      const u = new URL(location.href); u.searchParams.delete('t');
      history.replaceState(null, '', u.pathname + u.search);  // ไม่ทิ้ง Token ไว้ใน URL/ประวัติ
    }
    auth = Auth.get();
    if (!auth || message) auth = await chooser(root, message);
    return auth;
  }

  /** โหลดข้อมูล + จัดการ auth ที่ใช้ไม่ได้แล้ว */
  async function load(root) {
    for (let i = 0; i < 2; i++) {
      try { return await api('getJudgeAssignments'); }
      catch (err) {
        if (AUTH_ERRORS.includes(err.code)) { Auth.clear(); auth = await chooser(root, err.message); continue; }
        throw err;
      }
    }
    throw new Error('เข้าสู่ระบบกรรมการไม่สำเร็จ');
  }

  const sameScores = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b || {});

  /**
   * รวมร่างบนอุปกรณ์เข้ากับข้อมูล Server
   * คืน { toSync:[cid], conflicts:[{cid, local, server}], dropped:n }
   */
  function mergeLocal(bundle, store) {
    const out = { toSync: [], conflicts: [], dropped: 0 };
    const all = store.all();
    Object.keys(all).forEach((cid) => {
      const local = all[cid];
      const c = bundle.contestants.find((x) => x.contestantId === cid);
      const crit = c && bundle.criteria[c.divisionId];
      const server = bundle.scores[cid];
      if (!c || !crit || local.criteriaVersion !== crit.version) { store.remove(cid); out.dropped++; return; }
      // ร่างจากรอบก่อนที่ผู้ดูแลล้างคะแนน → ทิ้ง ไม่ส่งกลับเข้าระบบ
      if ((local.scoreGeneration || 0) !== ((bundle.scoreGeneration || {})[c.divisionId] || 0)) { store.remove(cid); out.dropped++; return; }
      if (local.synced) { if ((server && server.revision) >= local.clientRevision) store.remove(cid); return; }
      const srvRev = server ? server.revision : 0;
      if (srvRev >= local.clientRevision) { store.remove(cid); return; }            // Server มีข้อมูลนี้แล้ว
      if (srvRev > (local.baseRevision || 0) && !sameScores(server.scores, local.scores)) {
        out.conflicts.push({ cid, local, server, contestant: c });                  // อุปกรณ์อื่นแก้ไขหลังจากที่เครื่องนี้เห็นล่าสุด
        return;
      }
      applyLocal(bundle, cid, local);
      out.toSync.push(cid);
    });
    return out;
  }

  function applyLocal(bundle, cid, local) {
    const c = bundle.contestants.find((x) => x.contestantId === cid);
    const crit = bundle.criteria[c.divisionId];
    bundle.scores[cid] = Object.assign({}, bundle.scores[cid] || {}, computeState(crit, local.scores), { local: true });
  }

  /** คำนวณคะแนนรวม/ความครบถ้วนฝั่งหน้าเว็บ (Backend คำนวณซ้ำเสมอ) */
  function computeState(crit, scores) {
    const s = {};
    crit.criteria.forEach((k) => { s[k.criterionId] = scores && scores[k.criterionId] !== undefined ? scores[k.criterionId] : null; });
    const filled = crit.criteria.filter((k) => s[k.criterionId] !== null);
    const total = Math.round(filled.reduce((a, k) => a + Number(s[k.criterionId]), 0) * 100) / 100;
    return { scores: s, totalScore: total, maxTotalScore: crit.maxTotal, filledCount: filled.length, criteriaCount: crit.criteria.length, complete: crit.criteria.length > 0 && filled.length === crit.criteria.length, criteriaVersion: crit.version };
  }

  /** ถามกรรมการว่าจะใช้คะแนนชุดไหนเมื่อขัดแย้ง */
  async function resolveConflicts(bundle, store, conflicts) {
    if (!conflicts.length) return [];
    const list = conflicts.map((x) => `<li>หมายเลข ${esc(x.contestant.contestantNumber)} ${esc(x.contestant.studentName)} — อุปกรณ์นี้ ${esc(computeState(bundle.criteria[x.contestant.divisionId], x.local.scores).totalScore)} / Server ${esc(x.server.totalScore)}</li>`).join('');
    const r = await Swal.fire({ icon: 'warning', title: 'พบคะแนนไม่ตรงกัน', width: 640, allowOutsideClick: false,
      html: `<p style="text-align:left">คะแนนบนอุปกรณ์นี้ยังไม่ได้ส่ง แต่มีการบันทึกคะแนนจากอุปกรณ์อื่นภายหลัง</p><ul style="text-align:left">${list}</ul>`,
      showDenyButton: true, confirmButtonText: 'ใช้คะแนนบนอุปกรณ์นี้', denyButtonText: 'ใช้คะแนนบน Server', confirmButtonColor: '#790D20', denyButtonColor: '#174D3B' });
    const useLocal = r.isConfirmed;
    const sync = [];
    conflicts.forEach((x) => {
      if (useLocal) { store.put(x.cid, { baseRevision: x.server.revision }); applyLocal(bundle, x.cid, x.local); sync.push(x.cid); }
      else store.remove(x.cid);
    });
    return sync;
  }

  const gradeState = (bundle, gradeId) => {
    const list = bundle.contestants.filter((c) => c.gradeId === gradeId);
    const done = list.filter((c) => (bundle.scores[c.contestantId] || {}).complete).length;
    const partial = list.filter((c) => { const s = bundle.scores[c.contestantId]; return s && !s.complete && s.filledCount > 0; }).length;
    return { total: list.length, done, state: !list.length ? 'empty' : done === list.length ? 'complete' : (done || partial) ? 'partial' : 'none' };
  };
  const globalState = (bundle) => {
    const total = bundle.contestants.length;
    const done = bundle.contestants.filter((c) => (bundle.scores[c.contestantId] || {}).complete).length;
    return { total, done, percent: total ? Math.round(done / total * 100) : 0 };
  };

  function logout() { Auth.clear(); location.href = location.pathname; }

  return { esc, Auth, api, resolveAuth, load, mergeLocal, resolveConflicts, computeState, gradeState, globalState, logout, getAuth: () => auth };
})();
