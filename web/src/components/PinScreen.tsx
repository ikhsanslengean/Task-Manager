import { useCallback, useEffect, useState } from 'react';
import { Delete } from 'lucide-react';
import { api, AuthError, DEMO_MODE, pinStore } from '../api';
import { Logo } from './Logo';
import { Button, cx } from './ui';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
const LETTERS: Record<string, string> = { '2': 'ABC', '3': 'DEF', '4': 'GHI', '5': 'JKL', '6': 'MNO', '7': 'PQRS', '8': 'TUV', '9': 'WXYZ' };

/** Layar kode sandi ala iPhone. Keyboard fisik juga bisa dipakai. */
export function PinScreen({ onOk }: { onOk: () => void }) {
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);

  const add = useCallback((d: string) => {
    setErr('');
    setPin((p) => (p.length < 12 ? p + d : p));
  }, []);
  const back = useCallback(() => setPin((p) => p.slice(0, -1)), []);

  const submit = useCallback(async () => {
    if (!pin || busy) return;
    setBusy(true);
    setErr('');
    pinStore.set(pin);
    try {
      await api.ping(); // server tetap memeriksa PIN untuk action ini
      onOk();
    } catch (er) {
      pinStore.clear();
      setErr(er instanceof AuthError ? er.message : 'Tidak bisa terhubung. Cek koneksi internet, lalu coba lagi.');
      setShake(true);
      navigator.vibrate?.([30, 40, 30]);
      window.setTimeout(() => setShake(false), 500);
      setPin('');
      setBusy(false);
    }
  }, [pin, busy, onOk]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) add(e.key);
      else if (e.key === 'Backspace') back();
      else if (e.key === 'Enter') submit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [add, back, submit]);

  const dots = Math.max(4, pin.length);

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center px-6 py-10 text-label [&>*:not(.aurora)]:relative">
      <div className="aurora" aria-hidden="true">
        <span />
      </div>
      <Logo size={68} />
      <h1 className="mt-4 font-display text-[26px] font-extrabold tracking-[-0.02em]">Task <span className="brand-grad">Manager</span></h1>
      <p className="t-sub mt-1 text-label2">{DEMO_MODE ? 'Mode demo: masukkan PIN apa saja' : 'Masukkan PIN'}</p>

      <div role="status" aria-label={`${pin.length} digit dimasukkan`} className={cx('mt-7 flex h-4 items-center gap-4', shake && 'animate-[shake_.45s]')}>
        {Array.from({ length: dots }).map((_, i) => (
          <span key={i} className={cx('h-[13px] w-[13px] rounded-full border-[1.5px] border-label transition-colors', i < pin.length && 'bg-label')} />
        ))}
      </div>
      <p className="t-foot mt-3 min-h-5 max-w-xs text-center text-ios-red-text" aria-live="assertive">
        {err}
      </p>

      <div className="mt-3 grid grid-cols-3 gap-x-6 gap-y-4">
        {KEYS.map((d) => (
          <Key key={d} d={d} onPress={add} />
        ))}
        <span />
        <Key d="0" onPress={add} />
        <button
          type="button"
          aria-label="Hapus digit"
          onClick={back}
          disabled={!pin}
          className="flex h-[78px] w-[78px] items-center justify-center rounded-full text-label transition active:bg-fill disabled:opacity-0"
        >
          <Delete size={26} strokeWidth={1.75} />
        </button>
      </div>

      <Button size="lg" className="mt-8 w-[270px] max-w-full" disabled={!pin || busy} onClick={submit}>
        {busy ? 'Memeriksa…' : 'Masuk'}
      </Button>
    </main>
  );
}

function Key({ d, onPress }: { d: string; onPress: (d: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onPress(d)}
      aria-label={d}
      className="flex h-[78px] w-[78px] flex-col items-center justify-center relative rounded-full glass text-label transition-colors duration-75 active:bg-accent/30 focus-visible:outline-2 focus-visible:outline-accent"
    >
      <span className="text-[34px] leading-none font-normal">{d}</span>
      <span className="mt-0.5 h-3 text-[10px] font-semibold tracking-[0.15em] text-label2">{LETTERS[d] || ''}</span>
    </button>
  );
}
