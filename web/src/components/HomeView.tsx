import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, CalendarClock, CalendarDays, CheckCircle2, Sparkles } from 'lucide-react';
import { STATUSES, type Task, type Workspace } from '../api';
import { addDays, byUrgency, dayOf, isActive, todayStr } from '../lib';
import { TaskRow } from './TaskRow';
import type { Preset } from './TasksView';
import { Empty, Group, GroupHeader, Row, STATUS_TONE, STATUS_VAR, cx } from './ui';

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
  const focusGroups = [
    { key: 'overdue', label: 'Telat', tasks: overdue.sort(byUrgency), danger: true },
    { key: 'today', label: 'Hari ini', tasks: dueToday.sort(byUrgency), danger: false },
    { key: 'high', label: 'Prioritas High', tasks: high.sort(byUrgency), danger: false },
  ].filter((g) => g.tasks.length);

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
        <SmartCard icon={<CalendarDays size={18} />} grad="from-[#2563eb] to-[#0891b2]" glow="rgba(59,130,246,.45)" label="Hari ini" value={dueToday.length} onClick={() => onFilter({ time: 'today' })} />
        <SmartCard icon={<CalendarClock size={18} />} grad="from-[#4f46e5] to-[#9333ea]" glow="rgba(129,90,246,.45)" label="7 hari" value={scheduled.length} onClick={() => onFilter({ time: 'week' })} />
        <SmartCard icon={<AlertTriangle size={18} />} grad="from-[#e11d48] to-[#ea580c]" glow="rgba(255,70,80,.45)" label="Telat" value={overdue.length} onClick={() => onFilter({ time: 'overdue' })} />
        <SmartCard icon={<CheckCircle2 size={18} />} grad="from-[#059669] to-[#0d9488]" glow="rgba(16,185,129,.45)" label="Selesai 7 hari" value={done7.length} onClick={() => onFilter({ status: 'Done', time: 'recent' })} />
      </div>

      {/* xl: Fokus | (Menunggu + Status). 2xl: tiga kolom berdampingan. */}
      <div className="mt-7 grid grid-cols-1 items-start gap-x-8 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] 2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {/* Fokus hari ini memakai format grup yang sama dengan halaman Tasks */}
          {focusGroups.length ? (
            focusGroups.map((g) => (
              <Group key={g.key} header={<GroupHeader label={g.label} count={`${g.tasks.length} task`} danger={g.danger} />}>
                {g.tasks.map((t) => (
                  <TaskRow key={t.id} t={t} onOpen={onOpen} hideDue={g.key === 'today'} />
                ))}
              </Group>
            ))
          ) : (
            <Group header={<GroupHeader label="Fokus hari ini" count="0 task" />}>
              <Empty icon={<Sparkles size={36} strokeWidth={1.5} />} title="Tidak ada yang mendesak">
                Tidak ada yang telat, jatuh tempo hari ini, atau berprioritas High.
              </Empty>
            </Group>
          )}
        </div>

        <div className="mt-7 min-w-0 xl:mt-0 2xl:contents">
          <div className="min-w-0">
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
          </div>

          <div className="mt-7 min-w-0 2xl:mt-0">
          <Group header="Status">
            <div className="row-sep mx-4 flex items-center gap-4 border-b-[0.5px] border-sep py-4">
              <StatusRing parts={byStatus} total={total} />
              <div className="min-w-0">
                <p className="t-title1 tabular-nums">
                  {Math.round(((byStatus.find((b) => b.s === 'Done')?.n || 0) / total) * 100)}%
                </p>
                <p className="t-foot text-label2">selesai dari {scoped.length} task</p>
              </div>
            </div>
            {byStatus.map(({ s, n }) => (
              <Row
                key={s}
                label={
                  <span className="inline-flex items-center gap-2.5">
                    <span className={cx('h-2.5 w-2.5 rounded-full', STATUS_TONE[s].dot)} style={{ boxShadow: `0 0 8px ${STATUS_VAR[s]}` }} />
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
    </div>
  );
}

/** Angka yang berhitung naik saat muncul. Langsung ke nilai akhir kalau "kurangi gerakan" aktif. */
function useCountUp(value: number, ms = 700) {
  const [n, setN] = useState(value);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || value === 0) {
      setN(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return n;
}

function SmartCard({
  icon,
  grad,
  glow,
  label,
  value,
  onClick,
}: {
  icon: ReactNode;
  grad: string;
  glow: string;
  label: string;
  value: number;
  onClick: () => void;
}) {
  const shown = useCountUp(value);
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ boxShadow: `0 10px 28px -8px ${glow}, inset 0 1px 0 rgba(255,255,255,.35)` }}
      className={cx(
        'relative overflow-hidden rounded-[18px] bg-gradient-to-br p-3.5 text-left text-white transition hover:brightness-110 active:scale-[.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        grad
      )}
    >
      <span className="pointer-events-none absolute -top-8 -right-6 h-24 w-24 rounded-full bg-white/20 blur-2xl" aria-hidden />
      <div className="relative flex items-start justify-between">
        <span className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-white/25 shadow-[inset_0_1px_0_rgba(255,255,255,.4)]">{icon}</span>
        <span className="t-display-num drop-shadow-[0_1px_2px_rgba(0,0,0,.15)]">{shown}</span>
      </div>
      <p className="t-headline lg:t-sub relative mt-2 text-white/90">{label}</p>
    </button>
  );
}

/** Cincin status ala Activity Rings: satu lingkaran, tiap status satu ruas berwarna. */
function StatusRing({ parts, total }: { parts: { s: (typeof STATUSES)[number]; n: number }[]; total: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const gap = parts.filter((p) => p.n > 0).length > 1 ? 3 : 0;
  let offset = 0;
  return (
    <svg width="76" height="76" viewBox="0 0 76 76" className="shrink-0 -rotate-90" aria-hidden>
      <circle cx="38" cy="38" r={r} fill="none" stroke="var(--fill)" strokeWidth="9" />
      {parts.map(({ s, n }) => {
        if (!n) return null;
        const len = Math.max(0, (n / total) * c - gap);
        const el = (
          <circle
            key={s}
            cx="38"
            cy="38"
            r={r}
            fill="none"
            stroke={STATUS_VAR[s]}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={`${len} ${c}`}
            strokeDashoffset={-offset}
            style={{ filter: `drop-shadow(0 0 4px ${STATUS_VAR[s]})` }}
          />
        );
        offset += (n / total) * c;
        return el;
      })}
    </svg>
  );
}
