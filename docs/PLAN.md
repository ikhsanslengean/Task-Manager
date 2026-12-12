# Rencana ulang: revamp TaskFlow

Dibuat 11 Des 2026 setelah mengamati web app lama dan spreadsheet "To Do List".

## Yang sudah ada (TaskFlow lama)

**Web app** (Apps Script HtmlService, Bootstrap, terikat ke spreadsheet):

- Pilihan workspace **Work** (biru) / **Personal** (hijau)
- **Home**: total task aktif, jumlah Todo/Progress/Waiting/Done, donut persentase, "Recent Active Tasks"
- **Tasks**: pencarian (judul, PIC, kategori), filter status, filter waktu (Any Time / Today / Overdue), kartu dengan tombol edit dan hapus
- **Add/Edit Task**: Title, Description (tombol • Point / - Dash / > Note), PIC Request (Work) atau Category (Personal), Priority, Status, Due Date (wajib)
- **Notes** (hanya Work): catatan issue per kabupaten, tanggal issue, maksimal 5 gambar (disimpan di Drive)
- Fungsi server: `getTasksFromSheet`, `saveTaskToSheet`, `deleteTaskFromSheet`, `getWorkNotes`, `getWorkNoteImage`, `saveWorkNote`, `deleteWorkNote`

**Spreadsheet** `To Do List`, salinannya `Salinan To Do List`:

| Sheet | Header? | Kolom |
|---|---|---|
| `Work` (68 baris) | tidak ada | A id · B title · C description · D PIC request · E priority · F status · G due date · H created_at (ISO UTC) · I updated_at (ISO UTC) · J label "Created/Updated: …" |
| `Personal` (18 baris) | tidak ada | sama seperti Work, tapi D = category (Learning, Skill, Habit, Health, Finance, Other) |
| `Notes` (7 baris) | ada | ID · Issue Date · Kabupaten · Catatan · Image IDs (JSON id Drive) · Created At (`dd/MM/yyyy HH:mm:ss`) · Updated At · Status |

Nilai yang dipakai: priority `Low` / `Medium` / `High` (sekitar 85% `Medium`), status `Todo` / `Progress` / `Waiting` / `Done`.

## Selisih dengan kode yang sudah dibuat

| Kode sekarang | Kondisi sebenarnya | Tindakan |
|---|---|---|
| Satu sheet `Tasks` dengan header dan 15 kolom | `Work` + `Personal` tanpa header, 10 kolom | Repo dibaca dan ditulis per posisi kolom A–J, format persis sama |
| Prioritas P1–P4 | Low / Medium / High | Pakai Low / Medium / High |
| `waiting_on` (dept) | `PIC Request` (orang atau unit) | "Menunggu siapa" = status Waiting + PIC |
| Status `in_progress` | `Progress` | Simpan dengan nilai lama, hanya label di UI yang dirapikan |
| Tidak ada workspace | Work / Personal | Semua API, bot, dan UI menerima `workspace` |
| Tidak ada Notes | Notes per kabupaten + gambar Drive | Ditambahkan ke API dan web |
| Kolom reminder di sheet task | — | Disimpan di sheet baru `_Meta` (id → last_reminded, last_followup, snooze_until) supaya sheet lama tidak berubah |
| Riwayat di sheet `Log` | — | Tetap, sheet baru |

**Prinsip:** sheet `Work`, `Personal`, dan `Notes` tidak diubah strukturnya. Yang ditambahkan hanya sheet baru (`Log`, `_Meta`). Dengan begitu UI lama dan UI baru bisa dipakai berdampingan selama masa transisi.

## Arah tampilan baru

- **Desktop:** sidebar kiri (Home, Tasks, Board, Notes), workspace switcher di atas, isi lebih lebar dan padat
- **HP:** tetap pakai bottom nav dan tombol + di tengah (sudah familier), tapi kartu lebih ringkas
- **Home:** "Fokus hari ini" (overdue, jatuh tempo hari ini, High aktif), menunggu PIC dikelompokkan per orang, beban per status. Donut diganti bar ringkas supaya informasinya langsung terbaca.
- **Tasks:** list dikelompokkan per jatuh tempo (Overdue · Hari ini · Minggu ini · Nanti · Tanpa progres), filter jadi chip, dan aksi cepat (ubah status, selesai) tanpa membuka form
- **Board:** kanban 4 kolom, seret untuk ubah status (mouse dan sentuh)
- **Detail task:** panel samping, deskripsi ditampilkan rapi (poin, ✅ ❌ tetap), riwayat perubahan
- **Notes:** timeline per kabupaten, filter kabupaten, galeri gambar, upload gambar
- Satu tipografi dan satu palet; warna hanya dipakai untuk status, prioritas, dan overdue

## Tahapan (urutan baru)

Web dikerjakan lebih dulu, karena tampilan yang lebih profesional adalah permintaan utama. Bot dan reminder menyusul memakai API yang sama.

### Fase 0: persiapan (sebagian sudah)
- [x] Salinan spreadsheet (`Salinan To Do List`) untuk DEV
- [ ] Script **standalone** baru, dihubungkan lewat Script Property `SPREADSHEET_ID` (DEV = salinan). Script lama tetap utuh.
- [ ] Opsional: Script ID project lama (Extensions → Apps Script → Project Settings) untuk `clasp clone` ke `legacy/` sebagai referensi, terutama cara menyimpan gambar Notes

### Fase 1: API di atas data yang sama (1–2 hari)
- [ ] Repo `Work`/`Personal` per posisi kolom; tulis `updated_at` dan label kolom J dengan format lama
- [ ] Repo `Notes` dengan header; gambar ke folder Drive yang sama dengan yang dipakai UI lama
- [ ] Action: `list`, `get`, `create`, `update`, `setStatus`, `delete` (dengan `workspace`), `notes.list`, `notes.save`, `notes.delete`, `notes.image`, `meta` (daftar PIC dan kabupaten untuk autocomplete)
- [ ] Sheet `Log` + `_Meta`; PIN; LockService
- [ ] Tes lokal memakai contoh baris asli (tanpa data sensitif)

### Fase 2: web baru (3–4 hari)
- [ ] Desain ulang sesuai arah di atas, termasuk mode demo
- [ ] Notes + upload gambar
- [ ] Uji di HP dan desktop, lalu preview di Vercel

### Fase 3: bot Telegram + AI (2–3 hari)
- [ ] Input bahasa biasa → preview → simpan; workspace default Work
- [ ] Prioritas tidak disebut → tombol Low / Medium / High
- [ ] `/today` `/overdue` `/waiting [PIC]` `/list` `/done` `/add` `/note`

### Fase 4: reminder (1 hari)
- [ ] Briefing 07.30, cek per jam, follow-up item Waiting 10.00, rekap 16.30 (state di `_Meta`)

### Fase 5: deploy dan transisi (½ hari)
- [ ] GitHub Actions + Vercel (sudah disiapkan)
- [ ] Ganti `SPREADSHEET_ID` ke spreadsheet asli, pakai berdampingan dengan UI lama 1 minggu, lalu matikan deployment lama

## Keputusan yang perlu dikonfirmasi

1. **Prioritas** tetap Low / Medium / High (usulan), atau ganti ke skala lain. Data sekarang hampir semuanya Medium, jadi prioritas belum banyak membantu memilah.
2. **Script baru standalone** (usulan) atau mengganti kode di script lama yang terikat ke sheet.
