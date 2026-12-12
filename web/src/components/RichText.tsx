import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { cx, inputCls } from './ui';

/**
 * Menampilkan deskripsi/catatan dengan format sederhana yang dipakai TaskFlow lama:
 *   "• teks" / "- teks"  -> poin
 *   "> teks"             -> catatan
 *   "1. teks"            -> nomor
 * Baris lain tampil apa adanya (emoji ✅ ❌ tetap).
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  if (!text.trim()) return null;
  const lines = text.replace(/\r/g, '').split('\n');
  return (
    <div className={cx('t-body lg:t-sub space-y-1 text-label [overflow-wrap:anywhere]', className)}>
      {lines.map((raw, i) => {
        const line = raw.trimEnd();
        if (!line.trim()) return <div key={i} className="h-2" />;
        const bullet = line.match(/^\s*[•\-*]+\s*(.*)$/);
        if (bullet && bullet[1]) {
          return (
            <div key={i} className="flex gap-2.5 pl-1">
              <span className="mt-[0.6em] h-[5px] w-[5px] shrink-0 rounded-full bg-label2" />
              <span>{bullet[1]}</span>
            </div>
          );
        }
        const note = line.match(/^\s*>\s*(.*)$/);
        if (note) {
          return (
            <div key={i} className="rounded-r-md border-l-[3px] border-accent bg-accent/10 py-1 pr-2 pl-3 text-label2">
              {note[1]}
            </div>
          );
        }
        const num = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
        if (num) {
          return (
            <div key={i} className="flex gap-2 pl-1">
              <span className="w-5 shrink-0 text-right text-label2 tabular-nums">{num[1]}.</span>
              <span>{num[2]}</span>
            </div>
          );
        }
        return <p key={i}>{line}</p>;
      })}
    </div>
  );
}

const MARKERS = [
  { label: '• Poin', prefix: '• ' },
  { label: '- Dash', prefix: '- ' },
  { label: '> Catatan', prefix: '> ' },
];

/** Textarea yang tumbuh mengikuti isi, dengan tombol poin seperti form lama. Enter melanjutkan jenis poin yang sama. */
export function DescriptionEditor({
  value,
  onChange,
  minRows = 3,
  placeholder,
  label = 'Deskripsi',
  extra,
}: {
  value: string;
  onChange: (v: string) => void;
  minRows?: number;
  placeholder?: string;
  label?: string;
  /** Tombol tambahan di baris format (mis. "Checklist"). */
  extra?: ReactNode;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Tinggi mengikuti isi, termasuk baris yang terlipat karena kalimat panjang, supaya semua teks terlihat.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight + 2}px`;
    };
    fit();
    // Hitung ulang hanya saat lebar berubah (mis. panel/jendela diubah ukurannya)
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === w) return;
      w = el.clientWidth;
      fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [value]);

  function applyMarker(prefix: string) {
    const el = ref.current;
    if (!el) return;
    const start = value.lastIndexOf('\n', el.selectionStart - 1) + 1;
    let end = value.indexOf('\n', el.selectionEnd);
    if (end < 0) end = value.length;
    const block = value
      .slice(start, end)
      .split('\n')
      .map((l) => prefix + l.replace(/^\s*([•\-]|>)\s*/, ''))
      .join('\n');
    onChange(value.slice(0, start) + block + value.slice(end));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + block.length, start + block.length);
    });
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    const el = e.currentTarget;
    const lineStart = value.lastIndexOf('\n', el.selectionStart - 1) + 1;
    const m = value.slice(lineStart, el.selectionStart).match(/^(• |- |> )(.*)$/);
    if (!m) return;
    e.preventDefault();
    if (!m[2].trim()) {
      // Poin kosong + Enter: hentikan daftar
      onChange(value.slice(0, lineStart) + value.slice(el.selectionStart));
      requestAnimationFrame(() => el.setSelectionRange(lineStart, lineStart));
      return;
    }
    const insert = '\n' + m[1];
    const pos = el.selectionStart;
    onChange(value.slice(0, pos) + insert + value.slice(el.selectionEnd));
    requestAnimationFrame(() => el.setSelectionRange(pos + insert.length, pos + insert.length));
  }

  return (
    <div>
      <textarea
        ref={ref}
        rows={minRows}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        className={cx(inputCls, 'block resize-none overflow-hidden py-[11px] text-[14px] leading-5 lg:text-[14px] lg:leading-5')}
      />
      <div className="flex gap-1.5 pb-2.5" aria-label="Sisipkan format">
        {MARKERS.map((m) => (
          <button
            key={m.label}
            type="button"
            onClick={() => applyMarker(m.prefix)}
            className="t-foot relative rounded-full bg-fill px-2.5 py-1 font-medium text-label2 transition hover:text-label active:opacity-60 after:absolute after:-inset-y-2 after:inset-x-0"
          >
            {m.label}
          </button>
        ))}
        {extra}
      </div>
    </div>
  );
}
