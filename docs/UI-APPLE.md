# Rencana UI: Task Manager bergaya Apple (Human Interface Guidelines)

Acuannya aplikasi bawaan Apple yang paling mirip fungsinya: **Reminders** (task, prioritas, daftar pintar), **Notes** (catatan + gambar), dan **Settings** (form berbentuk daftar). Data, API, dan fitur tetap sama. Yang berubah hanya tampilan dan cara berinteraksi.

## 1. Prinsip HIG yang dipakai

| Prinsip | Wujudnya di Task Manager |
|---|---|
| **Clarity** | Teks besar dan tegas (Large Title), ikon bermakna, warna hanya untuk arti (merah = telat, oranye = hari ini). |
| **Deference** | Konten di depan: latar abu terang, kartu putih, garis tipis. Tidak ada bayangan tebal atau gradasi hiasan. |
| **Depth** | Lapisan jelas: bar navigasi dan tab bar tembus pandang (blur), detail muncul sebagai *sheet* dari bawah. |
| **Konsisten dengan platform** | Pola yang sudah dikenal pengguna iPhone/Mac: tab bar, sidebar, segmented control, swipe action, context menu, action sheet. |

## 2. Fondasi visual

**Huruf.** SF Pro adalah font sistem Apple dan lisensinya hanya untuk perangkat Apple, jadi tidak di-bundle. Web memakai `-apple-system, BlinkMacSystemFont` sehingga di iPhone/iPad/Mac otomatis tampil SF Pro; di Android/Windows jatuh ke Inter yang bentuknya mirip.

Skala teks mengikuti Dynamic Type iOS (ukuran dalam rem, jadi ikut pengaturan ukuran teks browser):

| Gaya | Ukuran / berat | Dipakai untuk |
|---|---|---|
| Large Title | 34 bold | judul halaman (Home, Tasks…) |
| Title 2 | 22 bold | judul di detail task |
| Headline | 17 semibold | judul grup, judul kartu |
| Body | 17 regular | judul task di daftar, isi form |
| Subheadline | 15 | cuplikan deskripsi |
| Footnote | 13 | PIC, tanggal, header grup (huruf kapital kecil) |
| Caption | 12 | label tab bar, badge |

Di layar lebar (Mac/desktop) skala turun satu tingkat seperti aplikasi macOS (Body 13–15).

**Warna sistem Apple** (light / dark):

| Peran | Light | Dark |
|---|---|---|
| Latar grouped | `#F2F2F7` | `#000000` |
| Kartu / baris | `#FFFFFF` | `#1C1C1E` |
| Teks utama / sekunder | `#000` / `#3C3C4399` | `#FFF` / `#EBEBF599` |
| Garis pemisah | `#3C3C434A` | `#54545899` |
| Work (accent) | systemBlue `#007AFF` | `#0A84FF` |
| Personal (accent) | systemGreen `#34C759` | `#30D158` |
| Overdue | systemRed `#FF3B30` | `#FF453A` |
| Hari ini / Waiting | systemOrange `#FF9500` | `#FF9F0A` |
| Progress | systemIndigo `#5856D6` | `#5E5CE6` |
| Todo / Done | systemGray `#8E8E93` / systemGreen | |

**Dark mode** otomatis mengikuti pengaturan perangkat.

**Bentuk.** Sudut 10–12 px (kartu & daftar), 22 px untuk sheet, tombol pil untuk aksi utama. Area sentuh minimal 44×44 pt. Material tembus pandang: `backdrop-filter: saturate(180%) blur(20px)` di bar atas, tab bar, dan sidebar.

**Ikon.** SF Symbols tidak boleh dipakai di luar platform Apple, jadi tetap Lucide dengan garis tipis (stroke 1.75) supaya serasi dengan gaya SF Symbols.

**Gerak.** Animasi pegas pendek (sheet naik, judul besar mengecil saat scroll, centang). Semua dimatikan kalau *Reduce Motion* aktif.

## 3. Struktur navigasi

**iPhone (< 768 px)**
- **Tab bar** di bawah: Home · Tasks · Board · Notes (Notes hanya di Work). Tombol + mengambang dihapus karena bukan pola HIG.
- **Navigation bar** di atas: Large Title yang mengecil jadi judul kecil di tengah saat di-scroll. Tombol **+** di kanan atas (seperti Reminders), segmented control **Work | Personal** di bawah judul.
- Kolom pencarian abu-abu membulat di bawah judul (Tasks dan Notes), muncul saat ditarik ke bawah.

**iPad dan desktop (≥ 768 px)**
- **Sidebar** tembus pandang seperti Reminders/Notes di Mac: judul "Task Manager", segmented Work | Personal, daftar menu dengan ikon berwarna, dan hitungan di kanan tiap menu.
- Konten di kanan dengan toolbar: judul, pencarian, tombol +.

## 4. Halaman

### Home: "daftar pintar" ala Reminders
- Grid 2×2 kartu pintar: **Hari ini**, **Terjadwal** (7 hari), **Overdue**, **Selesai** (7 hari). Masing-masing punya ikon bulat berwarna dan angka besar. Kartu bisa diketuk dan langsung membuka Tasks dengan filter itu.
- Di bawahnya daftar *inset grouped* "Fokus hari ini" dan "Menunggu pihak lain" (dikelompokkan per PIC).
- Komposisi status cukup satu bar tipis di kartu terpisah, tanpa grafik dekoratif.

### Tasks: daftar ala Reminders
- Daftar *inset grouped* dengan header seksi (Overdue, Hari ini, Besok, 7 hari, Nanti, Selesai).
- Tiap baris: **lingkaran centang** di kiri (berwarna accent, diketuk = selesai dengan animasi), judul (Body), cuplikan deskripsi (Subheadline abu), baris kecil berisi tanggal berwarna + PIC. Prioritas ditulis seperti Reminders: `!!!` High, `!!` Medium, `!` Low, di depan judul.
- **Swipe** di iPhone: geser kiri → *Status* (abu) dan *Hapus* (merah); geser kanan → *Selesai* (hijau).
- **Context menu** (tekan lama di iPhone, klik kanan di desktop): ubah status, ubah prioritas, ubah due (Hari ini / Besok / Minggu depan), hapus.
- Filter di bawah pencarian sebagai *scope bar* (segmented): Aktif · Todo · Progress · Waiting · Done. Filter PIC dan waktu masuk ke tombol menu `⋯` di kanan atas (pull-down menu).

### Board
- Empat kolom ala tampilan Columns di Reminders: header kolom dengan titik warna + hitungan, kartu putih bersudut 10 px, tanpa bayangan berat. Seret tetap seperti sekarang; kartu yang diangkat sedikit membesar dan berbayang lembut.
- Di iPhone kolom bisa digeser satu per satu (snap) dengan indikator halaman (titik) di bawah.

### Detail task: *sheet*
- Di iPhone muncul dari bawah dengan *grabber*, bisa ditarik ke bawah untuk menutup. Di desktop muncul sebagai sheet di tengah (seperti sheet macOS).
- Bar sheet: **Batal** (kiri) · judul · **Selesai** (kanan, tebal). Tidak ada mode lihat/edit terpisah: semuanya langsung bisa diubah seperti detail di Reminders, tersimpan saat menekan Selesai.
- Isi berupa grup baris ala Settings:
  1. Judul + Deskripsi (deskripsi dengan tombol • Poin / - Dash / > Catatan di atas keyboard)
  2. **Due date** (baris dengan tanggal, diketuk membuka kalender), **Status** dan **Prioritas** (baris dengan pull-down menu di kanan), **PIC / Kategori**, **Workspace**
  3. **Riwayat** (daftar kecil, abu)
  4. **Hapus Task** (teks merah di tengah, terpisah)
- Hapus memakai **action sheet** konfirmasi ("Hapus Task" merah, "Batal"), bukan dialog `confirm()` browser.

### Task baru
- Sheet yang sama dengan bar **Batal** · Task Baru · **Tambah** (nonaktif sampai judul dan due terisi).
- Baris paling atas: kolom "Tulis bebas…" dengan ikon ✨ untuk isi otomatis oleh AI; hasilnya mengisi baris-baris di bawahnya.

### Notes: ala Apple Notes
- Daftar per bulan (header seksi), tiap baris: kabupaten (Headline), tanggal + cuplikan catatan, thumbnail gambar pertama di kanan, titik status.
- Diketuk → halaman/sheet catatan: judul kabupaten besar, tanggal, status, isi catatan, galeri gambar (grid 3 kolom), ketuk gambar → tampilan penuh hitam dengan geser kiri/kanan dan tutup dengan geser ke bawah.
- Tambah gambar lewat tombol kamera/galeri; maksimal 5.

### Masuk (PIN)
- Layar kode sandi ala iPhone: judul "Task Manager", 4–6 titik indikator, papan angka bulat 3×4. Salah PIN → titik bergetar (animasi geleng). Keyboard fisik tetap bisa dipakai.

## 5. Aksesibilitas
- Kontras teks minimal 4.5:1 (warna sistem Apple versi teks dipakai untuk teks kecil).
- Semua aksi swipe dan context menu juga tersedia lewat tombol biasa di detail task (karena swipe tidak bisa ditemukan oleh semua orang).
- Fokus keyboard terlihat, urutan tab logis, `Esc` menutup sheet, label untuk pembaca layar.
- Ukuran teks memakai rem sehingga ikut pengaturan zoom/ukuran teks.

## 6. Tahapan pengerjaan

| # | Pekerjaan | Hasil |
|---|---|---|
| 1 | Fondasi: token warna light/dark, skala teks, font sistem, material blur | `index.css` + komponen dasar baru |
| 2 | Kerangka navigasi: tab bar, nav bar large title, sidebar desktop, segmented Work/Personal | `App.tsx` |
| 3 | Home kartu pintar + daftar inset grouped | Home |
| 4 | Tasks: baris ala Reminders, swipe action, context menu, scope bar | Tasks |
| 5 | Sheet detail / task baru, pull-down menu, action sheet | Detail + form |
| 6 | Board dan Notes gaya Apple Notes, layar PIN | Board, Notes, PIN |
| 7 | Uji di iPhone (375 px), iPad (768 px), desktop; light dan dark; keyboard | Screenshot hasil |

API, data demo, dan backend Apps Script tidak berubah.

## 7. Keputusan yang perlu kamu tentukan
1. **Prioritas** ditampilkan `!!!` / `!!` / `!` seperti Reminders (usulan), atau tetap tulisan High/Medium/Low?
2. **Dark mode** otomatis ikut perangkat (usulan), atau selalu terang?
