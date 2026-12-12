/**
 * Work Notes: catatan issue per kabupaten, dengan gambar di Drive.
 * Sheet Notes punya header (lihat NOTE_HEADERS) dan dipakai juga oleh TaskFlow lama.
 */

var NOTE_STATUSES = ['Todo', 'Progress', 'Waiting', 'Done'];
var MAX_NOTE_IMAGES = 5;
var MAX_IMAGE_BYTES = 4 * 1024 * 1024;

function notesSheet_() {
  var sh = ss_().getSheetByName(SHEETS.NOTES);
  if (!sh) throw new Error('Sheet "Notes" tidak ada');
  return sh;
}

/** Peta header -> index, supaya tahan kalau urutan kolom diubah manual. */
function noteHeaderMap_(sh) {
  var header = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), NOTE_HEADERS.length)).getValues()[0];
  var map = {};
  header.forEach(function (h, i) {
    map[String(h).trim()] = i;
  });
  NOTE_HEADERS.forEach(function (h, i) {
    if (map[h] === undefined) map[h] = i;
  });
  return map;
}

function parseImageIds_(v) {
  if (!v) return [];
  try {
    var arr = JSON.parse(v);
    return Array.isArray(arr) ? arr.map(String).filter(Boolean) : [];
  } catch (e) {
    return String(v).split(',').map(function (s) {
      return s.trim();
    }).filter(Boolean);
  }
}

function readNotes_() {
  var sh = notesSheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  var map = noteHeaderMap_(sh);
  var width = Math.max(sh.getLastColumn(), NOTE_HEADERS.length);
  var values = sh.getRange(2, 1, last - 1, width).getValues();
  var out = [];
  values.forEach(function (r, i) {
    var id = String(r[map['ID']] || '').trim();
    if (!id) return;
    out.push({
      id: id,
      issue_date: normDate_(r[map['Issue Date']]),
      kabupaten: String(r[map['Kabupaten']] || '').trim(),
      catatan: String(r[map['Catatan']] || ''),
      image_ids: parseImageIds_(r[map['Image IDs']]),
      created_at: normDateTime_(r[map['Created At']]),
      updated_at: normDateTime_(r[map['Updated At']]),
      status: NOTE_STATUSES.indexOf(String(r[map['Status']])) >= 0 ? String(r[map['Status']]) : 'Todo',
      _row: i + 2,
    });
  });
  return out;
}

function listNotes() {
  return readNotes_()
    .map(publicTask_)
    .sort(function (a, b) {
      return (b.issue_date || '').localeCompare(a.issue_date || '') || (b.created_at || '').localeCompare(a.created_at || '');
    });
}

function knownKabupaten_() {
  var seen = {};
  try {
    readNotes_().forEach(function (n) {
      if (n.kabupaten) seen[n.kabupaten] = true;
    });
  } catch (e) {}
  return Object.keys(seen).sort();
}

/**
 * Simpan note baru atau ubah yang ada.
 * input: { id?, issue_date, kabupaten, catatan, status, image_ids (yang dipertahankan),
 *          new_images: [{ name, mime, data (base64 tanpa prefix) }] }
 */
function saveNote(input, source) {
  input = input || {};
  var issueDate = normDate_(input.issue_date);
  var kab = String(input.kabupaten || '').trim();
  var catatan = String(input.catatan || '').trim();
  if (!issueDate) throw new Error('Tanggal issue wajib diisi');
  if (!kab) throw new Error('Kabupaten / kota wajib diisi');
  if (!catatan) throw new Error('Catatan wajib diisi');
  var status = NOTE_STATUSES.indexOf(input.status) >= 0 ? input.status : 'Todo';

  var keep = (input.image_ids || []).map(String);
  var incoming = input.new_images || [];
  if (keep.length + incoming.length > MAX_NOTE_IMAGES) throw new Error('Maksimal ' + MAX_NOTE_IMAGES + ' gambar per catatan');

  // Upload di luar lock: bisa lambat
  var uploaded = incoming.map(function (img) {
    return uploadNoteImage_(img);
  });

  return withLock_(function () {
    var sh = notesSheet_();
    var map = noteHeaderMap_(sh);
    var width = Math.max(sh.getLastColumn(), NOTE_HEADERS.length);
    var now = new Date();
    var existing = input.id
      ? readNotes_().filter(function (n) {
          return n.id === String(input.id);
        })[0]
      : null;
    if (input.id && !existing) throw new Error('Catatan tidak ditemukan');

    var imageIds = keep.concat(uploaded);
    var row;
    if (existing) {
      row = sh.getRange(existing._row, 1, 1, width).getValues()[0];
      // Gambar yang dilepas dipindah ke trash (masih bisa dipulihkan 30 hari)
      existing.image_ids.forEach(function (fid) {
        if (keep.indexOf(fid) < 0) trashFile_(fid);
      });
    } else {
      row = new Array(width).fill('');
      row[map['ID']] = Utilities.getUuid();
      row[map['Created At']] = legacyNoteTime_(now);
    }
    row[map['Issue Date']] = issueDate;
    row[map['Kabupaten']] = kab;
    row[map['Catatan']] = catatan;
    row[map['Image IDs']] = JSON.stringify(imageIds);
    row[map['Updated At']] = legacyNoteTime_(now);
    row[map['Status']] = status;

    if (existing) sh.getRange(existing._row, 1, 1, width).setValues([row]);
    else sh.appendRow(row);

    appendLogs_([
      { workspace: 'notes', task_id: row[map['ID']], action: existing ? 'update' : 'create', new_value: kab, source: source },
    ]);
    return {
      id: row[map['ID']],
      issue_date: issueDate,
      kabupaten: kab,
      catatan: catatan,
      image_ids: imageIds,
      created_at: normDateTime_(row[map['Created At']]),
      updated_at: normDateTime_(row[map['Updated At']]),
      status: status,
    };
  });
}

function deleteNote(id, source) {
  return withLock_(function () {
    var n = readNotes_().filter(function (x) {
      return x.id === String(id);
    })[0];
    if (!n) throw new Error('Catatan tidak ditemukan');
    notesSheet_().deleteRow(n._row);
    n.image_ids.forEach(trashFile_);
    appendLogs_([{ workspace: 'notes', task_id: n.id, action: 'delete', old_value: publicTask_(n), source: source }]);
    return { id: n.id, deleted: true };
  });
}

/** Gambar sebagai base64, untuk ditampilkan di web. */
function noteImage(fileId) {
  var file = DriveApp.getFileById(fileId);
  var blob = file.getBlob();
  return { id: fileId, name: file.getName(), mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}

function notesFolder_() {
  var id = prop_('NOTES_FOLDER_ID');
  if (id) return DriveApp.getFolderById(id);
  // Pakai folder gambar yang sudah dipakai TaskFlow lama
  var notes = readNotes_();
  for (var i = 0; i < notes.length; i++) {
    if (!notes[i].image_ids.length) continue;
    try {
      var parents = DriveApp.getFileById(notes[i].image_ids[0]).getParents();
      if (parents.hasNext()) {
        var f = parents.next();
        PropertiesService.getScriptProperties().setProperty('NOTES_FOLDER_ID', f.getId());
        return f;
      }
    } catch (e) {}
  }
  var created = DriveApp.createFolder('Task Manager Notes Images');
  PropertiesService.getScriptProperties().setProperty('NOTES_FOLDER_ID', created.getId());
  return created;
}

function uploadNoteImage_(img) {
  if (!img || !img.data) throw new Error('Data gambar kosong');
  var mime = String(img.mime || 'image/jpeg');
  if (mime.indexOf('image/') !== 0) throw new Error('File harus berupa gambar');
  var bytes = Utilities.base64Decode(img.data);
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error('Gambar maksimal 4 MB');
  var name = String(img.name || 'note-' + Date.now() + '.jpg');
  var file = notesFolder_().createFile(Utilities.newBlob(bytes, mime, name));
  return file.getId();
}

function trashFile_(fileId) {
  try {
    DriveApp.getFileById(fileId).setTrashed(true);
  } catch (e) {
    Logger.log('Gagal trash ' + fileId + ': ' + e);
  }
}
