import type { Task, Workspace } from '../api';
import { STATUSES } from '../api';
import { useNotes } from '../hooks';
import { isActive, todayStr } from '../lib';
import { STATUS_VAR, cx } from './ui';
import type { Preset } from './TasksView';

type View = 'home' | 'tasks' | 'board' | 'notes';

const pill = 'glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium tabular-nums whitespace-nowrap';

/** Ringkasan kecil di kanan judul besar (iPhone/iPad). Isinya menyesuaikan halaman. */
export function HeaderSummary({
  view,
  tasks,
  workspace,
  onFilter,
}: {
  view: View;
  tasks?: Task[];
  workspace: Workspace;
  onFilter: (p: Preset) => void;
}) {
  const notes = useNotes(view === 'notes');
  const scoped = (tasks || []).filter((t) => t.workspace === workspace);

  if (view === 'notes') {
    const open = (notes.data || []).filter((n) => n.status !== 'Done').length;
    if (!notes.data) return null;
    // Judul "Catatan Issue" panjang: di layar HP ringkasan disembunyikan supaya judul tidak terpotong
    return <span className={cx(pill.replace('inline-flex', 'hidden sm:inline-flex'), 'text-label2')}>{open} terbuka</span>;
  }
  if (!tasks) return null;

  if (view === 'home') {
    const total = scoped.length;
    const done = scoped.filter((t) => t.status === 'Done').length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    const r = 11;
    const c = 2 * Math.PI * r;
    return (
      // HP: cincin saja (judul sapaan panjang); layar lebih lebar: cincin + persen
      <span className={cx(pill, 'w-9 justify-center px-0 text-label sm:w-auto sm:justify-start sm:pr-3 sm:pl-1.5')} role="img" aria-label={`${pct}% selesai`} title={`${pct}% selesai`}>
        <svg width="26" height="26" viewBox="0 0 26 26" className="-rotate-90" aria-hidden>
          <circle cx="13" cy="13" r={r} fill="none" stroke="var(--fill)" strokeWidth="3.5" />
          <circle
            cx="13"
            cy="13"
            r={r}
            fill="none"
            stroke="var(--st-done)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={`${(pct / 100) * c} ${c}`}
            style={{ filter: 'drop-shadow(0 0 3px var(--st-done))' }}
          />
        </svg>
        <span className="hidden sm:inline" aria-hidden>
          {pct}%
        </span>
      </span>
    );
  }

  if (view === 'tasks') {
    const today = todayStr();
    const active = scoped.filter(isActive).length;
    const late = scoped.filter((t) => t.status !== 'Done' && t.due && t.due < today).length;
    if (late)
      return (
        <button type="button" onClick={() => onFilter({ time: 'overdue' })} className={cx(pill, 'text-label2 hover:brightness-110')} aria-label={`${late} telat, ${active} aktif. Tampilkan yang telat`}>
          <span className="font-semibold text-ios-red-text">{late} telat</span>
          <span className="text-label3" aria-hidden>·</span>
          {active} aktif
        </button>
      );
    return <span className={cx(pill, 'text-label2')}>{active} aktif</span>;
  }

  // Board: jumlah per kolom sebagai titik warna
  return (
    <span className={cx(pill, 'gap-2.5 text-label2')} aria-label={STATUSES.map((s) => `${s} ${scoped.filter((t) => t.status === s).length}`).join(', ')}>
      {STATUSES.map((s) => (
        <span key={s} className="inline-flex items-center gap-1" aria-hidden>
          <span className="h-[7px] w-[7px] rounded-full" style={{ background: STATUS_VAR[s], boxShadow: `0 0 5px ${STATUS_VAR[s]}` }} />
          {scoped.filter((t) => t.status === s).length}
        </span>
      ))}
    </span>
  );
}
