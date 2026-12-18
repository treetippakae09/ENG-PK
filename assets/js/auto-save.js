/**
 * PK Christmas 2026 — auto-save.js
 * บันทึกคะแนนอัตโนมัติ (ข้อ 20): แก้คะแนน → เก็บร่างในเครื่องทันที → Debounce ~1 วินาที → ส่ง autoSaveScore
 * → รอ Backend ยืนยันก่อนแสดง "บันทึกอัตโนมัติแล้ว" · เน็ตหลุด → เก็บคิว + Retry แบบ Backoff + ส่งเมื่อกลับมาออนไลน์
 * ไม่ใช้ Popup — รายงานสถานะผ่าน onStatus(contestantId, status, info)
 *
 * status: saving | saved | pending | offline | retrying | error | stale | locked
 */
window.PKAutoSaver = function (opts) {
  const store = opts.store;
  const send = opts.send;                 // (cid, entry, requestId) => Promise<response data>
  const onStatus = opts.onStatus || function () {};
  const DEBOUNCE = opts.debounceMs || 1000;
  const timers = {}, inFlight = {}, again = {}, retryAt = {}, attempts = {};
  let seq = 0, stopped = false;

  /** เลข revision ที่เพิ่มขึ้นเสมอ (ไม่ซ้ำแม้กดเร็ว ๆ หรือเวลาเครื่องเท่ากัน) */
  let last = 0;
  const nextRevision = () => { const r = Math.max(Date.now() * 1000 + (seq++ % 1000), last + 1); last = r; return r; };

  function change(cid, scores, criteriaVersion, extra) {
    const prev = store.get(cid) || {};
    const entry = store.put(cid, { ...(extra || {}), scores, criteriaVersion, clientRevision: nextRevision(), baseRevision: prev.baseRevision || (opts.baseRevisionOf ? Number(opts.baseRevisionOf(cid)) || 0 : 0), synced: false });
    onStatus(cid, navigator.onLine === false ? 'offline' : 'pending', { entry });
    schedule(cid, DEBOUNCE);
  }

  function schedule(cid, ms) {
    clearTimeout(timers[cid]);
    timers[cid] = setTimeout(() => flush(cid), ms);
  }

  async function flush(cid) {
    if (stopped) return;
    clearTimeout(timers[cid]);
    const entry = store.get(cid);
    if (!entry || entry.synced) return;
    if (inFlight[cid]) { again[cid] = true; return; }
    if (navigator.onLine === false) { onStatus(cid, 'offline', { entry }); return; }
    inFlight[cid] = true;
    onStatus(cid, attempts[cid] ? 'retrying' : 'saving', { entry });
    const sentRevision = entry.clientRevision;
    try {
      const res = await send(cid, entry, `${cid}:${sentRevision}`);
      attempts[cid] = 0;
      if (res.accepted || res.duplicate) {
        store.markSynced(cid, sentRevision, res.submission.revision);
        const latest = store.get(cid);
        onStatus(cid, latest && !latest.synced ? 'pending' : 'saved', { submission: res.submission, at: new Date() });
      } else if (res.stale) {
        // Server มีคะแนนที่ใหม่กว่า (เช่นจากอุปกรณ์อื่น) → ใช้ของ Server และแจ้งกรรมการ
        store.remove(cid);
        onStatus(cid, 'stale', { submission: res.submission, reset: !!res.reset });
      }
    } catch (err) {
      const fatal = ['SCORES_LOCKED', 'JUDGING_CLOSED', 'CRITERIA_CHANGED', 'NOT_ASSIGNED', 'INVALID_SCORE', 'JUDGE_UNAUTHORIZED', 'JUDGE_TOKEN_INVALID', 'JUDGE_TOKEN_EXPIRED', 'JUDGE_SECURE_REQUIRED', 'MODULE_DISABLED'];
      if (fatal.includes(err.code)) {
        onStatus(cid, err.code === 'SCORES_LOCKED' ? 'locked' : 'error', { error: err });
      } else {
        attempts[cid] = (attempts[cid] || 0) + 1;
        const delay = Math.min(30000, 2000 * Math.pow(2, attempts[cid] - 1)) + Math.random() * 500;
        retryAt[cid] = Date.now() + delay;
        onStatus(cid, navigator.onLine === false || err.code === 'NETWORK_ERROR' ? 'offline' : 'retrying', { error: err, retryIn: delay });
        schedule(cid, delay);
      }
    } finally {
      inFlight[cid] = false;
      if (again[cid]) { again[cid] = false; schedule(cid, 50); }
    }
  }

  function flushAll() { store.pending().forEach((cid) => flush(cid)); }
  /** รอให้คิวว่าง (ใช้ก่อนส่งคะแนนครั้งสุดท้าย) */
  async function drain(timeoutMs) {
    const end = Date.now() + (timeoutMs || 15000);
    flushAll();
    while (Date.now() < end) {
      if (!store.pending().length && !Object.values(inFlight).some(Boolean)) return true;
      await new Promise((r) => setTimeout(r, 300));
    }
    return !store.pending().length;
  }

  window.addEventListener('online', () => { Object.keys(attempts).forEach((k) => { attempts[k] = 0; }); flushAll(); });
  window.addEventListener('offline', () => store.pending().forEach((cid) => onStatus(cid, 'offline', {})));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });

  return {
    change, flush, flushAll, drain,
    pendingCount: () => store.pending().length,
    isPending: (cid) => { const e = store.get(cid); return !!(e && !e.synced); },
    stop: () => { stopped = true; Object.values(timers).forEach(clearTimeout); }
  };
};
