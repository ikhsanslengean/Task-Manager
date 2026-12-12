import { useCallback, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, Check, ChevronDown, Ellipsis, Flag, ListChecks, Trash2, Undo2, UserRound } from 'lucide-react';
import { PRIORITIES, STATUSES, type Task } from '../api';
import { useDeleteTask, useSetStatus, useUpdateTask } from '../hooks';
import { addDays, checklistProgress, doneLabel, dueState, firstLine, relativeDue, todayStr } from '../lib';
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
  // Task selesai: tampilkan kapan selesainya, bukan "Telat N hari" dari deadline lama
  const dueLabel = done ? doneLabel(t) : relativeDue(t.due);
  const showDue = done ? !!dueLabel : !!t.due && !(hideDue && t.due >= todayStr());
  const overdue = showDue && !done && dueState(t) === 'overdue';
  const prog = !done ? checklistProgress(t.description) : null;
  const progDone = !!prog && prog.done === prog.total;
  const progChip = prog ? (
    <Chip className={progDone ? 'bg-ios-green/15 text-ios-green-text' : 'bg-fill text-label2'}>
      <ListChecks size={12} strokeWidth={2.2} aria-hidden />
      <span className="tabular-nums" aria-label={`Checklist ${prog.done} dari ${prog.total}`}>
        {prog.done}/{prog.total}
      </span>
    </Chip>
  ) : null;
  const high = t.priority === 'High' && !done;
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
      className="relative inline-flex h-[24px] items-center gap-1 rounded-full pr-1.5 pl-2 text-[12px] m:h-[21px] m:gap-[3px] m:pr-1 m:pl-1.5 m:text-[11px] after:absolute after:-inset-x-1 after:-inset-y-3 leading-none font-semibold transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-accent"
    >
      <span
        className="pointer-events-none absolute inset-0 rounded-full"
        style={{ background: `color-mix(in srgb, ${tint} 16%, transparent)`, boxShadow: `inset 0 0 0 0.5px color-mix(in srgb, ${tint} 40%, transparent)` }}
        aria-hidden
      />
      <span className="relative h-[6px] w-[6px] rounded-full" style={{ background: tint }} aria-hidden />
      <span className="relative" style={{ color: `var(--st-${t.status.toLowerCase()}-text)` }}>{t.status}</span>
      <ChevronDown size={12} strokeWidth={2.5} className="relative text-label2 m:size-[10px]" aria-hidden />
    </Menu>
  );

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
            className="absolute top-3 bottom-3 left-[5px] w-[3px] rounded-full m:top-2 m:bottom-2"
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
          className={cx('ml-3 flex w-9 shrink-0 items-start justify-center self-stretch pt-3 m:w-8 m:pt-2', 'focus-visible:outline-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-accent')}
        >
          <span
            className={cx(
              'flex h-[22px] w-[22px] items-center justify-center rounded-full transition-colors m:h-[18px] m:w-[18px]',
              done || checking ? 'bg-st-done' : 'border-[1.5px] border-label3',
              checking && 'animate-[check-glow_.6s_ease-out]'
            )}
          >
            {(done || checking) && <Check size={13} strokeWidth={3.5} className="text-white animate-[check-pop_.3s_ease-out]" />}
          </span>
        </button>

        {/* Baris sempit (iPhone, panel kecil): status di kanan atas, due dan PIC sebagai chip di bawah judul.
            Baris >=600px: kolom tetap judul | due | PIC | status. PIC di tengah kolomnya supaya jarak ke due dan ke status seimbang. */}
        <div className="row-sep ml-1 min-w-0 flex-1 border-b-[0.5px] border-sep py-3 pr-3 m:py-2 [display:flow-root] @[600px]:grid @[600px]:grid-cols-[minmax(0,1fr)_96px_minmax(0,104px)_92px] @[600px]:items-start @[600px]:gap-x-3 @[600px]:pr-3">
          {!done && !pending && <div className="float-right mb-1 ml-3 @[600px]:hidden">{statusBtn}</div>}
          <div className="min-w-0">
            <h3
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !pending) onOpen(t.id);
              }}
              className={cx(
                't-headline focus-visible:underline focus-visible:outline-none lg:text-[15px] m:text-[14px] m:leading-[19px]',
                done || checking ? 'text-label2 line-through decoration-label3' : 'text-label'
              )}
            >
              {t.title}
              {high && <Flag size={13} strokeWidth={2.5} fill="currentColor" className="ml-1.5 inline-block -translate-y-px text-ios-red-text" aria-label="Prioritas High" />}
            </h3>
            {snippet && !done && <p className="t-sub lg:t-foot mt-1 line-clamp-2 text-label2 m:mt-0.5 m:line-clamp-1 m:text-[12px] m:leading-4">{snippet}</p>}
            {(showDue || t.pic || prog) && (
              <div className="t-foot mt-1 m:text-[12px] m:leading-4 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-label2 @[600px]:hidden">
                {showDue && (
                  <span className={cx('inline-flex items-center gap-1 tabular-nums', overdue && 'font-medium text-ios-red-text')}>
                    <CalendarDays size={13} strokeWidth={2.2} aria-hidden />
                    {dueLabel}
                  </span>
                )}
                {t.pic && (
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <UserRound size={13} strokeWidth={2.2} aria-hidden />
                    <span className="max-w-40 truncate">{t.pic}</span>
                  </span>
                )}
                {prog && (
                  <span className={cx('inline-flex items-center gap-1 tabular-nums', progDone && 'text-ios-green-text')} aria-label={`Checklist ${prog.done} dari ${prog.total}`}>
                    <ListChecks size={13} strokeWidth={2.2} aria-hidden />
                    {prog.done}/{prog.total}
                  </span>
                )}
              </div>
            )}
            {/* Kolom lebar: progres checklist di bawah judul/deskripsi */}
            {progChip && <div className="mt-1.5 hidden @[600px]:flex">{progChip}</div>}
          </div>
          {/* Kolom (>=600px): teks polos; hanya status yang berbentuk chip karena bisa diklik */}
          <span className={cx('t-foot hidden truncate pt-0.5 tabular-nums @[600px]:block', overdue ? 'font-medium text-ios-red-text' : 'text-label2')}>
            {showDue ? dueLabel : !t.due && !done && <span className="text-label3">—</span>}
          </span>
          <span className="t-foot hidden truncate pt-0.5 text-center text-label2 @[600px]:block" title={t.pic || undefined}>
            {t.pic || <span className="text-label3">—</span>}
          </span>
          <div className="hidden @[600px]:block">{!pending && statusBtn}</div>
        </div>
      </div>

      {menu && <MenuPopover anchor={menu} items={items} onClose={() => setMenu(null)} />}
      {confirmNode}
    </div>
  );
}
