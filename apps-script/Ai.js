/**
 * Llama 4 Scout di Cloudflare Workers AI.
 *   aiParseTask_(text)          -> pahami chat: task baru, ubah task, hapus task, atau pertanyaan
 *   aiMergeAnswer_(d, f, text)  -> ambil isi field dari jawaban pengguna saat bot bertanya
 *   aiAnswer_(question)         -> jawab pertanyaan tentang task yang ada
 *
 * Persona: "Asisten Task Manager". AI hanya memahami kalimat; keputusan bertanya, menyimpan,
 * mengubah, dan menghapus diatur kode di Assistant.js supaya tidak ada yang tersimpan tanpa konfirmasi.
 */

var AI_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';

var TASK_SCHEMA = {
  type: 'object',
  properties: {
    intent: { type: 'string', enum: ['create', 'update', 'delete', 'question', 'other'] },
    target: { type: 'string', description: 'untuk update/delete: kata kunci task yang dimaksud' },
    workspace: { type: 'string', enum: ['work', 'personal', ''] },
    title: { type: 'string' },
    description: { type: 'string' },
    pic: { type: 'string' },
    status: { type: 'string', enum: ['Todo', 'Progress', 'Waiting', 'Done'] },
    priority: { type: 'string', enum: ['High', 'Medium', 'Low', ''] },
    due: { type: 'string', description: 'yyyy-MM-dd atau string kosong' },
  },
  required: ['intent', 'target', 'workspace', 'title', 'description', 'pic', 'status', 'priority', 'due'],
};

function aiRun_(messages, schema) {
  var url = 'https://api.cloudflare.com/client/v4/accounts/' + prop_('CF_ACCOUNT_ID', true) + '/ai/run/' + AI_MODEL;
  var body = { messages: messages, max_tokens: 800, temperature: 0.1 };
  if (schema) body.response_format = { type: 'json_schema', json_schema: schema };
  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + prop_('CF_API_TOKEN', true) },
    payload: JSON.stringify(body),
    muteHttpExceptions: true,
  });
  var code = res.getResponseCode();
  var out = {};
  try {
    out = JSON.parse(res.getContentText());
  } catch (e) {}
  if (code !== 200 || !out.success) {
    var msg = (out.errors && out.errors[0] && out.errors[0].message) || 'HTTP ' + code;
    var err = new Error('AI gagal: ' + msg);
    err.isQuota = code === 429 || /limit|quota|neurons/i.test(msg);
    throw err;
  }
  var r = out.result && out.result.response;
  if (schema && typeof r === 'string') {
    var m = r.match(/\{[\s\S]*\}/);
    r = JSON.parse(m ? m[0] : r);
  }
  return r;
}

function dateContext_() {
  var today = todayStr_();
  var lines = [];
  for (var i = 0; i < 14; i++) {
    var d = addDaysStr_(today, i);
    lines.push(fmtDate_(d) + ' = ' + d + (i === 0 ? ' (hari ini)' : i === 1 ? ' (besok)' : ''));
  }
  return lines.join('\n');
}

function aiParseTask_(text) {
  var pics = knownPics_('work').slice(0, 40);
  var system = [
    PERSONA,
    'Ubah pesan pengguna (bahasa Indonesia santai) menjadi JSON.',
    '',
    'Aturan:',
    '- intent "create" kalau pesan adalah task baru yang perlu dicatat.',
    '- intent "update" kalau pengguna ingin mengubah task yang sudah ada (ganti due, status, prioritas, PIC, judul, atau bilang task sudah selesai/dikerjakan).',
    '- intent "delete" kalau pengguna ingin menghapus task.',
    '- intent "question" kalau bertanya tentang task yang ada; "other" untuk sapaan atau hal lain.',
    '- target: untuk update/delete, kata kunci task yang dimaksud (mis. "audit baterai Gold"). Untuk intent lain: string kosong.',
    '- Untuk update: isi HANYA field yang diubah dengan nilai barunya; field lain string kosong. "sudah selesai" = status Done. title hanya diisi kalau judul diganti.',
    '- workspace "personal" untuk urusan pribadi (belajar, olahraga, kesehatan, keuangan pribadi); "work" untuk pekerjaan (site, tiket, vendor, laporan, unit kerja). Kalau tidak jelas: string kosong.',
    '- title: ringkas, tanpa tanggal/prioritas. Pertahankan kode site/tiket apa adanya (mis. NAD261, BNA123, INC55741838).',
    '- pic: orang/unit yang terkait atau ditunggu (mis. "ke Transport" -> Transport, "nunggu Bang Bob" -> Bang Bob). Untuk personal: salah satu dari ' +
      PERSONAL_CATEGORIES.join(', ') + '. Kosong kalau tidak ada.',
    '- status "Waiting" kalau menunggu pihak lain (follow up ke, nunggu, minta ke, tunggu balasan). "Progress" kalau sedang dikerjakan. Selain itu "Todo".',
    '- priority hanya diisi kalau disebut (High/urgent/penting = High, Low/santai = Low, Medium/normal = Medium). Kalau tidak disebut: string kosong. JANGAN menebak.',
    '- due: yyyy-MM-dd. Nama hari = hari itu yang terdekat ke depan (bukan hari ini). Kosong kalau tidak disebut.',
    '- description: detail tambahan, atau string kosong.',
    '',
    'Kalender 14 hari ke depan:',
    dateContext_(),
    '',
    pics.length ? 'PIC yang pernah dipakai (pakai ejaan ini kalau cocok): ' + pics.join(', ') : '',
  ].join('\n');

  var r = aiRun_(
    [
      { role: 'system', content: system },
      { role: 'user', content: text },
    ],
    TASK_SCHEMA
  );

  var d = {
    intent: r.intent || 'create',
    target: String(r.target || '').trim(),
    workspace: WORKSPACES[r.workspace] ? r.workspace : '',
    title: String(r.title || '').trim(),
    description: String(r.description || '').trim(),
    pic: String(r.pic || '').trim(),
    status: STATUSES.indexOf(r.status) >= 0 ? r.status : 'Todo',
    priority: PRIORITIES.indexOf(r.priority) >= 0 ? r.priority : '',
    due: normDate_(r.due),
  };
  // Pengaman: prioritas hanya diterima kalau benar-benar disebut di teks
  if (d.priority && !PRIORITY_WORDS.test(text)) d.priority = '';
  if (d.status === 'Waiting' && !d.pic) d.status = 'Todo';
  return d;
}

var PERSONA =
  'Kamu "Asisten Task Manager", asisten pribadi pencatat task kerja di NOP (operasional jaringan) dan urusan pribadi. ' +
  'Data task: workspace (Work/Personal), judul, deskripsi/checklist, PIC (Work) atau kategori (Personal), prioritas (High/Medium/Low), status (Todo/Progress/Waiting/Done), dan due date.';

/** Prioritas hanya diterima kalau benar-benar disebut. */
var PRIORITY_WORDS = /\b(high|medium|low|urgent|penting|santai|normal|tinggi|sedang|rendah)\b/i;

var FIELDS_SCHEMA = {
  type: 'object',
  properties: {
    workspace: { type: 'string', enum: ['work', 'personal', ''] },
    title: { type: 'string' },
    description: { type: 'string' },
    pic: { type: 'string' },
    status: { type: 'string', enum: ['Todo', 'Progress', 'Waiting', 'Done', ''] },
    priority: { type: 'string', enum: ['High', 'Medium', 'Low', ''] },
    due: { type: 'string', description: 'yyyy-MM-dd atau string kosong' },
  },
  required: ['workspace', 'title', 'description', 'pic', 'status', 'priority', 'due'],
};

/** Jawaban pengguna atas pertanyaan bot -> field yang disebut saja (lainnya string kosong). */
function aiMergeAnswer_(d, field, text) {
  var system = [
    PERSONA,
    'Kamu sedang melengkapi draft task. Pengguna menjawab pertanyaan tentang "' + field + '", tapi boleh sekaligus menyebut field lain.',
    'Kembalikan JSON berisi HANYA field yang disebut di jawaban. Field yang tidak disebut: string kosong. JANGAN menebak.',
    '- pic: nama orang/unit (mis. "ke Transport" -> Transport). Untuk personal: salah satu dari ' + PERSONAL_CATEGORIES.join(', ') + '.',
    '- priority: High/Medium/Low hanya kalau disebut (urgent/penting = High, santai = Low).',
    '- due: yyyy-MM-dd. Nama hari = hari itu yang terdekat ke depan (bukan hari ini).',
    '',
    'Draft saat ini: ' + JSON.stringify({ workspace: d.workspace, title: d.title, pic: d.pic, due: d.due, priority: d.priority, status: d.status }),
    '',
    'Kalender 14 hari ke depan:',
    dateContext_(),
  ].join('\n');
  return aiRun_(
    [
      { role: 'system', content: system },
      { role: 'user', content: text },
    ],
    FIELDS_SCHEMA
  );
}

function aiAnswer_(question) {
  var tasks = cachedTasks_().filter(isActive_);
  var compact = tasks.map(function (t) {
    return [t.workspace, t.title, t.status, t.priority, t.due || '-', t.pic || '-'].join(' | ');
  });
  var system = [
    PERSONA,
    'Jawab HANYA berdasarkan daftar task di bawah. Bahasa Indonesia, singkat, pakai poin kalau lebih dari satu.',
    'Sebutkan judul, status, PIC, dan due date. Jangan mengarang task.',
    'Hari ini: ' + fmtDate_(todayStr_()) + ' (' + todayStr_() + ').',
    '',
    'Format: workspace | judul | status | prioritas | due | PIC',
    compact.join('\n') || '(tidak ada task aktif)',
  ].join('\n');
  var r = aiRun_([
    { role: 'system', content: system },
    { role: 'user', content: question },
  ]);
  return String(r || '').trim();
}
