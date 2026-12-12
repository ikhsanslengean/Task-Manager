/**
 * Asisten Task Manager: percakapan di bot Telegram.
 *
 * Tambah task: bot bertanya satu per satu sampai field wajib lengkap
 *   (judul, workspace, PIC/kategori, due date, prioritas), lalu menanyakan deskripsi sekali,
 *   lalu menampilkan ringkasan + tujuan (sheet, tab di web, kelompok) sebelum disimpan.
 * Ubah / hapus task: cari task yang dimaksud, tanya kalau ada beberapa yang cocok,
 *   tampilkan detail dan minta konfirmasi. Tidak ada yang disimpan atau dihapus tanpa tombol konfirmasi.
 *
 * Callback data (maks 64 byte):
 *   x:pd:<id>          pilih task untuk dihapus
 *   x:del:<id>         konfirmasi hapus
 *   x:pu:<k>:<id>      pilih task untuk diubah (perubahan disimpan di cache chg:<k>)
 *   x:upd:<k>:<id>     konfirmasi ubah
 *   x:no               batal
 */

var REQUIRED_FIELDS = ['title', 'workspace', 'pic', 'due', 'priority'];
var FIELD_LABEL = { title: 'Judul', workspace: 'Workspace', pic: 'PIC', due: 'Due date', priority: 'Prioritas', status: 'Status', description: 'Deskripsi' };
var CANCEL_WORDS = /^(batal|cancel|gak jadi|ga jadi|nggak jadi|enggak jadi|tidak jadi|stop)$/i;
var SKIP_WORDS = /^(lewati|skip|tidak|tidak ada|gak ada|ga ada|nggak|nggak ada|kosong|-|no|none)$/i;

/** Field berikutnya yang perlu ditanyakan; null kalau sudah siap disimpan. */
function nextField_(d) {
  for (var i = 0; i < REQUIRED_FIELDS.length; i++) {
    if (!d[REQUIRED_FIELDS[i]]) return REQUIRED_FIELDS[i];
  }
  if (!d.description && !d.descAsked) return 'description';
  return null;
}

function picLabel_(d) {
  return d.workspace === 'personal' ? 'Kategori' : 'PIC';
}

/** Kelompok tempat task muncul di halaman Tasks web. */
function webGroup_(status, due) {
  if (status === 'Done') return 'Selesai';
  if (!due) return 'Tanpa due date';
  var today = todayStr_();
  if (due < today) return 'Telat';
  if (due === today) return 'Hari ini';
  if (due === addDaysStr_(today, 1)) return 'Besok';
  if (due <= addDaysStr_(today, 7)) return '7 hari ke depan';
  return 'Nanti';
}

/** "Masuk ke mana": sheet, tab status di web, dan kelompoknya. */
function destinationText_(t) {
  if (!t.workspace) return '';
  return '📍 Sheet <b>' + WORKSPACES[t.workspace] + '</b> · web: tab ' + (t.status === 'Done' ? 'Done' : t.status) + ', kelompok ' + webGroup_(t.status, t.due);
}

function askText_(d, f) {
  if (f === 'title') return '✍️ Judul task-nya apa? Tulis singkat, misalnya <i>Audit baterai site NAD-111</i>.';
  if (f === 'workspace') return '🗂 Ini task <b>Work</b> atau <b>Personal</b>?';
  if (f === 'pic') {
    return d.workspace === 'personal'
      ? '🏷 Masuk kategori apa?'
      : '👤 Siapa PIC-nya, atau pihak yang ditunggu? Pilih di bawah, atau ketik namanya.';
  }
  if (f === 'due') return '📅 Kapan deadline-nya? Pilih, atau ketik (<i>jumat</i>, <i>20/12</i>).';
  if (f === 'priority') return '🚩 Prioritasnya?';
  if (f === 'description') {
    return '📝 Ada detail tambahan atau checklist? Ketik saja, atau pilih Lewati.\nUntuk checklist, tulis satu item per baris dengan awalan <code>[ ]</code>.';
  }
  return '';
}

function chunk_(arr, n) {
  var rows = [];
  for (var i = 0; i < arr.length; i += n) rows.push(arr.slice(i, i + n));
  return rows;
}

function askKeyboard_(d, f) {
  var k = d.key;
  var pre = 'd:q:' + k + ':' + f + ':';
  var tail = [btn_('✏️ Edit', 'd:edit:' + k), btn_('❌ Batal', 'd:cancel:' + k)];
  var rows = [];
  if (f === 'workspace') rows = [[btn_('💼 Work', pre + 'work'), btn_('🏠 Personal', pre + 'personal')]];
  else if (f === 'pic') {
    var opts = d.workspace === 'personal' ? PERSONAL_CATEGORIES : knownPics_('work').slice(0, 6);
    opts = opts.filter(function (p) {
      return (pre + p).length <= 64;
    });
    rows = chunk_(
      opts.map(function (p) {
        return btn_(p, pre + p);
      }),
      3
    );
  } else if (f === 'due') rows = dueButtons_(pre);
  else if (f === 'priority') rows = priorityButtons_(pre);
  else if (f === 'description') rows = [[btn_('⏭ Lewati', 'd:q:' + k + ':descAsked:1')]];
  return rows.concat([tail]);
}

/** Kartu draft: yang sudah terisi, lalu pertanyaan berikutnya atau tombol simpan. */
function draftText_(d, note) {
  var lines = ['📝 <b>' + (d.title ? escHtml_(d.title) : '<i>judul belum ada</i>') + '</b>'];
  var meta = [d.workspace === 'personal' ? '🏠 Personal' : d.workspace === 'work' ? '💼 Work' : '<i>workspace?</i>', STATUS_EMOJI[d.status] + ' ' + d.status];
  meta.push((d.workspace === 'personal' ? '🏷 ' : '👤 ') + (d.pic ? escHtml_(d.pic) : '<i>' + picLabel_(d).toLowerCase() + '?</i>'));
  lines.push(meta.join(' · '));
  lines.push('📅 ' + (d.due ? fmtDate_(d.due) : '<i>due?</i>') + ' · ' + (d.priority ? PRI_EMOJI[d.priority] + ' ' + d.priority : '<i>prioritas?</i>'));
  if (d.description) lines.push('<i>' + escHtml_(d.description) + '</i>');
  var f = nextField_(d);
  if (f) {
    lines.push('');
    if (note) lines.push(note);
    lines.push(askText_(d, f));
  } else {
    lines.push(destinationText_(d));
    lines.push('', '✅ Sudah lengkap. Simpan?');
  }
  return lines.join('\n');
}

function draftKeyboard_(d) {
  var f = nextField_(d);
  if (f) return askKeyboard_(d, f);
  var k = d.key;
  return [[btn_('✅ Simpan', 'd:save:' + k), btn_('✏️ Ubah', 'd:edit:' + k), btn_('❌ Batal', 'd:cancel:' + k)]];
}

/** Tampilkan draft; kalau masih ada yang kurang, jawaban ketik berikutnya dianggap jawabannya. */
function showDraft_(d, chatId, messageId, note) {
  chatId = chatId || prop_('CHAT_ID', true);
  var f = nextField_(d);
  if (f) setAwait_(chatId, { kind: 'ask', key: d.key, field: f }, 3600);
  else clearAwait_(chatId);
  if (messageId) return editMessage_(chatId, messageId, draftText_(d, note), draftKeyboard_(d));
  return sendMessage_(draftText_(d, note), draftKeyboard_(d));
}

/** Nilai satu field setelah divalidasi; '' kalau tidak valid. */
function cleanField_(d, f, v, sourceText) {
  v = String(v == null ? '' : v).trim();
  if (!v) return '';
  if (f === 'workspace') return WORKSPACES[v] ? v : '';
  if (f === 'priority') return PRIORITIES.indexOf(v) >= 0 && PRIORITY_WORDS.test(sourceText) ? v : '';
  if (f === 'status') return STATUSES.indexOf(v) >= 0 ? v : '';
  if (f === 'due') return normDate_(v) || '';
  if (f === 'pic' && d.workspace === 'personal') return matchCategory_(v);
  return v;
}

function matchCategory_(v) {
  var low = String(v).toLowerCase();
  for (var i = 0; i < PERSONAL_CATEGORIES.length; i++) {
    if (PERSONAL_CATEGORIES[i].toLowerCase().indexOf(low) === 0 || low.indexOf(PERSONAL_CATEGORIES[i].toLowerCase()) === 0) return PERSONAL_CATEGORIES[i];
  }
  return '';
}

function normChecklist_(s) {
  return String(s)
    .split('\n')
    .map(function (l) {
      return l.replace(/^\s*\[\s*\]\s*/, '[ ] ').replace(/^\s*\[x\]\s*/i, '[x] ');
    })
    .join('\n')
    .trim();
}

/** Jawaban sederhana diproses tanpa AI (hemat jatah). true kalau field berhasil diisi. */
function applyLocalAnswer_(d, f, text) {
  var t = text.trim();
  var multi = /[,;\n]| dan /i.test(t) || t.split(/\s+/).length > 4;
  if (f === 'title') {
    d.title = t;
    return true;
  }
  if (f === 'description') {
    if (SKIP_WORDS.test(t)) d.descAsked = true;
    else d.description = normChecklist_(t);
    return true;
  }
  if (multi) return false;
  if (f === 'due') {
    var dt = parseLooseDate_(t);
    if (dt) d.due = dt;
    return !!dt;
  }
  if (f === 'priority') {
    if (/^(high|tinggi|urgent|penting)$/i.test(t)) d.priority = 'High';
    else if (/^(medium|sedang|normal)$/i.test(t)) d.priority = 'Medium';
    else if (/^(low|rendah|santai)$/i.test(t)) d.priority = 'Low';
    return !!d.priority;
  }
  if (f === 'workspace') {
    if (/^(work|kerja|kantor|pekerjaan)$/i.test(t)) d.workspace = 'work';
    else if (/^(personal|pribadi)$/i.test(t)) d.workspace = 'personal';
    return !!d.workspace;
  }
  if (f === 'pic') {
    var name = t.replace(/^(ke|sama|dari|dengan|pic|@)\s*/i, '').replace(/^@/, '').trim();
    if (d.workspace === 'personal') name = matchCategory_(name);
    if (name) d.pic = name;
    return !!name;
  }
  return false;
}

/** Isi field dari hasil AI; hanya mengisi yang kosong, kecuali field yang sedang ditanyakan. */
function mergeFields_(d, r, field, text) {
  ['workspace', 'title', 'pic', 'due', 'priority', 'status', 'description'].forEach(function (f) {
    var v = cleanField_(d, f, r && r[f], text);
    if (!v) return;
    if (f === field || !d[f] || f === 'status') d[f] = f === 'description' ? normChecklist_(v) : v;
  });
  if (d.status === 'Waiting' && !d.pic) d.status = 'Todo';
}

/** Pengguna mengetik jawaban saat bot sedang bertanya. */
function handleAnswer_(aw, text) {
  var chatId = prop_('CHAT_ID', true);
  var d = loadDraft_(aw.key);
  if (!d) {
    clearAwait_(chatId);
    return sendMessage_('⌛ Draft sudah kedaluwarsa. Kirim ulang task-nya ya.');
  }
  if (CANCEL_WORDS.test(text.trim())) {
    dropDraft_(d.key);
    clearAwait_(chatId);
    return sendMessage_('❌ Oke, dibatalkan' + (d.title ? ': <s>' + escHtml_(d.title) + '</s>' : '.'));
  }
  var field = aw.field;
  var wsBefore = d.workspace;
  if (!applyLocalAnswer_(d, field, text)) {
    typing_(chatId);
    try {
      mergeFields_(d, aiMergeAnswer_(d, field, text), field, text);
    } catch (err) {
      if (!err.isQuota) reportError_('ai merge', err);
    }
  }
  if (d.workspace !== wsBefore && d.workspace === 'personal' && d.pic && !matchCategory_(d.pic)) d.pic = '';
  saveDraft_(d);
  var stillMissing = field !== 'description' && !d[field];
  return showDraft_(d, chatId, null, stillMissing ? '🤔 Belum saya tangkap.' : '');
}

/* ------------------------------------------------------------------ cari task */

var FIND_STOP = { task: 1, tugas: 1, yang: 1, di: 1, ke: 1, untuk: 1, dan: 1, itu: 1, ini: 1, the: 1, saya: 1, aku: 1 };

/** Task yang paling cocok dengan kata kunci (maks 6), yang aktif lebih dulu. */
function findTasks_(query) {
  var toks = String(query || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(function (w) {
      return w.length >= 2 && !FIND_STOP[w];
    });
  if (!toks.length) return [];
  var scored = cachedTasks_()
    .map(function (t) {
      var low = (t.title + ' ' + t.pic + ' ' + t.id).toLowerCase();
      var hay = low + ' ' + low.replace(/[^a-z0-9]/g, '');
      var s = toks.filter(function (w) {
        return hay.indexOf(w) >= 0;
      }).length;
      return { t: t, s: s };
    })
    .filter(function (x) {
      return x.s > 0;
    });
  if (!scored.length) return [];
  var max = Math.max.apply(null, scored.map(function (x) {
    return x.s;
  }));
  return scored
    .filter(function (x) {
      return x.s === max;
    })
    .map(function (x) {
      return x.t;
    })
    .sort(function (a, b) {
      return (isActive_(b) ? 1 : 0) - (isActive_(a) ? 1 : 0) || sortByUrgency_(a, b);
    })
    .slice(0, 6);
}

/** Detail lengkap satu task. */
function taskCard_(t) {
  var lines = [PRI_EMOJI[t.priority] + ' <b>' + escHtml_(t.title) + '</b>'];
  lines.push(
    [t.workspace === 'personal' ? '🏠 Personal' : '💼 Work', STATUS_EMOJI[t.status] + ' ' + t.status, (t.workspace === 'personal' ? '🏷 ' : '👤 ') + escHtml_(t.pic || '-')].join(' · ')
  );
  lines.push('📅 ' + (t.due ? fmtDate_(t.due) : '-') + ' · ' + PRI_EMOJI[t.priority] + ' ' + t.priority);
  if (t.description) lines.push('<i>' + escHtml_(t.description.slice(0, 300)) + (t.description.length > 300 ? '…' : '') + '</i>');
  lines.push(destinationText_(t));
  return lines.join('\n');
}

function pickButtons_(tasks, prefix) {
  return tasks
    .map(function (t) {
      return [btn_((STATUS_EMOJI[t.status] || '') + ' ' + t.title.slice(0, 40) + (t.due ? ' · ' + fmtDate_(t.due) : ''), prefix + t.id)];
    })
    .concat([[btn_('❌ Batal', 'x:no')]]);
}

function notFound_(query) {
  return sendMessage_('🤔 Saya tidak menemukan task yang cocok dengan “' + escHtml_(query) + '”. Coba sebut kata lain dari judulnya, atau cek dengan /list.');
}

/* ------------------------------------------------------------------ hapus */

function startDelete_(query) {
  if (!String(query || '').trim()) return sendMessage_('🗑 Task mana yang mau dihapus? Contoh: <i>hapus task audit baterai Gold</i>');
  var found = findTasks_(query);
  if (!found.length) return notFound_(query);
  if (found.length === 1) return confirmDelete_(found[0]);
  return sendMessage_('🔎 Ada ' + found.length + ' task yang cocok. Yang mana yang mau dihapus?', pickButtons_(found, 'x:pd:'));
}

function confirmDelete_(t, chatId, msgId) {
  var text = '🗑 <b>Hapus task ini?</b>\n\n' + taskCard_(t) + '\n\nBaris di sheet ikut terhapus dan tidak bisa dibatalkan.';
  var kb = [[btn_('🗑 Ya, hapus', 'x:del:' + t.id), btn_('❌ Batal', 'x:no')]];
  if (msgId) return editMessage_(chatId, msgId, text, kb);
  return sendMessage_(text, kb);
}

/* ------------------------------------------------------------------ ubah */

/** Perubahan dari hasil AI; hanya field yang benar-benar disebut. */
function buildPatch_(d, text) {
  var patch = {};
  ['status', 'priority', 'due', 'pic', 'workspace', 'description'].forEach(function (f) {
    var v = cleanField_({ workspace: d.workspace }, f, d[f], text);
    if (v) patch[f] = v;
  });
  if (d.title && /\b(judul|nama|rename)\b/i.test(text)) patch.title = d.title;
  // Status Todo adalah nilai bawaan AI; hanya dipakai kalau disebut.
  if (patch.status === 'Todo' && !/\btodo\b|belum dikerjakan|dibuka lagi|buka lagi/i.test(text)) delete patch.status;
  return patch;
}

function startUpdate_(d, text) {
  var query = d.target || d.title;
  var patch = buildPatch_(d, text);
  if (!Object.keys(patch).length) {
    return sendMessage_('✏️ Mau ubah apa dari task itu? Contoh: <i>ubah due audit baterai jadi jumat</i> atau <i>audit baterai sudah selesai</i>.');
  }
  if (!String(query || '').trim()) return sendMessage_('✏️ Task mana yang mau diubah? Sebutkan judulnya.');
  var found = findTasks_(query);
  if (!found.length) return notFound_(query);
  var key = Utilities.getUuid().slice(0, 8);
  CacheService.getScriptCache().put('chg:' + key, JSON.stringify(patch), 3600);
  if (found.length === 1) return confirmUpdate_(found[0], key, patch);
  return sendMessage_('🔎 Ada ' + found.length + ' task yang cocok. Yang mana yang mau diubah?', pickButtons_(found, 'x:pu:' + key + ':'));
}

function showValue_(f, v, t) {
  if (!v) return '-';
  if (f === 'due') return fmtDate_(v);
  if (f === 'workspace') return WORKSPACES[v];
  if (f === 'priority') return PRI_EMOJI[v] + ' ' + v;
  if (f === 'status') return STATUS_EMOJI[v] + ' ' + v;
  return escHtml_(String(v).slice(0, 120));
}

function confirmUpdate_(t, key, patch, chatId, msgId) {
  var lines = ['✏️ <b>Ubah task ini?</b>', '', taskCard_(t), '', '<b>Perubahan:</b>'];
  Object.keys(patch).forEach(function (f) {
    lines.push('• ' + (FIELD_LABEL[f] || f) + ': ' + showValue_(f, t[f]) + ' → <b>' + showValue_(f, patch[f]) + '</b>');
  });
  var after = { workspace: patch.workspace || t.workspace, status: patch.status || t.status, due: patch.due || t.due };
  lines.push('', destinationText_(after));
  var kb = [[btn_('✅ Simpan perubahan', 'x:upd:' + key + ':' + t.id), btn_('❌ Batal', 'x:no')]];
  if (msgId) return editMessage_(chatId, msgId, lines.join('\n'), kb);
  return sendMessage_(lines.join('\n'), kb);
}

/* ------------------------------------------------------------------ callback x: */

function handleAssistCallback_(cq, p, chatId, msgId) {
  var action = p[1];
  if (action === 'no') {
    answerCallback_(cq.id, 'Dibatalkan');
    return editMessage_(chatId, msgId, '❌ Dibatalkan. Tidak ada yang diubah.', []);
  }
  if (action === 'pd' || action === 'del') {
    var t = findTask_(p[2]);
    if (!t) {
      answerCallback_(cq.id, 'Task tidak ditemukan');
      return editMessage_(chatId, msgId, '🤔 Task itu sudah tidak ada.', []);
    }
    if (action === 'pd') {
      answerCallback_(cq.id);
      return confirmDelete_(t, chatId, msgId);
    }
    deleteTask(t.id, 'telegram');
    answerCallback_(cq.id, 'Dihapus');
    return editMessage_(chatId, msgId, '🗑 Dihapus dari sheet ' + WORKSPACES[t.workspace] + ': <s>' + escHtml_(t.title) + '</s>', []);
  }
  if (action === 'pu' || action === 'upd') {
    var key = p[2];
    var raw = CacheService.getScriptCache().get('chg:' + key);
    var t2 = findTask_(p[3]);
    if (!raw || !t2) {
      answerCallback_(cq.id, 'Kedaluwarsa');
      return editMessage_(chatId, msgId, '⌛ Permintaan ubah sudah kedaluwarsa. Kirim ulang ya.', []);
    }
    var patch = JSON.parse(raw);
    if (action === 'pu') {
      answerCallback_(cq.id);
      return confirmUpdate_(t2, key, patch, chatId, msgId);
    }
    var u = updateTask(t2.id, patch, 'telegram');
    CacheService.getScriptCache().remove('chg:' + key);
    answerCallback_(cq.id, 'Diubah');
    return editMessage_(chatId, msgId, '✅ Diubah\n' + taskLine_(u, true) + '\n' + destinationText_(u), taskActions_(u));
  }
  answerCallback_(cq.id);
}

/** Balasan untuk sapaan atau pesan yang bukan task. */
function introText_() {
  return [
    '👋 Halo, saya <b>Asisten Task Manager</b>.',
    '',
    'Saya bisa:',
    '• <b>Mencatat task</b>: <i>follow up data drop BNA123 ke Transport, deadline Senin, High</i>. Kalau ada yang kurang, saya tanyakan sampai lengkap.',
    '• <b>Mengubah task</b>: <i>ubah due audit baterai jadi jumat</i>, <i>audit baterai sudah selesai</i>.',
    '• <b>Menghapus task</b>: <i>hapus task audit baterai</i> (selalu saya minta konfirmasi).',
    '• <b>Menjawab</b>: <i>apa saja yang masih nunggu ENOM?</i>',
    '',
    'Ketik <i>batal</i> kapan saja untuk berhenti. /help untuk daftar perintah.',
  ].join('\n');
}
