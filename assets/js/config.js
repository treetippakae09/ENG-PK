/**
 * PK Christmas 2026 — config.js
 * ===========================================================
 *  จุดเดียวที่ต้องแก้: นำ Web App URL จากการ Deploy Google Apps Script มาใส่ใน API_URL
 *  ตัวอย่าง: 'https://script.google.com/macros/s/AKfycb..../exec'
 *  (URL นี้ไม่ใช่ความลับ — ความปลอดภัยตรวจสอบที่ Backend ทั้งหมด ห้ามใส่รหัสผ่านหรือ Token ในไฟล์นี้)
 * ===========================================================
 */
window.PK_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbxQ7tP9kCYMBceszhh0X9eoVue-HNk8KNn8efDyJE2C0Zmq_tgLUDEbbVMhNXlqXmMwXg/exec',

  // ค่าอื่น ๆ (ปกติไม่ต้องแก้)
  REQUEST_TIMEOUT_MS: 30000,
  LOGO_PATH: 'assets/images/school-logo.png',
  LOGO_FALLBACK: 'assets/images/school-logo-placeholder.svg',
  TIMEZONE: 'Asia/Bangkok'
};
