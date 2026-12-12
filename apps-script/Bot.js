/**
 * Logika bot Telegram.
 *
 * Callback data (maks 64 byte):
 *   d:save:<k>               simpan draft
 *   d:q:<k>:<field>:<value>  isi field yang belum ada (prioritas / due); simpan kalau sudah lengkap
 *   d:edit:<k>               menu edit draft
 *   d:ef:<k>:<field>         edit satu field
 *   d:set:<k>:<field>:<val>  set field dari tombol
 *   d:back:<k>  d:cancel:<k>
 *   t:done:<id>   t:st:<id>:<status>   t:fu:<id>
 *   t:snz:<id>    t:sz:<id>:<jam>      (0 = besok 07.30)
 *   t:dl:<id>     t:dd:<id>:<yyyy-MM-dd|type>
 */

function handleUpdate_(update) {
  var cache = CacheService.getScriptCache();
  var key = 'upd:' + update.update_id;
  if (cache.get(key)) return; // kiriman ganda (Telegram mengulang karena redirect 302)
  cache.put(key, '1', 21600);

  // CHAT_ID boleh kosong saat setup pertama: bot hanya membalas dengan chat id pengirim.
  var allowed = String(prop_('CHAT_ID'));
  if (update.callback_query) {
    var cq = update.callback_query;
    if (String(cq.message.chat.id) !== allowed) return answerCallback_(cq.id, 'Tidak diizinkan');
    return handleCallback_(cq);
  }
  var msg = update.message || update.edited_message;
  if (!msg || !msg.text) return;
  if (String(msg.chat.id) !== allowed) {
    diag_('chat', 'chat ' + msg.chat.id + ' bukan CHAT_ID');
    tg_('sendMessage', { chat_id: msg.chat.id, text: 'Bot ini pribadi. Chat id kamu: ' + msg.chat.id });
    return;
  }
  diag_('chat', 'memproses: ' + msg.text.slice(0, 40));
  handleText_(msg.text.trim(), msg);
}

/* ------------------------------------------------------------------ teks */

function handleText_(text, msg) {
  var chatId = msg.chat.id;
  var awaiting = getAwait_(chatId);
  if (awaiting && text.charAt(0) !== '/') {
    clearAwait_(chatId);
    return applyTypedValue_(awaiting, text);
  }

  if (text.charAt(0) === '/') {
    clearAwait_(chatId);
    var first = text.split(/\s+/)[0];
    var cmd = first.split('@')[0].toLowerCase();
    var handler = COMMANDS[cmd];
    if (!handler) return sendMessage_('Perintah tidak dikenal. Ketik /help');
    return handler(text.slice(first.length).trim());
  }

  var draft;
  try {
    draft = aiParseTask_(text);
  } catch (err) {
    if (err.isQuota) {
      return sendMessage_('⚠️ Jatah AI hari ini habis. Pakai input manual:\n<code>/add judul ; High ; senin ; @PIC</code>');
    }
    reportError_('ai', err);
    return sendMessage_('⚠️ AI sedang bermasalah. Coba lagi, atau pakai <code>/add judul ; Medium ; senin ; @PIC</code>');
  }

  if (draft.intent === 'question') {
    try {
      return sendMessage_(escHtml_(aiAnswer_(text)));
    } catch (err) {
      return sendMessage_('⚠️ Tidak bisa menjawab sekarang. Coba /today, /waiting, atau /overdue.');
    }
  }
  if (draft.intent === 'other' || !draft.title) {
    return sendMessage_(
      'Kirim task dengan bahasa biasa, misalnya:\n<i>follow up data drop BNA123 ke Transport, deadline Senin, High</i>\n\nAtau /help'
    );
  }
  showDraft_(saveDraft_(draft));
}

/* ------------------------------------------------------------------ draft */

function saveDraft_(d) {
  d.key = d.key || Utilities.getUuid().slice(0, 8);
  CacheService.getScriptCache().put('draft:' + d.key, JSON.stringify(d), 3600);
  return d;
}

function loadDraft_(key) {
  var s = CacheService.getScriptCache().get('draft:' + key);
  return s ? JSON.parse(s) : null;
}

function dropDraft_(key) {
  CacheService.getScriptCache().remove('draft:' + key);
}

function draftComplete_(d) {
  return !!(d.priority && d.due);
}

function draftText_(d) {
  var lines = ['📝 <b>' + escHtml_(d.title) + '</b>'];
  var meta = [d.workspace === 'personal' ? '🏠 Personal' : '💼 Work', STATUS_EMOJI[d.status] + ' ' + d.status];
  if (d.pic) meta.push((d.workspace === 'personal' ? '🏷 ' : '👤 ') + escHtml_(d.pic));
  lines.push(meta.join(' · '));
  lines.push('📅 ' + (d.due ? fmtDate_(d.due) : '<i>due belum diisi</i>') + ' · ' + (d.priority ? PRI_EMOJI[d.priority] + ' ' + d.priority : '<i>prioritas?</i>'));
  if (d.description) lines.push('<i>' + escHtml_(d.description) + '</i>');
  if (!d.due) lines.push('\nPilih due date:');
  else if (!d.priority) lines.push('\nPilih prioritas untuk menyimpan:');
  return lines.join('\n');
}

function dueButtons_(prefix) {
  var today = todayStr_();
  return [
    [btn_('Hari ini', prefix + today), btn_('Besok', prefix + addDaysStr_(today, 1)), btn_('+3 hari', prefix + addDaysStr_(today, 3))],
    [btn_('+7 hari', prefix + addDaysStr_(today, 7)), btn_('+14 hari', prefix + addDaysStr_(today, 14))],
  ];
}

function priorityButtons_(prefix) {
  return [
    PRIORITIES.map(function (p) {
      return btn_(PRI_EMOJI[p] + ' ' + p, prefix + p);
    }),
  ];
}

function draftKeyboard_(d) {
  var k = d.key;
  var tail = [btn_('✏️ Edit', 'd:edit:' + k), btn_('❌ Batal', 'd:cancel:' + k)];
  if (!d.due) return dueButtons_('d:q:' + k + ':due:').concat([tail]);
  if (!d.priority) return priorityButtons_('d:q:' + k + ':priority:').concat([tail]);
  return [[btn_('✅ Simpan', 'd:save:' + k)].concat(tail)];
}

function showDraft_(d, chatId, messageId) {
  if (messageId) return editMessage_(chatId, messageId, draftText_(d), draftKeyboard_(d));
  return sendMessage_(draftText_(d), draftKeyboard_(d));
}

function commitDraft_(d, chatId, messageId) {
  var t = createTask(
    {
      workspace: d.workspace,
      title: d.title,
      description: d.description,
      pic: d.pic,
      priority: d.priority || 'Medium',
      status: d.status,
      due: d.due,
    },
    d.manual ? 'telegram' : 'ai'
  );
  dropDraft_(d.key);
  editMessage_(chatId, messageId, '✅ Tersimpan\n' + taskLine_(t, true), [
    [btn_('🔵 Progress', 't:st:' + t.id + ':Progress'), btn_('✅ Selesai', 't:done:' + t.id)],
  ]);
}

/* ------------------------------------------------------------------ callback */

function handleCallback_(cq) {
  var p = (cq.data || '').split(':');
  var chatId = cq.message.chat.id;
  var msgId = cq.message.message_id;
  try {
    if (p[0] === 'd') return handleDraftCallback_(cq, p, chatId, msgId);
    if (p[0] === 't') return handleTaskCallback_(cq, p, chatId, msgId);
    answerCallback_(cq.id);
  } catch (err) {
    reportError_('callback ' + cq.data, err);
    answerCallback_(cq.id, '⚠️ ' + String(err.message || err).slice(0, 180));
  }
}

var DRAFT_FIELDS = [
  ['title', 'Judul'],
  ['due', 'Due date'],
  ['priority', 'Prioritas'],
  ['status', 'Status'],
  ['pic', 'PIC'],
  ['workspace', 'Workspace'],
  ['description', 'Deskripsi'],
];

function handleDraftCallback_(cq, p, chatId, msgId) {
  var action = p[1];
  var d = loadDraft_(p[2]);
  if (!d) {
    answerCallback_(cq.id, 'Draft kedaluwarsa, kirim ulang pesannya');
    return editMessage_(chatId, msgId, '⌛ Draft kedaluwarsa.', []);
  }
  var back = [btn_('⬅️ Kembali', 'd:back:' + d.key)];

  if (action === 'save') {
    if (!draftComplete_(d)) return answerCallback_(cq.id, 'Lengkapi due date dan prioritas dulu');
    answerCallback_(cq.id, 'Disimpan');
    return commitDraft_(d, chatId, msgId);
  }
  if (action === 'q') {
    d[p[3]] = p.slice(4).join(':');
    saveDraft_(d);
    if (draftComplete_(d)) {
      answerCallback_(cq.id, 'Disimpan');
      return commitDraft_(d, chatId, msgId);
    }
    answerCallback_(cq.id);
    return showDraft_(d, chatId, msgId);
  }
  if (action === 'cancel') {
    dropDraft_(d.key);
    answerCallback_(cq.id, 'Dibatalkan');
    return editMessage_(chatId, msgId, '❌ Dibatalkan: <s>' + escHtml_(d.title) + '</s>', []);
  }
  if (action === 'back') {
    answerCallback_(cq.id);
    return showDraft_(d, chatId, msgId);
  }
  if (action === 'edit') {
    answerCallback_(cq.id);
    var rows = [];
    for (var i = 0; i < DRAFT_FIELDS.length; i += 3) {
      rows.push(
        DRAFT_FIELDS.slice(i, i + 3).map(function (f) {
          return btn_(f[1], 'd:ef:' + d.key + ':' + f[0]);
        })
      );
    }
    rows.push(back);
    return editMessage_(chatId, msgId, draftText_(d) + '\n\nMau ubah apa?', rows);
  }
  if (action === 'ef') {
    var field = p[3];
    var pre = 'd:set:' + d.key + ':' + field + ':';
    answerCallback_(cq.id);
    if (field === 'priority') return editMessage_(chatId, msgId, draftText_(d) + '\n\nPilih prioritas:', priorityButtons_(pre).concat([back]));
    if (field === 'status') {
      return editMessage_(chatId, msgId, draftText_(d) + '\n\nPilih status:', [
        STATUSES.map(function (s) {
          return btn_(STATUS_EMOJI[s] + ' ' + s, pre + s);
        }),
        back,
      ]);
    }
    if (field === 'workspace') {
      return editMessage_(chatId, msgId, draftText_(d) + '\n\nPilih workspace:', [
        [btn_('💼 Work', pre + 'work'), btn_('🏠 Personal', pre + 'personal')],
        back,
      ]);
    }
    if (field === 'due') {
      return editMessage_(chatId, msgId, draftText_(d) + '\n\nPilih due date, atau ketik (contoh: <i>senin</i>, <i>15/12</i>):', dueButtons_(pre).concat([back]));
    }
    var label = DRAFT_FIELDS.filter(function (f) {
      return f[0] === field;
    })[0][1];
    setAwait_(chatId, { kind: 'draft', key: d.key, field: field, msgId: msgId });
    return editMessage_(chatId, msgId, draftText_(d) + '\n\n✍️ Ketik ' + label.toLowerCase() + ' baru:', [back]);
  }
  if (action === 'set') {
    d[p[3]] = p.slice(4).join(':');
    saveDraft_(d);
    answerCallback_(cq.id);
    return showDraft_(d, chatId, msgId);
  }
  answerCallback_(cq.id);
}

function handleTaskCallback_(cq, p, chatId, msgId) {
  var action = p[1];
  var id = p[2];
  var origText = cq.message.text || '';

  if (action === 'done') {
    var t = setStatus(id, 'Done', 'telegram');
    answerCallback_(cq.id, 'Selesai ✅');
    return markLineDone_(cq, t);
  }
  if (action === 'st') {
    var t2 = setStatus(id, p[3], 'telegram');
    answerCallback_(cq.id, p[3]);
    return editMessage_(chatId, msgId, taskLine_(t2, true), taskActions_(t2));
  }
  if (action === 'fu') {
    touchTask_(id, { last_followup: nowIso_() });
    appendLogs_([{ task_id: id, action: 'followup', source: 'telegram' }]);
    answerCallback_(cq.id, 'Dicatat, besok diingatkan lagi');
    return editMessage_(chatId, msgId, escHtml_(origText) + '\n\n🔁 Sudah follow-up ' + Utilities.formatDate(new Date(), TZ, 'HH:mm'), []);
  }
  if (action === 'snz') {
    answerCallback_(cq.id);
    return editMessage_(chatId, msgId, escHtml_(origText) + '\n\n😴 Snooze berapa lama?', [
      [btn_('1 jam', 't:sz:' + id + ':1'), btn_('3 jam', 't:sz:' + id + ':3'), btn_('Besok pagi', 't:sz:' + id + ':0')],
    ]);
  }
  if (action === 'sz') {
    var hours = Number(p[3]);
    var until;
    if (hours === 0) {
      until = parseDate_(addDaysStr_(todayStr_(), 1));
      until.setHours(7, 30, 0, 0);
    } else {
      until = new Date(Date.now() + hours * 3600 * 1000);
    }
    touchTask_(id, { snooze_until: until.toISOString() });
    answerCallback_(cq.id, 'Di-snooze');
    return editMessage_(
      chatId,
      msgId,
      escHtml_(origText.split('\n\n😴')[0]) + '\n\n😴 Snooze sampai ' + Utilities.formatDate(until, TZ, 'EEE HH:mm'),
      []
    );
  }
  if (action === 'dl') {
    answerCallback_(cq.id);
    var rows = dueButtons_('t:dd:' + id + ':');
    rows[1].push(btn_('✍️ Ketik', 't:dd:' + id + ':type'));
    return editMessage_(chatId, msgId, escHtml_(origText) + '\n\n📅 Due date baru:', rows);
  }
  if (action === 'dd') {
    if (p[3] === 'type') {
      setAwait_(chatId, { kind: 'task', id: id, field: 'due', msgId: msgId });
      answerCallback_(cq.id);
      return sendMessage_('✍️ Ketik due date baru (contoh: <i>jumat</i>, <i>20/12</i>, <i>2026-12-20</i>):');
    }
    var t3 = updateTask(id, { due: p[3] }, 'telegram');
    answerCallback_(cq.id, 'Due date diubah');
    return editMessage_(chatId, msgId, '📅 Due date diubah\n' + taskLine_(t3, true), taskActions_(t3));
  }
  answerCallback_(cq.id);
}

/** Setelah tombol Selesai: pesan satu task diganti; pesan daftar cukup dibuang tombolnya. */
function markLineDone_(cq, t) {
  var kb = (cq.message.reply_markup && cq.message.reply_markup.inline_keyboard) || [];
  var remaining = kb.filter(function (row) {
    return !row.some(function (b) {
      return b.callback_data && b.callback_data.indexOf(':' + t.id) >= 0;
    });
  });
  if (remaining.length === kb.length || remaining.length === 0) {
    return editMessage_(cq.message.chat.id, cq.message.message_id, '✅ Selesai: <s>' + escHtml_(t.title) + '</s>', []);
  }
  return editMessage_(cq.message.chat.id, cq.message.message_id, escHtml_(cq.message.text || '') + '\n✅ ' + escHtml_(t.title), remaining);
}

/* ------------------------------------------------------------------ input ketik */

function setAwait_(chatId, obj) {
  CacheService.getScriptCache().put('await:' + chatId, JSON.stringify(obj), 900);
}
function getAwait_(chatId) {
  var s = CacheService.getScriptCache().get('await:' + chatId);
  return s ? JSON.parse(s) : null;
}
function clearAwait_(chatId) {
  CacheService.getScriptCache().remove('await:' + chatId);
}

function applyTypedValue_(aw, text) {
  var chatId = prop_('CHAT_ID', true);
  var value = text;
  if (aw.field === 'due') {
    value = parseLooseDate_(text);
    if (!value) {
      setAwait_(chatId, aw);
      return sendMessage_('Tanggal tidak dikenali. Coba: <i>besok</i>, <i>senin</i>, <i>20/12</i>, atau <i>2026-12-20</i>.');
    }
  }
  if (aw.kind === 'draft') {
    var d = loadDraft_(aw.key);
    if (!d) return sendMessage_('⌛ Draft kedaluwarsa, kirim ulang pesannya.');
    d[aw.field] = value;
    saveDraft_(d);
    return showDraft_(d, chatId, aw.msgId);
  }
  var patch = {};
  patch[aw.field] = value;
  var t = updateTask(aw.id, patch, 'telegram');
  return sendMessage_('✅ Diubah\n' + taskLine_(t, true), taskActions_(t));
}

/** hari ini, besok, lusa, senin..minggu, +3, 15/12, 15/12/2026, 2026-12-15 */
function parseLooseDate_(s) {
  s = String(s).trim().toLowerCase();
  var today = todayStr_();
  if (s === 'hari ini' || s === 'today') return today;
  if (s === 'besok' || s === 'bsk') return addDaysStr_(today, 1);
  if (s === 'lusa') return addDaysStr_(today, 2);
  var plus = s.match(/^\+(\d+)$/);
  if (plus) return addDaysStr_(today, Number(plus[1]));
  var days = { minggu: 0, ahad: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, "jum'at": 5, sabtu: 6 };
  var short = { min: 0, sen: 1, sel: 2, rab: 3, kam: 4, jum: 5, sab: 6 };
  var dow = days[s] !== undefined ? days[s] : short[s];
  if (dow !== undefined) {
    var diff = (dow - parseDate_(today).getDay() + 7) % 7 || 7;
    return addDaysStr_(today, diff);
  }
  var dm = s.match(/^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$/);
  if (dm) {
    var y = dm[3] ? (dm[3].length === 2 ? '20' + dm[3] : dm[3]) : today.slice(0, 4);
    var cand = y + '-' + ('0' + dm[2]).slice(-2) + '-' + ('0' + dm[1]).slice(-2);
    if (!dm[3] && cand < today) cand = Number(y) + 1 + cand.slice(4);
    return cand;
  }
  return normDate_(s) || null;
}

/* ------------------------------------------------------------------ format */

function dueLabel_(d) {
  var today = todayStr_();
  if (d < today) return '⚠️ telat ' + Math.round((parseDate_(today) - parseDate_(d)) / 86400000) + ' hr';
  if (d === today) return '📌 hari ini';
  if (d === addDaysStr_(today, 1)) return 'besok';
  return fmtDate_(d);
}

function taskLine_(t, withMeta) {
  var head = PRI_EMOJI[t.priority] + ' <b>' + escHtml_(t.title) + '</b>';
  if (withMeta) {
    var meta = [STATUS_EMOJI[t.status] + ' ' + t.status];
    if (t.pic) meta.push('👤 ' + escHtml_(t.pic));
    if (t.due) meta.push(dueLabel_(t.due));
    if (t.workspace === 'personal') meta.push('🏠');
    return head + '\n' + meta.join(' · ');
  }
  var tail = [];
  if (t.due && t.status !== 'Done') tail.push(dueLabel_(t.due));
  if (t.status === 'Waiting' && t.pic) tail.push('⏳ ' + escHtml_(t.pic));
  if (t.status === 'Progress') tail.push('🔵');
  return head + (tail.length ? '  <i>' + tail.join(' · ') + '</i>' : '');
}

function taskActions_(t) {
  if (t.status === 'Done') return [];
  var row = [btn_('✅ Selesai', 't:done:' + t.id)];
  if (t.status !== 'Progress') row.push(btn_('🔵 Progress', 't:st:' + t.id + ':Progress'));
  row.push(btn_('📅 Due', 't:dl:' + t.id));
  return [row];
}

function sendTaskList_(title, tasks, emptyText) {
  if (!tasks.length) return sendMessage_(title + '\n\n' + (emptyText || 'Tidak ada 🎉'));
  var lines = [title, ''];
  tasks.forEach(function (t, i) {
    lines.push(i + 1 + '. ' + taskLine_(t, false));
  });
  var kb = tasks.slice(0, 8).map(function (t, i) {
    return [btn_('✅ ' + (i + 1) + '. ' + t.title.slice(0, 40), 't:done:' + t.id)];
  });
  sendLong_(lines.join('\n'), kb);
}

/* ------------------------------------------------------------------ perintah */

function activeTasks_(workspace) {
  return cachedTasks_().filter(function (t) {
    return isActive_(t) && (!workspace || t.workspace === workspace);
  });
}

var COMMANDS = {
  '/start': function () {
    COMMANDS['/help']();
  },
  '/help': function () {
    sendMessage_(
      [
        '<b>Task Manager</b>',
        '',
        'Kirim task dengan bahasa biasa:',
        '<i>follow up data drop BNA123 ke Transport, deadline Senin, High</i>',
        '',
        'Atau tanya: <i>apa saja yang masih nunggu ENOM?</i>',
        '',
        '/today  due hari ini, overdue, dan High',
        '/overdue  lewat due date',
        '/waiting [PIC]  menunggu pihak lain',
        '/list [todo|progress|waiting|personal]  task aktif',
        '/done [kata kunci]  tandai selesai',
        '/add judul ; High ; senin ; @PIC  input manual tanpa AI',
        '/stats  ringkasan',
      ].join('\n')
    );
  },
  '/today': function () {
    var today = todayStr_();
    var tasks = activeTasks_().filter(function (t) {
      return (t.due && t.due <= today) || t.priority === 'High';
    });
    sendTaskList_('📅 <b>Hari ini</b> · ' + fmtDate_(today), tasks.sort(sortByUrgency_), 'Tidak ada due hari ini, overdue, atau High aktif.');
  },
  '/overdue': function () {
    sendTaskList_('⚠️ <b>Overdue</b>', activeTasks_().filter(function (t) {
      return isOverdue_(t);
    }).sort(sortByUrgency_));
  },
  '/waiting': function (arg) {
    var tasks = activeTasks_().filter(function (t) {
      return t.status === 'Waiting' && (!arg || t.pic.toLowerCase().indexOf(arg.toLowerCase()) >= 0);
    });
    tasks.sort(function (a, b) {
      return a.pic.localeCompare(b.pic) || sortByUrgency_(a, b);
    });
    sendTaskList_('🟡 <b>Waiting</b>' + (arg ? ' · ' + escHtml_(arg) : ''), tasks);
  },
  '/list': function (arg) {
    var a = String(arg || '').toLowerCase();
    var st = { todo: 'Todo', progress: 'Progress', waiting: 'Waiting' }[a];
    var ws = a === 'personal' ? 'personal' : a === 'work' ? 'work' : null;
    var tasks = activeTasks_(ws).filter(function (t) {
      return !st || t.status === st;
    });
    sendTaskList_('📋 <b>Task aktif</b>' + (st ? ' · ' + st : '') + (ws ? ' · ' + ws : '') + ' (' + tasks.length + ')', tasks.sort(sortByUrgency_));
  },
  '/done': function (arg) {
    var active = activeTasks_();
    if (arg) {
      var q = arg.toLowerCase();
      active = active.filter(function (t) {
        return t.id.toLowerCase() === q || t.title.toLowerCase().indexOf(q) >= 0;
      });
      if (active.length === 1) {
        var t = setStatus(active[0].id, 'Done', 'telegram');
        return sendMessage_('✅ Selesai: <s>' + escHtml_(t.title) + '</s>');
      }
    }
    sendTaskList_('Pilih task yang selesai:', active.sort(sortByUrgency_).slice(0, 8), 'Tidak ada task yang cocok.');
  },
  '/add': function (arg) {
    if (!arg) return sendMessage_('Format: <code>/add judul ; High ; senin ; @PIC</code>');
    var d = parseManual_(arg);
    d.manual = true;
    showDraft_(saveDraft_(d));
  },
  '/stats': function () {
    var all = cachedTasks_();
    var lines = ['📊 <b>Ringkasan</b>'];
    ['work', 'personal'].forEach(function (ws) {
      var list = all.filter(function (t) {
        return t.workspace === ws;
      });
      var c = { Todo: 0, Progress: 0, Waiting: 0, Done: 0 };
      list.forEach(function (t) {
        c[t.status]++;
      });
      var overdue = list.filter(function (t) {
        return isOverdue_(t);
      }).length;
      lines.push('', '<b>' + (ws === 'work' ? '💼 Work' : '🏠 Personal') + '</b>');
      lines.push('⚪ ' + c.Todo + '  🔵 ' + c.Progress + '  🟡 ' + c.Waiting + '  ✅ ' + c.Done + (overdue ? '  ⚠️ overdue ' + overdue : ''));
    });
    sendMessage_(lines.join('\n'));
  },
};

/** "/add judul ; High ; senin ; @PIC" -> draft */
function parseManual_(text) {
  var parts = text.split(';').map(function (s) {
    return s.trim();
  });
  var d = { intent: 'create', workspace: 'work', title: '', description: '', pic: '', status: 'Todo', priority: '', due: '' };
  var title = parts.shift();
  title = title.replace(/\b(high|medium|low)\b/i, function (m) {
    d.priority = m.charAt(0).toUpperCase() + m.slice(1).toLowerCase();
    return '';
  });
  title = title.replace(/@(\S+)/, function (_, pic) {
    d.pic = pic;
    return '';
  });
  d.title = title.replace(/\s+/g, ' ').trim();
  parts.forEach(function (p) {
    var low = p.toLowerCase();
    if (/^(high|medium|low)$/.test(low)) d.priority = p.charAt(0).toUpperCase() + low.slice(1);
    else if (low === 'personal' || low === 'work') d.workspace = low;
    else if (p.charAt(0) === '@') d.pic = p.slice(1).trim();
    else {
      var dt = parseLooseDate_(p);
      if (dt) d.due = dt;
      else d.description = d.description ? d.description + '\n' + p : p;
    }
  });
  if (d.pic && /^(follow ?up|nunggu|tunggu|minta)/i.test(d.title)) d.status = 'Waiting';
  return d;
}
