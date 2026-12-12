import { useCallback, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, Check, ChevronDown, Ellipsis, Flag, Trash2, Undo2, UserRound } from 'lucide-react';
import { PRIORITIES, STATUSES, type Task } from '../api';
import { useDeleteTask, useSetStatus, useUpdateTask } from '../hooks';
import { addDays, dueState, firstLine, relativeDue, todayStr } from '../lib';
import { Menu, MenuPopover, STATUS_VAR, cx, useConfirm, type MenuItem } from './ui';

const ACTION_W = 78;
/** Hanya satu baris yang terbuka (swipe) dalam satu waktu, seperti iOS. */
let closeOpenRow: (() => void) | null = null;

type Anchor = { x: number; y: number } | DOMRect;

/**
 * Baris task ala Reminders.
 * iPhone: geser kanan = Selesai, geser kiri = Status / Hapus, tekan lama = menu.
 * Desktop: klik kanan = menu.
 */
/** Chip info kecil berlatar. */
function Chip({ children, className, style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <span style={style} className={cx('inline-flex h-[22px] max-w-full items-center gap-1 rounded-full px-2 text-[12px] leading-none font-medium whitespace-nowrap', className)}>
      {children}
    </span>
  );
}

/**
 * hideDue: sembunyikan tanggal kalau sudah tersirat dari nama grup (mis. grup "Hari ini").
 */
export function TaskRow({ t, onOpen, hideDue = false, selected = false }: { t: Task; onOpen: (id: string) => void; hideDue?: boolean; selected?: boolean }) {
  const setStatus = useSetStatus();
  const update = useUpdateTask();
  const del = useDeleteTask();
  const [ask, confirmNode] = useConfirm();
  const [dx, setDxState] = useState(0);
  const dxRef = useRef(0); // posisi terkini; state bisa tertinggal satu render saat gesture cepat
  const setDx = useCallback((v: number) => {
    dxRef.current = v;
    setDxState(v);
  }, []);
  const [dragging, setDragging] = useState(false);
  const [checking, setChecking] = useState(false);
  const [menu, setMenu] = useState<Anchor | null>(null);
  const g = useRef<{ x: number; y: number; base: number; mode: 'idle' | 'swipe'; timer: number } | null>(null);
  const suppressClick = useRef(false);

  const done = t.status === 'Done';
  const pending = t.id.startsWith('tmp-');
  const snippet = firstLine(t.description);
  const showDue = !!t.due && !(hideDue && !done && t.due >= todayStr());
  const overdue = showDue && !done && dueState(t) === 'overdue';
  const dueChip = showDue ? (
    <Chip className={overdue ? 'bg-ios-red/12 text-ios-red-text' : 'bg-fill text-label2'}>
      <CalendarDays size={12} strokeWidth={2.2} aria-hidden />
      <span className="tabular-nums">{relativeDue(t.due)}</span>
    </Chip>
  ) : null;
  const picChip = t.pic ? (
    <Chip className="bg-fill text-label2">
      <UserRound size={12} strokeWidth={2.2} aria-hidden />
      <span className="max-w-40 truncate">{t.pic}</span>
    </Chip>
  ) : null;
  const prioChip =
    t.priority === 'High' && !done ? (
      <Chip className="bg-ios-red/12 text-ios-red-text">
        <Flag size={11} strokeWidth={2.5} fill="currentColor" aria-hidden /> High
      </Chip>
    ) : t.priority === 'Low' && !done ? (
      <Chip className="bg-fill text-label2">Low</Chip>
    ) : null;

  const close = useCallback(() => setDx(0), [setDx]);
  function settle(v: number) {
    setDx(v);
    if (v !== 0) {
      if (closeOpenRow && closeOpenRow !== close) closeOpenRow();
      closeOpenRow = close;
    } else if (closeOpenRow === close) closeOpenRow = null;
  }

  function toggleDone() {
    if (done) return setStatus.mutate({ id: t.id, status: 'Todo' });
    setChecking(true);
    // Beri waktu animasi centang sebelum baris pindah ke Selesai
    window.setTimeout(() => {
      setStatus.mutate({ id: t.id, status: 'Done' });
      setChecking(false);
    }, 450);
  }

  async function remove() {
    settle(0);
    const ok = await ask({ title: `Hapus “${t.title}”?`, message: 'Baris di spreadsheet ikut terhapus.', confirm: 'Hapus task', destructive: true });
    if (ok) del.mutate({ id: t.id });
  }

  const today = todayStr();
  const items: MenuItem[] = [
    { section: 'Status' },
    ...STATUSES.map((s) => ({ label: s, checked: t.status === s, onSelect: () => setStatus.mutate({ id: t.id, status: s }) })),
    { section: 'Prioritas' },
    ...PRIORITIES.map((p) => ({ label: p, checked: t.priority === p, onSelect: () => update.mutate({ id: t.id, patch: { priority: p } }) })),
    { section: 'Due date' },
    { label: 'Hari ini', icon: <CalendarDays size={17} />, onSelect: () => update.mutate({ id: t.id, patch: { due: today } }) },
    { label: 'Besok', icon: <CalendarDays size={17} />, onSelect: () => update.mutate({ id: t.id, patch: { due: addDays(today, 1) } }) },
    { label: 'Minggu depan', icon: <CalendarDays size={17} />, onSelect: () => update.mutate({ id: t.id, patch: { due: addDays(today, 7) } }) },
    'sep',
    { label: 'Hapus', icon: <Trash2 size={17} />, destructive: true, onSelect: remove },
  ];

  const statusItems: MenuItem[] = STATUSES.map((s) => ({ label: s, checked: t.status === s, onSelect: () => setStatus.mutate({ id: t.id, status: s }) }));
  const tint = STATUS_VAR[t.status];
  const statusBtn = (
    <Menu
      label={`Status: ${t.status}. Ganti status`}
      items={statusItems}
      className="relative inline-flex h-[24px] items-center gap-1 rounded-full pr-1.5 pl-2 text-[12px] leading-none font-semibold transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-accent"
    >
      <span
        className="pointer-events-none absolute inset-0 rounded-full"
        style={{ background: `color-mix(in srgb, ${tint} 16%, transparent)`, boxShadow: `inset 0 0 0 0.5px color-mix(in srgb, ${tint} 40%, transparent)` }}
        aria-hidden
      />
      <span className="relative h-[6px] w-[6px] rounded-full" style={{ background: tint }} aria-hidden />
      <span className="relative" style={{ color: `var(--st-${t.status.toLowerCase()}-text)` }}>{t.status}</span>
      <ChevronDown size={12} strokeWidth={2.5} className="relative text-label2" aria-hidden />
    </Menu>
  );
  const chips = [!done && !pending ? statusBtn : null, dueChip, prioChip, picChip].filter(Boolean);
  const hasChips = chips.length > 0;

  /* ---------------------------------------------------------------- gesture sentuh */
  function onPointerDown(e: React.PointerEvent) {
    suppressClick.current = false;
    if (pending || e.pointerType !== 'touch') return;
    const x = e.clientX;
    const y = e.clientY;
    const timer = window.setTimeout(() => {
      if (g.current?.mode !== 'idle') return;
      g.current = null;
      suppressClick.current = true;
      navigator.vibrate?.(10);
      setMenu({ x, y });
    }, 500);
    g.current = { x, y, base: dxRef.current, mode: 'idle', timer };
  }

  function onPointerMove(e: React.PointerEvent) {
    const s = g.current;
    if (!s) return;
    const mx = e.clientX - s.x;
    const my = e.clientY - s.y;
    if (s.mode === 'idle') {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      clearTimeout(s.timer);
      if (Math.abs(mx) <= Math.abs(my)) {
        g.current = null; // gulir vertikal, serahkan ke browser
        return;
      }
      s.mode = 'swipe';
      setDragging(true);
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* pointer sudah lepas */ }
    }
    const v = s.base + mx;
    setDx(v > 0 ? Math.min(v, 260) : Math.max(v, -ACTION_W * 2 - 50));
  }

  function onPointerEnd() {
    const s = g.current;
    g.current = null;
    if (!s) return;
    clearTimeout(s.timer);
    if (s.mode !== 'swipe') return;
    setDragging(false);
    suppressClick.current = true;
    const dx = dxRef.current;
    if (dx > 150) {
      settle(0);
      toggleDone();
    } else if (dx > 45) settle(ACTION_W);
    else if (dx < -55) settle(-ACTION_W * 2);
    else settle(0);
  }

  return (
    <div
      className="@container relative overflow-hidden"
      onContextMenu={(e) => {
        e.preventDefault();
        if (pending) return;
        if (g.current) {
          clearTimeout(g.current.timer);
          g.current = null;
        }
        suppressClick.current = true;
        const keyboard = e.clientX === 0 && e.clientY === 0;
        setMenu(keyboard ? (e.currentTarget as HTMLElement).getBoundingClientRect() : { x: e.clientX, y: e.clientY });
      }}
    >
      {dx > 0 && (
        <button
          type="button"
          onClick={() => {
            settle(0);
            toggleDone();
          }}
          style={{ width: dx }}
          className={cx('t-foot absolute inset-y-0 left-0 flex flex-col items-start justify-center gap-0.5 pl-5 font-medium text-white', done ? 'bg-ios-gray' : 'bg-gradient-to-r from-[#10b981] to-[#14c9b4]')}
        >
          {done ? <Undo2 size={20} /> : <Check size={20} strokeWidth={2.5} />}
          {done ? 'Buka' : 'Selesai'}
        </button>
      )}
      {dx < 0 && (
        <div className="absolute inset-y-0 right-0 flex" style={{ width: -dx }}>
          <button
            type="button"
            onClick={(e) => setMenu(e.currentTarget.getBoundingClientRect())}
            className="t-foot flex flex-1 flex-col items-center justify-center gap-0.5 overflow-hidden bg-ios-gray font-medium text-white"
          >
            <Ellipsis size={20} /> Lainnya
          </button>
          <button type="button" onClick={remove} className="t-foot flex flex-1 flex-col items-center justify-center gap-0.5 overflow-hidden bg-gradient-to-br from-[#ff3b5c] to-[#e11d48] font-medium text-white">
            <Trash2 size={20} /> Hapus
          </button>
        </div>
      )}

      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClick={() => {
          if (suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          if (dx !== 0) return settle(0);
          if (!pending) onOpen(t.id);
        }}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: dragging ? 'none' : 'transform .35s cubic-bezier(.32,.72,0,1)' }}
        className={cx(
          'group relative flex cursor-default items-start select-none [-webkit-touch-callout:none] touch-pan-y',
          selected ? 'bg-accent/12' : 'hover:bg-[color-mix(in_srgb,transparent,var(--label)_4%)]',
          pending && 'opacity-50'
        )}
      >
        {!done && (
          <span
            className="absolute top-3 bottom-3 left-[5px] w-[3px] rounded-full"
            style={{ background: STATUS_VAR[t.status], boxShadow: `0 0 6px color-mix(in srgb, ${STATUS_VAR[t.status]} 60%, transparent)` }}
            aria-hidden
          />
        )}
        <button
          type="button"
          aria-label={done ? `Buka lagi: ${t.title}` : `Tandai selesai: ${t.title}`}
          onClick={(e) => {
            e.stopPropagation();
            toggleDone();
          }}
          className={cx('ml-3 flex w-9 shrink-0 items-start justify-center self-stretch pt-3', 'focus-visible:outline-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-accent')}
        >
          <span
            className={cx(
              'flex h-[22px] w-[22px] items-center justify-center rounded-full transition-colors',
              done || checking ? 'bg-st-done' : 'border-[1.5px] border-label3',
              checking && 'animate-[check-glow_.6s_ease-out]'
            )}
          >
            {(done || checking) && <Check size={13} strokeWidth={3.5} className="text-white animate-[check-pop_.3s_ease-out]" />}
          </span>
        </button>

        {/* Judul mulai di kiri atas; chip mengapung di kanan atas, teks judul mengalir di sebelah dan bawahnya.
            Baris yang lebar (>=900px) berubah jadi kolom tetap: judul | status | due | PIC | prioritas. */}
        <div className="row-sep ml-1 min-w-0 flex-1 border-b-[0.5px] border-sep py-3 pr-3 [display:flow-root] @[900px]:grid @[900px]:grid-cols-[minmax(0,1fr)_108px_128px_minmax(0,128px)_72px] @[900px]:items-start @[900px]:gap-x-4 @[900px]:pr-4">
          {/* iPhone: hanya chip status di kanan atas supaya judul tetap lega */}
          {!done && !pending && <div className="float-right mb-1 ml-3 md:hidden">{statusBtn}</div>}
          {/* Tablet/desktop: semua chip di kanan atas */}
          {hasChips && <div className="float-right mb-1 ml-4 hidden max-w-[55%] flex-wrap justify-end gap-1.5 md:flex @[900px]:!hidden">{chips}</div>}
          <div className="min-w-0">
          <h3
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !pending) onOpen(t.id);
            }}
            className={cx(
              't-headline focus-visible:underline focus-visible:outline-none lg:text-[15px]',
              done || checking ? 'text-label2 line-through decoration-label3' : 'text-label'
            )}
          >
            {t.title}
          </h3>
          {snippet && !done && <p className="t-sub lg:t-foot mt-1 line-clamp-2 text-label2">{snippet}</p>}
          {(dueChip || prioChip || picChip) && (
            <div className="mt-2 flex flex-wrap gap-1.5 md:hidden">
              {dueChip}
              {prioChip}
              {picChip}
            </div>
          )}
          </div>
          <div className="hidden pt-px @[900px]:block">{!done && !pending && statusBtn}</div>
          <div className="hidden pt-px @[900px]:block">{dueChip}</div>
          <div className="hidden min-w-0 pt-px @[900px]:block">{picChip}</div>
          <div className="hidden pt-px @[900px]:block">{prioChip}</div>
        </div>
      </div>

      {menu && <MenuPopover anchor={menu} items={items} onClose={() => setMenu(null)} />}
      {confirmNode}
    </div>
  );
}
