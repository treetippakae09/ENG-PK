/**
 * PK Christmas 2026 — api.js
 * ตัวเชื่อมต่อ Google Apps Script Web App จาก GitHub Pages
 *
 * - อ่านข้อมูลสาธารณะ: GET ?action=...&payload=... (ไม่มี preflight)
 * - เขียนข้อมูล/แอดมิน: POST แบบ Simple Request (Content-Type: text/plain;charset=UTF-8)
 *   ห้ามใช้ mode:'no-cors' เพราะจะอ่าน Response ไม่ได้
 * - Apps Script ตอบผ่าน 302 redirect ไปที่ script.googleusercontent.com — fetch จะ follow ให้อัตโนมัติ
 */
(function () {
  const cfg = window.PK_CONFIG || {};

  class ApiError extends Error {
    constructor(code, message, data, requestId) {
      super(message);
      this.code = code;
      this.data = data;
      this.requestId = requestId;
    }
  }

  function newRequestId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'r-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  const TOKEN_KEY = 'pk_admin_token';
  const Session = {
    get token() { try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } },
    set(token, info) {
      try {
        sessionStorage.setItem(TOKEN_KEY, token);
        sessionStorage.setItem(TOKEN_KEY + '_info', JSON.stringify(info || {}));
      } catch (e) { /* storage blocked */ }
    },
    info() { try { return JSON.parse(sessionStorage.getItem(TOKEN_KEY + '_info') || '{}'); } catch (e) { return {}; } },
    clear() { try { sessionStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY + '_info'); } catch (e) { } }
  };

  async function request(action, payload, opts) {
    opts = opts || {};
    if (!cfg.API_URL) {
      throw new ApiError('CONFIG_MISSING', 'ยังไม่ได้ตั้งค่า API_URL ใน assets/js/config.js');
    }
    const requestId = newRequestId();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeout || cfg.REQUEST_TIMEOUT_MS || 30000);
    let res;
    try {
      if (opts.method === 'GET') {
        const url = new URL(cfg.API_URL);
        url.searchParams.set('action', action);
        url.searchParams.set('payload', JSON.stringify(payload || {}));
        url.searchParams.set('requestId', requestId);
        res = await fetch(url.toString(), { method: 'GET', redirect: 'follow', signal: controller.signal });
      } else {
        const body = { action, payload: payload || {}, requestId };
        if (opts.auth !== false && Session.token) body.token = Session.token;
        if (opts.token) body.token = opts.token;
        if (opts.judge) { body.judge = opts.judge; delete body.token; } // กรรมการ: { token } หรือ { judgeId }
        res = await fetch(cfg.API_URL, {
          method: 'POST',
          redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: JSON.stringify(body),
          signal: controller.signal
        });
      }
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') throw new ApiError('TIMEOUT', 'การเชื่อมต่อใช้เวลานานเกินไป กรุณาลองใหม่');
      throw new ApiError('NETWORK_ERROR', navigator.onLine === false ? 'ไม่มีการเชื่อมต่ออินเทอร์เน็ต' : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    }
    clearTimeout(timer);

    let json;
    try {
      json = await res.json();
    } catch (e) {
      throw new ApiError('BAD_RESPONSE', 'เซิร์ฟเวอร์ตอบกลับในรูปแบบที่ไม่ถูกต้อง (ตรวจสอบการ Deploy Apps Script ว่าตั้ง Who has access = Anyone)');
    }
    if (!json.success) {
      if (json.errorCode === 'SESSION_EXPIRED' || json.errorCode === 'UNAUTHORIZED') {
        document.dispatchEvent(new CustomEvent('pk:session-expired', { detail: json }));
      }
      throw new ApiError(json.errorCode || 'ERROR', json.message || 'เกิดข้อผิดพลาด', json.data, json.requestId);
    }
    return json.data;
  }

  window.PKApi = {
    ApiError,
    Session,
    isConfigured: () => !!cfg.API_URL,
    /** อ่านข้อมูลสาธารณะ (GET) */
    get: (action, payload, opts) => request(action, payload, Object.assign({ method: 'GET' }, opts)),
    /** เขียนข้อมูล หรือเรียก API ที่ต้องยืนยันตัวตน (POST) */
    post: (action, payload, opts) => request(action, payload, Object.assign({ method: 'POST' }, opts))
  };
})();
