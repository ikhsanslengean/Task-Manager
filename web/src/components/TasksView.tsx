import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ListFilter, ListTodo, X } from 'lucide-react';
import type { Status, Task, Workspace } from '../api';
import { addDays, dayOf, groupByDue, todayStr } from '../lib';
import { TaskRow } from './TaskRow';
import { Empty, Group, GroupHeader, Menu, SearchField, Segmented, STATUS_VAR, cx, type MenuItem } from './ui';

export type StatusFilter = 'active' | Status | 'all';
export type TimeFilter = 'any' | 'overdue' | 'today' | 'week' | 'recent';
export interface Preset {
  status?: StatusFilter;
  time?: TimeFilter;
  pic?: string;
}

const TIME_LABEL: Record<TimeFilter, string> = {
  any: 'Kapan saja',
  overdue: 'Telat',
  today: 'Hari ini',
  week: '7 hari ke depan',
  recent: 'Selesai 7 hari terakhir',
};
const SCOPES: StatusFilter[] = ['active', 'Todo', 'Progress', 'Waiting', 'Done'];

export function TasksView({
  tasks,
  workspace,
  onOpen,
  preset,
  selectedId,
  titleSlot,
}: {
  tasks: Task[];
  workspace: Workspace;
  onOpen: (id: string) => void;
  preset?: Preset;
  /** Task yang sedang tampil di panel kanan (layar lebar). */
  selectedId?: string | null;
  /** Desktop: tempat di baris judul untuk pencarian dan filter. */
  titleSlot?: HTMLElement | null;
}) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<StatusFilter>(preset?.status ?? 'active');
  const [time, setTime] = useState<TimeFilter>(preset?.time ?? 'any');
  const [pic, setPic] = useState(preset?.pic ?? '');
  // Saat mencari, hasil diambil dari semua status. Mengetuk status mempersempit hasil.
  const [narrow, setNarrow] = useState(false);
  const searching = !!q.trim();
  const view: StatusFilter = searching && !narrow ? 'all' : status;
  function onSearch(v: string) {
    if (!q.trim() && v.trim()) setNarrow(false);
    setQ(v);
  }

  const today = todayStr();
  const scoped = useMemo(() => tasks.filter((t) => t.workspace === workspace), [tasks, workspace]);
  const pics = useMemo(() => [...new Set(scoped.map((t) => t.pic).filter(Boolean))].sort(), [scoped]);
  const picLabel = workspace === 'work' ? 'PIC' : 'Kategori';

  // Task yang lolos semua filter kecuali status; dipakai untuk daftar dan angka di tiap filter status.
  const base = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const weekAgo = addDays(today, -7);
    return scoped.filter((t) => {
      if (pic && t.pic !== pic) return false;
      if (time === 'overdue' && !(t.status !== 'Done' && t.due && t.due < today)) return false;
      if (time === 'today' && !(t.status !== 'Done' && t.due === today)) return false;
      if (time === 'week' && !(t.status !== 'Done' && t.due >= today && t.due <= addDays(today, 7))) return false;
      if (time === 'recent' && !(t.status === 'Done' && dayOf(t.done_at) > weekAgo)) return false;
      if (needle && !`${t.title} ${t.description} ${t.pic}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [scoped, q, pic, time, today]);
  const filtered = useMemo(
    () => base.filter((t) => (view === 'active' ? t.status !== 'Done' : view === 'all' || t.status === view)),
    [base, view]
  );
  const counts = useMemo(() => {
    const c: Record<string, number> = { active: 0 };
    for (const t of base) {
      c[t.status] = (c[t.status] || 0) + 1;
      if (t.status !== 'Done') c.active++;
    }
    return c;
  }, [base]);

  const groups = groupByDue(filtered, today);
  const filtering = time !== 'any' || !!pic || status === 'all';

  const menuItems: MenuItem[] = [
    { section: 'Waktu' },
    ...(Object.keys(TIME_LABEL) as TimeFilter[]).map((k) => ({ label: TIME_LABEL[k], checked: time === k, onSelect: () => setTime(k) })),
    { section: picLabel },
    { label: `Semua ${picLabel}`, checked: !pic, onSelect: () => setPic('') },
    ...pics.map((p) => ({ label: p, checked: pic === p, onSelect: () => setPic(p) })),
    { section: 'Status' },
    { label: 'Tampilkan semua status', checked: status === 'all', onSelect: () => setStatus(status === 'all' ? 'active' : 'all') },
  ];

  const chips = [
    time !== 'any' && { label: TIME_LABEL[time], clear: () => setTime('any') },
    pic && { label: pic, clear: () => setPic('') },
    status === 'all' && { label: 'Semua status', clear: () => setStatus('active') },
  ].filter(Boolean) as { label: string; clear: () => void }[];

  const searchBar = (
    <div className="flex items-center gap-2">
      <SearchField value={q} onChange={onSearch} placeholder={`Cari judul, deskripsi, ${picLabel}`} />
      <Menu label="Filter" items={menuItems} className={cx('flex h-9 w-9 max-lg:h-8 max-lg:w-8 shrink-0 items-center justify-center rounded-full', filtering ? 'bg-accent text-white' : 'text-accent-text hover:bg-fill')}>
        <ListFilter size={20} />
      </Menu>
    </div>
  );

  return (
    <div>
      {titleSlot ? createPortal(searchBar, titleSlot) : searchBar}

      <Segmented
        className={titleSlot ? undefined : 'mt-1.5'}
        label="Status"
        tone="tint"
        value={view}
        options={SCOPES}
        onChange={(s) => {
          setStatus(s);
          if (searching) setNarrow(true);
        }}
        color={(s) => (s === 'active' || s === 'all' ? ['var(--accent)', 'var(--accent-text)'] : [STATUS_VAR[s], `var(--st-${s.toLowerCase()}-text)`])}
        render={(s) => (
          <>
            {s === 'active' ? 'Aktif' : s}
            {!!counts[s] && <span className="ml-1 text-[11px] tabular-nums opacity-70">{counts[s]}</span>}
          </>
        )}
      />

      {searching && (
        <p className="t-foot mt-3 px-1 text-label2">
          {narrow ? (
            <>
              Hanya status {status === 'active' ? 'Aktif' : status}.{' '}
              <button type="button" onClick={() => setNarrow(false)} className="font-medium text-accent-text hover:underline">
                Cari di semua status
              </button>
            </>
          ) : (
            `${filtered.length} hasil dari semua status. Ketuk status untuk mempersempit.`
          )}
        </p>
      )}

      {chips.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={c.clear}
              aria-label={`Hapus filter ${c.label}`}
              className="t-foot inline-flex items-center gap-1 rounded-full bg-accent/15 py-1 pr-2 pl-3 font-medium text-accent-text hover:bg-accent/20"
            >
              {c.label}
              <X size={13} strokeWidth={2.5} />
            </button>
          ))}
        </div>
      )}

      <div className="mt-6 max-lg:mt-4">
        {groups.length === 0 ? (
          <Group>
            <Empty icon={<ListTodo size={40} strokeWidth={1.5} />} title="Tidak ada task">
              {q || filtering ? 'Coba ubah pencarian atau filter.' : 'Ketuk + untuk menambah task.'}
            </Empty>
          </Group>
        ) : (
          groups.map((g) => (
            <Group
              key={g.key}
              header={<GroupHeader label={g.label} count={`${g.tasks.length} task`} danger={g.tone === 'danger'} />}
              footer={g.key === 'done' && g.tasks.length > 50 ? `Menampilkan 50 dari ${g.tasks.length}. Pakai pencarian untuk yang lebih lama.` : undefined}
            >
              {(g.key === 'done' ? g.tasks.slice(0, 50) : g.tasks).map((t) => (
                <TaskRow key={t.id} t={t} onOpen={onOpen} selected={t.id === selectedId} hideDue={g.key === 'today' || g.key === 'tomorrow'} />
              ))}
            </Group>
          ))
        )}
      </div>
    </div>
  );
}
