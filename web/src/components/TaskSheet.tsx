import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { api, DEMO_MODE, type LogEntry, type Status, type Task, type TaskInput, type Workspace } from '../api';
import { useCreateTask, useDeleteTask, useTask, useUpdateTask } from '../hooks';
import { cleanChecklist, fmtDateLong, fmtDateTime, todayStr } from '../lib';
import { TaskFields, validateTask } from './TaskForm';
import { BarButton, Button, Group, IconSquare, Row, Sheet, Spinner, cx, inputCls, useConfirm } from './ui';

const FIELDS = ['workspace', 'title', 'description', 'pic', 'priority', 'status', 'due'] as const;
const FIELD_LABEL: Record<string, string> = {
  title: 'Judul',
  description: 'Deskripsi',
  pic: 'PIC',
  priority: 'Prioritas',
  status: 'Status',
  due: 'Due date',
  workspace: 'Workspace',
};

const pick = (t: Task): TaskInput => Object.fromEntries(FIELDS.map((k) => [k, t[k]])) as TaskInput;

/** Detail task (id) atau task baru (id = null), tampil sebagai sheet. */
export function TaskSheet({
  id,
  fallback,
  workspace,
  onClose,
  inline = false,
}: {
  id: string | null;
  fallback?: Task;
  workspace: Workspace;
  onClose: () => void;
  /** Panel kanan di layar lebar: setelah menyimpan perubahan, panel tetap menampilkan task ini. */
  inline?: boolean;
}) {
  const isNew = !id;
  const { data, isLoading } = useTask(id);
  const task: Task | undefined = id ? (fallback ? ({ ...data, ...fallback } as Task) : data) : undefined;
  const base: TaskInput | null = task
    ? pick(task)
    : isNew
      ? { workspace, title: '', description: '', pic: '', priority: 'Medium', status: 'Todo', due: todayStr() }
      : null;

  const [form, setForm] = useState<TaskInput | null>(base);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ask, confirmNode] = useConfirm();
  const create = useCreateTask();
  const update = useUpdateTask();
  const del = useDeleteTask();

  useEffect(() => {
    if (!form && base) setForm(base);
  }, [form, base]);

  const changed = form && base ? FIELDS.filter((k) => (form[k] ?? '') !== (base[k] ?? '')) : [];
  const dirty = changed.length > 0;
  const valid = !!form && !validateTask(form);

  async function save(input: TaskInput | null = form) {
    if (!input) return;
    const f = { ...input, description: cleanChecklist(input.description || '') };
    const v = validateTask(f);
    if (v) return setError(v);
    setBusy(true);
    setError('');
    try {
      if (isNew) await create.mutateAsync(f);
      else {
        const patch: TaskInput = {};
        FIELDS.forEach((k) => {
          if ((f[k] ?? '') !== (base![k] ?? '')) (patch as Record<string, unknown>)[k] = f[k];
        });
        if (Object.keys(patch).length) await update.mutateAsync({ id: task!.id, patch });
        if (inline) {
          setForm(f);
          setBusy(false);
          return;
        }
      }
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  async function cancel() {
    if (dirty && !(await ask({ title: 'Buang perubahan?', confirm: 'Buang perubahan', cancel: 'Lanjut edit', destructive: true }))) return;
    onClose();
  }

  async function remove() {
    if (!task) return;
    const ok = await ask({ title: `Hapus “${task.title}”?`, message: 'Baris di spreadsheet ikut terhapus. Riwayatnya tetap ada di sheet Log.', confirm: 'Hapus task', destructive: true });
    if (!ok) return;
    del.mutate({ id: task.id });
    onClose();
  }

  // Centang checklist pada task yang sudah ada langsung disimpan (hanya kolom deskripsi).
  const quickSave =
    !isNew && task && !task.id.startsWith('tmp-')
      ? (description: string) => {
          const clean = cleanChecklist(description);
          setForm((f) => (f ? { ...f, description: clean } : f));
          update.mutate({ id: task.id, patch: { description: clean } });
        }
      : undefined;

  const toggleStatus: Status = form?.status === 'Done' ? 'Todo' : 'Done';
  const history = data?.history || [];

  return (
    <Sheet
      inline={inline}
      title={isNew ? 'Task baru' : 'Detail'}
      onClose={busy ? () => {} : cancel}
      left={<BarButton onClick={cancel}>{inline && !isNew ? 'Tutup' : 'Batal'}</BarButton>}
      right={
        <BarButton strong disabled={busy || !valid || (!isNew && !dirty)} onClick={() => save()}>
          {busy ? <Spinner /> : isNew ? 'Tambah' : 'Simpan'}
        </BarButton>
      }
    >
      {error && <p className="t-foot mt-2 rounded-[10px] bg-ios-red/12 px-4 py-2.5 text-ios-red-text">{error}</p>}

      {isNew && form && <AiFill onFill={(d) => setForm({ ...form, ...d })} />}

      {!form ? (
        <div className="flex justify-center p-10">{isLoading ? <Spinner /> : <p className="t-body text-label2">Task tidak ditemukan.</p>}</div>
      ) : (
        <TaskFields value={form} onChange={setForm} onQuickSave={quickSave} />
      )}

      {!isNew && task && form && (
        <>
          <Group>
            <Row label={toggleStatus === 'Done' ? 'Tandai selesai' : 'Kembalikan ke Todo'} tint onClick={() => save({ ...form, status: toggleStatus })} />
          </Group>

          <Group header="Riwayat" footer={!isLoading && !history.length ? 'Perubahan sebelum aplikasi ini dipakai tidak tercatat di sini.' : undefined}>
            {isLoading && (
              <div className="flex justify-center py-3">
                <Spinner />
              </div>
            )}
            {history.map((h, i) => (
              <Row key={i} label={<span className="t-sub">{describe(h)}</span>} sub={`${fmtDateTime(h.ts)}${h.source ? ` · ${h.source}` : ''}`} />
            ))}
            <Row label={<span className="t-sub">Dibuat</span>} sub={fmtDateTime(task.created_at)} />
          </Group>

          <Group>
            <Row label="Hapus task" destructive center onClick={remove} />
          </Group>
        </>
      )}
      {confirmNode}
    </Sheet>
  );
}

function AiFill({ onFill }: { onFill: (d: TaskInput) => void }) {
  const [text, setText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [note, setNote] = useState('');

  async function parse(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setParsing(true);
    setNote('');
    try {
      const d = await api.parse(text);
      const fill: TaskInput = { title: d.title || text, description: d.description, pic: d.pic, status: d.status };
      if (d.workspace) fill.workspace = d.workspace;
      if (d.priority) fill.priority = d.priority;
      if (d.due) fill.due = d.due;
      onFill(fill);
      // Sebutkan nilai bawaan yang dipakai (sama dengan isian awal form task baru: Medium, hari ini)
      const missing = [!d.priority && ['Prioritas', 'Medium'], !d.due && ['Due date', 'hari ini']].filter(Boolean) as [string, string][];
      setNote(
        missing.length
          ? `Terisi. ${missing.map((m) => m[0]).join(' dan ')} tidak disebut, jadi diisi ${missing.map((m) => m[1]).join(' dan ')}. Cek sebelum menambah.`
          : 'Terisi. Cek sekali lagi sebelum menambah.'
      );
    } catch (err) {
      setNote(`Isi otomatis tidak tersedia, isi manual saja. (${(err as Error).message})`);
    } finally {
      setParsing(false);
    }
  }

  return (
    <Group
      className="!mt-3"
      footer={note || (DEMO_MODE ? 'Mode demo: isi otomatis sederhana, tanpa AI.' : 'Contoh: follow up data drop BNA123 ke Transport, deadline Senin, high')}
    >
      <form className="flex items-center gap-3 py-1.5 pr-2 pl-4" onSubmit={parse}>
        <IconSquare bg="bg-ios-purple">
          <Sparkles size={16} />
        </IconSquare>
        <input autoFocus aria-label="Tulis task dengan bahasa bebas" value={text} onChange={(e) => setText(e.target.value)} placeholder="Tulis bebas, nanti terisi otomatis" className={cx(inputCls, 'py-1.5')} />
        <Button type="submit" variant="tinted" size="sm" disabled={!text.trim() || parsing}>
          {parsing ? <Spinner className="h-4 w-4" /> : 'Isi'}
        </Button>
      </form>
    </Group>
  );
}

function describe(h: LogEntry): string {
  if (h.action === 'create') return 'Dibuat';
  if (h.action === 'delete') return 'Dihapus';
  if (h.action === 'followup') return 'Sudah follow-up';
  if (h.field === 'description') return 'Deskripsi diubah';
  const f = FIELD_LABEL[h.field] || h.field;
  const show = (v: string) => (h.field === 'due' && v ? fmtDateLong(v) : v) || 'kosong';
  return `${f}: ${show(h.old_value)} → ${show(h.new_value)}`;
}
