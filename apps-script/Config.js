/**
 * Konfigurasi global. Semua rahasia ada di Script Properties, bukan di kode.
 *
 * Script Properties:
 *   SPREADSHEET_ID   spreadsheet "To Do List" (DEV: salinannya)
 *   API_PIN          PIN untuk web
 *   NOTES_FOLDER_ID  folder Drive untuk gambar Notes (kosong: pakai folder gambar yang sudah ada)
 *   BOT_TOKEN, CHAT_ID, WEBHOOK_SECRET, WEBAPP_URL   bot Telegram
 *   CF_ACCOUNT_ID, CF_API_TOKEN                      Cloudflare Workers AI
 *   BACKUP_FOLDER_ID (opsional)
 *
 * PENTING: sheet Work, Personal, dan Notes dipakai juga oleh TaskFlow lama.
 * Strukturnya tidak boleh diubah. Data tambahan disimpan di sheet baru Log dan _Meta.
 */

var TZ = 'Asia/Jakarta';

/** Workspace -> nama sheet. Sheet ini TIDAK punya baris header. */
var WORKSPACES = { work: 'Work', personal: 'Personal' };

/** Posisi kolom (0-based) di sheet Work / Personal, sama dengan TaskFlow lama. */
var COL = {
  id: 0,          // A
  title: 1,       // B
  description: 2, // C
  pic: 3,         // D  PIC Request (Work) / Category (Personal)
  priority: 4,    // E  Low | Medium | High
  status: 5,      // F  Todo | Progress | Waiting | Done
  due: 6,         // G  yyyy-MM-dd
  created_at: 7,  // H  ISO UTC
  updated_at: 8,  // I  ISO UTC
  label: 9,       // J  "Created/Updated: Sunday, 6 December 2026 22:50 WIB"
};
var TASK_WIDTH = 10;

var SHEETS = {
  NOTES: 'Notes',
  LOG: 'Log',
  META: '_Meta',
};

var NOTE_HEADERS = ['ID', 'Issue Date', 'Kabupaten', 'Catatan', 'Image IDs', 'Created At', 'Updated At', 'Status'];
var LOG_COLUMNS = ['ts', 'workspace', 'task_id', 'action', 'field', 'old_value', 'new_value', 'source'];
var META_COLUMNS = ['id', 'last_reminded', 'last_followup', 'snooze_until', 'done_at'];

var STATUSES = ['Todo', 'Progress', 'Waiting', 'Done'];
var PRIORITIES = ['High', 'Medium', 'Low'];
var PERSONAL_CATEGORIES = ['Learning', 'Skill', 'Habit', 'Health', 'Finance', 'Other'];

var PRIORITY_RANK = { High: 0, Medium: 1, Low: 2 };

var STATUS_EMOJI = { Todo: '⚪', Progress: '🔵', Waiting: '🟡', Done: '✅' };
var PRI_EMOJI = { High: '🔴', Medium: '🟠', Low: '⚪' };

/** Jam kerja untuk reminder per jam (inklusif). */
var WORK_HOURS = { start: 7, end: 21 };

function prop_(key, required) {
  var v = String(PropertiesService.getScriptProperties().getProperty(key) || '').trim();
  if (required && !v) throw new Error('Script Property ' + key + ' belum diisi');
  return v || '';
}

var SS_CACHE_ = null;
function ss_() {
  if (SS_CACHE_) return SS_CACHE_;
  var id = prop_('SPREADSHEET_ID');
  SS_CACHE_ = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  return SS_CACHE_;
}

/** Catatan diagnosa singkat (6 jam) untuk webhookInfo, tanpa isi rahasia. */
function diag_(key, text) {
  try {
    CacheService.getScriptCache().put('diag:' + key, nowIso_() + '  ' + String(text).slice(0, 200), 21600);
  } catch (e) {}
}
