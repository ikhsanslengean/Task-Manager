import { PRIORITY_RANK, type Task } from './api';

/* ------------------------------------------------------------------ tanggal (WIB) */

export function todayStr(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

export function addDays(dateStr: string, n: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}

const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const HARI_PANJANG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function parts(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d, dow: new Date(Date.UTC(y, m - 1, d)).getUTCDay() };
}

/** 'Sen 14 Des' (+ tahun kalau beda tahun) */
export function fmtDate(s: string): string {
  if (!s) return '';
  const p = parts(s);
  const yearSuffix = String(p.y) !== todayStr().slice(0, 4) ? ` ${p.y}` : '';
  return `${HARI[p.dow]} ${p.d} ${BULAN[p.m - 1]}${yearSuffix}`;
}

/** 'Jumat, 11 Desember 2026' */
export function fmtDateLong(s: string): string {
  if (!s) return '';
  const p = parts(s);
  return `${HARI_PANJANG[p.dow]}, ${p.d} ${BULAN_PANJANG[p.m - 1]} ${p.y}`;
}

export function fmtMonth(s: string): string {
  const p = parts(s);
  return `${BULAN_PANJANG[p.m - 1]} ${p.y}`;
}

export function fmtDateTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

/** Hari (WIB) dari ISO datetime. */
export function dayOf(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso.slice(0, 10);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(d);
}

export function relativeDue(due: string, today = todayStr()): string {
  if (!due) return '';
  const diff = daysBetween(today, due);
  if (diff === 0) return 'Hari ini';
  if (diff === 1) return 'Besok';
  if (diff === -1) return 'Kemarin';
  if (diff < 0) return `Telat ${-diff} hari`;
  return fmtDate(due);
}

/** Label tanggal untuk task selesai: kapan selesainya, bukan jarak ke deadline lama. */
export function doneLabel(t: Task, today = todayStr()): string {
  const d = dayOf(t.done_at);
  if (!d) return t.due ? fmtDate(t.due) : '';
  const diff = daysBetween(today, d);
  if (diff === 0) return 'Selesai hari ini';
  if (diff === -1) return 'Selesai kemarin';
  // Tanpa nama hari supaya muat di kolom tanggal: 'Selesai 10 Des'
  const p = parts(d);
  const yearSuffix = String(p.y) !== today.slice(0, 4) ? ` ${p.y}` : '';
  return `Selesai ${p.d} ${BULAN[p.m - 1]}${yearSuffix}`;
}

/* ------------------------------------------------------------------ task */

export const isActive = (t: Task) => t.status !== 'Done';

export type DueState = 'overdue' | 'today' | 'soon' | 'later' | 'none';

export function dueState(t: Task, today = todayStr()): DueState {
  if (!t.due || t.status === 'Done') return 'none';
  if (t.due < today) return 'overdue';
  if (t.due === today) return 'today';
  if (t.due <= addDays(today, 2)) return 'soon';
  return 'later';
}

export function byUrgency(a: Task, b: Task) {
  const da = a.due || '9999';
  const db = b.due || '9999';
  if (da !== db) return da < db ? -1 : 1;
  return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
}

export interface Group {
  key: string;
  label: string;
  tone?: 'danger' | 'warn';
  tasks: Task[];
}

/** Kelompokkan task aktif per jatuh tempo. */
export function groupByDue(tasks: Task[], today = todayStr()): Group[] {
  const weekEnd = addDays(today, 7);
  const groups: Group[] = [
    { key: 'overdue', label: 'Telat', tone: 'danger', tasks: [] },
    { key: 'today', label: 'Hari ini', tone: 'warn', tasks: [] },
    { key: 'tomorrow', label: 'Besok', tasks: [] },
    { key: 'week', label: '7 hari ke depan', tasks: [] },
    { key: 'later', label: 'Nanti', tasks: [] },
    { key: 'done', label: 'Selesai', tasks: [] },
  ];
  const g = Object.fromEntries(groups.map((x) => [x.key, x]));
  for (const t of tasks) {
    if (t.status === 'Done') g.done.tasks.push(t);
    else if (!t.due || t.due > weekEnd) g.later.tasks.push(t);
    else if (t.due < today) g.overdue.tasks.push(t);
    else if (t.due === today) g.today.tasks.push(t);
    else if (t.due === addDays(today, 1)) g.tomorrow.tasks.push(t);
    else g.week.tasks.push(t);
  }
  groups.forEach((x) => (x.key === 'done' ? x.tasks.sort((a, b) => (b.done_at || '').localeCompare(a.done_at || '')) : x.tasks.sort(byUrgency)));
  return groups.filter((x) => x.tasks.length);
}

/** Baris pertama deskripsi yang berisi teks, untuk cuplikan. */
/* -------------------------------------------------------------- checklist */
/*
 * Checklist disimpan sebagai baris teks biasa di deskripsi supaya tetap terbaca di Sheet dan Telegram:
 *   [ ] belum   [x] sudah
 */
const CHECK_RE = /^\s*\[( |x|X)\]\s?(.*)$/;

export type CheckItem = { done: boolean; text: string };

/** Pisahkan deskripsi menjadi teks biasa dan daftar checklist. */
export function splitChecklist(text: string): { body: string; items: CheckItem[] } {
  const body: string[] = [];
  const items: CheckItem[] = [];
  for (const line of (text || '').replace(/\r/g, '').split('\n')) {
    const m = line.match(CHECK_RE);
    if (m) items.push({ done: m[1] !== ' ', text: m[2] });
    else body.push(line);
  }
  return { body: body.join('\n'), items };
}

/**
 * Gabungkan lagi: teks biasa di atas, checklist di bawah. Selalu dipisah satu '\n' supaya
 * split → join → split menghasilkan teks yang sama (baris kosong yang diketik tidak hilang).
 */
export function joinChecklist(body: string, items: CheckItem[]): string {
  const list = items.map((i) => `[${i.done ? 'x' : ' '}] ${i.text}`).join('\n');
  if (!list) return body;
  return body ? `${body}\n${list}` : list;
}

/** Saat menyimpan: buang item checklist kosong dan spasi/baris kosong di akhir. */
export function cleanChecklist(text: string): string {
  return (text || '')
    .split('\n')
    .filter((l) => !/^\s*\[( |x|X)\]\s*$/.test(l))
    .join('\n')
    .replace(/\s+$/, '');
}

/** Progres checklist (null kalau tidak ada). Item kosong tidak dihitung. */
export function checklistProgress(text: string): { done: number; total: number } | null {
  const items = splitChecklist(text).items.filter((i) => i.text.trim());
  return items.length ? { done: items.filter((i) => i.done).length, total: items.length } : null;
}

export function firstLine(text: string): string {
  const line = text
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !CHECK_RE.test(l));
  return line ? line.replace(/^[•\->]\s*/, '') : '';
}

/* ------------------------------------------------------------------ gambar */

/** Perkecil gambar sebelum upload (maks 1600 px, JPEG 0.85) supaya cepat lewat Apps Script. */
export async function compressImage(file: File, maxSide = 1600): Promise<{ name: string; mime: string; data: string; preview: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Gambar tidak bisa dibaca'));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    return {
      name: file.name.replace(/\.[^.]+$/, '') + '.jpg',
      mime: 'image/jpeg',
      data: dataUrl.split(',')[1],
      preview: dataUrl,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
