import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SavedAnswer } from '../../shared/schema';
import { getVault } from '../../shared/vaultClient';
import { Button, Notice, errorMessage } from '../../ui/components';
import { CopyIcon, EmptyState, IconButton, PageHeader, PlusIcon, SearchIcon, TagInput, TextAreaField, TextField, TrashIcon, inputClass } from '../../ui/form';
import { matchesQuery, splitLines } from '../lib';
import { STARTER_QUESTIONS, type StarterQuestion } from '../starterQuestions';

const SAVE_DELAY_MS = 500;

export function AnswersPage() {
  const [answers, setAnswers] = useState<SavedAnswer[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [showStarters, setShowStarters] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void getVault()
      .listAnswers()
      .then((list) => {
        if (!alive) return;
        setAnswers(list);
        setSelectedId((id) => id ?? list[0]?.id ?? null);
        if (list.length === 0) setShowStarters(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const onSaved = useCallback((a: SavedAnswer) => {
    setAnswers((list) => list?.map((x) => (x.id === a.id ? a : x)) ?? list);
  }, []);

  const create = async (starter?: StarterQuestion) => {
    setError(null);
    try {
      const a = await getVault().saveAnswer({
        title: starter?.title ?? 'Untitled question',
        questionVariants: starter?.variants ?? [],
        tags: starter?.tags ?? [],
        body: '',
      });
      setAnswers((list) => [a, ...(list ?? [])]);
      setSelectedId(a.id);
      setQuery('');
      return a;
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const remove = async (a: SavedAnswer) => {
    await getVault().deleteAnswer(a.id);
    const next = (answers ?? []).filter((x) => x.id !== a.id);
    setAnswers(next);
    setSelectedId(next[0]?.id ?? null);
  };

  const filtered = useMemo(
    () => answers?.filter((a) => matchesQuery(query, a.title, a.questionVariants, a.body, a.tags)) ?? [],
    [answers, query],
  );
  const selected = answers?.find((a) => a.id === selectedId) ?? null;
  const existingTitles = new Set(answers?.map((a) => a.title.toLowerCase()));
  const starters = STARTER_QUESTIONS.filter((s) => !existingTitles.has(s.title.toLowerCase()));

  if (!answers) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Saved Answers"
        description="Write your best answers once. VeroVault suggests them when an application asks something similar."
        aside={
          <div className="flex gap-2">
            {starters.length > 0 && (
              <Button variant="secondary" onClick={() => setShowStarters((s) => !s)} aria-expanded={showStarters}>
                Starter questions
              </Button>
            )}
            <Button onClick={() => void create()}>
              <PlusIcon />
              New answer
            </Button>
          </div>
        }
      />

      {error && <Notice tone="error">{error}</Notice>}

      {showStarters && starters.length > 0 && (
        <section aria-label="Starter questions" className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm text-slate-600 dark:text-slate-400">Add common questions, then write your answers.</p>
            <Button
              variant="ghost"
              className="text-xs"
              onClick={async () => {
                for (const s of [...starters].reverse()) await create(s);
                setShowStarters(false);
              }}
            >
              Add all
            </Button>
          </div>
          <ul className="flex flex-wrap gap-2">
            {starters.map((s) => (
              <li key={s.title}>
                <button
                  type="button"
                  onClick={() => void create(s)}
                  title={s.tip}
                  className="rounded-full border border-slate-300 px-3 py-1 text-sm hover:border-brand-500 hover:bg-brand-50 hover:text-brand-700 dark:border-slate-700 dark:hover:bg-brand-600/15 dark:hover:text-brand-100"
                >
                  + {s.title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {answers.length === 0 ? (
        <EmptyState title="No saved answers yet">Start with a starter question or create your own.</EmptyState>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
          <div className="space-y-2">
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400">
                <SearchIcon />
              </span>
              <input
                type="search"
                aria-label="Search answers"
                placeholder="Search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className={`${inputClass} pl-8`}
              />
            </div>
            <ul aria-label="Answers" className="max-h-[70vh] space-y-1 overflow-y-auto">
              {filtered.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(a.id)}
                    aria-current={a.id === selectedId ? 'true' : undefined}
                    className="w-full rounded-lg px-3 py-2 text-left hover:bg-slate-100 aria-[current=true]:bg-brand-50 dark:hover:bg-slate-800 dark:aria-[current=true]:bg-brand-600/20"
                  >
                    <span className="block truncate text-sm font-medium">{a.title}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {a.body.trim() ? a.body.trim().slice(0, 80) : <em>No answer yet</em>}
                    </span>
                  </button>
                </li>
              ))}
              {filtered.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No matches.</li>}
            </ul>
          </div>

          {selected ? (
            <AnswerEditor key={selected.id} answer={selected} onSaved={onSaved} onDelete={() => void remove(selected)} />
          ) : (
            <EmptyState title="Select an answer to edit" />
          )}
        </div>
      )}
    </div>
  );
}

interface Draft {
  title: string;
  variantsText: string;
  body: string;
  shortBody: string;
  tags: string[];
}

function AnswerEditor({ answer, onSaved, onDelete }: { answer: SavedAnswer; onSaved: (a: SavedAnswer) => void; onDelete: () => void }) {
  const [draft, setDraft] = useState<Draft>(() => ({
    title: answer.title,
    variantsText: answer.questionVariants.join('\n'),
    body: answer.body,
    shortBody: answer.shortBody,
    tags: answer.tags,
  }));
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [copied, setCopied] = useState(false);
  const pending = useRef<Draft | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const d = pending.current;
    if (!d) return;
    pending.current = null;
    setState('saving');
    try {
      const saved = await getVault().saveAnswer({
        id: answer.id,
        title: d.title.trim() || 'Untitled question',
        questionVariants: splitLines(d.variantsText),
        body: d.body,
        shortBody: d.shortBody,
        tags: d.tags,
      });
      onSaved(saved);
      if (!pending.current) setState('saved');
    } catch {
      pending.current ??= d;
      setState('error');
    }
  }, [answer.id, onSaved]);

  // Save whatever is pending when switching answers or leaving the page.
  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      void flush();
    };
  }, [flush]);

  const edit = (patch: Partial<Draft>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    pending.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
  };

  const tip = STARTER_QUESTIONS.find((s) => s.title.toLowerCase() === answer.title.toLowerCase())?.tip;

  return (
    <section aria-label="Edit answer" className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/40">
      <div className="flex items-center justify-between gap-2">
        <p role="status" aria-live="polite" className={`text-xs ${state === 'error' ? 'text-red-600' : 'text-slate-500'}`}>
          {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state === 'error' ? 'Not saved. Is the vault locked?' : `Used ${answer.usageCount} time${answer.usageCount === 1 ? '' : 's'}`}
        </p>
        <div className="flex">
          <IconButton
            label={copied ? 'Copied' : 'Copy answer'}
            onClick={async () => {
              await navigator.clipboard.writeText(draft.body);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            disabled={!draft.body}
          >
            <CopyIcon />
          </IconButton>
          <IconButton
            label="Delete answer"
            tone="danger"
            onClick={() => {
              if (!confirm(`Delete “${draft.title || answer.title}”?`)) return;
              // Drop unsaved edits so unmounting doesn't re-create the deleted answer.
              clearTimeout(timer.current);
              pending.current = null;
              onDelete();
            }}
          >
            <TrashIcon />
          </IconButton>
        </div>
      </div>

      <TextField label="Question" value={draft.title} onChange={(title) => edit({ title })} />
      <TextAreaField
        label="Other ways it's asked"
        value={draft.variantsText}
        onChange={(variantsText) => edit({ variantsText })}
        rows={3}
        hint="One per line. Helps VeroVault recognise the question on different sites."
      />
      <TextAreaField
        label="Answer"
        value={draft.body}
        onChange={(body) => edit({ body })}
        rows={10}
        counter
        hint={tip}
        placeholder="Write your answer…"
      />
      <TextAreaField
        label="Short version (optional)"
        value={draft.shortBody}
        onChange={(shortBody) => edit({ shortBody })}
        rows={3}
        counter
        hint="Used when a field has a tight character limit."
      />
      <TagInput label="Tags" values={draft.tags} onChange={(tags) => edit({ tags })} />
    </section>
  );
}
