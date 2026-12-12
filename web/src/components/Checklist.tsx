import { useEffect, useRef } from 'react';
import { Check, ListChecks, Plus, X } from 'lucide-react';
import type { CheckItem } from '../lib';
import { cx } from './ui';

/**
 * Daftar checklist di detail task. Enter menambah item di bawahnya,
 * Backspace pada item kosong menghapusnya. Centang memanggil onToggle
 * (task yang sudah ada langsung tersimpan), ubah teks memanggil onChange.
 */
export function ChecklistEditor({
  items,
  onChange,
  onToggle,
  autoFocusLast = false,
}: {
  items: CheckItem[];
  onChange: (items: CheckItem[]) => void;
  onToggle: (items: CheckItem[]) => void;
  autoFocusLast?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const focusAt = useRef<number | null>(autoFocusLast ? items.length - 1 : null);

  useEffect(() => {
    if (focusAt.current === null) return;
    const el = refs.current[focusAt.current];
    focusAt.current = null;
    el?.focus();
  });

  const counted = items.filter((i) => i.text.trim());
  const done = counted.filter((i) => i.done).length;
  const pct = counted.length ? (done / counted.length) * 100 : 0;

  const update = (i: number, patch: Partial<CheckItem>) => items.map((it, k) => (k === i ? { ...it, ...patch } : it));

  function insertAfter(i: number) {
    focusAt.current = i + 1;
    onChange([...items.slice(0, i + 1), { done: false, text: '' }, ...items.slice(i + 1)]);
  }

  function remove(i: number) {
    focusAt.current = Math.max(0, i - 1);
    onChange(items.filter((_, k) => k !== i));
  }

  return (
    <div className="border-t-[0.5px] border-sep pt-2.5 pb-1">
      <div className="t-foot mb-1 flex items-center gap-2 text-label2">
        <ListChecks size={14} strokeWidth={2.2} aria-hidden />
        <span className="font-medium">Checklist</span>
        <span className="tabular-nums">
          {done}/{counted.length}
        </span>
        <span className="ml-1 h-1 flex-1 overflow-hidden rounded-full bg-fill" aria-hidden>
          <span className="block h-full rounded-full bg-ios-green transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </span>
      </div>

      <ul>
        {items.map((it, i) => (
          <li key={i} className="group/item flex items-center gap-2.5 py-1">
            <button
              type="button"
              role="checkbox"
              aria-checked={it.done}
              aria-label={it.done ? `Batal centang: ${it.text || 'item'}` : `Centang: ${it.text || 'item'}`}
              onClick={() => onToggle(update(i, { done: !it.done }))}
              className={cx(
                'relative flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-[6px] border-[1.5px] after:absolute after:-inset-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                it.done ? 'border-ios-green bg-ios-green text-white' : 'border-label3 hover:border-label2'
              )}
            >
              {it.done && <Check size={13} strokeWidth={3} className="motion-safe:animate-[check-pop_.25s_ease-out]" />}
            </button>
            <input
              ref={(el) => {
                refs.current[i] = el;
              }}
              value={it.text}
              aria-label={`Item checklist ${i + 1}`}
              placeholder="Item checklist"
              onChange={(e) => onChange(update(i, { text: e.target.value }))}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  insertAfter(i);
                } else if (e.key === 'Backspace' && !it.text) {
                  e.preventDefault();
                  remove(i);
                }
              }}
              className={cx(
                'min-w-0 flex-1 bg-transparent py-0.5 text-[14px] leading-5 outline-none placeholder:text-label3',
                it.done ? 'text-label2 line-through decoration-label3' : 'text-label'
              )}
            />
            <button
              type="button"
              aria-label={`Hapus item: ${it.text || 'kosong'}`}
              onClick={() => remove(i)}
              className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-label3 after:absolute after:-inset-2 transition hover:bg-fill hover:text-label2 focus-visible:opacity-100 lg:opacity-0 lg:group-hover/item:opacity-100"
            >
              <X size={14} strokeWidth={2.4} />
            </button>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={() => insertAfter(items.length - 1)}
        className="t-foot mt-0.5 flex items-center gap-2.5 py-1.5 font-medium text-accent-text hover:opacity-80"
      >
        <Plus size={16} strokeWidth={2.4} className="mx-0.5" /> Tambah item
      </button>
    </div>
  );
}
