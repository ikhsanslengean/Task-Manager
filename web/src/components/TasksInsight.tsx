import { STATUSES, type Task, type Workspace } from '../api';
import { byUrgency, isActive, relativeDue, todayStr } from '../lib';
import type { Preset } from './TasksView';
import { Group, Row, STATUS_VAR } from './ui';

/** Isi panel kanan Tasks di layar lebar selama belum ada task yang dipilih. */
export function TasksInsight({
  tasks,
  workspace,
  onOpen,
  onFilter,
}: {
  tasks: Task[];
  workspace: Workspace;
  onOpen: (id: string) => void;
  onFilter: (p: Preset) => void;
}) {
  const today = todayStr();
  const scoped = tasks.filter((t) => t.workspace === workspace);
  const active = scoped.filter(isActive);
  const total = scoped.length || 1;

  const late = new Map<string, number>();
  active.filter((t) => t.due && t.due < today).forEach((t) => late.set(t.pic, (late.get(t.pic) || 0) + 1));
  const lateSorted = [...late.entries()].sort((a, b) => b[1] - a[1]);

  const upcoming = active.filter((t) => t.due && t.due >= today).sort(byUrgency).slice(0, 5);
  const picLabel = workspace === 'work' ? 'PIC' : 'kategori';

  return (
    <div className="glass max-h-[calc(100dvh-3rem)] overflow-y-auto rounded-[18px] bg-[var(--material)] px-4 pt-5 pb-6">
      <p className="t-label px-1 text-label2">Ringkasan</p>
      <p className="t-title2 mt-1 px-1">{active.length} task aktif</p>

      {/* Bar komposisi status */}
      <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-fill" aria-hidden>
        {STATUSES.map((s) => {
          const n = scoped.filter((t) => t.status === s).length;
          return n ? <div key={s} style={{ width: `${(n / total) * 100}%`, background: STATUS_VAR[s] }} /> : null;
        })}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onFilter({ status: s })}
            className="flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-fill"
          >
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: STATUS_VAR[s], boxShadow: `0 0 6px ${STATUS_VAR[s]}` }} />
            <span className="t-sub flex-1">{s}</span>
            <span className="font-display text-[15px] font-bold tabular-nums">{scoped.filter((t) => t.status === s).length}</span>
          </button>
        ))}
      </div>

      <Group className="!mt-6" header={`Telat per ${picLabel}`}>
        {lateSorted.length ? (
          lateSorted.map(([pic, n]) => (
            <Row
              key={pic || '-'}
              label={pic || (workspace === 'work' ? 'Tanpa PIC' : 'Tanpa kategori')}
              detail={<span className="font-semibold text-ios-red-text">{n}</span>}
              chevron
              onClick={() => onFilter({ time: 'overdue', pic })}
            />
          ))
        ) : (
          <Row label={<span className="text-label2">Tidak ada yang telat</span>} />
        )}
      </Group>

      <Group className="!mt-6" header="Deadline terdekat">
        {upcoming.length ? (
          upcoming.map((t) => <Row key={t.id} label={<span className="t-sub block truncate">{t.title}</span>} detail={relativeDue(t.due)} chevron onClick={() => onOpen(t.id)} />)
        ) : (
          <Row label={<span className="text-label2">Belum ada deadline</span>} />
        )}
      </Group>

      <p className="t-foot mt-5 px-1 text-label2">Pilih task di daftar untuk melihat dan mengubah detailnya di sini.</p>
    </div>
  );
}
