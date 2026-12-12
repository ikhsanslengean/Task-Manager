/**
 * Mode demo: backend tiruan di localStorage, dipakai kalau VITE_API_URL kosong.
 * Datanya contoh, bukan data asli.
 */
import type { Draft, LogEntry, Note, NoteInput, Status, Task, TaskInput, Workspace } from './api';
import { addDays, todayStr } from './lib';

const KEY = 'tf_demo_v2';

interface Db {
  tasks: Task[];
  notes: Note[];
  images: Record<string, { name: string; mime: string; data: string }>;
  log: LogEntry[];
}

function svgImage(label: string, hue: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},45%,62%)"/><stop offset="1" stop-color="hsl(${hue + 30},50%,38%)"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/><text x="40" y="560" font-family="sans-serif" font-size="36" fill="white" opacity=".9">${label}</text></svg>`;
  return { name: label + '.svg', mime: 'image/svg+xml', data: btoa(svg) };
}

function seed(): Db {
  const t = todayStr();
  const now = new Date().toISOString();
  const past = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
  let n = 0;
  const mk = (ws: Workspace, p: Partial<Task>): Task => ({
    id: 'demo' + ++n,
    workspace: ws,
    title: '',
    description: '',
    pic: '',
    priority: 'Medium',
    status: 'Todo',
    due: t,
    created_at: past(20),
    updated_at: past(3),
    done_at: '',
    last_reminded: '',
    last_followup: '',
    snooze_until: '',
    ...p,
  });
  return {
    tasks: [
      mk('work', {
        title: 'Relokasi genset site NAD-101',
        description: 'Waiting jadwal tim ENOM\n• Survey lokasi ✅\n• Izin pemilik lahan ✅\n• Mobilisasi genset ❌',
        pic: 'ENOM',
        status: 'Waiting',
        due: addDays(t, -2),
      }),
      mk('work', {
        title: 'Rekap gangguan FO minggu ini',
        description: '> Kirim ke grup NOP sebelum jam 16.00',
        pic: 'Manager',
        priority: 'High',
        status: 'Progress',
        due: t,
      }),
      mk('work', { title: 'Follow up data drop BNA-123', pic: 'Transport', status: 'Waiting', due: addDays(t, 1) }),
      mk('work', {
        title: 'Audit baterai site Gold',
        description: 'Daftar site:\n- NAD-111\n- NAD-048\n- JHO-309',
        pic: 'Bang Bob',
        due: addDays(t, 4),
      }),
      mk('work', { title: 'Nodin TTC penggudangan genset 50 KVA', pic: 'OFM', status: 'Waiting', due: addDays(t, 9) }),
      mk('work', { title: 'Siapkan bahan rapat koordinasi', pic: 'Me', priority: 'Low', due: addDays(t, 20) }),
      mk('work', { title: 'Writeoff aset lama', pic: 'DCAA', status: 'Done', due: addDays(t, -5), done_at: past(1), updated_at: past(1) }),
      mk('work', { title: 'Laporan insiden kabel dicuri', pic: 'Ikhsan', priority: 'High', status: 'Done', due: addDays(t, -1), done_at: now, updated_at: now }),
      mk('personal', { title: 'Belajar terbang drone', description: 'Latihan hover dan landing', pic: 'Learning', due: addDays(t, 3) }),
      mk('personal', { title: 'Renang 1 km', pic: 'Health', status: 'Progress', due: addDays(t, 1) }),
      mk('personal', { title: 'Bayar asuransi', pic: 'Finance', priority: 'High', due: addDays(t, -1) }),
      mk('personal', { title: 'Baca 1 bab buku', pic: 'Habit', status: 'Done', done_at: past(2), updated_at: past(2) }),
    ],
    notes: [
      {
        id: 'note1',
        issue_date: addDays(t, -1),
        kabupaten: 'Kota Sabang',
        catatan:
          'Issue transmisi radio faulty\n\nOPEN | RADIO-IP | NOP ACEH | IM-0000-0001 |\nTOTAL SITE : 1 (SAB-704 ❌)\nDURATION 00 Hari 14:00:00',
        image_ids: ['img1', 'img2'],
        created_at: past(1),
        updated_at: past(1),
        status: 'Progress',
      },
      {
        id: 'note2',
        issue_date: addDays(t, -28),
        kabupaten: 'Aceh Besar',
        catatan: 'FO cut arah Lamujong\nVandalisme dan pencurian kabel. Kabel PLN di lokasi juga terputus.',
        image_ids: ['img3'],
        created_at: past(28),
        updated_at: past(27),
        status: 'Done',
      },
      {
        id: 'note3',
        issue_date: addDays(t, -46),
        kabupaten: 'Need Support Region',
        catatan: '- NAD-582 sect-1 utilisasi sudah balance\n- Komplain pelanggan di sekitar lokasi sudah diserving NAD-281',
        image_ids: [],
        created_at: past(46),
        updated_at: past(46),
        status: 'Todo',
      },
    ],
    images: { img1: svgImage('SAB-704 rack', 210), img2: svgImage('SAB-704 antena', 170), img3: svgImage('Kabel FO', 20) },
    log: [],
  };
}

function load(): Db {
  const raw = localStorage.getItem(KEY);
  if (raw) return JSON.parse(raw);
  const db = seed();
  localStorage.setItem(KEY, JSON.stringify(db));
  return db;
}

function save(db: Db) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

export async function demoCall<T>(action: string, p: Record<string, unknown>): Promise<T> {
  await new Promise((r) => setTimeout(r, 200));
  const db = load();
  const now = new Date().toISOString();
  const log = (e: Omit<LogEntry, 'ts' | 'source'>) => db.log.unshift({ ...e, ts: now, source: 'web' });
  const find = (id: unknown) => {
    const t = db.tasks.find((x) => x.id === id);
    if (!t) throw new Error('Task tidak ditemukan');
    return t;
  };
  const patch = (t: Task, input: TaskInput) => {
    (Object.keys(input) as (keyof TaskInput)[]).forEach((k) => {
      const v = input[k] ?? '';
      if (String(t[k]) === String(v)) return;
      log({ workspace: t.workspace, task_id: t.id, action: 'update', field: k, old_value: String(t[k]), new_value: String(v) });
      (t as unknown as Record<string, unknown>)[k] = v;
    });
    if (input.status) t.done_at = input.status === 'Done' ? t.done_at || now : '';
    t.updated_at = now;
  };

  let out: unknown;
  switch (action) {
    case 'ping':
      out = { ts: now };
      break;
    case 'list':
      out = db.tasks;
      break;
    case 'get': {
      const t = find(p.id);
      out = { ...t, history: db.log.filter((l) => l.task_id === t.id) };
      break;
    }
    case 'create': {
      const i = p.task as TaskInput;
      if (!i.title || !i.due) throw new Error('Judul dan due date wajib diisi');
      const t: Task = {
        id: 'demo' + Date.now().toString(36),
        workspace: i.workspace || 'work',
        title: i.title,
        description: i.description || '',
        pic: i.pic || '',
        priority: i.priority || 'Medium',
        status: i.status || 'Todo',
        due: i.due,
        created_at: now,
        updated_at: now,
        done_at: i.status === 'Done' ? now : '',
        last_reminded: '',
        last_followup: '',
        snooze_until: '',
      };
      db.tasks.push(t);
      log({ workspace: t.workspace, task_id: t.id, action: 'create', field: '', old_value: '', new_value: t.title });
      out = t;
      break;
    }
    case 'update':
      out = find(p.id);
      patch(out as Task, p.patch as TaskInput);
      break;
    case 'setStatus':
      out = find(p.id);
      patch(out as Task, { status: p.status as Status });
      break;
    case 'delete':
      db.tasks = db.tasks.filter((x) => x.id !== p.id);
      out = { id: p.id };
      break;
    case 'meta': {
      const pics = (ws: Workspace) => [...new Set(db.tasks.filter((t) => t.workspace === ws && t.pic).map((t) => t.pic))].sort();
      const categories = ['Learning', 'Skill', 'Habit', 'Health', 'Finance', 'Other'];
      out = {
        today: todayStr(),
        statuses: ['Todo', 'Progress', 'Waiting', 'Done'],
        priorities: ['High', 'Medium', 'Low'],
        pics: { work: pics('work'), personal: [...new Set([...pics('personal'), ...categories])] },
        categories,
        kabupaten: [...new Set(db.notes.map((x) => x.kabupaten))].sort(),
      };
      break;
    }
    case 'parse': {
      const text = String(p.text);
      const pri = text.match(/\b(high|medium|low)\b/i);
      const pic = text.match(/\b(?:ke|nunggu|tunggu)\s+([A-Z][\w]+)/);
      const draft: Draft = {
        intent: 'create',
        workspace: 'work',
        title: text.replace(/,?\s*\b(high|medium|low)\b/i, '').trim(),
        description: '',
        pic: pic ? pic[1] : '',
        status: pic ? 'Waiting' : 'Todo',
        priority: pri ? ((pri[1][0].toUpperCase() + pri[1].slice(1).toLowerCase()) as Draft['priority']) : '',
        due: /besok/i.test(text) ? addDays(todayStr(), 1) : '',
      };
      out = draft;
      break;
    }
    case 'notes.list':
      out = [...db.notes].sort((a, b) => b.issue_date.localeCompare(a.issue_date));
      break;
    case 'notes.save': {
      const i = p.note as NoteInput;
      if (!i.kabupaten || !i.catatan || !i.issue_date) throw new Error('Tanggal, kabupaten, dan catatan wajib diisi');
      const newIds = i.new_images.map((img) => {
        const id = 'img' + Math.random().toString(36).slice(2, 8);
        db.images[id] = img;
        return id;
      });
      const existing = i.id ? db.notes.find((x) => x.id === i.id) : undefined;
      const note: Note = {
        id: existing?.id || 'note' + Date.now().toString(36),
        issue_date: i.issue_date,
        kabupaten: i.kabupaten,
        catatan: i.catatan,
        status: i.status,
        image_ids: [...i.image_ids, ...newIds],
        created_at: existing?.created_at || now,
        updated_at: now,
      };
      db.notes = existing ? db.notes.map((x) => (x.id === note.id ? note : x)) : [...db.notes, note];
      out = note;
      break;
    }
    case 'notes.delete':
      db.notes = db.notes.filter((x) => x.id !== p.id);
      out = { id: p.id };
      break;
    case 'notes.image': {
      const img = db.images[String(p.id)];
      if (!img) throw new Error('Gambar tidak ditemukan');
      out = { id: p.id, ...img };
      break;
    }
    default:
      throw new Error('Action tidak dikenal (demo): ' + action);
  }
  save(db);
  return JSON.parse(JSON.stringify(out)) as T;
}
