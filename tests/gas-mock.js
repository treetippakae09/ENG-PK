// Minimal in-memory Google Apps Script mocks for logic testing under jsc.
var console = { log: print, error: function (m) { print('ERR: ' + m); } };
function MockRange(sheet, r, c, nr, nc) { this.s = sheet; this.r = r; this.c = c; this.nr = nr || 1; this.nc = nc || 1; }
MockRange.prototype.getValues = function () {
  var out = [];
  for (var i = 0; i < this.nr; i++) { var row = []; for (var j = 0; j < this.nc; j++) { var v = (this.s.data[this.r - 1 + i] || [])[this.c - 1 + j]; row.push(v === undefined ? '' : v); } out.push(row); }
  return out;
};
MockRange.prototype.setValues = function (vals) {
  if (vals.length !== this.nr || vals[0].length !== this.nc) throw new Error('dimension mismatch ' + vals.length + 'x' + vals[0].length + ' vs ' + this.nr + 'x' + this.nc);
  if (this.c - 1 + this.nc > this.s.maxCols) throw new Error('out of bounds cols');
  for (var i = 0; i < this.nr; i++) { this.s.data[this.r - 1 + i] = this.s.data[this.r - 1 + i] || []; for (var j = 0; j < this.nc; j++) { var v = vals[i][j]; if (typeof v === 'string' && v.charAt(0) === "'") v = v.substring(1); this.s.data[this.r - 1 + i][this.c - 1 + j] = v; } }
  return this;
};
MockRange.prototype.setValue = function (v) { return this.setValues([[v]]); };
['setFontWeight', 'setBackground', 'setFontColor', 'setNumberFormat'].forEach(function (m) { MockRange.prototype[m] = function () { return this; }; });
function MockSheet(name) { this.name = name; this.data = []; this.maxCols = 26; this.maxRows = 1000; }
MockSheet.prototype.getLastRow = function () { var n = 0; this.data.forEach(function (r, i) { if (r && r.some(function (v) { return v !== '' && v !== undefined; })) n = i + 1; }); return n; };
MockSheet.prototype.getLastColumn = function () { var n = 0; this.data.forEach(function (r) { if (r) r.forEach(function (v, j) { if (v !== '' && v !== undefined) n = Math.max(n, j + 1); }); }); return n; };
MockSheet.prototype.getMaxColumns = function () { return this.maxCols; };
MockSheet.prototype.getMaxRows = function () { return this.maxRows; };
MockSheet.prototype.insertColumnsAfter = function (a, n) { this.maxCols += n; };
MockSheet.prototype.insertRowsAfter = function (a, n) { this.maxRows += n; };
MockSheet.prototype.getRange = function (r, c, nr, nc) { return new MockRange(this, r, c, nr, nc); };
MockSheet.prototype.setFrozenRows = function () { };
var MOCK_SS = { sheets: {}, getSheetByName: function (n) { return this.sheets[n] || null; }, insertSheet: function (n) { return (this.sheets[n] = new MockSheet(n)); } };
var SpreadsheetApp = { openById: function () { return MOCK_SS; }, flush: function () { } };
var _uuidN = 0;
function hashStr(s) { var h1 = 0x811c9dc5, out = []; for (var k = 0; k < 32; k++) { for (var i = 0; i < s.length; i++) { h1 ^= s.charCodeAt(i) + k; h1 = Math.imul(h1, 16777619); } out.push((h1 >>> 0) % 256 - 128); } return out; }
var Utilities = {
  getUuid: function () { _uuidN++; return 'uuid-' + ('0000' + _uuidN).slice(-4) + '-xxxx'; },
  formatDate: function (d) { var t = new Date(d.getTime() + 7 * 3600000); return t.toISOString().substring(0, 19) + '+07:00'; },
  computeDigest: function (alg, s) { return hashStr(String(s)); },
  computeHmacSha256Signature: function (v, k) { return hashStr(k + '|' + v); },
  DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 }
};
var _props = {};
var PropertiesService = { getScriptProperties: function () { return { getProperty: function (k) { return _props.hasOwnProperty(k) ? _props[k] : null; }, setProperty: function (k, v) { _props[k] = String(v); }, deleteProperty: function (k) { delete _props[k]; } }; } };
var _cache = {};
var CacheService = { getScriptCache: function () { return { get: function (k) { return _cache.hasOwnProperty(k) ? _cache[k] : null; }, put: function (k, v) { _cache[k] = v; }, remove: function (k) { delete _cache[k]; } }; } };
var LockService = { getScriptLock: function () { return { tryLock: function () { return true; }, waitLock: function () { }, releaseLock: function () { } }; } };
var Logger = { log: function () { } };
var ContentService = { MimeType: { JSON: 'json' }, createTextOutput: function (t) { return { text: t, setMimeType: function () { return this; } }; } };

// ---- state persistence (dev server) ----
function __dumpState() {
  var sheets = {};
  Object.keys(MOCK_SS.sheets).forEach(function (n) { var s = MOCK_SS.sheets[n]; sheets[n] = { data: s.data, maxCols: s.maxCols, maxRows: s.maxRows }; });
  return JSON.stringify({ sheets: sheets, props: _props, cache: _cache, uuid: _uuidN });
}
function __loadState(json) {
  if (!json) return;
  var st = JSON.parse(json);
  Object.keys(st.sheets).forEach(function (n) { var s = new MockSheet(n); s.data = st.sheets[n].data; s.maxCols = st.sheets[n].maxCols; s.maxRows = st.sheets[n].maxRows; MOCK_SS.sheets[n] = s; });
  _props = st.props; _cache = st.cache; _uuidN = st.uuid;
}

// ---- Drive / Blob mocks (Phase 3 uploads) ----
Utilities.base64Decode = function (s) {
  var A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', out = [], buf = 0, bits = 0;
  s = String(s).replace(/[^A-Za-z0-9+/]/g, '');
  for (var i = 0; i < s.length; i++) { buf = (buf << 6) | A.indexOf(s[i]); bits += 6; if (bits >= 8) { bits -= 8; var v = (buf >> bits) & 255; out.push(v > 127 ? v - 256 : v); } }
  return out;
};
Utilities.newBlob = function (bytes, mime, name) { return { bytes: bytes, mime: mime, name: name, getDataAsString: function () { return bytes.map(function (b) { return String.fromCharCode(b < 0 ? b + 256 : b); }).join(''); } }; };
var MOCK_FILES = [];
var MockFolder = function (id) { this.id = id; };
MockFolder.prototype.getId = function () { return this.id; };
MockFolder.prototype.isTrashed = function () { return false; };
MockFolder.prototype.createFile = function (blob) { var f = { id: 'file-' + (MOCK_FILES.length + 1), blob: blob, sharing: null, getId: function () { return this.id; }, setSharing: function (a, p) { this.sharing = a + ':' + p; } }; MOCK_FILES.push(f); return f; };
MockFolder.prototype.getFoldersByName = function () { return { hasNext: function () { return false; } }; };
MockFolder.prototype.createFolder = function (n) { return new MockFolder('folder-' + n.length + '-' + Math.random().toString(36).slice(2, 6)); };
var DriveApp = {
  Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' }, Permission: { VIEW: 'VIEW' },
  getFolderById: function (id) { return new MockFolder(id); },
  createFolder: function (n) { return new MockFolder('root-folder'); }
};
