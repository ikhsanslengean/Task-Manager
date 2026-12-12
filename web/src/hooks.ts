import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Note, type NoteInput, type Status, type Task, type TaskInput } from './api';

const TASKS = ['tasks'] as const;
const NOTES = ['notes'] as const;

export function useTasks() {
  return useQuery({ queryKey: TASKS, queryFn: api.list, staleTime: 30_000, refetchInterval: 120_000 });
}

export function useTask(id: string | null) {
  return useQuery({ queryKey: ['task', id], queryFn: () => api.get(id!), enabled: !!id && !id.startsWith('tmp-') });
}

export function useMeta() {
  return useQuery({ queryKey: ['meta'], queryFn: api.meta, staleTime: 5 * 60_000 });
}

export function useNotes(enabled = true) {
  return useQuery({ queryKey: NOTES, queryFn: api.notes.list, staleTime: 60_000, enabled });
}

/** Gambar note (base64) di-cache lama karena file Drive tidak berubah. */
export function useNoteImage(id: string) {
  return useQuery({
    queryKey: ['note-image', id],
    queryFn: async () => {
      const img = await api.notes.image(id);
      return `data:${img.mime};base64,${img.data}`;
    },
    staleTime: Infinity,
    gcTime: 30 * 60_000,
  });
}

/** Mutasi optimistik: UI langsung berubah, dikembalikan kalau server menolak. */
function useOptimistic<V>(mutationFn: (v: V) => Promise<unknown>, apply: (tasks: Task[], v: V) => Task[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onMutate: async (v: V) => {
      await qc.cancelQueries({ queryKey: TASKS });
      const prev = qc.getQueryData<Task[]>(TASKS);
      if (prev) qc.setQueryData<Task[]>(TASKS, apply(prev, v));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(TASKS, ctx.prev);
    },
    onSettled: (_d, _e, v) => {
      qc.invalidateQueries({ queryKey: TASKS });
      qc.invalidateQueries({ queryKey: ['meta'] });
      const id = (v as { id?: string })?.id;
      if (id) qc.invalidateQueries({ queryKey: ['task', id] });
    },
  });
}

const nowIso = () => new Date().toISOString();

export function useSetStatus() {
  return useOptimistic(
    (v: { id: string; status: Status }) => api.setStatus(v.id, v.status),
    (tasks, v) =>
      tasks.map((t) => (t.id === v.id ? { ...t, status: v.status, done_at: v.status === 'Done' ? nowIso() : '', updated_at: nowIso() } : t))
  );
}

export function useUpdateTask() {
  return useOptimistic(
    (v: { id: string; patch: TaskInput }) => api.update(v.id, v.patch),
    (tasks, v) => tasks.map((t) => (t.id === v.id ? { ...t, ...v.patch, updated_at: nowIso() } : t))
  );
}

export function useCreateTask() {
  return useOptimistic(
    (v: TaskInput) => api.create(v),
    (tasks, v) => [
      ...tasks,
      {
        id: 'tmp-' + Date.now(),
        workspace: v.workspace || 'work',
        title: v.title || '',
        description: v.description || '',
        pic: v.pic || '',
        priority: v.priority || 'Medium',
        status: v.status || 'Todo',
        due: v.due || '',
        created_at: nowIso(),
        updated_at: nowIso(),
        done_at: '',
        last_reminded: '',
        last_followup: '',
        snooze_until: '',
      },
    ]
  );
}

export function useDeleteTask() {
  return useOptimistic(
    (v: { id: string }) => api.remove(v.id),
    (tasks, v) => tasks.filter((t) => t.id !== v.id)
  );
}

export function useSaveNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (n: NoteInput) => api.notes.save(n),
    onSuccess: (saved) => {
      qc.setQueryData<Note[]>(NOTES, (prev) => {
        if (!prev) return prev;
        const exists = prev.some((x) => x.id === saved.id);
        return exists ? prev.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...prev];
      });
      qc.invalidateQueries({ queryKey: NOTES });
      qc.invalidateQueries({ queryKey: ['meta'] });
    },
  });
}

export function useDeleteNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.notes.remove(id),
    onMutate: async (id) => {
      const prev = qc.getQueryData<Note[]>(NOTES);
      if (prev) qc.setQueryData<Note[]>(NOTES, prev.filter((x) => x.id !== id));
      return { prev };
    },
    onError: (_e, _id, ctx) => ctx?.prev && qc.setQueryData(NOTES, ctx.prev),
    onSettled: () => qc.invalidateQueries({ queryKey: NOTES }),
  });
}
