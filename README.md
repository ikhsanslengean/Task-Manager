# Task Manager

Task manager pribadi: Google Sheets sebagai database, Apps Script sebagai API dan otak bot, bot Telegram dengan AI (Llama 4 Scout di Cloudflare Workers AI), dan web React di Vercel. Biaya Rp0.

```
apps-script/     API web, bot Telegram, AI, reminder, backup   (deploy: GitHub Actions + clasp)
  test/          uji lokal dengan tiruan layanan Google        (node apps-script/test/harness.mjs)
web/             React + Vite + Tailwind + TanStack Query      (deploy: Vercel)
telegram-proxy/  Cloudflare Worker perantara webhook Telegram (deploy: wrangler)
.github/         CI dan deploy otomatis
```

## Data model

Memakai spreadsheet **To Do List** yang sama dengan TaskFlow lama. Struktur sheet tidak diubah, jadi aplikasi lama tetap bisa dipakai berdampingan.

**`Work` dan `Personal`** (tanpa header, kolom A–J):

| Kolom | Isi |
|---|---|
| A `id` | base36 waktu + acak, mis. `ms2qdlxye7k5j5puthl` |
| B `title` | judul / aktivitas |
| C `description` | teks bebas, mendukung poin `• `, `- `, dan catatan `> ` |
| D `pic` | Work: PIC Request (mis. Manager, ENOM). Personal: kategori Learning · Skill · Habit · Health · Finance · Other |
| E `priority` | `High` · `Medium` · `Low`, kamu yang menentukan (AI tidak menebak) |
| F `status` | `Todo` · `Progress` · `Waiting` · `Done` |
| G `due` | `yyyy-MM-dd`, wajib |
| H `created_at`, I `updated_at` | ISO datetime UTC |
| J label | `Created/Updated: Jumat, 11 Desember 2026 21:30 WIB` (format lama, tetap ditulis) |

**`Notes`** (ada header): `ID`, `Issue Date`, `Kabupaten`, `Catatan`, `Image IDs` (JSON array ID file Drive), `Created At`, `Updated At`, `Status`. Gambar disimpan di folder Drive yang sama dengan gambar lama (maks 5 gambar per catatan).

**Sheet baru** (dibuat otomatis oleh `setupSheets`, tidak mengganggu aplikasi lama):

- `Log`: riwayat setiap perubahan (ditampilkan di detail task).
- `_Meta` (tersembunyi): `done_at`, `last_reminded`, `last_followup`, `snooze_until` per task, supaya reminder tidak spam.

Sebelum menulis atau menghapus, API selalu mengecek bahwa `id` di baris itu masih sama. Kalau baris bergeser (mis. ada yang dihapus dari aplikasi lama), API menolak dan minta coba lagi.

---

## Setup

### Fase 0: persiapan

1. **Backup** spreadsheet lama (File → Make a copy). Pakai salinan **Salinan To Do List** sebagai DEV untuk uji coba.
2. **Apps Script baru yang berdiri sendiri** (bukan script lama): https://script.google.com → New project. Catat *Script ID* (Project Settings). Script lama tidak disentuh.
3. Aktifkan Apps Script API: https://script.google.com/home/usersettings
4. Hubungkan folder ini:
   ```bash
   cp apps-script/.clasp.json.example apps-script/.clasp.json   # isi scriptId
   ```
   ```bash
   cd apps-script && clasp push -f
   ```
5. **Cloudflare**: dash.cloudflare.com → Workers AI → *Use REST API* → buat API token (Workers AI: Read). Catat Account ID dan token.
6. **Bot Telegram**: chat @BotFather → `/newbot` → catat token.
7. **Script Properties** (Apps Script → Project Settings → Script Properties):

   | Key | Isi |
   |---|---|
   | `BOT_TOKEN` | token dari BotFather |
   | `CHAT_ID` | chat id kamu (lihat langkah 9) |
   | `WEBHOOK_SECRET` | string acak panjang, mis. hasil `openssl rand -hex 16` |
   | `API_PIN` | PIN untuk web |
   | `CF_ACCOUNT_ID`, `CF_API_TOKEN` | dari Cloudflare |
   | `WEBAPP_URL` | URL deployment `…/exec` (langkah 8) |
   | `WEBHOOK_PROXY_URL` | URL Cloudflare Worker dari `telegram-proxy/` (langkah 10) |
   | `SPREADSHEET_ID` | ID spreadsheet. DEV: Salinan To Do List. Produksi: To Do List |
   | `NOTES_FOLDER_ID` | opsional, folder gambar Notes. Kalau kosong, dideteksi dari gambar yang sudah ada |
   | `BACKUP_FOLDER_ID` | opsional, folder Drive untuk backup mingguan |

### Fase 1: API

8. Di editor Apps Script, jalankan `setupSheets` (izinkan akses). Log-nya menampilkan jumlah task Work, Personal, dan Notes yang terbaca. Lalu **Deploy → New deployment → Web app**, *Execute as: Me*, *Who has access: Anyone*. Catat URL `…/exec` dan *Deployment ID*.
9. Tes:
   ```bash
   curl -sL "$URL" -H 'Content-Type: text/plain' -d '{"action":"ping","pin":"PIN_KAMU"}'
   ```
   ```bash
   curl -sL "$URL" -H 'Content-Type: text/plain' -d '{"action":"create","pin":"PIN_KAMU","task":{"title":"Tes","priority":"Low","due":"2026-12-31"}}'
   ```

### Fase 2–3: bot dan reminder

10. Pasang perantara webhook di Cloudflare (Apps Script menjawab Telegram dengan redirect 302; tanpa perantara Telegram mengirim ulang pesan dan pesan baru tertahan):
    ```bash
    cd telegram-proxy && npx -y wrangler@4 login && npx -y wrangler@4 deploy
    ```
    Isi `WEBHOOK_PROXY_URL` dengan URL `…workers.dev` hasil deploy. Isi juga `WEBAPP_URL`, lalu jalankan `setWebhook`. Kirim `/start` ke bot. Kalau `CHAT_ID` belum diisi atau salah, bot membalas dengan chat id kamu: isi itu ke Script Properties.
11. Jalankan `testTelegram` dan `testAi` untuk memastikan keduanya tersambung.
12. Jalankan `setupTriggers` sekali (briefing 07.30, cek per jam, follow-up 10.00, rekap 16.30, backup Minggu 22.00).

> Setiap `clasp push` hanya mengubah versi *HEAD*. URL `/exec` baru memakai kode baru setelah deployment di-update (otomatis lewat GitHub Actions, atau manual: `clasp deploy -i DEPLOYMENT_ID`).

### Fase 4: web

```bash
cd web && cp .env.example .env.local   # isi VITE_API_URL dengan URL …/exec
```
```bash
npm install && npm run dev
```

Tanpa `VITE_API_URL`, web jalan dalam **mode demo** (data contoh di localStorage, PIN apa saja).

### Fase 5: deploy otomatis

- **Vercel**: project `task-manager` (Root Directory `web`, env `VITE_API_URL`). Setiap push ke `main` otomatis deploy ke produksi, branch lain jadi preview.
- **GitHub secrets** (Settings → Secrets → Actions):

  | Secret | Isi |
  |---|---|
  | `CLASPRC_JSON` | isi `~/.clasprc.json` setelah `clasp login` |
  | `SCRIPT_ID` | Script ID produksi |
  | `DEPLOYMENT_ID` | Deployment ID web app produksi |

  Push ke `main` yang mengubah `apps-script/` → tes lokal → `clasp push` → update deployment (URL tetap sama).
- Setelah pindah ke spreadsheet produksi: ganti Script Properties, jalankan `setupSheets`, `setWebhook`, `setupTriggers` di project produksi.

---

## Cara pakai bot

| Kirim | Hasil |
|---|---|
| `follow up data drop BNA123 ke Transport, deadline Senin, high` | preview + [✅ Simpan] [✏️ Edit] [❌ Batal] |
| task tanpa due date atau prioritas | tombol tanggal lalu tombol High / Medium / Low; tersimpan begitu lengkap |
| `apa saja yang masih nunggu Transport?` | dijawab AI dari data task |
| `/today` `/overdue` `/waiting [PIC]` `/list [todo\|progress\|waiting\|work\|personal]` | daftar + tombol selesai |
| `/done [kata kunci]` | tandai selesai |
| `/add judul ; high ; senin ; @Transport ; personal` | input manual tanpa AI (cadangan kalau jatah AI habis) |
| `/stats` | ringkasan |

Tanggal di `/add` dan saat edit: `hari ini`, `besok`, `lusa`, `senin`…`minggu`, `+3`, `15/12`, `2026-12-15`, `-` (kosong).

## Catatan teknis

- **Telegram vs web** dibedakan dari body: update Telegram selalu punya `update_id`.
- **Webhook secret** dicek lewat query `?secret=` karena Apps Script tidak bisa membaca header `X-Telegram-Bot-Api-Secret-Token`.
- **Pesan ganda**: Apps Script membalas webhook dengan redirect 302, jadi Telegram kadang mengirim ulang. `update_id` disimpan 6 jam di CacheService dan kiriman ulang diabaikan.
- **CORS**: web mengirim `Content-Type: text/plain` supaya tidak ada preflight (Apps Script tidak menjawab `OPTIONS`).
- **PIN** dibatasi 10 percobaan salah per 10 menit.
- **Penulisan** ke sheet selalu dalam `LockService`. Daftar task di-cache 60 detik dan dihapus setiap ada penulisan.
- **Error** dikirim ke Telegram (maks 1 pesan per jenis per 10 menit).
- Trigger harian Apps Script jalan dalam rentang ±15 menit dari jam yang diminta.

## Web

Tampilan mengikuti Apple Human Interface Guidelines (acuan: Reminders, Notes, Settings). Rencana lengkap: [docs/UI-APPLE.md](docs/UI-APPLE.md).

- **iPhone**: tab bar di bawah, judul besar, tombol + di kanan atas, pilihan Work | Personal di bawah judul.
- **iPad / desktop**: sidebar ala Reminders di Mac.
- **Home**: kartu Hari ini · 7 hari · Overdue · Selesai (ketuk untuk membuka daftar terfilter), fokus hari ini, Waiting per PIC.
- **Tasks**: lingkaran centang, `!!!` untuk High. Geser kanan = selesai, geser kiri = menu / hapus, tekan lama atau klik kanan = menu status, prioritas, due.
- **Board**: seret kartu antar kolom Todo · Progress · Waiting · Done.
- **Detail / task baru**: sheet dari bawah dengan Batal / Simpan, isi otomatis dengan AI.
- **Notes** (Work): ala Apple Notes, gambar layar penuh (geser untuk pindah, geser ke bawah untuk menutup).
- Dark mode mengikuti perangkat. Font SF Pro di perangkat Apple, Inter di perangkat lain. Pintasan `N` untuk task / catatan baru.
