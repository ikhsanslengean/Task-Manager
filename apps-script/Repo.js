/**
 * Akses data. Sheet Work/Personal dibaca dan ditulis per posisi kolom (lihat COL),
 * persis seperti TaskFlow lama, supaya kedua UI bisa dipakai bersamaan.
 * Semua penulisan wajib di dalam withLock_.
 */

function taskSheet_(workspace) {
  var name = WORKSPACES[workspace];
  if (!name) throw new Error('Workspace tidak dikenal: ' + workspace);
  var sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('Sheet "' + name + '" tidak ada');
  return sh;
}

function rowToTask_(row, workspace, rowNum) {
  var status = String(row[COL.status] || '').trim();
  var priority = String(row[COL.priority] || '').trim();
  return {
    id: String(row[COL.id]).trim(),
    workspace: workspace,
    title: String(row[COL.title] || ''),
    description: String(row[COL.description] || ''),
    pic: String(row[COL.pic] || '').trim(),
    priority: PRIORITIES.indexOf(priority) >= 0 ? priority : 'Medium',
    status: STATUSES.indexOf(status) >= 0 ? status : 'Todo',
    due: normDate_(row[COL.due]),
    created_at: normDateTime_(row[COL.created_at]),
    updated_at: normDateTime_(row[COL.updated_at]),
    _row: rowNum,
  };
}

function readTasks_(workspace) {
  var sh = taskSheet_(workspace);
  var last = sh.getLastRow();
  if (last < 1) return [];
  var values = sh.getRange(1, 1, last, TASK_WIDTH).getValues();
  var out = [];
  for (var i = 0; i < values.length; i++) {
    var id = String(values[i][COL.id] || '').trim();
    if (!id || id.toLowerCase() === 'id') continue; // baris kosong / header tak sengaja
    out.push(rowToTask_(values[i], workspace, i + 1));
  }
  return out;
}

function readAllTasks_() {
  var meta = readMeta_();
  var all = [];
  Object.keys(WORKSPACES).forEach(function (ws) {
    readTasks_(ws).forEach(function (t) {
      all.push(mergeMeta_(t, meta[t.id]));
    });
  });
  return all;
}

function mergeMeta_(t, m) {
  m = m || {};
  t.last_reminded = m.last_reminded || '';
  t.last_followup = m.last_followup || '';
  t.snooze_until = m.snooze_until || '';
  // done_at hanya dicatat aplikasi baru; untuk data lama pakai updated_at
  t.done_at = t.status === 'Done' ? m.done_at || t.updated_at : '';
  return t;
}

/** Cari task di kedua workspace. Selalu baca ulang (posisi baris bisa berubah oleh UI lama). */
function findTask_(id) {
  id = String(id);
  var wss = Object.keys(WORKSPACES);
  for (var i = 0; i < wss.length; i++) {
    var list = readTasks_(wss[i]);
    for (var j = 0; j < list.length; j++) {
      if (list[j].id === id) return list[j];
    }
  }
  return null;
}

function taskToRow_(t, existingRow) {
  var row = existingRow ? existingRow.slice(0, TASK_WIDTH) : [];
  while (row.length < TASK_WIDTH) row.push('');
  row[COL.id] = t.id;
  row[COL.title] = t.title;
  row[COL.description] = t.description;
  row[COL.pic] = t.pic;
  row[COL.priority] = t.priority;
  row[COL.status] = t.status;
  row[COL.due] = t.due;
  row[COL.created_at] = t.created_at;
  row[COL.updated_at] = t.updated_at;
  row[COL.label] = legacyLabel_(new Date());
  return row;
}

function writeTask_(t) {
  var sh = taskSheet_(t.workspace);
  if (t._row) {
    var range = sh.getRange(t._row, 1, 1, TASK_WIDTH);
    var current = range.getValues()[0];
    if (String(current[COL.id]).trim() !== t.id) throw new Error('Baris task bergeser, coba lagi');
    range.setValues([taskToRow_(t, current)]);
  } else {
    sh.appendRow(taskToRow_(t));
    t._row = sh.getLastRow();
  }
  invalidateCache_();
  return t;
}

function deleteTaskRow_(t) {
  var sh = taskSheet_(t.workspace);
  if (String(sh.getRange(t._row, COL.id + 1).getValue()).trim() !== t.id) throw new Error('Baris task bergeser, coba lagi');
  sh.deleteRow(t._row);
  invalidateCache_();
}

/* ------------------------------------------------------------------ _Meta (state reminder) */

function metaSheet_() {
  var ss = ss_();
  var sh = ss.getSheetByName(SHEETS.META);
  if (!sh) {
    sh = ss.insertSheet(SHEETS.META);
    sh.getRange(1, 1, 1, META_COLUMNS.length).setValues([META_COLUMNS]);
    sh.setFrozenRows(1);
    try {
      sh.hideSheet();
    } catch (e) {}
  }
  return sh;
}

function readMeta_() {
  var sh = metaSheet_();
  var map = {};
  if (sh.getLastRow() < 2) return map;
  var values = sh.getRange(2, 1, sh.getLastRow() - 1, META_COLUMNS.length).getValues();
  values.forEach(function (r, i) {
    var o = { _row: i + 2 };
    META_COLUMNS.forEach(function (c, j) {
      o[c] = c === 'id' ? String(r[j]) : normDateTime_(r[j]);
    });
    if (o.id) map[o.id] = o;
  });
  return map;
}

/** Simpan sebagian field meta untuk satu task. */
function setMeta_(id, fields) {
  var sh = metaSheet_();
  var all = readMeta_();
  var cur = all[id] || { id: id };
  Object.keys(fields).forEach(function (k) {
    cur[k] = fields[k];
  });
  var row = META_COLUMNS.map(function (c) {
    return cur[c] || '';
  });
  if (cur._row) sh.getRange(cur._row, 1, 1, META_COLUMNS.length).setValues([row]);
  else sh.appendRow(row);
  invalidateCache_();
}

/* ------------------------------------------------------------------ Log */

function logSheet_() {
  var ss = ss_();
  var sh = ss.getSheetByName(SHEETS.LOG);
  if (!sh) {
    sh = ss.insertSheet(SHEETS.LOG);
    sh.getRange(1, 1, 1, LOG_COLUMNS.length).setValues([LOG_COLUMNS]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function appendLogs_(entries) {
  if (!entries.length) return;
  var sh = logSheet_();
  var ts = nowIso_();
  var rows = entries.map(function (e) {
    return [ts, e.workspace || '', e.task_id, e.action, e.field || '', stringify_(e.old_value), stringify_(e.new_value), e.source || ''];
  });
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, LOG_COLUMNS.length).setValues(rows);
}

function stringify_(v) {
  if (v == null) return '';
  var s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return s.length > 5000 ? s.slice(0, 5000) + '…' : s;
}

function readLogs_(taskId) {
  var sh = ss_().getSheetByName(SHEETS.LOG);
  if (!sh || sh.getLastRow() < 2) return [];
  var values = sh.getRange(2, 1, sh.getLastRow() - 1, LOG_COLUMNS.length).getValues();
  var out = [];
  for (var i = values.length - 1; i >= 0; i--) {
    if (String(values[i][2]) !== String(taskId)) continue;
    var e = {};
    LOG_COLUMNS.forEach(function (c, j) {
      e[c] = c === 'ts' ? normDateTime_(values[i][j]) : String(values[i][j]);
    });
    out.push(e);
  }
  return out;
}

/* ------------------------------------------------------------------ cache */

var CACHE_KEY = 'tasks:v2';

/** Semua task (kedua workspace), di-cache 60 detik. Pendek karena UI lama juga menulis ke sheet. */
function cachedTasks_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get(CACHE_KEY);
  if (hit) {
    try {
      return JSON.parse(hit);
    } catch (e) {}
  }
  var tasks = readAllTasks_().map(publicTask_);
  var s = JSON.stringify(tasks);
  if (s.length < 95000) cache.put(CACHE_KEY, s, 60);
  return tasks;
}

function invalidateCache_() {
  CacheService.getScriptCache().remove(CACHE_KEY);
}

function publicTask_(t) {
  var o = {};
  Object.keys(t).forEach(function (k) {
    if (k.charAt(0) !== '_') o[k] = t[k];
  });
  return o;
}
