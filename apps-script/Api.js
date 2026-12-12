/**
 * Pintu masuk web app.
 *
 * doPost menerima dua jenis request:
 *   1. Telegram webhook  -> body berisi update_id, URL berisi ?secret=WEBHOOK_SECRET
 *   2. Web (React)       -> body JSON { action, pin, ...params }, dikirim sebagai text/plain
 *                           supaya browser tidak mengirim preflight CORS.
 */

function doPost(e) {
  var body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'Body bukan JSON' });
  }
  if (body.update_id !== undefined) return handleTelegramUpdate_(e, body);
  return handleApi_(body);
}

function doGet() {
  return json_({ ok: true, app: 'taskflow-api', hint: 'Gunakan POST' });
}

function handleTelegramUpdate_(e, update) {
  var secret = (e.parameter && e.parameter.secret) || '';
  if (!secret || secret !== prop_('WEBHOOK_SECRET')) {
    diag_('webhook', 'DITOLAK: secret di URL tidak cocok dengan WEBHOOK_SECRET (jalankan setWebhook lagi)');
    return json_({ ok: false });
  }
  diag_('webhook', 'diterima update ' + update.update_id);
  try {
    handleUpdate_(update);
  } catch (err) {
    reportError_('telegram', err);
  }
  // Selalu 200 supaya Telegram tidak mengulang kiriman
  return json_({ ok: true });
}

var API_ACTIONS = {
  ping: function () {
    return { ts: nowIso_() };
  },
  list: function (p) {
    return listTasks(p.filter || {});
  },
  get: function (p) {
    return getTask(p.id);
  },
  create: function (p) {
    return createTask(p.task || {}, 'web');
  },
  update: function (p) {
    return updateTask(p.id, p.patch || {}, 'web');
  },
  setStatus: function (p) {
    return setStatus(p.id, p.status, 'web');
  },
  delete: function (p) {
    return deleteTask(p.id, 'web');
  },
  meta: function () {
    return meta();
  },
  parse: function (p) {
    return aiParseTask_(String(p.text || ''));
  },
  'notes.list': function () {
    return listNotes();
  },
  'notes.save': function (p) {
    return saveNote(p.note || {}, 'web');
  },
  'notes.delete': function (p) {
    return deleteNote(p.id, 'web');
  },
  'notes.image': function (p) {
    return noteImage(String(p.id));
  },
};

function handleApi_(body) {
  try {
    checkPin_(body.pin);
    var fn = API_ACTIONS[body.action];
    if (!fn) throw new Error('Action tidak dikenal: ' + body.action);
    return json_({ ok: true, data: fn(body) });
  } catch (err) {
    if (!(err && err.isAuth)) reportError_('api:' + body.action, err);
    return json_({ ok: false, error: String((err && err.message) || err), auth: !!(err && err.isAuth) });
  }
}

/** PIN dengan pembatas: 10 kali salah dalam 10 menit -> diblok sementara. */
function checkPin_(pin) {
  var cache = CacheService.getScriptCache();
  var fails = Number(cache.get('pin_fails') || 0);
  if (fails >= 10) throw authError_('Terlalu banyak percobaan PIN. Coba lagi 10 menit lagi.');
  if (String(pin || '') !== prop_('API_PIN', true)) {
    cache.put('pin_fails', String(fails + 1), 600);
    throw authError_('PIN salah');
  }
}

function authError_(msg) {
  var e = new Error(msg);
  e.isAuth = true;
  return e;
}
