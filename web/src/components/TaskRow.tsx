import { useCallback, useRef, useState } from 'react';
import { CalendarDays, Check, Ellipsis, Trash2, Undo2 } from 'lucide-react';
import { PRIORITIES, STATUSES, type Task } from '../api';
import { useDeleteTask, useSetStatus, useUpdateTask } from '../hooks';
import { addDays, firstLine, todayStr } from '../lib';
import { DueText, MenuPopover, PriorityMark, STATUS_VAR, StatusLabel, cx, useConfirm, type MenuItem } from './ui';

const ACTION_W = 78;
/** Hanya satu baris yang terbuka (swipe) dalam satu waktu, seperti iOS. */
let closeOpenRow: (() => void) | null = null;

type Anchor = { x: number; y: number } | DOMRect;

/**
 * Baris task ala Reminders.
 * iPhone: geser kanan = Selesai, geser kiri = Status / Hapus, tekan lama = menu.
 * Desktop: klik kanan = menu.
 */
export function TaskRow({ t, onOpen }: { t: Task; onOpen: (id: string) => void }) {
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
    const ok = await ask({ title: `Hapus “${t.title}”?`, message: 'Baris di spreadsheet ikut terhapus.', confirm: 'Hapus Task', destructive: true });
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
      className="relative overflow-hidden"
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
          'relative flex cursor-default items-start select-none [-webkit-touch-callout:none] touch-pan-y hover:bg-[color-mix(in_srgb,transparent,var(--label)_4%)]',
          pending && 'opacity-50'
        )}
      >
        {!done && (
          <span
            className="absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-r-full"
            style={{ background: STATUS_VAR[t.status], boxShadow: `0 0 8px ${STATUS_VAR[t.status]}` }}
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
          className="ml-3 flex h-11 w-9 shrink-0 items-start justify-center pt-[11px] focus-visible:outline-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-accent"
        >
          <span
            className={cx(
              'flex h-[22px] w-[22px] items-center justify-center rounded-full transition-colors',
              done || checking ? 'bg-st-done' : 'border-[1.5px]',
              checking && 'animate-[check-glow_.6s_ease-out]'
            )}
            style={done || checking ? undefined : { borderColor: `color-mix(in srgb, ${STATUS_VAR[t.status]} 65%, transparent)` }}
          >
            {(done || checking) && <Check size={13} strokeWidth={3.5} className="text-white animate-[check-pop_.3s_ease-out]" />}
          </span>
        </button>

        <div className="row-sep ml-1 min-w-0 flex-1 border-b-[0.5px] border-sep py-[11px] pr-4">
          <button type="button" className="block w-full text-left focus-visible:outline-none focus-visible:underline" tabIndex={0}>
            <span className={cx('t-body lg:t-sub block', done || checking ? 'text-label2' : 'text-label')}>
              <PriorityMark p={t.priority} />
              {t.title}
            </span>
          </button>
          {snippet && !done && <p className="t-sub lg:t-foot mt-0.5 truncate text-label2">{snippet}</p>}
          <div className="t-foot mt-0.5 flex flex-wrap items-center gap-x-2 text-label2">
            <DueText t={t} />
            {(t.status === 'Progress' || t.status === 'Waiting') && <StatusLabel s={t.status} />}
            {t.pic && <span className="max-w-48 truncate">{t.pic}</span>}
            {t.priority === 'Low' && <span>Low</span>}
          </div>
        </div>
      </div>

      {menu && <MenuPopover anchor={menu} items={items} onClose={() => setMenu(null)} />}
      {confirmNode}
    </div>
  );
}
