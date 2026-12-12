import { Briefcase, CalendarDays, CircleDot, Flag, House, Tag, User } from 'lucide-react';
import { PRIORITIES, STATUSES, type TaskInput, type Workspace } from '../api';
import { useMeta } from '../hooks';
import { joinChecklist, relativeDue, splitChecklist, todayStr, type CheckItem } from '../lib';
import { ListChecks } from 'lucide-react';
import { useState } from 'react';
import { ChecklistEditor } from './Checklist';
import { DescriptionEditor } from './RichText';
import { Group, MenuSelect, Row, cx, inputCls } from './ui';

/** Isian task ala Reminders/Settings: grup judul + deskripsi, lalu baris-baris detail. */
export function TaskFields({
  value,
  onChange,
  onQuickSave,
}: {
  value: TaskInput;
  onChange: (v: TaskInput) => void;
  /** Task yang sudah ada: centang checklist langsung disimpan tanpa menekan Simpan. */
  onQuickSave?: (description: string) => void;
}) {
  const meta = useMeta();
  const ws: Workspace = value.workspace || 'work';
  const set = <K extends keyof TaskInput>(k: K, v: TaskInput[K]) => onChange({ ...value, [k]: v });
  const pics = meta.data?.pics[ws] || [];
  const listId = `pic-${ws}`;
  const overdue = !!value.due && value.due < todayStr() && value.status !== 'Done';
  const { body, items } = splitChecklist(value.description || '');
  const setDesc = (b: string, it: CheckItem[]) => set('description', joinChecklist(b, it));
  const [focusNew, setFocusNew] = useState(false);

  return (
    <>
      <Group className="!mt-4">
        <div className="row-sep ml-4 border-b-[0.5px] border-sep pr-4">
          <input aria-label="Judul" className={cx(inputCls, 'py-[11px] font-medium')} value={value.title || ''} onChange={(e) => set('title', e.target.value)} placeholder="Judul" />
        </div>
        <div className="ml-4 pr-4">
          <DescriptionEditor
            value={body}
            onChange={(b) => setDesc(b, items)}
            placeholder="Deskripsi, progres, atau daftar poin"
            extra={
              !items.length && (
                <button
                  type="button"
                  onClick={() => {
                    setFocusNew(true);
                    setDesc(body, [{ done: false, text: '' }]);
                  }}
                  className="t-foot relative inline-flex items-center gap-1 rounded-full bg-fill after:absolute after:-inset-y-2 after:inset-x-0 px-2.5 py-1 font-medium text-label2 transition hover:text-label active:opacity-60"
                >
                  <ListChecks size={13} strokeWidth={2.2} aria-hidden /> Checklist
                </button>
              )
            }
          />
          {items.length > 0 && (
            <ChecklistEditor
              items={items}
              autoFocusLast={focusNew}
              onChange={(it) => setDesc(body, it)}
              onToggle={(it) => (onQuickSave ? onQuickSave(joinChecklist(body, it)) : setDesc(body, it))}
            />
          )}
        </div>
      </Group>

      <Group>
        <Row
          icon={<CalendarDays size={17} />}
          iconBg="bg-ios-red"
          label="Due date"
          sub={value.due ? <span className={overdue ? 'text-ios-red-text' : 'text-accent-text'}>{relativeDue(value.due)}</span> : <span className="text-ios-red-text">Wajib diisi</span>}
        >
          <input
            type="date"
            aria-label="Due date"
            value={value.due || ''}
            onChange={(e) => set('due', e.target.value)}
            className="t-body lg:t-sub rounded-[8px] bg-fill px-2 py-1 text-label outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </Row>
        <Row icon={<CircleDot size={17} />} iconBg="bg-ios-indigo" label="Status">
          <MenuSelect label="Status" value={value.status || 'Todo'} options={STATUSES} onChange={(v) => set('status', v)} />
        </Row>
        <Row icon={<Flag size={16} />} iconBg="bg-ios-orange" label="Prioritas">
          <MenuSelect label="Prioritas" value={value.priority || 'Medium'} options={PRIORITIES} onChange={(v) => set('priority', v)} />
        </Row>
        <Row icon={ws === 'work' ? <User size={17} /> : <Tag size={16} />} iconBg="bg-ios-gray" label={ws === 'work' ? 'PIC Request' : 'Kategori'}>
          {ws === 'work' ? (
            <>
              <input
                list={listId}
                aria-label="PIC Request"
                value={value.pic || ''}
                onChange={(e) => set('pic', e.target.value)}
                placeholder="Tidak ada"
                className="t-body lg:t-sub w-40 min-w-0 bg-transparent text-right text-label2 outline-none placeholder:text-label3 focus:text-label"
              />
              <datalist id={listId}>
                {pics.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </>
          ) : (
            <MenuSelect label="Kategori" value={value.pic || ''} options={pics} onChange={(v) => set('pic', v)} />
          )}
        </Row>
        <Row icon={ws === 'work' ? <Briefcase size={16} /> : <House size={16} />} iconBg={ws === 'work' ? 'bg-ios-blue' : 'bg-ios-green'} label="Workspace">
          <MenuSelect
            label="Workspace"
            value={ws}
            options={['work', 'personal'] as const}
            render={(v) => (v === 'work' ? 'Work' : 'Personal')}
            onChange={(w) => onChange({ ...value, workspace: w, pic: w === ws ? value.pic : '' })}
          />
        </Row>
      </Group>
    </>
  );
}

export function validateTask(v: TaskInput): string {
  if (!v.title?.trim()) return 'Judul wajib diisi';
  if (!v.due) return 'Due date wajib diisi';
  return '';
}
