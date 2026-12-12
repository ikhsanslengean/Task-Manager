import { useCallback, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CircleUserRound, Columns3, LayoutGrid, ListChecks, LogOut, NotebookPen, Plus, PlusCircle, RefreshCw, SquarePen } from 'lucide-react';
import { AuthError, DEMO_MODE, pinStore, type Workspace } from './api';
import { useTasks } from './hooks';
import { fmtDateLong, isActive, todayStr } from './lib';
import { PinScreen } from './components/PinScreen';
import { HomeView } from './components/HomeView';
import { TasksView, type Preset } from './components/TasksView';
import { Board } from './components/Board';
import { NotesView } from './components/NotesView';
import { TaskSheet } from './components/TaskSheet';
import { HeaderSummary } from './components/HeaderSummary';
import { TasksInsight } from './components/TasksInsight';
import { Logo } from './components/Logo';
import { Button, Menu, Segmented, Spinner, cx, useMedia, useScrolled } from './components/ui';
import { ThemeSwitch } from './components/ThemeSwitch';
import { setThemePref, THEME_LABEL, useThemePref, type ThemePref } from './theme';

type View = 'home' | 'tasks' | 'board' | 'notes';
const NAV: { id: View; label: string; icon: typeof LayoutGrid; color: string; workOnly?: boolean }[] = [
  { id: 'home', label: 'Home', icon: LayoutGrid, color: 'var(--blue)' },
  { id: 'tasks', label: 'Tasks', icon: ListChecks, color: 'var(--orange)' },
  { id: 'board', label: 'Board', icon: Columns3, color: 'var(--indigo)' },
  { id: 'notes', label: 'Catatan', icon: NotebookPen, color: 'var(--yellow)', workOnly: true },
];
const TITLE: Record<View, string> = { home: 'Home', tasks: 'Tasks', board: 'Board', notes: 'Catatan issue' };
const WS_OPTIONS = ['work', 'personal'] as const;
const wsLabel = (w: Workspace) => (w === 'work' ? 'Work' : 'Personal');

function readHash(): { view: View; ws: Workspace } {
  const [v, w] = location.hash.replace('#', '').split('/');
  const ws: Workspace = w === 'personal' || w === 'work' ? w : localStorage.getItem('tf_ws') === 'personal' ? 'personal' : 'work';
  const view = (NAV.some((n) => n.id === v) ? v : 'home') as View;
  return { view: view === 'notes' && ws === 'personal' ? 'home' : view, ws };
}

function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: 'numeric', hour12: false }).format(new Date()));
  return hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam';
}

export default function App() {
  const [authed, setAuthed] = useState(!!pinStore.get());
  if (!authed) return <PinScreen onOk={() => setAuthed(true)} />;
  return <Main onLogout={() => setAuthed(false)} />;
}

function Main({ onLogout }: { onLogout: () => void }) {
  const [{ view, ws }, setRoute] = useState(readHash);
  const [preset, setPreset] = useState<{ p?: Preset; k: number }>({ k: 0 });
  const [sheet, setSheet] = useState<{ id: string | null } | null>(null);
  const [newNote, setNewNote] = useState(false);
  const qc = useQueryClient();
  const { data: tasks, error, isLoading, isFetching, refetch } = useTasks();
  const scrolled = useScrolled(44);
  const theme = useThemePref();

  const go = useCallback(
    (v: View, w: Workspace = ws, p?: Preset) => {
      const next = v === 'notes' && w === 'personal' ? 'home' : v;
      localStorage.setItem('tf_ws', w);
      history.replaceState(null, '', `#${next}/${w}`);
      setRoute({ view: next, ws: w });
      setPreset((x) => ({ p, k: x.k + 1 }));
      setSheet(null);
      window.scrollTo(0, 0);
    },
    [ws]
  );

  // Detail task milik halaman yang membukanya; tutup saat pindah halaman (termasuk lewat tombol Back).
  useEffect(() => setSheet(null), [view]);

  useEffect(() => {
    const onHash = () => setRoute(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const add = useCallback(() => (view === 'notes' ? setNewNote(true) : setSheet({ id: null })), [view]);

  // Pintasan keyboard: N = baru
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'n' && !document.querySelector('[role=dialog],[role=menu],[role=alertdialog]')) {
        e.preventDefault();
        add();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [add]);

  const logout = useCallback(() => {
    pinStore.clear();
    qc.clear();
    onLogout();
  }, [qc, onLogout]);

  useEffect(() => {
    if (error instanceof AuthError) logout();
  }, [error, logout]);

  const nav = NAV.filter((n) => !n.workOnly || ws === 'work');
  const activeCount = tasks?.filter((t) => t.workspace === ws && isActive(t)).length;
  const addLabel = view === 'notes' ? 'Catatan baru' : 'Task baru';
  const AddIcon = view === 'notes' ? SquarePen : Plus;
  const bigTitle = view === 'home' ? greeting() : TITLE[view];
  // Layar lebar: pencarian naik ke baris judul (>=1024px); Tasks dan Catatan punya panel kanan (>=1280px)
  const lg = useMedia('(min-width: 1024px)');
  const wide = useMedia('(min-width: 1280px)');
  const panel = wide && (view === 'tasks' || view === 'notes');
  const taskPanel = wide && view === 'tasks';
  const [titleSlot, setTitleSlot] = useState<HTMLDivElement | null>(null);
  const [panelSlot, setPanelSlot] = useState<HTMLElement | null>(null);

  return (
    <div data-ws={ws} className="relative min-h-dvh text-label">
      <div className="aurora" aria-hidden="true">
        <span />
      </div>
      {/* ------------------------------------------------ sidebar (iPad / desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col glass bg-[var(--sidebar)] lg:flex">
        <div className="flex items-center gap-3 px-4 pt-6 pb-5">
          <Logo size={44} />
          <div className="min-w-0">
            <p className="font-display text-[20px] leading-6 font-extrabold tracking-[-0.02em] whitespace-nowrap text-label">Task <span className="brand-grad">Manager</span></p>
            {/* Tagline dua baris: satu baris tidak muat di lebar sidebar */}
            <p className="t-caption mt-1 leading-[15px] text-label2">
              Organized work,
              <br />
              measured results
              {DEMO_MODE && <span className="t-caption2 ml-1.5 inline-block rounded-[5px] bg-ios-orange/20 px-1.5 py-px align-[1px] font-semibold text-ios-orange-text">DEMO</span>}
            </p>
          </div>
        </div>
        <div className="px-3">
          <Segmented tone="accent" label="Workspace" value={ws} options={WS_OPTIONS} onChange={(w) => go(view, w)} render={wsLabel} />
        </div>
        <nav className="mt-4 flex-1 space-y-0.5 px-2.5" aria-label="Menu">
          {nav.map((n) => {
            const active = view === n.id;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => go(n.id)}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'group flex w-full items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-[15px] transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                  active ? 'bg-accent-grad glow font-medium text-white' : 'text-label hover:bg-fill'
                )}
              >
                <span className={cx('nav-badge flex h-[26px] w-[26px] items-center justify-center rounded-[7px] text-white', active && 'is-active')} style={{ '--c': n.color } as React.CSSProperties}>
                  <n.icon size={15} strokeWidth={2.2} className="drop-shadow-[0_1px_1px_rgba(0,0,0,0.25)]" />
                </span>
                <span className="flex-1 text-left">{n.label}</span>
                {n.id === 'tasks' && activeCount !== undefined && <span className={cx('tabular-nums', active ? 'text-white/85' : 'text-label2')}>{activeCount}</span>}
              </button>
            );
          })}
        </nav>
        <ThemeSwitch className="pb-2.5" />
        <div className="space-y-0.5 border-t-[0.5px] border-sep p-2.5">
          <button type="button" onClick={add} className="flex w-full items-center gap-2.5 rounded-[8px] px-2 py-2 text-[15px] font-medium text-accent-text hover:bg-fill" title={`${addLabel} (N)`}>
            {view === 'notes' ? <SquarePen size={21} className="ml-0.5" /> : <PlusCircle size={22} />} {addLabel}
          </button>
          <button type="button" onClick={logout} className="flex w-full items-center gap-2.5 rounded-[8px] px-2 py-2 text-[15px] text-label2 hover:bg-fill hover:text-label">
            <LogOut size={20} className="ml-0.5" /> Keluar
          </button>
        </div>
      </aside>

      <div className="relative z-[1] pb-[calc(env(safe-area-inset-bottom)+96px)] lg:pb-12 lg:pl-[264px]">
        {/* ------------------------------------------------ navigation bar */}
        <header
          className={cx(
            'pointer-events-none sticky top-0 z-30 pt-[env(safe-area-inset-top)] transition-[background-color,border-color] duration-200 lg:hidden',
            scrolled ? 'material border-b-[0.5px] border-sep' : 'border-b-[0.5px] border-transparent bg-transparent'
          )}
        >
          <div className="mx-auto grid h-11 max-w-3xl grid-cols-[1fr_auto_1fr] items-center px-2">
            <span />
            <p className={cx('t-headline transition-opacity duration-200', scrolled ? 'opacity-100' : 'opacity-0')} aria-hidden={!scrolled}>
              {TITLE[view]}
            </p>
            <div className="flex items-center gap-1 justify-self-end">
              {isFetching && !isLoading && <Spinner className="h-4 w-4" />}
              <button type="button" onClick={() => refetch()} aria-label="Muat ulang" title="Muat ulang" className="hidden h-11 w-11 items-center justify-center text-accent-text hover:opacity-70 lg:flex">
                <RefreshCw size={19} />
              </button>
            </div>
          </div>
        </header>

        <main
          className={cx(
            'mx-auto max-w-3xl px-4 lg:max-w-none lg:px-8',
            panel && 'grid grid-cols-[minmax(0,1fr)_400px] items-start gap-8 2xl:grid-cols-[minmax(0,1fr)_460px]'
          )}
        >
          <div className="min-w-0">
          {/* Large title */}
          {/* iPhone/iPad: judul besar naik ke baris navigasi (baris akun lama dihapus) */}
          <div className="-mt-9 pb-5 max-lg:pb-2.5 lg:mt-0 lg:pt-7">
            {view === 'home' && <p className="t-sub font-semibold text-label2">{fmtDateLong(todayStr())}</p>}
            <div className="flex items-center gap-2 lg:gap-6">
              <h1 className="t-large text-grad min-w-0 flex-1 truncate pb-0.5 lg:flex-none">{bigTitle}</h1>
              {/* Desktop: pencarian dan filter halaman pindah ke sini (diisi TasksView/NotesView lewat portal) */}
              <div ref={setTitleSlot} className="hidden min-w-0 flex-1 lg:block" />
              <div className="ml-auto hidden shrink-0 items-center gap-1 lg:flex">
                {isFetching && !isLoading && <Spinner className="h-4 w-4" />}
                <button type="button" onClick={() => refetch()} aria-label="Muat ulang" title="Muat ulang" className="flex h-9 w-9 items-center justify-center rounded-full text-accent-text hover:bg-fill">
                  <RefreshCw size={18} />
                </button>
              </div>
              <div className="flex shrink-0 items-center gap-2 lg:hidden">
                <HeaderSummary view={view} tasks={tasks} workspace={ws} onFilter={(p) => go('tasks', ws, p)} />
                <Menu
                  label="Akun"
                  className="glass flex h-9 w-9 items-center justify-center rounded-full text-accent-text"
                  items={[
                    ...(DEMO_MODE ? [{ section: 'Mode demo: data contoh di browser ini' }] : []),
                    { label: 'Muat ulang', icon: <RefreshCw size={17} />, onSelect: () => refetch() },
                    { section: 'Tampilan' },
                    ...(['dark', 'light', 'system'] as ThemePref[]).map((v) => ({ label: THEME_LABEL[v], checked: theme === v, onSelect: () => setThemePref(v) })),
                    'sep' as const,
                    { label: 'Keluar', icon: <LogOut size={17} />, destructive: true, onSelect: logout },
                  ]}
                >
                  <CircleUserRound size={21} strokeWidth={1.9} />
                </Menu>
              </div>
            </div>
            <Segmented className="mt-2 lg:hidden" tone="accent" label="Workspace" value={ws} options={WS_OPTIONS} onChange={(w) => go(view, w)} render={wsLabel} />
          </div>

          {isLoading && view !== 'notes' && (
            <div className="flex justify-center p-16">
              <Spinner />
            </div>
          )}
          {error && !(error instanceof AuthError) && (
            <div className="t-sub mb-5 flex items-center gap-3 rounded-[12px] bg-ios-red/12 p-3 pl-4 text-ios-red-text">
              <span className="flex-1">
                Data belum termuat. Cek koneksi internet, lalu coba lagi.
                <span className="t-foot mt-0.5 block opacity-70">{(error as Error).message}</span>
              </span>
              <Button variant="tinted" size="sm" onClick={() => refetch()}>
                Coba lagi
              </Button>
            </div>
          )}

          {tasks && view === 'home' && <HomeView tasks={tasks} workspace={ws} onOpen={(id) => setSheet({ id })} onFilter={(p) => go('tasks', ws, p)} />}
          {tasks && view === 'tasks' && (
            <TasksView
              key={`${ws}-${preset.k}`}
              tasks={tasks}
              workspace={ws}
              preset={preset.p}
              onOpen={(id) => setSheet({ id })}
              selectedId={taskPanel ? sheet?.id : undefined}
              titleSlot={lg ? titleSlot : null}
            />
          )}
          {tasks && view === 'board' && <Board tasks={tasks} workspace={ws} onOpen={(id) => setSheet({ id })} />}
          {view === 'notes' && <NotesView creating={newNote} onCreated={() => setNewNote(false)} titleSlot={lg ? titleSlot : null} panelSlot={panel ? panelSlot : null} />}
          </div>

          {/* Panel kanan (>=1280px): detail task/catatan, atau ringkasan kalau belum ada yang dipilih */}
          {panel && (
            <aside className="sticky top-6 mt-7 min-w-0" ref={view === 'notes' ? setPanelSlot : undefined}>
              {taskPanel &&
                (sheet ? (
                  <TaskSheet
                    inline
                    key={sheet.id ?? 'new'}
                    id={sheet.id}
                    workspace={ws}
                    fallback={sheet.id ? tasks?.find((t) => t.id === sheet.id) : undefined}
                    onClose={() => setSheet(null)}
                  />
                ) : (
                  tasks && <TasksInsight tasks={tasks} workspace={ws} onOpen={(id) => setSheet({ id })} onFilter={(p) => go('tasks', ws, p)} />
                ))}
            </aside>
          )}
        </main>
      </div>

      {/* ------------------------------------------------ tab bar (iPhone) */}
      {/* Tab bar mengambang + tombol buat baru di sebelahnya, mudah dijangkau jempol */}
      <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+10px)] z-30 mx-auto flex max-w-md items-center gap-2.5 lg:hidden">
        <nav className="glass min-w-0 flex-1 rounded-[28px]" aria-label="Menu">
          <div className="flex p-1.5">
          {nav.map((n) => {
            const active = view === n.id;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => go(n.id)}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[22px] text-[11px] font-semibold tracking-[0.01em] transition-colors',
                  active ? 'bg-accent/15 text-accent-text' : 'text-label2'
                )}
              >
                <n.icon size={23} strokeWidth={active ? 2.2 : 1.75} />
                {n.label}
              </button>
            );
          })}
        </div>
      </nav>
        <button
          type="button"
          onClick={add}
          aria-label={addLabel}
          className="flex h-[64px] w-[64px] shrink-0 items-center justify-center rounded-full bg-accent-grad glow text-white transition hover:brightness-110 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <AddIcon size={view === 'notes' ? 25 : 28} strokeWidth={2.2} />
        </button>
      </div>

      {sheet && !taskPanel && (
        <TaskSheet
          key={sheet.id ?? 'new'}
          id={sheet.id}
          workspace={ws}
          fallback={sheet.id ? tasks?.find((t) => t.id === sheet.id) : undefined}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  );
}
