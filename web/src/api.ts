import { demoCall } from './demo';

export type Workspace = 'work' | 'personal';
export type Status = 'Todo' | 'Progress' | 'Waiting' | 'Done';
export type Priority = 'High' | 'Medium' | 'Low';

export interface Task {
  id: string;
  workspace: Workspace;
  title: string;
  description: string;
  /** PIC Request (Work) atau Category (Personal) */
  pic: string;
  priority: Priority;
  status: Status;
  due: string;
  created_at: string;
  updated_at: string;
  done_at: string;
  last_reminded: string;
  last_followup: string;
  snooze_until: string;
}

export interface LogEntry {
  ts: string;
  workspace: string;
  task_id: string;
  action: string;
  field: string;
  old_value: string;
  new_value: string;
  source: string;
}

export interface TaskDetail extends Task {
  history: LogEntry[];
}

export interface Meta {
  today: string;
  statuses: Status[];
  priorities: Priority[];
  pics: Record<Workspace, string[]>;
  categories: string[];
  kabupaten: string[];
}

export interface Draft {
  intent: 'create' | 'question' | 'other';
  workspace: Workspace;
  title: string;
  description: string;
  pic: string;
  status: Status;
  priority: Priority | '';
  due: string;
}

export interface Note {
  id: string;
  issue_date: string;
  kabupaten: string;
  catatan: string;
  image_ids: string[];
  created_at: string;
  updated_at: string;
  status: Status;
}

export interface NewImage {
  name: string;
  mime: string;
  /** base64 tanpa prefix data: */
  data: string;
}

export interface NoteInput {
  id?: string;
  issue_date: string;
  kabupaten: string;
  catatan: string;
  status: Status;
  image_ids: string[];
  new_images: NewImage[];
}

export interface NoteImage {
  id: string;
  name: string;
  mime: string;
  data: string;
}

export type TaskInput = Partial<Pick<Task, 'workspace' | 'title' | 'description' | 'pic' | 'priority' | 'status' | 'due'>>;

export const STATUSES: Status[] = ['Todo', 'Progress', 'Waiting', 'Done'];
export const PRIORITIES: Priority[] = ['High', 'Medium', 'Low'];
export const PRIORITY_RANK: Record<Priority, number> = { High: 0, Medium: 1, Low: 2 };
export const STATUS_LABEL: Record<Status, string> = { Todo: 'Todo', Progress: 'Progress', Waiting: 'Waiting', Done: 'Done' };
export const WORKSPACE_LABEL: Record<Workspace, string> = { work: 'Work', personal: 'Personal' };

export class AuthError extends Error {}

const API_URL = import.meta.env.VITE_API_URL as string | undefined;
export const DEMO_MODE = !API_URL;
const PIN_KEY = 'tf_pin';

export const pinStore = {
  get: () => localStorage.getItem(PIN_KEY) || '',
  set: (pin: string) => localStorage.setItem(PIN_KEY, pin),
  clear: () => localStorage.removeItem(PIN_KEY),
};

async function call<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  if (DEMO_MODE) {
    if (!pinStore.get()) throw new AuthError('PIN wajib');
    return demoCall<T>(action, params);
  }
  // text/plain supaya browser tidak mengirim preflight CORS (Apps Script tidak menjawab OPTIONS)
  const res = await fetch(API_URL!, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, pin: pinStore.get(), ...params }),
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const out = await res.json();
  if (!out.ok) {
    if (out.auth) throw new AuthError(out.error);
    throw new Error(out.error || 'Gagal');
  }
  return out.data as T;
}

export const api = {
  ping: () => call<{ ts: string }>('ping'),
  list: () => call<Task[]>('list'),
  get: (id: string) => call<TaskDetail>('get', { id }),
  create: (task: TaskInput) => call<Task>('create', { task }),
  update: (id: string, patch: TaskInput) => call<Task>('update', { id, patch }),
  setStatus: (id: string, status: Status) => call<Task>('setStatus', { id, status }),
  remove: (id: string) => call<{ id: string }>('delete', { id }),
  meta: () => call<Meta>('meta'),
  parse: (text: string) => call<Draft>('parse', { text }),
  notes: {
    list: () => call<Note[]>('notes.list'),
    save: (note: NoteInput) => call<Note>('notes.save', { note }),
    remove: (id: string) => call<{ id: string }>('notes.delete', { id }),
    image: (id: string) => call<NoteImage>('notes.image', { id }),
  },
};
