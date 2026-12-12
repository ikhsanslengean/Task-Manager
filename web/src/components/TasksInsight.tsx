import { STATUSES, type Task, type Workspace } from '../api';
import { byUrgency, isActive, relativeDue, todayStr } from '../lib';
import type { Preset } from './TasksView';
import { STATUS_VAR, cx } from './ui';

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

  const heading = 't-label mb-2 px-1 text-label2';

  return (
    <div className="glass max-h-[calc(100dvh-3rem)] overflow-y-auto rounded-[18px] bg-[var(--material)] px-4 pt-4 pb-4">
      <div className="flex items-baseline justify-between px-1">
        <p className="font-display text-[19px] font-extrabold tracking-[-0.02em]">{active.length} task aktif</p>
        <p className="t-label text-label2">Ringkasan</p>
      </div>

      {/* Bar komposisi status + angka per status dalam satu baris */}
      <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-fill" aria-hidden>
        {STATUSES.map((s) => {
          const n = scoped.filter((t) => t.status === s).length;
          return n ? <div key={s} style={{ width: `${(n / total) * 100}%`, background: STATUS_VAR[s] }} /> : null;
        })}
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onFilter({ status: s })}
            className="flex flex-col items-start rounded-[10px] px-2 py-1.5 text-left transition-colors hover:bg-fill"
          >
            <span className="font-display text-[17px] leading-5 font-bold tabular-nums">{scoped.filter((t) => t.status === s).length}</span>
            <span className="t-caption flex items-center gap-1 text-label2">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: STATUS_VAR[s] }} aria-hidden />
              {s}
            </span>
          </button>
        ))}
      </div>

      <p className={cx(heading, 'mt-4')}>Telat per {picLabel}</p>
      {lateSorted.length ? (
        <div className="flex flex-wrap gap-1.5">
          {lateSorted.map(([pic, n]) => (
            <button
              key={pic || '-'}
              type="button"
              onClick={() => onFilter({ time: 'overdue', pic })}
              className="t-foot inline-flex h-7 items-center gap-1.5 rounded-full bg-fill pr-1 pl-2.5 font-medium transition-colors hover:bg-ios-red/12"
            >
              {pic || (workspace === 'work' ? 'Tanpa PIC' : 'Tanpa kategori')}
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-ios-red/15 px-1.5 text-[11px] font-bold text-ios-red-text tabular-nums">{n}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="t-foot px-1 text-label2">Tidak ada yang telat</p>
      )}

      <p className={cx(heading, 'mt-4')}>Deadline terdekat</p>
      {upcoming.length ? (
        <ul className="overflow-hidden rounded-[12px] bg-card shadow-[inset_0_0_0_0.5px_var(--glass-edge)]">
          {upcoming.map((t) => (
            <li key={t.id} className="border-b-[0.5px] border-sep last:border-b-0">
              <button type="button" onClick={() => onOpen(t.id)} className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-fill/60">
                <span className="t-foot min-w-0 flex-1 truncate">{t.title}</span>
                <span className="t-caption shrink-0 text-label2 tabular-nums">{relativeDue(t.due)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="t-foot px-1 text-label2">Belum ada deadline</p>
      )}
    </div>
  );
}
