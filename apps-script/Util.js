function nowIso_() {
  return new Date().toISOString(); // UTC, sama dengan format TaskFlow lama
}

function todayStr_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
}

function addDaysStr_(dateStr, days) {
  var d = parseDate_(dateStr);
  d.setDate(d.getDate() + days);
  return Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
}

/** 'yyyy-MM-dd' -> Date tengah hari (aman dari geser zona). */
function parseDate_(s) {
  var p = String(s).split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0);
}

function isDate_(v) {
  return Object.prototype.toString.call(v) === '[object Date]';
}

/** Nilai sel tanggal (Date atau string) -> 'yyyy-MM-dd' atau ''. */
function normDate_(v) {
  if (!v) return '';
  if (isDate_(v)) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  var s = String(v).trim();
  var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  var m2 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); // dd/MM/yyyy
  if (m2) return m2[3] + '-' + ('0' + m2[2]).slice(-2) + '-' + ('0' + m2[1]).slice(-2);
  return '';
}

/** Nilai sel waktu -> ISO string. Mendukung Date, ISO, dan 'dd/MM/yyyy HH:mm:ss' (WIB). */
function normDateTime_(v) {
  if (!v) return '';
  if (isDate_(v)) return v.toISOString();
  var s = String(v).trim();
  var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (m) {
    var iso =
      m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) +
      'T' + ('0' + m[4]).slice(-2) + ':' + m[5] + ':' + (m[6] || '00') + '+07:00';
    return new Date(iso).toISOString();
  }
  return s;
}

/** Hari (WIB) dari ISO datetime, 'yyyy-MM-dd'. */
function dayOf_(iso) {
  if (!iso) return '';
  var d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso).slice(0, 10);
  return Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
}

/** Label kolom J, sama persis dengan TaskFlow lama. */
function legacyLabel_(date) {
  return 'Created/Updated: ' + Utilities.formatDate(date || new Date(), TZ, 'EEEE, d MMMM yyyy HH:mm') + ' WIB';
}

/** Format waktu Notes lama: 'dd/MM/yyyy HH:mm:ss' WIB. */
function legacyNoteTime_(date) {
  return Utilities.formatDate(date || new Date(), TZ, 'dd/MM/yyyy HH:mm:ss');
}

var HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
var BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** '2026-12-14' -> 'Sen 14 Des' */
function fmtDate_(s) {
  if (!s) return '-';
  var d = parseDate_(s);
  return HARI[d.getDay()] + ' ' + d.getDate() + ' ' + BULAN[d.getMonth()];
}

/** ID gaya TaskFlow lama: base36 waktu + acak, mis. 'ms2qdlxye7k5j5puthl'. */
function newTaskId_() {
  var rand = Utilities.getUuid().replace(/-/g, '').toLowerCase();
  var r36 = '';
  for (var i = 0; i < 8; i++) r36 += parseInt(rand.charAt(i), 16).toString(36);
  return Date.now().toString(36) + r36 + rand.slice(8, 11);
}

function escHtml_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}
