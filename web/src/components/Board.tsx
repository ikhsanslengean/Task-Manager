import { useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { ListChecks } from 'lucide-react';
import { STATUSES, type Status, type Task, type Workspace } from '../api';
import { useSetStatus } from '../hooks';
import { byUrgency, checklistProgress, firstLine } from '../lib';
import { DueText, PriorityMark, STATUS_TONE, STATUS_VAR, cx } from './ui';

/** Tampilan kolom ala Reminders: seret kartu untuk mengubah status. */
export function Board({ tasks, workspace, onOpen }: { tasks: Task[]; workspace: Workspace; onOpen: (id: string) => void }) {
  const setStatus = useSetStatus();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), // klik biasa tetap membuka detail
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }), // di HP: tahan sebentar, gulir tetap normal
    useSensor(KeyboardSensor)
  );
  const scoped = tasks.filter((t) => t.workspace === workspace);

  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const id = String(e.active.id);
    const to = e.over?.id as Status | undefined;
    const t = scoped.find((x) => x.id === id);
    if (t && to && t.status !== to) setStatus.mutate({ id, status: to });
  }

  function onScroll() {
    const el = scroller.current;
    const col = el?.firstElementChild as HTMLElement | null;
    if (el && col) setPage(Math.round(el.scrollLeft / (col.offsetWidth + 12)));
  }

  const active = scoped.find((t) => t.id === activeId);

  return (
    <DndContext sensors={sensors} onDragStart={(e) => setActiveId(String(e.active.id))} onDragCancel={() => setActiveId(null)} onDragEnd={onDragEnd}>
      <p className="t-foot mb-3 text-label2">Seret kartu ke kolom lain untuk mengubah status. Di iPhone, tahan kartu sebentar lalu seret.</p>
      <div
        ref={scroller}
        onScroll={onScroll}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0"
      >
        {STATUSES.map((s) => (
          <Column key={s} status={s} tasks={columnTasks(scoped, s)} onOpen={onOpen} />
        ))}
      </div>
      <div className="mt-2 flex justify-center gap-2 lg:hidden" aria-hidden>
        {STATUSES.map((s, i) => (
          <span key={s} className={cx('h-[7px] w-[7px] rounded-full transition-colors', i === page ? 'bg-label' : 'bg-label3')} />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {active ? (
          <div className="w-72 scale-105 rotate-1">
            <CardBody t={active} lifted />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function columnTasks(tasks: Task[], s: Status): Task[] {
  const col = tasks.filter((t) => t.status === s);
  if (s !== 'Done') return col.sort(byUrgency);
  // Kolom Done: 14 hari terakhir, terbaru di atas
  const cutoff = new Date(Date.now() - 14 * 86400000).toISOString();
  return col
    .filter((t) => (t.done_at || t.updated_at) >= cutoff)
    .sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''))
    .slice(0, 30);
}

function Column({ status, tasks, onOpen }: { status: Status; tasks: Task[]; onOpen: (id: string) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      aria-label={status}
      style={{
        background: `linear-gradient(180deg, color-mix(in srgb, ${STATUS_VAR[status]} 16%, transparent), color-mix(in srgb, ${STATUS_VAR[status]} 4%, transparent) 60%)`,
        boxShadow: `inset 0 0 0 0.5px color-mix(in srgb, ${STATUS_VAR[status]} 35%, transparent)${isOver ? `, 0 0 0 2px ${STATUS_VAR[status]}, 0 0 24px color-mix(in srgb, ${STATUS_VAR[status]} 40%, transparent)` : ''}`,
      }}
      className="flex w-[84vw] max-w-80 shrink-0 snap-start flex-col self-start rounded-[18px] p-2 transition-shadow sm:w-72 lg:w-auto lg:max-w-none"
    >
      <header className="flex items-center gap-2 px-2 pt-1 pb-2.5">
        <span className={cx('h-2.5 w-2.5 rounded-full', STATUS_TONE[status].dot)} style={{ boxShadow: `0 0 8px ${STATUS_VAR[status]}` }} />
        <h2 className="t-headline lg:t-sub">{status}</h2>
        {status === 'Done' && <span className="t-caption text-label2">14 hari terakhir</span>}
        <span className="t-sub ml-auto text-label2 tabular-nums">{tasks.length}</span>
      </header>
      <div className="flex min-h-28 flex-col gap-2">
        {tasks.map((t) => (
          <DraggableCard key={t.id} t={t} onOpen={onOpen} />
        ))}
        {!tasks.length && <p className="t-foot rounded-[10px] border border-dashed border-label3 px-2 py-8 text-center text-label2">Kosong</p>}
      </div>
    </section>
  );
}

function DraggableCard({ t, onOpen }: { t: Task; onOpen: (id: string) => void }) {
  const pending = t.id.startsWith('tmp-');
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: t.id, disabled: pending });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={() => !pending && onOpen(t.id)}
      className={cx(
        'touch-manipulation rounded-[10px] select-none [-webkit-touch-callout:none] focus-visible:outline-2 focus-visible:outline-accent',
        isDragging && 'opacity-30',
        pending && 'opacity-50'
      )}
      aria-label={`${t.title}, ${t.status}`}
    >
      <CardBody t={t} />
    </div>
  );
}

function CardBody({ t, lifted }: { t: Task; lifted?: boolean }) {
  const snippet = firstLine(t.description);
  const done = t.status === 'Done';
  const prog = !done ? checklistProgress(t.description) : null;
  return (
    <div className={cx('cursor-grab rounded-[12px] bg-card p-3 text-left backdrop-blur-md active:cursor-grabbing', lifted ? 'shadow-[0_16px_40px_rgba(0,0,0,.25)]' : 'shadow-[inset_0_0_0_0.5px_var(--glass-edge),0_2px_10px_var(--glass-shade)]')}>
      <p className={cx('t-sub font-medium', done ? 'text-label2 line-through decoration-label3' : 'text-label')}>
        {t.title}
        {!done && <PriorityMark p={t.priority} />}
      </p>
      {snippet && !done && <p className="t-foot mt-1 line-clamp-2 text-label2">{snippet}</p>}
      <div className="t-foot mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <DueText t={t} />
        {prog && (
          <span className={cx('inline-flex items-center gap-1 tabular-nums', prog.done === prog.total ? 'text-ios-green-text' : 'text-label2')} aria-label={`Checklist ${prog.done} dari ${prog.total}`}>
            <ListChecks size={13} strokeWidth={2.2} aria-hidden />
            {prog.done}/{prog.total}
          </span>
        )}
        {t.pic && <span className="ml-auto max-w-32 truncate text-label2">{t.pic}</span>}
      </div>
    </div>
  );
}
