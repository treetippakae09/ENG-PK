/**
 * PK Christmas 2026 — offline-sync.js
 * ที่เก็บคะแนนฉบับร่างบนอุปกรณ์ (localStorage) แยกตาม Judge ID + Competition ID + Contestant ID (ข้อ 20.5)
 * กันคะแนนหายเมื่อรีเฟรช ปิดเว็บ หรืออินเทอร์เน็ตหลุด — ถ้า localStorage ใช้ไม่ได้จะเก็บในหน่วยความจำแทน (และแจ้งผู้ใช้)
 *
 * entry = { scores:{criterionId: number|null}, criteriaVersion, clientRevision, baseRevision, synced, updatedAt }
 *   clientRevision: เลขที่เพิ่มขึ้นเสมอของการแก้ไขล่าสุดบนอุปกรณ์นี้
 *   baseRevision:   revision ของ Server ที่อุปกรณ์เห็นล่าสุดก่อนแก้ (ใช้ตรวจคะแนนขัดแย้งกับอุปกรณ์อื่น)
 */
window.PKDraftStore = function (judgeId, competitionId) {
  const KEY = `pk_judge_draft:${judgeId}:${competitionId}`;
  let memory = {};
  let persistent = true;

  function read() {
    try { const raw = localStorage.getItem(KEY); return raw ? JSON.parse(raw) : {}; }
    catch (e) { persistent = false; return memory; }
  }
  function write(map) {
    memory = map;
    try { localStorage.setItem(KEY, JSON.stringify(map)); persistent = true; }
    catch (e) { persistent = false; }
  }
  let data = read();

  return {
    get persistent() { return persistent; },
    all: () => Object.assign({}, data),
    get: (cid) => data[cid] || null,
    put(cid, entry) { data[cid] = Object.assign({}, data[cid] || {}, entry, { updatedAt: Date.now() }); write(data); return data[cid]; },
    /** ทำเครื่องหมายว่าส่งสำเร็จ (เฉพาะเมื่อยังเป็นการแก้ไขเดียวกับที่ส่ง เพื่อไม่ทับการแก้ไขที่ใหม่กว่า) */
    markSynced(cid, clientRevision, serverRevision) {
      const e = data[cid];
      if (!e) return;
      e.baseRevision = serverRevision;
      if (e.clientRevision === clientRevision) e.synced = true;
      write(data);
    },
    remove(cid) { delete data[cid]; write(data); },
    pending: () => Object.keys(data).filter((k) => data[k] && !data[k].synced),
    /** ล้างร่างที่ส่งแล้ว (หลังส่งคะแนนครั้งสุดท้ายสำเร็จ) */
    clearSynced() { Object.keys(data).forEach((k) => { if (data[k].synced) delete data[k]; }); write(data); },
    clearAll() { data = {}; write(data); }
  };
};
