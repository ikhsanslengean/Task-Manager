/**
 * Logika bisnis task. Dipakai oleh API web, bot, dan reminder.
 */

var EDITABLE_FIELDS = ['workspace', 'title', 'description', 'pic', 'priority', 'status', 'due'];

function validatePatch_(patch) {
  var clean = {};
  Object.keys(patch || {}).forEach(function (k) {
    if (EDITABLE_FIELDS.indexOf(k) < 0) return;
    var v = patch[k] == null ? '' : patch[k];
    if (typeof v === 'string' && k !== 'description') v = v.trim();
    if (k === 'workspace' && !WORKSPACES[v]) throw new Error('Workspace tidak valid: ' + v);
    if (k === 'status' && STATUSES.indexOf(v) < 0) throw new Error('Status tidak valid: ' + v);
    if (k === 'priority' && PRIORITIES.indexOf(v) < 0) throw new Error('Prioritas tidak valid: ' + v);
    if (k === 'due') {
      v = normDate_(v);
      if (!v) throw new Error('Due date wajib, format yyyy-MM-dd');
    }
    if (k === 'title' && !v) throw new Error('Judul tidak boleh kosong');
    clean[k] = v;
  });
  return clean;
}

function createTask(input, source) {
  var clean = validatePatch_(input);
  if (!clean.title) throw new Error('Judul wajib diisi');
  if (!clean.due) throw new Error('Due date wajib diisi');
  return withLock_(function () {
    var now = nowIso_();
    var t = {
      id: newTaskId_(),
      workspace: clean.workspace || 'work',
      title: clean.title,
      description: clean.description || '',
      pic: clean.pic || '',
      priority: clean.priority || 'Medium',
      status: clean.status || 'Todo',
      due: clean.due,
      created_at: now,
      updated_at: now,
    };
    writeTask_(t);
    if (t.status === 'Done') setMeta_(t.id, { done_at: now });
    appendLogs_([{ workspace: t.workspace, task_id: t.id, action: 'create', new_value: t.title, source: source }]);
    return mergeMeta_(publicTask_(t), t.status === 'Done' ? { done_at: now } : {});
  });
}

function updateTask(id, patch, source) {
  var clean = validatePatch_(patch);
  return withLock_(function () {
    var t = findTask_(id);
    if (!t) throw new Error('Task tidak ditemukan (mungkin sudah dihapus)');
    var logs = [];
    var movedFrom = null;
    Object.keys(clean).forEach(function (k) {
      if (String(t[k]) === String(clean[k])) return;
      logs.push({
        workspace: clean.workspace || t.workspace,
        task_id: t.id,
        action: 'update',
        field: k,
        old_value: t[k],
        new_value: clean[k],
        source: source,
      });
      if (k === 'workspace') movedFrom = { workspace: t.workspace, _row: t._row, id: t.id };
      t[k] = clean[k];
    });
    var meta = readMeta_()[t.id] || {};
    if (!logs.length) return mergeMeta_(publicTask_(t), meta);

    t.updated_at = nowIso_();
    if (movedFrom) {
      // Pindah workspace: tulis di sheet tujuan, lalu hapus dari sheet asal
      deleteTaskRow_(movedFrom);
      t._row = null;
    }
    writeTask_(t);

    var metaPatch = {};
    if (clean.status !== undefined) metaPatch.done_at = t.status === 'Done' ? t.updated_at : '';
    if (clean.due !== undefined) metaPatch.last_reminded = ''; // deadline berubah -> reminder boleh jalan lagi
    if (Object.keys(metaPatch).length) {
      setMeta_(t.id, metaPatch);
      Object.keys(metaPatch).forEach(function (k) {
        meta[k] = metaPatch[k];
      });
    }
    appendLogs_(logs);
    return mergeMeta_(publicTask_(t), meta);
  });
}

function setStatus(id, status, source) {
  return updateTask(id, { status: status }, source);
}

function deleteTask(id, source) {
  return withLock_(function () {
    var t = findTask_(id);
    if (!t) throw new Error('Task tidak ditemukan');
    deleteTaskRow_(t);
    appendLogs_([{ workspace: t.workspace, task_id: t.id, action: 'delete', old_value: publicTask_(t), source: source }]);
    return { id: t.id, deleted: true };
  });
}

/** Ubah state reminder tanpa log (last_reminded, last_followup, snooze_until). */
function touchTask_(id, fields) {
  return withLock_(function () {
    setMeta_(id, fields);
  });
}

function getTask(id) {
  var t = findTask_(id);
  if (!t) throw new Error('Task tidak ditemukan');
  var o = mergeMeta_(publicTask_(t), readMeta_()[t.id]);
  o.history = readLogs_(id);
  return o;
}

/** Filter: { workspace, status, q, include_done } */
function listTasks(filter) {
  filter = filter || {};
  var q = String(filter.q || '').toLowerCase();
  return cachedTasks_().filter(function (t) {
    if (filter.workspace && t.workspace !== filter.workspace) return false;
    if (filter.status && t.status !== filter.status) return false;
    if (filter.include_done === false && t.status === 'Done') return false;
    if (q && (t.title + ' ' + t.description + ' ' + t.pic).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
}

function isActive_(t) {
  return t.status !== 'Done';
}

function isOverdue_(t, today) {
  return isActive_(t) && t.due && t.due < (today || todayStr_());
}

function sortByUrgency_(a, b) {
  var da = a.due || '9999-99-99';
  var db = b.due || '9999-99-99';
  if (da !== db) return da < db ? -1 : 1;
  return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
}

/** Daftar PIC / kategori yang pernah dipakai, untuk autocomplete dan bantu AI. */
function knownPics_(workspace) {
  var count = {};
  cachedTasks_().forEach(function (t) {
    if (t.workspace !== workspace || !t.pic) return;
    count[t.pic] = (count[t.pic] || 0) + 1;
  });
  return Object.keys(count).sort(function (a, b) {
    return count[b] - count[a] || a.localeCompare(b);
  });
}

function meta() {
  var personal = knownPics_('personal');
  PERSONAL_CATEGORIES.forEach(function (c) {
    if (personal.indexOf(c) < 0) personal.push(c);
  });
  return {
    today: todayStr_(),
    statuses: STATUSES,
    priorities: PRIORITIES,
    pics: { work: knownPics_('work'), personal: personal },
    categories: PERSONAL_CATEGORIES,
    kabupaten: knownKabupaten_(),
  };
}
