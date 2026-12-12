import { Monitor, Moon, Sun } from 'lucide-react';
import { setThemePref, THEME_LABEL, useThemePref, type ThemePref } from '../theme';
import { cx } from './ui';

const OPTIONS: { v: ThemePref; icon: typeof Moon }[] = [
  { v: 'dark', icon: Moon },
  { v: 'light', icon: Sun },
  { v: 'system', icon: Monitor },
];

/** Sidebar desktop: pilihan tema dalam tiga ikon (Gelap / Terang / Ikuti sistem). */
export function ThemeSwitch({ className }: { className?: string }) {
  const pref = useThemePref();
  return (
    <div className={cx('flex items-center gap-2 px-2', className)}>
      <span className="t-foot flex-1 text-label2">Tampilan</span>
      <div role="radiogroup" aria-label="Tampilan" className="flex rounded-[9px] bg-fill p-[2px]">
        {OPTIONS.map(({ v, icon: Icon }) => {
          const on = pref === v;
          return (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={THEME_LABEL[v]}
              title={THEME_LABEL[v]}
              onClick={() => setThemePref(v)}
              className={cx(
                'flex h-7 w-8 items-center justify-center rounded-[7px] transition-[background-color,color,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-accent',
                on ? 'bg-[var(--card-elev)] text-accent-text shadow-[0_1px_3px_rgba(0,0,0,.18)]' : 'text-label2 hover:text-label'
              )}
            >
              <Icon size={15} strokeWidth={2.1} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
