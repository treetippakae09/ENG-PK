#!/usr/bin/env python3
"""
Dev-only preview server (ไม่ใช่ส่วนของ Production)
- เสิร์ฟไฟล์เว็บไซต์ที่ http://localhost:8787/
- /api รันโค้ด Apps Script จริงใน apps-script/*.gs ด้วย JavaScriptCore + mock Google Sheets ในหน่วยความจำ
  (สถานะเก็บที่ tests/.dev-state.json — ลบไฟล์เพื่อเริ่มใหม่)
- config.js ถูกแทน API_URL ด้วย /api เฉพาะตอนเสิร์ฟผ่านเซิร์ฟเวอร์นี้ ไฟล์จริงไม่ถูกแก้ไข
ใช้บน macOS:  python3 tests/dev-server.py            (ฐานข้อมูลว่าง)
             python3 tests/dev-server.py --sample   (ใส่ข้อมูลตัวอย่าง [ตัวอย่าง] จาก tests/sample-data.js)
"""
import http.server, json, os, re, subprocess, sys, tempfile, urllib.parse, threading
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
GAS = os.path.join(ROOT, 'apps-script')
STATE = os.path.join(ROOT, 'tests', '.dev-state.json')
JSC = '/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc'
FILES = ['Utilities.gs', 'Database.gs', 'Auth.gs', 'Settings.gs', 'Structure.gs', 'Competitions.gs',
         'Announcements.gs', 'Calendar.gs', 'Registrations.gs', 'Results.gs', 'Uploads.gs', 'FashionShow.gs', 'Judges.gs', 'ScoringCriteria.gs', 'Scoring.gs', 'FinalSubmission.gs', 'Ranking.gs', 'Ceremony.gs', 'Reports.gs', 'Certificates.gs', 'Code.gs']
LOCK = threading.Lock()
SAMPLE = '--sample' in sys.argv

def run_backend(kind, data):
    state = open(STATE).read() if os.path.exists(STATE) else ''
    script = """
__loadState(%s);
if (!MOCK_SS.sheets['Settings']) migrateDatabase();
if (%s) { seedSampleData(); seedFashionSample(); seedCeremonySample(); }
var __out = %s;
print('__STATE__' + __dumpState());
print('__OUT__' + __out.text);
""" % (json.dumps(state or None), 'true' if SAMPLE else 'false',
       "doGet({parameter: %s})" % json.dumps(data) if kind == 'GET'
       else "doPost({postData: {contents: %s}})" % json.dumps(data))
    with tempfile.NamedTemporaryFile('w', suffix='.js', delete=False) as f:
        f.write(script); path = f.name
    try:
        # jsc เปิดไฟล์ที่ path มีอักษรไทยแบบ absolute ไม่ได้ จึงรันด้วย path สัมพัทธ์จาก ROOT
        r = subprocess.run([JSC, 'tests/gas-mock.js'] + ['apps-script/' + x for x in FILES] + ['tests/sample-data.js', path],
                           capture_output=True, text=True, timeout=30, cwd=ROOT)
    finally:
        os.unlink(path)
    out = r.stdout
    if '__OUT__' not in out:
        return json.dumps({'success': False, 'message': 'dev backend crashed: ' + (out + r.stderr)[-800:], 'errorCode': 'DEV_ERROR'})
    st = out.split('__STATE__', 1)[1].split('\n__OUT__', 1)[0]
    open(STATE, 'w').write(st)
    return out.split('__OUT__', 1)[1].strip()

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def _json(self, body):
        b = body.encode('utf-8'); self.send_response(200)
        self.send_header('Content-Type', 'application/json; charset=utf-8'); self.send_header('Content-Length', str(len(b)))
        self.end_headers(); self.wfile.write(b)
    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        if u.path == '/api':
            q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
            with LOCK: return self._json(run_backend('GET', q))
        if u.path.endswith('assets/js/config.js'):
            src = open(os.path.join(ROOT, 'assets/js/config.js'), encoding='utf-8').read()
            # แทนทุกค่า (รวม URL จริง) ด้วย /api ของเซิร์ฟเวอร์ทดสอบ — กันไม่ให้หน้าทดสอบยิงไปยังระบบจริง
            src = re.sub(r"API_URL:\s*'[^']*'", "API_URL: location.origin + '/api'", src)
            b = src.encode('utf-8'); self.send_response(200)
            self.send_header('Content-Type', 'application/javascript; charset=utf-8'); self.end_headers(); return self.wfile.write(b)
        return super().do_GET()
    def do_POST(self):
        if urllib.parse.urlparse(self.path).path != '/api': return self.send_error(404)
        body = self.rfile.read(int(self.headers.get('Content-Length', 0))).decode('utf-8')
        with LOCK: return self._json(run_backend('POST', body))
    def log_message(self, *a): pass

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 8787))
    print('PK Christmas dev server: http://localhost:%d/' % port)
    http.server.ThreadingHTTPServer(('127.0.0.1', port), H).serve_forever()
