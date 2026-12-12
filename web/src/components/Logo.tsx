import { useId } from 'react';
import { cx } from './ui';

/**
 * Logo Task Manager: grid 2×2 (keteraturan), satu kotak bercentang (task selesai),
 * satu kilau (isi otomatis AI). Gradien ikut warna workspace (--accent → --accent2).
 */
export function Logo({ size = 44, className }: { size?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  const g = `logo-g-${id}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden
      className={cx('shrink-0 drop-shadow-[0_4px_12px_color-mix(in_srgb,var(--accent)_45%,transparent)]', className)}
    >
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--accent)' }} />
          <stop offset="1" style={{ stopColor: 'var(--accent2)' }} />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="13" fill={`url(#${g})`} />
      <path d="M0 13A13 13 0 0 1 13 0h22a13 13 0 0 1 13 13v3H0z" fill="#fff" opacity=".12" />
      <rect x="10" y="10" width="12" height="12" rx="3.5" fill="#fff" />
      <path d="M13 16.2l2 2 3.8-4" fill="none" stroke={`url(#${g})`} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="26" y="10" width="12" height="12" rx="3.5" fill="#fff" opacity=".55" />
      <rect x="10" y="26" width="12" height="12" rx="3.5" fill="#fff" opacity=".55" />
      <path d="M32 26c.5 3.6 2.4 5.5 6 6-3.6.5-5.5 2.4-6 6-.5-3.6-2.4-5.5-6-6 3.6-.5 5.5-2.4 6-6z" fill="#fff" className="logo-spark" />
    </svg>
  );
}
