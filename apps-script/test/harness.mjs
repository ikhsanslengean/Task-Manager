// Uji lokal: memuat semua file Apps Script ke satu konteks dengan tiruan layanan Google.
// Sheet tiruan meniru bentuk spreadsheet "To Do List" (Work/Personal tanpa header, Notes dengan header),
// tapi isinya contoh, bukan data asli.
// Jalankan: node apps-script/test/harness.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const dir = path.resolve(import.meta.dirname, '..');

function makeSheet(name, rows = []) {
  const data = rows.map((r) => r.slice());
  const sheet = {
    name,
    data,
    getLastRow: () => data.length,
    getLastColumn: () => data.reduce((m, r) => Math.max(m, r.length), 0),
    getRange(r, c, nr = 1, nc = 1) {
      const range = {
        getValues: () =>
          Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => (data[r - 1 + i] || [])[c - 1 + j] ?? '')),
        getValue: () => (data[r - 1] || [])[c - 1] ?? '',
        setValues: (vals) => {
          vals.forEach((row, i) => {
            data[r - 1 + i] = data[r - 1 + i] || [];
            row.forEach((v, j) => (data[r - 1 + i][c - 1 + j] = v));
          });
          return range;
        },
        setValue: (v) => {
          data[r - 1] = data[r - 1] || [];
          data[r - 1][c - 1] = v;
          return range;
        },
        setNumberFormat: () => range,
        setFontWeight: () => range,
      };
      return range;
    },
    appendRow: (row) => data.push(row.slice()),
    deleteRow: (r) => data.splice(r - 1, 1),
    setFrozenRows() {},
    hideSheet() {},
  };
  return sheet;
}

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const addDays = (d, n) => {
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10);
};
const LABEL = 'Created/Updated: Sunday, 6 December 2026 22:50 WIB';
const iso = '2026-07-27T04:32:32.854Z';

const sheets = {
  Work: makeSheet('Work', [
    ['ms2qdlxye7k5j5puthl', 'Cek baterai NAD001', 'kemungkinan kabel', 'Manager', 'Medium', 'Todo', addDays(today, 30), iso, iso, LABEL],
    ['ms2u3csq5dkelxepqa', 'TTC Penggudangan Genset', 'Waiting Nodin', 'OFM', 'Medium', 'Waiting', addDays(today, -1), iso, iso, LABEL],
    ['ms4aooc5mars9cw0aog', 'Prepare report', 'Cari punya Try', 'Me', 'High', 'Done', '2026-07-27', iso, iso, LABEL],
    // Sel tanggal sebagai Date (kalau Sheets mengubah teks jadi tanggal)
    ['ms5datecell000001', 'Rapat vendor', '', 'ENOM', 'Low', 'Progress', new Date(today + 'T12:00:00+07:00'), iso, iso, LABEL],
  ]),
  Personal: makeSheet('Personal', [
    ['ms2so9wq2wn4tegrjwm', 'Belajar drone', 'Nerbangin', 'Learning', 'Medium', 'Todo', addDays(today, 5), iso, iso, LABEL],
  ]),
  Notes: makeSheet('Notes', [
    ['ID', 'Issue Date', 'Kabupaten', 'Catatan', 'Image IDs', 'Created At', 'Updated At', 'Status'],
    ['n-1', '2026-09-21', 'Aceh Besar', 'FO cut', '[]', '23/09/2026 14:42:39', '23/09/2026 15:19:24', 'Progress'],
    ['n-2', '2026-09-26', 'Kota Sabang', 'Tiang PLN jatuh', '["img-a","img-b"]', '26/09/2026 13:54:56', '26/09/2026 22:46:12', 'Todo'],
  ]),
};
const workBefore = JSON.stringify(sheets.Work.data.slice(0, 1));

const cache = new Map();
const props = {
  BOT_TOKEN: 'x',
  CHAT_ID: '111',
  WEBHOOK_SECRET: 'sec',
  API_PIN: '1234',
  CF_ACCOUNT_ID: 'acc',
  CF_API_TOKEN: 'tok',
};
const sent = [];
let aiReply = null;

// Drive tiruan
const driveFiles = {
  'img-a': { id: 'img-a', name: 'a.jpg', mime: 'image/jpeg', bytes: [1, 2, 3], trashed: false, parent: 'folder-1' },
  'img-b': { id: 'img-b', name: 'b.jpg', mime: 'image/jpeg', bytes: [4, 5], trashed: false, parent: 'folder-1' },
};
const folder = (id) => ({
  getId: () => id,
  createFile: (blob) => {
    const fid = 'img-' + Object.keys(driveFiles).length;
    driveFiles[fid] = { id: fid, name: blob.name, mime: blob.mime, bytes: blob.bytes, trashed: false, parent: id };
    return { getId: () => fid };
  },
});
const DriveApp = {
  getFileById: (id) => {
    const f = driveFiles[id];
    if (!f) throw new Error('no file ' + id);
    return {
      getName: () => f.name,
      getBlob: () => ({ getContentType: () => f.mime, getBytes: () => f.bytes }),
      setTrashed: (v) => (f.trashed = v),
      getParents: () => {
        let done = false;
        return { hasNext: () => !done, next: () => ((done = true), folder(f.parent)) };
      },
    };
  },
  getFolderById: (id) => folder(id),
  createFolder: () => folder('folder-new'),
};

// Utilities.formatDate tiruan (pola yang dipakai kode)
function fmt(date, tz, pattern) {
  const get = (opts) => new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', ...opts }).format(date);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    }).formatToParts(date).map((p) => [p.type, p.value])
  );
  const tokens = {
    yyyy: parts.year, MMMM: get({ month: 'long' }), MM: parts.month, dd: parts.day, d: String(Number(parts.day)),
    EEEE: get({ weekday: 'long' }), EEE: get({ weekday: 'short' }), HH: parts.hour, H: String(Number(parts.hour)),
    mm: parts.minute, ss: parts.second, XXX: '+07:00',
  };
  return pattern.replace(/'([^']*)'|yyyy|MMMM|MM|dd|d|EEEE|EEE|HH|H|mm|ss|XXX/g, (m, lit) => (lit !== undefined ? lit : tokens[m]));
}

const ctx = {
  console,
  Logger: { log: () => {} },
  Utilities: {
    formatDate: fmt,
    getUuid: () => crypto.randomUUID(),
    base64Encode: (bytes) => Buffer.from(bytes).toString('base64'),
    base64Decode: (s) => [...Buffer.from(s, 'base64')],
    newBlob: (bytes, mime, name) => ({ bytes, mime, name }),
  },
  PropertiesService: {
    getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => (props[k] = v) }),
  },
  CacheService: {
    getScriptCache: () => ({
      get: (k) => (cache.has(k) ? cache.get(k) : null),
      put: (k, v) => cache.set(k, v),
      remove: (k) => cache.delete(k),
    }),
  },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  SpreadsheetApp: {
    getActiveSpreadsheet: () => ({
      getSheetByName: (n) => sheets[n] || null,
      insertSheet: (n) => (sheets[n] = makeSheet(n)),
    }),
  },
  DriveApp,
  ContentService: {
    MimeType: { JSON: 'json' },
    createTextOutput: (s) => ({ setMimeType: () => ({ body: JSON.parse(s) }) }),
  },
  UrlFetchApp: {
    fetch(url, opts) {
      const payload = JSON.parse(opts.payload);
      if (url.includes('api.telegram.org')) {
        sent.push({ method: url.split('/').pop(), ...payload });
        return { getContentText: () => JSON.stringify({ ok: true, result: {} }), getResponseCode: () => 200 };
      }
      if (url.includes('cloudflare')) {
        return { getResponseCode: () => 200, getContentText: () => JSON.stringify({ success: true, result: { response: aiReply } }) };
      }
      throw new Error('unexpected fetch ' + url);
    },
  },
};
vm.createContext(ctx);
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort()) {
  vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
}
const G = (code) => vm.runInContext(code, ctx);

let updId = 1;
const tgPost = (update) =>
  G('doPost')({ parameter: { secret: 'sec' }, postData: { contents: JSON.stringify({ update_id: updId++, ...update }) } });
const msg = (text) => tgPost({ message: { chat: { id: 111 }, text } });
const cb = (data, text = '') => {
  const last = sent.filter((s) => s.reply_markup).pop();
  return tgPost({ callback_query: { id: 'c', data, message: { chat: { id: 111 }, message_id: 9, text, reply_markup: last?.reply_markup } } });
};
const api = (body) => G('doPost')({ parameter: {}, postData: { contents: JSON.stringify({ pin: '1234', ...body }) } }).body;
const ok = (res) => {
  assert.equal(res.ok, true, JSON.stringify(res));
  return res.data;
};

// --- setup: hanya menambah Log dan _Meta
G('setupSheets()');
assert.ok(sheets.Log && sheets._Meta);
assert.equal(JSON.stringify(sheets.Work.data.slice(0, 1)), workBefore, 'baris Work tidak boleh berubah');

// --- format & helper
assert.match(G('legacyLabel_(new Date())'), /^Created\/Updated: [A-Z][a-z]+day, \d{1,2} [A-Z][a-z]+ \d{4} \d{2}:\d{2} WIB$/);
assert.match(G('newTaskId_()'), /^[a-z0-9]{17,22}$/);
assert.equal(G("normDateTime_('23/09/2026 14:42:39')"), '2026-09-23T07:42:39.000Z');
assert.equal(G("parseLooseDate_('besok')"), addDays(today, 1));
assert.equal(G("parseLooseDate_('ngawur')"), null);
const man = G("parseManual_('Follow up kabel @Transport ; high ; besok ; cek lampiran')");
assert.equal(man.title, 'Follow up kabel');
assert.equal(man.priority, 'High');
assert.equal(man.pic, 'Transport');
assert.equal(man.status, 'Waiting');
assert.equal(man.due, addDays(today, 1));
assert.equal(man.description, 'cek lampiran');

// --- API: baca data bentuk asli
assert.equal(api({ action: 'list', pin: 'salah' }).auth, true);
let list = ok(api({ action: 'list' }));
assert.equal(list.length, 5);
const dateCell = list.find((t) => t.id === 'ms5datecell000001');
assert.equal(dateCell.due, today, 'sel Date dibaca sebagai yyyy-MM-dd');
assert.equal(list.find((t) => t.id === 'ms2so9wq2wn4tegrjwm').workspace, 'personal');
assert.equal(list.find((t) => t.id === 'ms4aooc5mars9cw0aog').done_at, iso, 'done_at lama = updated_at');

const m = ok(api({ action: 'meta' }));
assert.ok(m.pics.work.includes('OFM'));
assert.ok(m.pics.personal.includes('Learning') && m.pics.personal.includes('Health'));
assert.deepEqual(m.kabupaten, ['Aceh Besar', 'Kota Sabang']);

// --- create: baris baru 10 kolom dengan format lama
assert.equal(api({ action: 'create', task: { title: 'Tanpa due' } }).ok, false);
const created = ok(api({ action: 'create', task: { workspace: 'work', title: 'Tes API', pic: 'ENOM', priority: 'High', status: 'Todo', due: today, description: '• satu\n• dua' } }));
const newRow = sheets.Work.data.at(-1);
assert.equal(newRow.length, 10);
assert.equal(newRow[0], created.id);
assert.deepEqual([...newRow.slice(1, 7)], ['Tes API', '• satu\n• dua', 'ENOM', 'High', 'Todo', today]);
assert.match(newRow[7], /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
assert.match(newRow[9], /^Created\/Updated: /);

// --- update, status, history
assert.equal(ok(api({ action: 'setStatus', id: created.id, status: 'Done' })).status, 'Done');
assert.ok(ok(api({ action: 'get', id: created.id })).done_at);
const upd = ok(api({ action: 'update', id: created.id, patch: { status: 'Progress', due: addDays(today, 2) } }));
assert.equal(upd.done_at, '');
const got = ok(api({ action: 'get', id: created.id }));
assert.equal(got.history.length, 4); // create, status→Done, status→Progress, due
assert.equal(api({ action: 'update', id: created.id, patch: { status: 'in_progress' } }).ok, false);

// --- UI lama menyisipkan baris di atas: posisi bergeser, update tetap ke baris yang benar
sheets.Work.data.unshift(['legacy-new', 'Dibuat UI lama', '', '', 'Medium', 'Todo', today, iso, iso, LABEL]);
ok(api({ action: 'update', id: 'ms2u3csq5dkelxepqa', patch: { title: 'TTC Genset (ubah)' } }));
assert.equal(sheets.Work.data.find((r) => r[0] === 'ms2u3csq5dkelxepqa')[1], 'TTC Genset (ubah)');
assert.equal(sheets.Work.data[0][1], 'Dibuat UI lama');

// --- pindah workspace
ok(api({ action: 'update', id: created.id, patch: { workspace: 'personal', pic: 'Health' } }));
assert.ok(!sheets.Work.data.some((r) => r[0] === created.id));
assert.ok(sheets.Personal.data.some((r) => r[0] === created.id));

// --- Notes
let notes = ok(api({ action: 'notes.list' }));
assert.equal(notes.length, 2);
assert.equal(notes[0].kabupaten, 'Kota Sabang'); // terbaru dulu
assert.deepEqual(notes[0].image_ids, ['img-a', 'img-b']);
const img = ok(api({ action: 'notes.image', id: 'img-a' }));
assert.equal(img.mime, 'image/jpeg');
assert.equal(api({ action: 'notes.save', note: { issue_date: today, kabupaten: '', catatan: 'x' } }).ok, false);
const newNote = ok(api({
  action: 'notes.save',
  note: { issue_date: today, kabupaten: 'Kota Sabang', catatan: 'RIP Telkom', status: 'Todo', new_images: [{ name: 'c.jpg', mime: 'image/jpeg', data: Buffer.from([9, 9]).toString('base64') }] },
}));
assert.equal(newNote.image_ids.length, 1);
assert.equal(driveFiles[newNote.image_ids[0]].parent, 'folder-1', 'gambar baru masuk folder yang sama');
assert.match(sheets.Notes.data.at(-1)[5], /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/);
// edit: lepas img-b
ok(api({ action: 'notes.save', note: { id: 'n-2', issue_date: '2026-09-26', kabupaten: 'Kota Sabang', catatan: 'Tiang PLN jatuh (update)', status: 'Done', image_ids: ['img-a'] } }));
assert.equal(driveFiles['img-b'].trashed, true);
assert.equal(driveFiles['img-a'].trashed, false);
ok(api({ action: 'notes.delete', id: newNote.id }));
assert.equal(ok(api({ action: 'notes.list' })).length, 2);

// --- Bot: due & prioritas belum disebut -> tombol due -> tombol prioritas -> tersimpan
aiReply = { intent: 'create', workspace: 'work', title: 'Follow up data drop BNA123', description: '', pic: 'Transport', status: 'Waiting', priority: 'High', due: '' };
msg('follow up data drop BNA123 ke Transport');
assert.match(sent.at(-1).text, /deadline/);
assert.doesNotMatch(sent.at(-1).text, /🔴 High/, 'prioritas tebakan AI dibuang');
cb(sent.at(-1).reply_markup.inline_keyboard[0][1].callback_data); // Besok
assert.match(sent.at(-1).text, /Prioritasnya/);
cb(sent.at(-1).reply_markup.inline_keyboard[0][0].callback_data); // High
assert.match(sent.at(-1).text, /detail tambahan/);
cb(sent.at(-1).reply_markup.inline_keyboard[0][0].callback_data); // Lewati
assert.match(sent.at(-1).text, /Sudah lengkap/);
assert.match(sent.at(-1).text, /Sheet <b>Work<\/b> · web: tab Waiting, kelompok Besok/);
cb(sent.at(-1).reply_markup.inline_keyboard[0][0].callback_data); // Simpan
assert.match(sent.at(-1).text, /Tersimpan/);
assert.ok(sheets.Work.data.some((r) => r[1] === 'Follow up data drop BNA123' && r[3] === 'Transport' && r[4] === 'High' && r[5] === 'Waiting'));

// --- Status mengetik dikirim sebelum balasan
assert.ok(sent.some((s) => s.method === 'sendChatAction' && s.action === 'typing'));

// --- Kiriman ganda & secret salah diabaikan
const before = sent.length;
G('doPost')({ parameter: { secret: 'sec' }, postData: { contents: JSON.stringify({ update_id: 1, message: { chat: { id: 111 }, text: '/help' } }) } });
G('doPost')({ parameter: { secret: 'x' }, postData: { contents: JSON.stringify({ update_id: 999, message: { chat: { id: 111 }, text: '/help' } }) } });
assert.equal(sent.length, before);

// --- Edit draft dengan ketik
aiReply = { intent: 'create', workspace: 'personal', title: 'Renang', description: '', pic: 'Health', status: 'Todo', priority: 'Low', due: addDays(today, 3) };
msg('renang hari kamis, low');
const key = sent.at(-1).reply_markup.inline_keyboard[0][0].callback_data.split(':')[2];
cb(`d:ef:${key}:title`);
msg('Renang 1 km');
assert.match(sent.at(-1).text, /Renang 1 km/);
cb(`d:save:${key}`);
assert.ok(sheets.Personal.data.some((r) => r[1] === 'Renang 1 km' && r[3] === 'Health'));

// --- Perintah
msg('/add Bayar tagihan ; high ; hari ini');
assert.match(sent.at(-1).text, /Siapa PIC/);
msg('Me');
cb(sent.at(-1).reply_markup.inline_keyboard[0][0].callback_data); // Lewati deskripsi
cb(sent.at(-1).reply_markup.inline_keyboard[0][0].callback_data); // Simpan
msg('/today');
assert.match(sent.at(-1).text, /Bayar tagihan/);
msg('/waiting ofm');
assert.match(sent.at(-1).text, /TTC Genset/);
msg('/overdue');
assert.match(sent.at(-1).text, /TTC Genset/);
msg('/done bayar');
assert.match(sent.at(-1).text, /Selesai/);
msg('/stats');
assert.match(sent.at(-1).text, /Work/);

// --- Reminder
G('morningBriefing()');
assert.ok(sent.some((s) => /Briefing pagi/.test(s.text || '')));
G('waitingFollowup()');
G('eveningRecap()');
assert.match(sent.filter((s) => /Rekap sore/.test(s.text || '')).at(-1).text, /Bayar tagihan/);

// --- Tombol follow-up & snooze tersimpan di _Meta, bukan di sheet Work
cb('t:fu:ms2u3csq5dkelxepqa', 'x');
cb('t:sz:ms2u3csq5dkelxepqa:0', 'x');
const t = ok(api({ action: 'get', id: 'ms2u3csq5dkelxepqa' }));
assert.ok(t.last_followup && t.snooze_until);
assert.equal(sheets.Work.data.find((r) => r[0] === 'ms2u3csq5dkelxepqa').length, 10);

// --- Asisten: bertanya sampai lengkap (jawaban ketik, beberapa field sekaligus, checklist)
const lastText = () => sent.at(-1).text;
aiReply = { intent: 'create', target: '', workspace: '', title: 'Audit baterai Gold', description: '', pic: '', status: 'Todo', priority: '', due: '' };
msg('audit baterai gold');
assert.match(lastText(), /Work<\/b> atau <b>Personal/);
msg('kerja');
assert.match(lastText(), /Siapa PIC/);
msg('Bang Bob');
assert.match(lastText(), /deadline/);
aiReply = { workspace: '', title: '', description: '', pic: '', status: '', priority: '', due: '' };
msg('kapan2');
assert.match(lastText(), /Belum saya tangkap/);
assert.match(lastText(), /deadline/);
aiReply = { workspace: '', title: '', description: '', pic: '', status: '', priority: 'High', due: addDays(today, 2) };
msg('lusa, urgent');
assert.match(lastText(), /detail tambahan/);
msg('[] cek tegangan\n[] foto kwh');
assert.match(lastText(), /Sudah lengkap/);
assert.match(lastText(), /Sheet <b>Work<\/b>/);
cb(sent.at(-1).reply_markup.inline_keyboard[0][0].callback_data); // Simpan
const audit = sheets.Work.data.find((r) => r[1] === 'Audit baterai Gold');
assert.deepEqual([audit[2], audit[3], audit[4], audit[6]], ['[ ] cek tegangan\n[ ] foto kwh', 'Bang Bob', 'High', addDays(today, 2)]);

// --- Asisten: batal di tengah jalan
aiReply = { intent: 'create', target: '', workspace: 'work', title: 'Tes batal', description: '', pic: '', status: 'Todo', priority: '', due: '' };
msg('tes batal');
msg('batal');
assert.match(lastText(), /dibatalkan/);
assert.equal(cache.get('await:111') ?? null, null);
assert.ok(!sheets.Work.data.some((r) => r[1] === 'Tes batal'));

// --- Asisten: sapaan
aiReply = { intent: 'other', target: '', workspace: '', title: '', description: '', pic: '', status: 'Todo', priority: '', due: '' };
msg('halo');
assert.match(lastText(), /Asisten Task Manager/);

// --- Asisten: hapus (satu cocok) dengan konfirmasi
msg('hapus task audit baterai gold');
assert.match(lastText(), /Hapus task ini/);
assert.match(lastText(), /Bang Bob/);
cb(sent.at(-1).reply_markup.inline_keyboard[0][0].callback_data); // Ya, hapus
assert.match(lastText(), /Dihapus dari sheet Work/);
assert.ok(!sheets.Work.data.some((r) => r[1] === 'Audit baterai Gold'));

// --- Asisten: hapus (beberapa cocok) -> pilih -> batal: tidak ada yang terhapus
const kA = ok(api({ action: 'create', task: { workspace: 'work', title: 'Cek kabel A', pic: 'ENOM', priority: 'Low', status: 'Todo', due: today } }));
ok(api({ action: 'create', task: { workspace: 'work', title: 'Cek kabel B', pic: 'ENOM', priority: 'Low', status: 'Todo', due: today } }));
msg('hapus cek kabel');
assert.match(lastText(), /Ada 2 task yang cocok/);
cb('x:pd:' + kA.id);
assert.match(lastText(), /Hapus task ini/);
cb('x:no');
assert.match(lastText(), /Dibatalkan/);
assert.equal(sheets.Work.data.filter((r) => /^Cek kabel/.test(r[1])).length, 2);

// --- Asisten: ubah due (satu cocok)
aiReply = { intent: 'update', target: 'rapat vendor', workspace: '', title: '', description: '', pic: '', status: 'Todo', priority: '', due: addDays(today, 4) };
msg('ubah due rapat vendor jadi senin');
assert.match(lastText(), /Ubah task ini/);
assert.match(lastText(), /Due date: .* → <b>/);
assert.doesNotMatch(lastText(), /Status:/, 'status Todo bawaan AI tidak ikut diubah');
cb(sent.at(-1).reply_markup.inline_keyboard[0][0].callback_data); // Simpan perubahan
assert.match(lastText(), /Diubah/);
assert.equal(sheets.Work.data.find((r) => r[0] === 'ms5datecell000001')[6], addDays(today, 4));

// --- Asisten: tandai selesai, beberapa cocok -> pilih -> simpan
aiReply = { intent: 'update', target: 'cek kabel A', workspace: '', title: '', description: '', pic: '', status: 'Done', priority: '', due: '' };
msg('cek kabel A sudah selesai');
assert.match(lastText(), /yang mau diubah/);
const pu = sent.at(-1).reply_markup.inline_keyboard.flat().find((b) => b.callback_data.endsWith(kA.id)).callback_data;
cb(pu);
assert.match(lastText(), /Status: .* → <b>✅ Done/);
cb(sent.at(-1).reply_markup.inline_keyboard[0][0].callback_data);
assert.equal(sheets.Work.data.find((r) => r[0] === kA.id)[5], 'Done');

// --- Asisten: ubah tanpa perubahan yang jelas -> bertanya
aiReply = { intent: 'update', target: 'rapat vendor', workspace: '', title: '', description: '', pic: '', status: 'Todo', priority: '', due: '' };
msg('ubah rapat vendor');
assert.match(lastText(), /Mau ubah apa/);

// --- Hapus
ok(api({ action: 'delete', id: created.id }));
assert.ok(!ok(api({ action: 'list' })).some((x) => x.id === created.id));

console.log('Semua tes lolos ✅  (pesan Telegram terkirim: ' + sent.length + ')');
