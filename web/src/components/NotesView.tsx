import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, CircleDot, ImageOff, ImagePlus, ListFilter, MapPin, NotebookPen, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { STATUSES, type NewImage, type Note, type NoteInput } from '../api';
import { useDeleteNote, useMeta, useNoteImage, useNotes, useSaveNote } from '../hooks';
import { compressImage, firstLine, fmtDate, fmtDateLong, fmtMonth, todayStr } from '../lib';
import { DescriptionEditor, RichText } from './RichText';
import { BarButton, Empty, Group, GroupHeader, Menu, MenuSelect, Row, Sheet, SearchField, Spinner, STATUS_VAR, StatusLabel, cx, useConfirm, useLayer, type MenuItem } from './ui';

const MAX_IMAGES = 5;

/** Catatan issue ala Apple Notes: daftar per bulan, detail sebagai sheet. */
export function NotesView({
  creating,
  onCreated,
  titleSlot,
  panelSlot,
}: {
  creating: boolean;
  onCreated: () => void;
  /** Desktop: tempat di baris judul untuk pencarian dan filter. */
  titleSlot?: HTMLElement | null;
  /** Layar lebar: panel kanan untuk detail catatan. */
  panelSlot?: HTMLElement | null;
}) {
  const { data: notes, isLoading, error } = useNotes();
  const [q, setQ] = useState('');
  const [kab, setKab] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const kabList = useMemo(() => {
    const c = new Map<string, number>();
    (notes || []).forEach((n) => c.set(n.kabupaten, (c.get(n.kabupaten) || 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]);
  }, [notes]);

  const needle = q.trim().toLowerCase();
  const filtered = (notes || []).filter((n) => (!kab || n.kabupaten === kab) && (!needle || `${n.kabupaten} ${n.catatan}`.toLowerCase().includes(needle)));

  const byMonth = new Map<string, Note[]>();
  filtered.forEach((n) => {
    const k = (n.issue_date || '0000-00').slice(0, 7);
    byMonth.set(k, [...(byMonth.get(k) || []), n]);
  });

  const menuItems: MenuItem[] = [
    { section: 'Kabupaten / kota' },
    { label: 'Semua', checked: !kab, onSelect: () => setKab('') },
    ...kabList.map(([k, n]) => ({ label: `${k} (${n})`, checked: kab === k, onSelect: () => setKab(k) })),
  ];

  const searchBar = (
    <div className="flex items-center gap-2">
      <SearchField value={q} onChange={setQ} placeholder="Cari kabupaten atau catatan" />
      <Menu label="Filter kabupaten" items={menuItems} className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', kab ? 'bg-accent text-white' : 'text-accent-text hover:bg-fill')}>
        <ListFilter size={20} />
      </Menu>
    </div>
  );
  const closeSheet = () => {
    setOpenId(null);
    onCreated();
  };
  const detail = (openId || creating) && <NoteSheet key={openId ?? 'new'} id={openId} inline={!!panelSlot} onClose={closeSheet} />;

  return (
    <div>
      {titleSlot ? createPortal(searchBar, titleSlot) : searchBar}
      {kab && (
        <button type="button" onClick={() => setKab('')} className="t-foot mt-3 inline-flex items-center gap-1 rounded-full bg-accent/15 py-1 pr-2 pl-3 font-medium text-accent-text">
          {kab} <X size={13} strokeWidth={2.5} />
        </button>
      )}

      <div className={titleSlot ? undefined : 'mt-6'}>
        {isLoading && (
          <div className="flex justify-center p-12">
            <Spinner />
          </div>
        )}
        {error && <p className="t-sub rounded-[10px] bg-ios-red/12 p-3 text-ios-red-text">Catatan belum termuat. Cek koneksi internet, lalu coba lagi.<span className="t-foot mt-0.5 block opacity-70">{(error as Error).message}</span></p>}
        {notes && !filtered.length && (
          <Group>
            <Empty icon={<NotebookPen size={40} strokeWidth={1.5} />} title={notes.length ? 'Tidak ada catatan yang cocok' : 'Belum ada catatan'}>
              Dokumentasikan issue besar per kabupaten supaya mudah ditinjau kembali.
            </Empty>
          </Group>
        )}
        {[...byMonth.entries()].map(([month, list]) => (
          <Group key={month} header={<GroupHeader label={month === '0000-00' ? 'Tanpa tanggal' : fmtMonth(month + '-01')} count={`${list.length} catatan`} />}>
            {list.map((n) => (
              <NoteRow key={n.id} n={n} selected={!!panelSlot && n.id === openId} onOpen={() => setOpenId(n.id)} />
            ))}
          </Group>
        ))}
        {notes && filtered.length > 0 && <p className="t-foot mt-4 text-center text-label2">{filtered.length} catatan</p>}
      </div>

      {panelSlot
        ? createPortal(detail || (notes && <NotesInsight notes={notes} kab={kab} onKab={setKab} />), panelSlot)
        : detail}
    </div>
  );
}

/** Isi panel kanan Catatan di layar lebar selama belum ada catatan yang dipilih. */
function NotesInsight({ notes, kab, onKab }: { notes: Note[]; kab: string; onKab: (k: string) => void }) {
  const byKab = new Map<string, number>();
  notes.forEach((n) => byKab.set(n.kabupaten, (byKab.get(n.kabupaten) || 0) + 1));
  const top = [...byKab.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  return (
    <div className="glass max-h-[calc(100dvh-3rem)] overflow-y-auto rounded-[18px] bg-[var(--material)] px-4 pt-5 pb-6">
      <p className="t-label px-1 text-label2">Ringkasan</p>
      <p className="t-title2 mt-1 px-1">{notes.length} catatan</p>
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        {STATUSES.map((s) => (
          <div key={s} className="flex items-center gap-2 rounded-[10px] px-2.5 py-2">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: STATUS_VAR[s], boxShadow: `0 0 6px ${STATUS_VAR[s]}` }} />
            <span className="t-sub flex-1">{s}</span>
            <span className="font-display text-[15px] font-bold tabular-nums">{notes.filter((n) => n.status === s).length}</span>
          </div>
        ))}
      </div>
      <Group className="!mt-6" header="Kabupaten terbanyak">
        {top.map(([k, n]) => (
          <Row key={k} label={k} detail={n} chevron onClick={() => onKab(kab === k ? '' : k)} />
        ))}
      </Group>
      <p className="t-foot mt-5 px-1 text-label2">Pilih catatan di daftar untuk membaca dan mengubahnya di sini.</p>
    </div>
  );
}

function NoteRow({ n, onOpen, selected = false }: { n: Note; onOpen: () => void; selected?: boolean }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cx(
        'flex w-full items-center text-left transition-colors active:bg-fill focus-visible:bg-fill focus-visible:outline-none',
        selected ? 'bg-accent/12' : 'hover:bg-fill/50'
      )}
    >
      <div className="row-sep ml-4 flex min-w-0 flex-1 items-center gap-3 border-b-[0.5px] border-sep py-2.5 pr-4">
        <div className="min-w-0 flex-1">
          <p className="t-headline lg:t-sub truncate">{n.kabupaten}</p>
          <p className="t-sub lg:t-foot truncate text-label2">
            <span className="text-label">{fmtDate(n.issue_date)}</span>&nbsp;&nbsp;{firstLine(n.catatan)}
          </p>
          <p className="t-foot mt-0.5 flex items-center gap-2 text-label2">
            <StatusLabel s={n.status} />
            {n.image_ids.length > 0 && <span>{n.image_ids.length} gambar</span>}
          </p>
        </div>
        {n.image_ids[0] && <Thumb id={n.image_ids[0]} className="h-[52px] w-[52px] rounded-[8px]" />}
      </div>
    </button>
  );
}

function Thumb({ id, className }: { id: string; className: string }) {
  const { data, isLoading, error } = useNoteImage(id);
  if (isLoading) return <div className={cx('shrink-0 animate-pulse bg-fill', className)} />;
  if (error || !data)
    return (
      <div className={cx('flex shrink-0 items-center justify-center bg-fill text-label3', className)}>
        <ImageOff size={18} />
      </div>
    );
  return <img src={data} alt="" className={cx('shrink-0 object-cover', className)} />;
}

type Added = NewImage & { preview: string };
type Form = Omit<NoteInput, 'new_images'>;

const toForm = (n: Note | null): Form => ({
  id: n?.id,
  issue_date: n?.issue_date || todayStr(),
  kabupaten: n?.kabupaten || '',
  catatan: n?.catatan || '',
  status: n?.status || 'Todo',
  image_ids: n?.image_ids || [],
});

/** Lihat catatan, lalu Edit di sheet yang sama (seperti Notes). Catatan baru langsung dalam mode edit. */
function NoteSheet({ id, onClose, inline = false }: { id: string | null; onClose: () => void; inline?: boolean }) {
  const { data: notes } = useNotes();
  const meta = useMeta();
  const note = id ? (notes?.find((n) => n.id === id) ?? null) : null;
  const [editing, setEditing] = useState(!id);
  const [form, setForm] = useState<Form>(() => toForm(note));
  const [added, setAdded] = useState<Added[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [viewer, setViewer] = useState<number | null>(null);
  const [ask, confirmNode] = useConfirm();
  const save = useSaveNote();
  const del = useDeleteNote();
  const total = form.image_ids.length + added.length;
  const fileRef = useRef<HTMLInputElement>(null);

  const dirty = editing && (added.length > 0 || JSON.stringify(form) !== JSON.stringify(toForm(note)));

  async function close() {
    if (dirty && !(await ask({ title: 'Buang perubahan?', confirm: 'Buang perubahan', cancel: 'Lanjut edit', destructive: true }))) return;
    if (editing && note) {
      setEditing(false);
      return;
    }
    onClose();
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setErr('');
    const room = MAX_IMAGES - total;
    if (files.length > room) setErr(`Maksimal ${MAX_IMAGES} gambar per catatan.`);
    setBusy(true);
    try {
      const out = await Promise.all([...files].slice(0, room).map((f) => compressImage(f)));
      setAdded((a) => [...a, ...out]);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function submit() {
    if (!form.issue_date || !form.kabupaten.trim() || !form.catatan.trim()) return setErr('Tanggal, kabupaten, dan catatan wajib diisi.');
    setErr('');
    save.mutate(
      { ...form, new_images: added.map(({ name, mime, data }) => ({ name, mime, data })) },
      {
        onSuccess: () => {
          if (!note) return onClose();
          setAdded([]);
          setEditing(false);
        },
        onError: (e) => setErr((e as Error).message),
      }
    );
  }

  async function remove() {
    if (!note) return;
    const ok = await ask({ title: `Hapus catatan ${note.kabupaten}?`, message: 'Gambarnya dipindah ke trash Drive.', confirm: 'Hapus catatan', destructive: true });
    if (!ok) return;
    del.mutate(note.id);
    onClose();
  }

  useEffect(() => {
    if (id && notes && !note) onClose(); // catatan sudah terhapus
  }, [id, notes, note, onClose]);

  const saving = save.isPending;

  return (
    <Sheet
      inline={inline}
      title={editing ? (note ? 'Edit catatan' : 'Catatan baru') : 'Catatan'}
      onClose={saving ? () => {} : close}
      left={<BarButton onClick={close}>{editing ? 'Batal' : 'Tutup'}</BarButton>}
      right={
        editing ? (
          <BarButton strong disabled={saving || busy} onClick={submit}>
            {saving ? <Spinner /> : 'Simpan'}
          </BarButton>
        ) : (
          <BarButton
            strong
            onClick={() => {
              setForm(toForm(note));
              setAdded([]);
              setErr('');
              setEditing(true);
            }}
          >
            Edit
          </BarButton>
        )
      }
    >
      {err && <p className="t-foot mt-2 rounded-[10px] bg-ios-red/12 px-4 py-2.5 text-ios-red-text">{err}</p>}

      {!editing && note ? (
        <article className="pt-2">
          <p className="t-foot flex items-center gap-2 text-label2">
            <MapPin size={14} /> {fmtDateLong(note.issue_date)}
          </p>
          <h1 className="t-title1 mt-1">{note.kabupaten}</h1>
          <div className="t-sub mt-1">
            <StatusLabel s={note.status} />
          </div>
          <RichText text={note.catatan} className="mt-5" />
          {note.image_ids.length > 0 && (
            <div className="mt-6 grid grid-cols-3 gap-1.5">
              {note.image_ids.map((imgId, i) => (
                <button
                  key={imgId}
                  type="button"
                  onClick={() => setViewer(i)}
                  aria-label={`Lihat gambar ${i + 1}`}
                  className="overflow-hidden rounded-[8px] focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <Thumb id={imgId} className="aspect-square w-full" />
                </button>
              ))}
            </div>
          )}
          <Group className="!mt-8">
            <Row label="Hapus catatan" destructive center onClick={remove} />
          </Group>
        </article>
      ) : (
        <>
          <Group className="!mt-4">
            <Row icon={<CalendarDays size={17} />} iconBg="bg-ios-red" label="Tanggal issue">
              <input
                type="date"
                aria-label="Tanggal issue"
                value={form.issue_date}
                onChange={(e) => setForm({ ...form, issue_date: e.target.value })}
                className="t-body lg:t-sub rounded-[8px] bg-fill px-2 py-1 text-label outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </Row>
            <Row icon={<MapPin size={17} />} iconBg="bg-ios-blue" label="Kabupaten">
              <input
                list="kab-list"
                aria-label="Kabupaten / kota"
                value={form.kabupaten}
                onChange={(e) => setForm({ ...form, kabupaten: e.target.value })}
                placeholder="Pilih atau ketik"
                className="t-body lg:t-sub w-44 min-w-0 bg-transparent text-right text-label2 outline-none placeholder:text-label3 focus:text-label"
              />
              <datalist id="kab-list">
                {meta.data?.kabupaten.map((k) => (
                  <option key={k} value={k} />
                ))}
              </datalist>
            </Row>
            <Row icon={<CircleDot size={17} />} iconBg="bg-ios-indigo" label="Status">
              <MenuSelect label="Status" value={form.status} options={STATUSES} onChange={(s) => setForm({ ...form, status: s })} />
            </Row>
          </Group>

          <Group header="Catatan issue">
            <div className="ml-4 pr-4">
              <DescriptionEditor
                label="Catatan issue"
                minRows={6}
                value={form.catatan}
                onChange={(v) => setForm({ ...form, catatan: v })}
                placeholder="Kronologi, dampak, tindak lanjut, atau keputusan hasil review"
              />
            </div>
          </Group>

          <Group header={`Gambar (${total}/${MAX_IMAGES})`} footer="Gambar diperkecil sebelum diunggah. Gambar yang kamu lepas masuk ke trash Drive setelah catatan disimpan.">
            <div className="grid grid-cols-4 gap-2 p-3 sm:grid-cols-5">
              {form.image_ids.map((imgId) => (
                <div key={imgId} className="relative">
                  <Thumb id={imgId} className="aspect-square w-full rounded-[8px]" />
                  <RemoveBtn onClick={() => setForm({ ...form, image_ids: form.image_ids.filter((x) => x !== imgId) })} />
                </div>
              ))}
              {added.map((img, i) => (
                <div key={i} className="relative">
                  <img src={img.preview} alt="" className="aspect-square w-full rounded-[8px] object-cover ring-2 ring-accent" />
                  <RemoveBtn onClick={() => setAdded(added.filter((_, j) => j !== i))} />
                </div>
              ))}
              {total < MAX_IMAGES && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="t-caption flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-[8px] bg-fill font-medium text-accent-text active:opacity-60"
                >
                  {busy ? <Spinner /> : <ImagePlus size={22} />}
                  Tambah
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                onFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </Group>
        </>
      )}

      {viewer !== null && note && <Lightbox ids={note.image_ids} index={viewer} onIndex={setViewer} onClose={() => setViewer(null)} />}
      {confirmNode}
    </Sheet>
  );
}

function RemoveBtn({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Lepas gambar"
      className="absolute -top-1.5 -right-1.5 flex h-[22px] w-[22px] items-center justify-center rounded-full bg-ios-gray text-white ring-2 ring-[var(--card)]"
    >
      <X size={13} strokeWidth={3} />
    </button>
  );
}

/** Tampilan gambar penuh ala Photos: geser kiri/kanan untuk pindah, geser ke bawah untuk menutup. */
function Lightbox({ ids, index, onClose, onIndex }: { ids: string[]; index: number; onClose: () => void; onIndex: (i: number) => void }) {
  useLayer(onClose);
  const { data, isLoading } = useNoteImage(ids[index]);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const prev = () => index > 0 && onIndex(index - 1);
  const next = () => index < ids.length - 1 && onIndex(index + 1);

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && index < ids.length - 1) onIndex(index + 1);
      if (e.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [index, ids.length, onIndex]);

  function end() {
    if (!start.current) return;
    start.current = null;
    if (off.y > 110) onClose();
    else if (off.x < -60) next();
    else if (off.x > 60) prev();
    setOff({ x: 0, y: 0 });
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Gambar ${index + 1} dari ${ids.length}`}
      className="fixed inset-0 z-[90] flex touch-none items-center justify-center select-none"
      style={{ backgroundColor: `rgba(0,0,0,${1 - Math.min(off.y, 300) / 500})` }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        e.stopPropagation();
        if ((e.target as HTMLElement).closest('button')) return;
        start.current = { x: e.clientX, y: e.clientY };
        try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* pointer sudah lepas */ }
      }}
      onPointerMove={(e) => start.current && setOff({ x: e.clientX - start.current.x, y: Math.max(0, e.clientY - start.current.y) })}
      onPointerUp={end}
      onPointerCancel={end}
    >
      {isLoading ? (
        <Spinner />
      ) : (
        data && (
          <img
            src={data}
            alt=""
            draggable={false}
            className="max-h-full max-w-full object-contain"
            style={{ transform: `translate(${off.x}px, ${off.y}px) scale(${1 - Math.min(off.y, 300) / 1200})`, transition: start.current ? 'none' : 'transform .3s cubic-bezier(.32,.72,0,1)' }}
          />
        )
      )}
      <div className="material absolute inset-x-0 top-0 flex items-center justify-between px-2 pt-[env(safe-area-inset-top)] text-label">
        <BarButton strong onClick={onClose}>
          Selesai
        </BarButton>
        <span className="t-headline tabular-nums">
          {index + 1} dari {ids.length}
        </span>
        <span className="w-16" />
      </div>
      {ids.length > 1 && (
        <>
          <button type="button" aria-label="Sebelumnya" disabled={index === 0} onClick={prev} className="absolute left-3 hidden rounded-full bg-white/15 p-2 text-white backdrop-blur hover:bg-white/25 disabled:opacity-30 md:block">
            <ChevronLeft size={24} />
          </button>
          <button
            type="button"
            aria-label="Berikutnya"
            disabled={index === ids.length - 1}
            onClick={next}
            className="absolute right-3 hidden rounded-full bg-white/15 p-2 text-white backdrop-blur hover:bg-white/25 disabled:opacity-30 md:block"
          >
            <ChevronRight size={24} />
          </button>
        </>
      )}
    </div>,
    document.body
  );
}
