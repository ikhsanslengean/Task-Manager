import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronRight, ChevronsUpDown, Flag, Search, X } from 'lucide-react';
import type { Priority, Status, Task } from '../api';
import { doneLabel, dueState, relativeDue } from '../lib';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

/* ================================================================ warna semantik */

/** Warna utama tiap status (CSS variable), untuk garis, cincin, dan kolom Board. */
export const STATUS_VAR: Record<Status, string> = {
  Todo: 'var(--st-todo)',
  Progress: 'var(--st-progress)',
  Waiting: 'var(--st-waiting)',
  Done: 'var(--st-done)',
};

export const STATUS_TONE: Record<Status, { dot: string; text: string }> = {
  Todo: { dot: 'bg-st-todo', text: 'text-st-todo-text' },
  Progress: { dot: 'bg-st-progress', text: 'text-st-progress-text' },
  Waiting: { dot: 'bg-st-waiting', text: 'text-st-waiting-text' },
  Done: { dot: 'bg-st-done', text: 'text-st-done-text' },
};

export function StatusLabel({ s }: { s: Status }) {
  return (
    <span className={cx('inline-flex items-center gap-1', STATUS_TONE[s].text)}>
      <span className={cx('h-[7px] w-[7px] rounded-full', STATUS_TONE[s].dot)} style={{ boxShadow: `0 0 6px ${STATUS_VAR[s]}` }} />
      {s}
    </span>
  );
}

/** Seperti Reminders: hanya High yang ditandai (!!!). Medium (mayoritas) tanpa tanda. */
export function PriorityMark({ p }: { p: Priority }) {
  if (p !== 'High') return null;
  return (
    <span className="ml-1.5 inline-block -translate-y-px align-baseline text-ios-red-text" aria-label="Prioritas High" title="Prioritas High">
      <Flag size={13} strokeWidth={2.5} fill="currentColor" aria-hidden />
    </span>
  );
}

export function DueText({ t, className }: { t: Task; className?: string }) {
  if (t.status === 'Done') {
    const label = doneLabel(t);
    return label ? <span className={cx('whitespace-nowrap tabular-nums text-label2', className)}>{label}</span> : null;
  }
  if (!t.due) return null;
  const st = dueState(t);
  const color = st === 'overdue' ? 'text-ios-red-text' : st === 'today' ? 'text-ios-orange-text' : 'text-label2';
  return <span className={cx('whitespace-nowrap tabular-nums', color, className)}>{relativeDue(t.due)}</span>;
}

/* ================================================================ tombol */

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'filled' | 'tinted' | 'gray' | 'plain' | 'destructive';
  size?: 'sm' | 'md' | 'lg';
};

export function Button({ variant = 'filled', size = 'md', className, ...rest }: BtnProps) {
  const sz = {
    sm: 't-sub h-8 rounded-full px-3.5',
    md: 't-body lg:t-sub h-11 rounded-[12px] px-4 lg:h-9 lg:rounded-[8px]',
    lg: 't-headline h-[50px] rounded-[14px] px-5',
  }[size];
  const v = {
    filled: 'bg-accent-grad glow font-semibold text-white hover:brightness-110',
    tinted: 'bg-accent/15 font-semibold text-accent-text hover:bg-accent/20',
    gray: 'bg-fill font-medium text-label hover:brightness-95',
    plain: 'text-accent-text hover:opacity-70',
    destructive: 'text-ios-red-text hover:opacity-70',
  }[variant];
  return (
    <button
      type="button"
      className={cx(
        'inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition active:opacity-60 disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        sz,
        v,
        className
      )}
      {...rest}
    />
  );
}

/** Tombol teks di navigation bar (Batal / Selesai). */
export function BarButton({ strong, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { strong?: boolean }) {
  return (
    <button
      type="button"
      className={cx(
        't-body inline-flex h-11 min-w-11 items-center justify-center px-2 text-accent-text transition hover:opacity-70 active:opacity-50 disabled:text-label3 disabled:opacity-100 focus-visible:outline-2 focus-visible:outline-accent',
        strong && 'font-semibold',
        className
      )}
      {...rest}
    />
  );
}

/* ================================================================ daftar inset grouped */

export const inputCls = 't-body lg:t-sub w-full bg-transparent text-label outline-none placeholder:text-label3';

/** Judul grup daftar: label kecil kapital di kiri, jumlah di kanan. */
export function GroupHeader({ label, count, danger = false }: { label: ReactNode; count: ReactNode; danger?: boolean }) {
  return (
    <>
      <span className={danger ? 'text-ios-red-text' : undefined}>{label}</span>
      <span className="ml-auto font-medium tracking-normal normal-case tabular-nums">{count}</span>
    </>
  );
}

export function Group({
  header,
  footer,
  big,
  children,
  className,
}: {
  header?: ReactNode;
  footer?: ReactNode;
  big?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx('mt-7 first:mt-0 max-lg:mt-4 max-lg:first:mt-0', className)}>
      {header && (
        <h2 className={cx('mb-1.5 flex items-baseline gap-2 px-4', big ? 't-title3 font-bold text-label' : 't-label text-label2')}>{header}</h2>
      )}
      <div className="overflow-hidden rounded-[14px] bg-card shadow-[inset_0_0_0_0.5px_var(--glass-edge),0_4px_24px_var(--glass-shade)] [&>*:last-child_.row-sep]:border-b-0">
        {children}
      </div>
      {footer && <div className="t-foot mt-1.5 px-4 text-label2">{footer}</div>}
    </section>
  );
}

export function IconSquare({ bg, children }: { bg: string; children: ReactNode }) {
  return (
    <span className={cx('flex h-[29px] w-[29px] shrink-0 items-center justify-center rounded-[8px] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.3)]', bg)}>
      {children}
    </span>
  );
}

/** Baris ala Settings: ikon berwarna, label, nilai di kanan, chevron. Garis pemisah menjorok seperti iOS. */
export function Row({
  icon,
  iconBg = 'bg-ios-gray',
  label,
  sub,
  detail,
  children,
  onClick,
  chevron,
  destructive,
  tint,
  center,
}: {
  icon?: ReactNode;
  iconBg?: string;
  label: ReactNode;
  sub?: ReactNode;
  detail?: ReactNode;
  children?: ReactNode;
  onClick?: () => void;
  chevron?: boolean;
  destructive?: boolean;
  tint?: boolean;
  center?: boolean;
}) {
  const inner = (
    <>
      {icon && (
        <span className="ml-4">
          <IconSquare bg={iconBg}>{icon}</IconSquare>
        </span>
      )}
      <div className={cx('row-sep flex min-h-11 min-w-0 flex-1 items-center gap-3 border-b-[0.5px] border-sep py-2.5 pr-4', icon ? 'ml-3' : 'ml-4')}>
        <div className={cx('min-w-0 flex-1', center && 'text-center')}>
          <div className={cx('t-body lg:t-sub', destructive ? 'text-ios-red-text' : tint ? 'text-accent-text' : 'text-label')}>{label}</div>
          {sub && <div className="t-foot text-label2">{sub}</div>}
        </div>
        {children}
        {detail != null && <span className="t-body lg:t-sub shrink-0 text-label2 tabular-nums">{detail}</span>}
        {chevron && <ChevronRight size={18} className="-mr-1 shrink-0 text-label3" />}
      </div>
    </>
  );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className="flex w-full items-center text-left transition-colors hover:bg-fill/50 active:bg-fill focus-visible:bg-fill focus-visible:outline-none">
        {inner}
      </button>
    );
  return <div className="flex items-center">{inner}</div>;
}

/* ================================================================ segmented control & pencarian */

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  render,
  className,
  tone = 'neutral',
  color,
}: {
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
  label: string;
  render?: (v: T) => ReactNode;
  className?: string;
  /** 'accent': pil aktif bergradasi warna workspace dan bergeser saat berpindah. */
  tone?: 'neutral' | 'accent' | 'tint';
  /** Untuk tone 'tint': warna tiap pilihan sebagai pasangan CSS [warna dasar, warna teks]. */
  color?: (v: T) => [string, string];
}) {
  if (tone === 'tint') {
    return <TintSegmented value={value} options={options} onChange={onChange} label={label} render={render} className={className} color={color} />;
  }
  if (tone === 'accent') {
    const idx = Math.max(0, options.indexOf(value));
    const w = 100 / options.length;
    return (
      <div role="radiogroup" aria-label={label} className={cx('glass relative flex rounded-[12px] p-[3px]', className)}>
        <span
          aria-hidden
          className="seg-pill absolute top-[3px] bottom-[3px] rounded-[9px]"
          style={{ left: `calc(${idx * w}% + 3px)`, width: `calc(${w}% - 6px)` }}
        />
        {options.map((o) => {
          const on = o === value;
          return (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(o)}
              className={cx(
                't-foot relative min-w-0 flex-1 truncate rounded-[9px] px-1 py-[7px] max-lg:py-[5px] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
                on ? 'font-semibold text-white' : 'font-medium text-label2 hover:text-label'
              )}
            >
              {render ? render(o) : o}
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div role="radiogroup" aria-label={label} className={cx('flex rounded-[9px] bg-fill p-[2px]', className)}>
      {options.map((o) => {
        const on = o === value;
        return (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o)}
            className={cx(
              't-foot min-w-0 flex-1 truncate rounded-[7px] px-1 py-[6px] text-label transition-[background-color,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-accent',
              on ? 'bg-[var(--seg)] font-semibold shadow-[0_3px_8px_rgba(0,0,0,.12),0_3px_1px_rgba(0,0,0,.04)]' : 'font-medium hover:bg-fill'
            )}
          >
            {render ? render(o) : o}
          </button>
        );
      })}
    </div>
  );
}

/** Segmented dengan pil warna transparan; lebar pilihan mengikuti isinya, pil mengukur posisinya sendiri. */
function TintSegmented<T extends string>({
  value,
  options,
  onChange,
  label,
  render,
  className,
  color,
}: {
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
  label: string;
  render?: (v: T) => ReactNode;
  className?: string;
  color?: (v: T) => [string, string];
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);
  const idx = options.indexOf(value);
  const [base, text] = idx >= 0 && color ? color(value) : ['var(--accent)', 'var(--accent-text)'];

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const btn = el.querySelectorAll<HTMLButtonElement>('[role="radio"]')[idx];
      const next = btn ? { left: btn.offsetLeft, width: btn.offsetWidth } : null;
      // Hanya perbarui kalau berubah, supaya tidak memicu render berulang.
      setBox((b) => (b?.left === next?.left && b?.width === next?.width ? b : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.querySelectorAll('[role="radio"]').forEach((b) => ro.observe(b));
    return () => ro.disconnect();
  });

  return (
    <div ref={wrap} role="radiogroup" aria-label={label} className={cx('glass relative flex rounded-[12px] p-[3px]', className)}>
      {box && (
        <span
          aria-hidden
          className="seg-tint absolute top-[3px] bottom-[3px] rounded-[9px]"
          style={{
            left: box.left,
            width: box.width,
            background: `color-mix(in srgb, ${base} 20%, transparent)`,
            boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${base} 45%, transparent), 0 2px 10px color-mix(in srgb, ${base} 25%, transparent)`,
          }}
        />
      )}
      {options.map((o) => {
        const on = o === value;
        return (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o)}
            style={on ? { color: text } : undefined}
            className={cx(
              't-foot relative flex-auto rounded-[9px] px-1.5 py-[7px] max-lg:py-[5px] max-lg:text-[12px] whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
              on ? 'font-semibold' : 'font-medium text-label2 hover:text-label'
            )}
          >
            {render ? render(o) : o}
          </button>
        );
      })}
    </div>
  );
}

export function SearchField({ value, onChange, placeholder = 'Cari' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative min-w-0 flex-1">
      <Search size={17} className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-label2" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="t-body lg:t-sub h-9 max-lg:h-8 max-lg:text-[14px] w-full rounded-[10px] bg-fill pr-8 pl-8 text-label outline-none placeholder:text-label2 focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="Hapus pencarian"
          onClick={() => onChange('')}
          className="absolute top-1/2 right-2 flex h-[18px] w-[18px] -translate-y-1/2 items-center justify-center rounded-full bg-label3 text-card"
        >
          <X size={11} strokeWidth={3} />
        </button>
      )}
    </div>
  );
}

/* ================================================================ lapisan (Escape / tombol Back menutup yang paling atas) */

type Layer = { close: () => void };
const layers: Layer[] = [];
// HP (layar sentuh): selama ada lapisan terbuka, riwayat punya satu entri tambahan,
// jadi tombol Back Android menutup sheet/menu paling atas, bukan pindah halaman.
// Disinkronkan sesudah render (setTimeout) supaya buka-tutup beruntun tidak mengacaukan riwayat.
const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
let hasEntry = false;
let skipPop = 0;
let syncTimer = 0;
function syncHistory() {
  syncTimer = 0;
  const want = layers.length > 0;
  if (want && !hasEntry) {
    history.pushState({ layer: true }, '');
    hasEntry = true;
  } else if (!want && hasEntry) {
    hasEntry = false;
    // Kalau halaman sudah pindah (entri teratas bukan milik lapisan), jangan mundur.
    if (history.state?.layer) {
      skipPop++;
      history.back();
    }
  }
}
const scheduleSync = () => {
  if (touch && !syncTimer) syncTimer = window.setTimeout(syncHistory, 0);
};
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && layers.length) {
      e.preventDefault();
      layers[layers.length - 1].close();
    }
  });
  window.addEventListener('popstate', () => {
    if (skipPop) {
      skipPop--;
      return;
    }
    if (hasEntry && !history.state?.layer) {
      hasEntry = false;
      layers[layers.length - 1]?.close();
      scheduleSync();
    }
  });
}


/** true kalau media query cocok; ikut berubah saat jendela diubah ukurannya. */
export function useMedia(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatch(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return match;
}

export function useLayer(onClose: () => void, enabled = true) {
  const ref = useRef(onClose);
  useLayoutEffect(() => {
    ref.current = onClose;
  });
  useEffect(() => {
    if (!enabled) return;
    const entry: Layer = { close: () => ref.current() };
    layers.push(entry);
    scheduleSync();
    document.documentElement.style.overflow = 'hidden';
    return () => {
      layers.splice(layers.indexOf(entry), 1);
      scheduleSync();
      if (!layers.length) document.documentElement.style.overflow = '';
    };
  }, [enabled]);
}

/** Event dari portal tetap menggelembung lewat pohon React; hentikan supaya tidak memicu baris di belakangnya. */
const stop = { onClick: (e: React.SyntheticEvent) => e.stopPropagation(), onPointerDown: (e: React.SyntheticEvent) => e.stopPropagation() };

/* ================================================================ menu (pull-down & context menu) */

export type MenuItem =
  | { label: string; icon?: ReactNode; checked?: boolean; destructive?: boolean; disabled?: boolean; onSelect: () => void }
  | { section: string }
  | 'sep';

type Anchor = { left: number; right: number; top: number; bottom: number } | { x: number; y: number };

export function MenuPopover({ anchor, items, onClose, align = 'end' }: { anchor: Anchor; items: MenuItem[]; onClose: () => void; align?: 'start' | 'end' }) {
  useLayer(onClose);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; maxH: number } | null>(null);
  const hasCheck = items.some((i) => typeof i === 'object' && 'onSelect' in i && i.checked !== undefined);

  useLayoutEffect(() => {
    const el = ref.current!;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const m = 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left: number;
    let top: number;
    if ('right' in anchor) {
      left = align === 'end' ? anchor.right - w : anchor.left;
      top = anchor.bottom + 6;
      if (top + h > vh - m && anchor.top - h - 6 > m) top = anchor.top - h - 6;
    } else {
      left = anchor.x;
      top = anchor.y;
      if (top + h > vh - m) top = Math.max(m, anchor.y - h);
    }
    left = Math.min(Math.max(left, m), vw - w - m);
    top = Math.min(Math.max(top, m), Math.max(m, vh - m - h));
    setPos({ left, top, maxH: vh - top - m });
  }, [anchor, align]);

  useEffect(() => {
    if (pos) ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [pos]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const btns = [...ref.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    btns[(i + (e.key === 'ArrowDown' ? 1 : -1) + btns.length) % btns.length]?.focus();
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[70]"
      {...stop}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={ref}
        role="menu"
        onKeyDown={onKeyDown}
        style={pos ? { left: pos.left, top: pos.top, maxHeight: pos.maxH } : { left: 0, top: 0, visibility: 'hidden' }}
        className="fixed min-w-[230px] max-w-[300px] origin-top overflow-y-auto rounded-[13px] bg-[var(--menu)] shadow-[0_12px_48px_rgba(0,0,0,.22)] ring-[0.5px] ring-black/10 backdrop-blur-xl animate-[menu-in_.18s_cubic-bezier(.32,.72,0,1)] dark:ring-white/10"
      >
        {items.map((it, i) => {
          if (it === 'sep') return <div key={i} className="h-[0.5px] bg-sep" />;
          if ('section' in it)
            return (
              <div key={i} className={cx(i > 0 && 'border-t-[6px] border-fill')}>
                <p className="t-foot px-4 pt-2 pb-1 text-label2 lg:px-3">{it.section}</p>
              </div>
            );
          return (
            <button
              key={i}
              type="button"
              role={it.checked !== undefined ? 'menuitemradio' : 'menuitem'}
              aria-checked={it.checked}
              disabled={it.disabled}
              onClick={() => {
                onClose();
                it.onSelect();
              }}
              className={cx(
                't-body lg:t-sub flex min-h-11 w-full items-center gap-2 px-4 text-left outline-none hover:bg-fill focus-visible:bg-fill disabled:opacity-40 lg:min-h-8 lg:px-3',
                it.destructive ? 'text-ios-red-text' : 'text-label'
              )}
            >
              {hasCheck && <span className="w-4 shrink-0">{it.checked && <Check size={15} strokeWidth={2.5} />}</span>}
              <span className="flex-1 truncate">{it.label}</span>
              {it.icon && <span className="shrink-0 opacity-90">{it.icon}</span>}
            </button>
          );
        })}
      </div>
    </div>,
    document.body
  );
}

export function Menu({
  items,
  label,
  className,
  children,
  align = 'end',
}: {
  items: MenuItem[];
  label: string;
  className?: string;
  children: ReactNode;
  align?: 'start' | 'end';
}) {
  const btn = useRef<HTMLButtonElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={!!rect}
        onClick={(e) => {
          e.stopPropagation();
          setRect(btn.current!.getBoundingClientRect());
        }}
        className={cx('focus-visible:outline-2 focus-visible:outline-accent', className)}
      >
        {children}
      </button>
      {rect && (
        <MenuPopover
          anchor={rect}
          align={align}
          items={items}
          onClose={() => {
            setRect(null);
            btn.current?.focus();
          }}
        />
      )}
    </>
  );
}

/** Pilihan nilai lewat pull-down menu (seperti pilihan di baris Settings). */
export function MenuSelect<T extends string>({
  value,
  options,
  onChange,
  label,
  render = (v) => v,
}: {
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
  label: string;
  render?: (v: T) => string;
}) {
  return (
    <Menu
      label={`${label}: ${render(value) || 'belum dipilih'}`}
      className="t-body lg:t-sub -mr-1 flex items-center gap-1 rounded-md px-1 py-0.5 text-label2 hover:text-label"
      items={options.map((o) => ({ label: render(o), checked: o === value, onSelect: () => onChange(o) }))}
    >
      <span className="max-w-44 truncate">{render(value) || 'Pilih'}</span>
      <ChevronsUpDown size={14} />
    </Menu>
  );
}

/* ================================================================ sheet */

export function Sheet({
  title,
  left,
  right,
  onClose,
  children,
  inline = false,
}: {
  title?: string;
  left?: ReactNode;
  right?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Tampil sebagai panel di kanan layar lebar, bukan pop-up. */
  inline?: boolean;
}) {
  useLayer(onClose, !inline);
  const [dy, setDy] = useState(0);
  const drag = useRef<number | null>(null);

  function onDown(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest('button,input,a,select,textarea')) return;
    drag.current = e.clientY;
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* pointer sudah lepas */ }
  }
  function onUp() {
    if (drag.current === null) return;
    drag.current = null;
    if (dy > 110) onClose();
    setDy(0);
  }

  if (inline)
    return (
      <section aria-label={title} className="glass flex max-h-[calc(100dvh-3rem)] flex-col overflow-hidden rounded-[18px] bg-[var(--material)] text-label">
        <header className="grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b-[0.5px] border-sep px-2">
          <div className="justify-self-start">{left}</div>
          <h2 className="t-headline max-w-xs truncate px-1">{title}</h2>
          <div className="justify-self-end">{right}</div>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 pt-2 pb-6">{children}</div>
      </section>
    );

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/35 animate-[fade-in_.25s]" onClick={onClose} />
      <div
        className="sheet relative flex h-[calc(100dvh-max(env(safe-area-inset-top),10px)-10px)] w-full flex-col overflow-hidden rounded-t-[16px] bg-bg text-label shadow-2xl transition-transform duration-300 animate-[sheet-up_.38s_cubic-bezier(.32,.72,0,1)] md:h-auto md:max-h-[min(880px,88dvh)] md:max-w-[560px] md:rounded-[14px] md:animate-[pop-in_.22s_ease-out]"
        style={dy ? { transform: `translateY(${dy}px)`, transition: 'none' } : undefined}
      >
        <header
          onPointerDown={onDown}
          onPointerMove={(e) => drag.current !== null && setDy(Math.max(0, e.clientY - drag.current))}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className="shrink-0 touch-none select-none"
        >
          <div className="mx-auto mt-[5px] h-[5px] w-9 rounded-full bg-label3 md:hidden" />
          <div className="grid h-12 grid-cols-[1fr_auto_1fr] items-center px-2">
            <div className="justify-self-start">{left}</div>
            <h2 className="t-headline max-w-[50vw] truncate px-1 md:max-w-xs">{title}</h2>
            <div className="justify-self-end">{right}</div>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-[max(env(safe-area-inset-bottom),28px)] md:px-5">{children}</div>
      </div>
    </div>,
    document.body
  );
}

/* ================================================================ konfirmasi (action sheet / alert) */

type ConfirmOpts = { title: string; message?: string; confirm: string; cancel?: string; destructive?: boolean };

export function useConfirm() {
  const [state, setState] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const ask = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setState({ ...o, resolve })), []);
  const node = state ? (
    <ActionSheet
      {...state}
      onDone={(v) => {
        state.resolve(v);
        setState(null);
      }}
    />
  ) : null;
  return [ask, node] as const;
}

function ActionSheet({ title, message, confirm, cancel = 'Batal', destructive, onDone }: ConfirmOpts & { onDone: (v: boolean) => void }) {
  useLayer(() => onDone(false));
  const tone = destructive ? 'text-ios-red-text' : 'text-accent-text';
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-2 pb-[max(env(safe-area-inset-bottom),8px)] md:items-center" role="alertdialog" aria-modal="true" aria-label={title} {...stop}>
      <div className="absolute inset-0 bg-black/35 animate-[fade-in_.2s]" onClick={() => onDone(false)} />
      {/* iPhone: action sheet dari bawah */}
      <div className="relative w-full max-w-[420px] space-y-2 animate-[sheet-up_.32s_cubic-bezier(.32,.72,0,1)] md:hidden">
        <div className="overflow-hidden rounded-[14px] bg-[var(--menu)] text-center backdrop-blur-xl">
          <div className="px-4 py-3.5">
            <p className="t-foot font-semibold text-label2">{title}</p>
            {message && <p className="t-foot mt-0.5 text-label2">{message}</p>}
          </div>
          <button type="button" onClick={() => onDone(true)} className={cx('t-title3 h-[57px] w-full border-t-[0.5px] border-sep !font-normal active:bg-fill', tone)}>
            {confirm}
          </button>
        </div>
        <button type="button" autoFocus onClick={() => onDone(false)} className="t-title3 h-[57px] w-full rounded-[14px] bg-[var(--card-elev)] text-accent-text active:bg-fill">
          {cancel}
        </button>
      </div>
      {/* iPad / desktop: alert di tengah */}
      <div className="relative hidden w-[300px] overflow-hidden rounded-[14px] bg-[var(--menu)] text-center backdrop-blur-xl animate-[pop-in_.2s_ease-out] md:block">
        <div className="px-4 pt-5 pb-4">
          <p className="t-headline text-label">{title}</p>
          {message && <p className="t-foot mt-1 text-label">{message}</p>}
        </div>
        <div className="grid grid-cols-2 border-t-[0.5px] border-sep">
          <button type="button" autoFocus onClick={() => onDone(false)} className="t-body h-11 border-r-[0.5px] border-sep text-accent-text hover:bg-fill focus-visible:bg-fill focus-visible:outline-none">
            {cancel}
          </button>
          <button type="button" onClick={() => onDone(true)} className={cx('t-body h-11 font-semibold hover:bg-fill focus-visible:bg-fill focus-visible:outline-none', tone)}>
            {confirm}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ================================================================ lain-lain */

export function Spinner({ className }: { className?: string }) {
  return <span role="status" aria-label="Memuat" className={cx('inline-block h-5 w-5 animate-spin rounded-full border-2 border-label3 border-t-label2', className)} />;
}

export function Empty({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      {icon && <div className="mb-3 text-label3">{icon}</div>}
      <p className="t-headline text-label2">{title}</p>
      {children && <div className="t-sub mt-1 text-label2">{children}</div>}
    </div>
  );
}

export function useScrolled(px = 30) {
  const [s, set] = useState(false);
  useEffect(() => {
    const f = () => set(window.scrollY > px);
    f();
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, [px]);
  return s;
}
