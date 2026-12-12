/**
 * Fungsi sekali jalan. Jalankan dari editor Apps Script (pilih fungsi -> Run).
 */

/**
 * Siapkan sheet tambahan (Log, _Meta). Sheet Work, Personal, dan Notes TIDAK disentuh.
 * Jalankan sekali setelah SPREADSHEET_ID diisi.
 */
function setupSheets() {
  var ss = ss_();
  ['Work', 'Personal', 'Notes'].forEach(function (n) {
    if (!ss.getSheetByName(n)) throw new Error('Sheet "' + n + '" tidak ditemukan. Cek SPREADSHEET_ID.');
  });
  logSheet_();
  metaSheet_();
  Logger.log('Siap. Work: ' + readTasks_('work').length + ' task, Personal: ' + readTasks_('personal').length + ', Notes: ' + readNotes_().length);
}

/** Pasang 4 trigger reminder + backup mingguan. Aman dijalankan ulang (trigger lama dihapus). */
function setupTriggers() {
  var managed = ['morningBriefing', 'hourlyCheck', 'waitingFollowup', 'eveningRecap', 'weeklyBackup'];
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (managed.indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('morningBriefing').timeBased().everyDays(1).atHour(7).nearMinute(30).inTimezone(TZ).create();
  ScriptApp.newTrigger('hourlyCheck').timeBased().everyHours(1).create();
  ScriptApp.newTrigger('waitingFollowup').timeBased().everyDays(1).atHour(10).nearMinute(0).inTimezone(TZ).create();
  ScriptApp.newTrigger('eveningRecap').timeBased().everyDays(1).atHour(16).nearMinute(30).inTimezone(TZ).create();
  ScriptApp.newTrigger('weeklyBackup').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(22).inTimezone(TZ).create();
  Logger.log('Trigger terpasang: ' + managed.join(', '));
}

/**
 * URL yang didaftarkan ke Telegram. Kalau WEBHOOK_PROXY_URL diisi (Cloudflare Worker di folder
 * telegram-proxy/), Telegram memanggil Worker itu, lalu Worker meneruskan ke web app ini.
 * Tanpa perantara, Telegram menganggap redirect 302 dari Apps Script sebagai gagal dan mengirim ulang.
 */
function webhookUrl_() {
  var proxy = prop_('WEBHOOK_PROXY_URL');
  var base = proxy ? proxy.replace(/\/+$/, '') + '/' : prop_('WEBAPP_URL', true);
  return base + '?secret=' + encodeURIComponent(prop_('WEBHOOK_SECRET', true));
}

/**
 * Daftarkan webhook Telegram ke URL web app.
 * Isi Script Property WEBAPP_URL dengan URL deployment (…/exec) dulu.
 */
function setWebhook() {
  var url = webhookUrl_();
  var res = tg_('setWebhook', {
    url: url,
    allowed_updates: ['message', 'edited_message', 'callback_query'],
    drop_pending_updates: true,
  });
  Logger.log(JSON.stringify(res));
  tg_('setMyCommands', {
    commands: [
      { command: 'today', description: 'Deadline hari ini, overdue, P1' },
      { command: 'overdue', description: 'Yang lewat deadline' },
      { command: 'waiting', description: 'Menunggu dept lain' },
      { command: 'list', description: 'Semua task aktif' },
      { command: 'done', description: 'Tandai selesai' },
      { command: 'add', description: 'Input manual tanpa AI' },
      { command: 'stats', description: 'Ringkasan' },
      { command: 'help', description: 'Bantuan' },
    ],
  });
}

/** Status webhook tanpa menampilkan secret, aman untuk disalin ke orang lain. */
function diagGet_(key) {
  return CacheService.getScriptCache().get('diag:' + key);
}

function webhookInfo() {
  var r = (tg_('getWebhookInfo', {}) || {}).result || {};
  var expected = webhookUrl_();
  var last = r.last_error_date ? new Date(r.last_error_date * 1000).toISOString() : '-';
  Logger.log(
    [
      'webhook terpasang : ' + (r.url ? 'ya' : 'TIDAK'),
      'lewat perantara   : ' + (prop_('WEBHOOK_PROXY_URL') ? 'ya (Cloudflare Worker)' : 'tidak'),
      'URL cocok         : ' + (r.url === expected ? 'ya' : 'TIDAK (jalankan setWebhook lagi)'),
      'antrian pesan     : ' + (r.pending_update_count || 0),
      'error terakhir    : ' + (r.last_error_message || '-') + ' (' + last + ')',
      'CHAT_ID terisi    : ' + (prop_('CHAT_ID') ? 'ya' : 'TIDAK'),
      '',
      'pesan masuk terakhir : ' + (diagGet_('webhook') || '-'),
      'pengirim terakhir    : ' + (diagGet_('chat') || '-'),
      'gagal kirim terakhir : ' + (diagGet_('tg') || '-'),
    ].join('\n')
  );
}

/** Tes cepat dari editor: kirim pesan ke CHAT_ID. */
function testTelegram() {
  sendMessage_('👋 Bot terhubung. ' + nowIso_());
}

/** Tes AI dari editor. */
function testAi() {
  Logger.log(JSON.stringify(aiParseTask_('follow up data drop BNA123 ke Transport, deadline Senin, High')));
}

/* ------------------------------------------------------------------ perawatan */

function weeklyBackup() {
  safeRun_('weeklyBackup', function () {
    var ss = ss_();
    var file = DriveApp.getFileById(ss.getId());
    var name = ss.getName() + ' · backup ' + todayStr_();
    var folderId = prop_('BACKUP_FOLDER_ID');
    var copy = folderId ? file.makeCopy(name, DriveApp.getFolderById(folderId)) : file.makeCopy(name);

    // Simpan 8 backup terakhir saja
    if (folderId) {
      var files = [];
      var it = DriveApp.getFolderById(folderId).getFiles();
      while (it.hasNext()) {
        var f = it.next();
        if (f.getName().indexOf(ss.getName() + ' · backup ') === 0) files.push(f);
      }
      files.sort(function (a, b) {
        return b.getDateCreated() - a.getDateCreated();
      });
      files.slice(8).forEach(function (f) {
        f.setTrashed(true);
      });
    }
    Logger.log('Backup: ' + copy.getUrl());
  });
}

/** Kirim error ke Telegram, maksimal 1 pesan per konteks per 10 menit supaya tidak banjir. */
function reportError_(context, err) {
  var msg = String((err && err.stack) || err);
  Logger.log('[' + context + '] ' + msg);
  try {
    var cache = CacheService.getScriptCache();
    var key = 'err:' + context.slice(0, 40);
    if (cache.get(key)) return;
    cache.put(key, '1', 600);
    sendMessage_('🐞 <b>Error</b> · ' + escHtml_(context) + '\n<pre>' + escHtml_(msg.slice(0, 1500)) + '</pre>');
  } catch (e) {
    Logger.log('Gagal kirim error ke Telegram: ' + e);
  }
}
