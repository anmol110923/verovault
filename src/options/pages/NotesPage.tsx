import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Note } from '../../shared/schema';
import { getVault } from '../../shared/vaultClient';
import { Button } from '../../ui/components';
import { CopyIcon, EmptyState, IconButton, PageHeader, PlusIcon, SearchIcon, StarIcon, TrashIcon, inputClass } from '../../ui/form';
import { matchesQuery } from '../lib';

const SAVE_DELAY_MS = 500;

/** First non-empty line, for notes without a title. */
export function noteLabel(n: Pick<Note, 'title' | 'body'>): string {
  return n.title.trim() || n.body.trim().split('\n')[0]?.slice(0, 60) || 'Untitled note';
}

export function NotesPage() {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let alive = true;
    void getVault()
      .listNotes()
      .then((list) => {
        if (!alive) return;
        setNotes(list);
        setSelectedId((id) => id ?? list[0]?.id ?? null);
      });
    return () => {
      alive = false;
    };
  }, []);

  // Keep the same order as the vault: pinned first, then most recently edited.
  const onSaved = useCallback(
    (n: Note) =>
      setNotes((list) =>
        list?.map((x) => (x.id === n.id ? n : x)).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt) ?? list,
      ),
    [],
  );

  const create = async () => {
    const n = await getVault().saveNote({ title: '', body: '' });
    setNotes((list) => [n, ...(list ?? [])]);
    setSelectedId(n.id);
    setQuery('');
  };

  const remove = async (n: Note) => {
    await getVault().deleteNote(n.id);
    const next = (notes ?? []).filter((x) => x.id !== n.id);
    setNotes(next);
    setSelectedId(next[0]?.id ?? null);
  };

  const filtered = useMemo(() => notes?.filter((n) => matchesQuery(query, n.title, n.body)) ?? [], [notes, query]);
  const selected = notes?.find((n) => n.id === selectedId) ?? null;
  if (!notes) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notepad"
        description="Anything worth keeping: references, cover-letter snippets, interview notes, job links. Stored only on this device."
        aside={
          <Button onClick={() => void create()}>
            <PlusIcon />
            New note
          </Button>
        }
      />
      {notes.length === 0 ? (
        <EmptyState title="No notes yet">Create one to jot down anything you'll want again.</EmptyState>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
          <div className="space-y-2">
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400">
                <SearchIcon />
              </span>
              <input
                type="search"
                aria-label="Search notes"
                placeholder="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className={`${inputClass} pl-8`}
              />
            </div>
            <ul aria-label="Notes" className="max-h-[70vh] space-y-1 overflow-y-auto">
              {filtered.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(n.id)}
                    aria-current={n.id === selectedId ? 'true' : undefined}
                    className="w-full rounded-lg px-3 py-2 text-left hover:bg-slate-100 aria-[current=true]:bg-brand-50 dark:hover:bg-slate-800 dark:aria-[current=true]:bg-brand-600/20"
                  >
                    <span className="flex items-center gap-1.5 truncate text-sm font-medium">
                      {n.pinned && <span className="text-amber-500" aria-label="Pinned">★</span>}
                      {noteLabel(n)}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {new Date(n.updatedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                    </span>
                  </button>
                </li>
              ))}
              {filtered.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No matches.</li>}
            </ul>
          </div>
          {selected ? (
            <NoteEditor key={selected.id} note={selected} onSaved={onSaved} onDelete={() => void remove(selected)} />
          ) : (
            <EmptyState title="Select a note" />
          )}
        </div>
      )}
    </div>
  );
}

function NoteEditor({ note, onSaved, onDelete }: { note: Note; onSaved: (n: Note) => void; onDelete: () => void }) {
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [pinned, setPinned] = useState(note.pinned);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [copied, setCopied] = useState(false);
  const pending = useRef<{ title: string; body: string; pinned: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const d = pending.current;
    if (!d) return;
    pending.current = null;
    setState('saving');
    try {
      onSaved(await getVault().saveNote({ id: note.id, ...d }));
      if (!pending.current) setState('saved');
    } catch {
      pending.current ??= d;
      setState('error');
    }
  }, [note.id, onSaved]);

  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      void flush();
    };
  }, [flush]);

  const edit = (patch: Partial<{ title: string; body: string; pinned: boolean }>, immediate = false) => {
    const next = { title, body, pinned, ...patch };
    setTitle(next.title);
    setBody(next.body);
    setPinned(next.pinned);
    pending.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), immediate ? 0 : SAVE_DELAY_MS);
  };

  const words = body.trim() ? body.trim().split(/\s+/).length : 0;

  return (
    <section aria-label="Edit note" className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/40">
      <div className="flex items-center justify-between gap-2">
        <p role="status" aria-live="polite" className={`text-xs ${state === 'error' ? 'text-red-600' : 'text-slate-500'}`}>
          {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state === 'error' ? 'Not saved. Is the vault locked?' : `Edited ${new Date(note.updatedAt).toLocaleString()}`}
        </p>
        <div className="flex">
          <IconButton label={pinned ? 'Unpin note' : 'Pin note'} onClick={() => edit({ pinned: !pinned }, true)}>
            <span className={pinned ? 'text-amber-500' : ''}>
              <StarIcon />
            </span>
          </IconButton>
          <IconButton
            label={copied ? 'Copied' : 'Copy note'}
            disabled={!body}
            onClick={async () => {
              await navigator.clipboard.writeText(body);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            <CopyIcon />
          </IconButton>
          <IconButton
            label="Delete note"
            tone="danger"
            onClick={() => {
              if (!confirm(`Delete “${noteLabel({ title, body })}”?`)) return;
              clearTimeout(timer.current);
              pending.current = null;
              onDelete();
            }}
          >
            <TrashIcon />
          </IconButton>
        </div>
      </div>
      <input
        aria-label="Note title"
        placeholder="Title"
        value={title}
        onChange={(e) => edit({ title: e.target.value })}
        className="w-full bg-transparent text-lg font-semibold outline-none placeholder:text-slate-400"
      />
      <textarea
        aria-label="Note"
        placeholder="Write anything…"
        value={body}
        onChange={(e) => edit({ body: e.target.value })}
        rows={16}
        className={`${inputClass} min-h-72 resize-y leading-relaxed`}
      />
      <p className="text-right text-xs text-slate-500 tabular-nums">
        {body.length.toLocaleString()} chars · {words.toLocaleString()} words
      </p>
    </section>
  );
}
