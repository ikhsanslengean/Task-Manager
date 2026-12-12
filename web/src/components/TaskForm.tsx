import { Briefcase, CalendarDays, CircleDot, Flag, House, Tag, User } from 'lucide-react';
import { PRIORITIES, STATUSES, type TaskInput, type Workspace } from '../api';
import { useMeta } from '../hooks';
import { relativeDue, todayStr } from '../lib';
import { DescriptionEditor } from './RichText';
import { Group, MenuSelect, Row, cx, inputCls } from './ui';

/** Isian task ala Reminders/Settings: grup judul + deskripsi, lalu baris-baris detail. */
export function TaskFields({ value, onChange }: { value: TaskInput; onChange: (v: TaskInput) => void }) {
  const meta = useMeta();
  const ws: Workspace = value.workspace || 'work';
  const set = <K extends keyof TaskInput>(k: K, v: TaskInput[K]) => onChange({ ...value, [k]: v });
  const pics = meta.data?.pics[ws] || [];
  const listId = `pic-${ws}`;
  const overdue = !!value.due && value.due < todayStr() && value.status !== 'Done';

  return (
    <>
      <Group className="!mt-4">
        <div className="row-sep ml-4 border-b-[0.5px] border-sep pr-4">
          <input aria-label="Judul" className={cx(inputCls, 'py-[11px] font-medium')} value={value.title || ''} onChange={(e) => set('title', e.target.value)} placeholder="Judul" />
        </div>
        <div className="ml-4 pr-4">
          <DescriptionEditor value={value.description || ''} onChange={(v) => set('description', v)} placeholder="Deskripsi, progres, atau daftar poin" />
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
