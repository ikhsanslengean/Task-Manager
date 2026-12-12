import type { ReactNode } from 'react';
import { AlertTriangle, CalendarClock, CalendarDays, CheckCircle2, Sparkles } from 'lucide-react';
import { STATUSES, type Task, type Workspace } from '../api';
import { addDays, byUrgency, dayOf, isActive, todayStr } from '../lib';
import { TaskRow } from './TaskRow';
import type { Preset } from './TasksView';
import { Empty, Group, Row, STATUS_TONE, cx } from './ui';

export function HomeView({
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
  const overdue = active.filter((t) => t.due && t.due < today);
  const dueToday = active.filter((t) => t.due === today);
  const scheduled = active.filter((t) => t.due >= today && t.due <= addDays(today, 7));
  const done7 = scoped.filter((t) => t.status === 'Done' && dayOf(t.done_at) > addDays(today, -7));
  const high = active.filter((t) => t.priority === 'High' && !(t.due && t.due <= today));
  const focus = [...overdue, ...dueToday].sort(byUrgency).concat(high.sort(byUrgency));

  const byStatus = STATUSES.map((s) => ({ s, n: scoped.filter((t) => t.status === s).length }));
  const total = scoped.length || 1;

  // Work: yang menunggu pihak lain per PIC. Personal: task aktif per kategori.
  const grouped = new Map<string, number>();
  (workspace === 'work' ? active.filter((t) => t.status === 'Waiting') : active).forEach((t) => {
    const k = t.pic || '';
    grouped.set(k, (grouped.get(k) || 0) + 1);
  });
  const groupedSorted = [...grouped.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SmartCard icon={<CalendarDays size={18} />} color="bg-ios-blue" label="Hari ini" value={dueToday.length} onClick={() => onFilter({ time: 'today' })} />
        <SmartCard icon={<CalendarClock size={18} />} color="bg-ios-indigo" label="7 hari" value={scheduled.length} onClick={() => onFilter({ time: 'week' })} />
        <SmartCard icon={<AlertTriangle size={18} />} color="bg-ios-red" label="Overdue" value={overdue.length} onClick={() => onFilter({ time: 'overdue' })} />
        <SmartCard icon={<CheckCircle2 size={18} />} color="bg-ios-gray" label="Selesai 7 hari" value={done7.length} onClick={() => onFilter({ status: 'Done', time: 'recent' })} />
      </div>

      <div className="mt-7 grid grid-cols-1 gap-x-8 xl:grid-cols-[3fr_2fr]">
        <div className="min-w-0">
          <Group big header="Fokus hari ini" footer={focus.length > 0 ? `${overdue.length} overdue · ${dueToday.length} hari ini · ${high.length} High` : undefined}>
            {focus.length ? (
              focus.map((t) => <TaskRow key={t.id} t={t} onOpen={onOpen} />)
            ) : (
              <Empty icon={<Sparkles size={36} strokeWidth={1.5} />} title="Tidak ada yang mendesak">
                Tidak ada overdue, due hari ini, atau prioritas High.
              </Empty>
            )}
          </Group>
        </div>

        <div className="mt-7 min-w-0 xl:mt-0">
          <Group header={workspace === 'work' ? 'Menunggu pihak lain' : 'Per kategori'}>
            {groupedSorted.length ? (
              groupedSorted.map(([k, n]) => (
                <Row
                  key={k || '-'}
                  label={k || (workspace === 'work' ? 'Tanpa PIC' : 'Tanpa kategori')}
                  detail={n}
                  chevron
                  onClick={() => onFilter(workspace === 'work' ? { status: 'Waiting', pic: k } : { pic: k })}
                />
              ))
            ) : (
              <Row label={<span className="text-label2">{workspace === 'work' ? 'Tidak ada yang ditunggu' : 'Belum ada task aktif'}</span>} />
            )}
          </Group>

          <Group header="Status">
            <div className="row-sep mx-4 flex h-11 items-center border-b-[0.5px] border-sep">
              <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-fill" aria-hidden>
                {byStatus.map(({ s, n }) => (
                  <div key={s} className={STATUS_TONE[s].dot} style={{ width: `${(n / total) * 100}%` }} />
                ))}
              </div>
            </div>
            {byStatus.map(({ s, n }) => (
              <Row
                key={s}
                label={
                  <span className="inline-flex items-center gap-2.5">
                    <span className={cx('h-2.5 w-2.5 rounded-full', STATUS_TONE[s].dot)} />
                    {s}
                  </span>
                }
                detail={n}
                chevron
                onClick={() => onFilter({ status: s })}
              />
            ))}
          </Group>
        </div>
      </div>
    </div>
  );
}

function SmartCard({ icon, color, label, value, onClick }: { icon: ReactNode; color: string; label: string; value: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-[12px] bg-card p-3 text-left transition active:scale-[.98] active:opacity-80 hover:brightness-[.98] focus-visible:outline-2 focus-visible:outline-accent"
    >
      <div className="flex items-start justify-between">
        <span className={cx('flex h-[30px] w-[30px] items-center justify-center rounded-full text-white', color)}>{icon}</span>
        <span className="t-title1 tabular-nums">{value}</span>
      </div>
      <p className="t-headline lg:t-sub mt-2 text-label2">{label}</p>
    </button>
  );
}
