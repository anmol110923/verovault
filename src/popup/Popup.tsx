import { useEffect, useMemo, useState } from 'react';
import { rankAnswers } from '../shared/matchAnswer';
import type { Note, ResumeMeta, SavedAnswer, SiteRule } from '../shared/schema';
import type { TabCommand } from '../shared/messaging';
import { getSettings } from '../shared/settings';
import { cleanText } from '../shared/textClean';
import { getVault } from '../shared/vaultClient';
import { Button, Logo, Notice, UnlockForm, errorMessage, useVaultStatus } from '../ui/components';
import { CopyIcon, inputClass } from '../ui/form';

type Tab = 'fill' | 'answers' | 'notes' | 'clean';

interface ActiveTab {
  id: number;
  origin: string | null;
  host: string;
}

async function activeTab(): Promise<ActiveTab | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return null;
  try {
    const u = new URL(tab.url ?? '');
    const web = u.protocol === 'https:' || u.protocol === 'http:';
    return { id: tab.id, origin: web ? u.origin : null, host: web ? u.hostname : '' };
  } catch {
    return { id: tab.id, origin: null, host: '' };
  }
}

function sendToTab(tabId: number, cmd: TabCommand) {
  return chrome.tabs.sendMessage(tabId, cmd).catch(() => undefined);
}

export function Popup() {
  const { status } = useVaultStatus();
  const [tab, setTab] = useState<Tab>('fill');

  return (
    <main className="w-[360px]">
      <header className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
        <Logo />
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-semibold leading-tight">VeroVault</h1>
          <p className="text-xs text-slate-500">Fill once. Forget forever.</p>
        </div>
        {status?.encrypted && !status.locked && (
          <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => void getVault().lock()} title="Lock vault">
            Lock
          </Button>
        )}
        <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => void chrome.runtime.openOptionsPage()}>
          Dashboard
        </Button>
      </header>

      {status === null ? null : status.locked ? (
        <section aria-label="Unlock" className="space-y-2 p-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">Your vault is locked.</p>
          <UnlockForm />
        </section>
      ) : (
        <>
          <nav aria-label="Popup sections" className="flex gap-1 px-3 pt-3" role="tablist">
            {(
              [
                ['fill', 'Fill'],
                ['answers', 'Answers'],
                ['notes', 'Notes'],
                ['clean', 'Clean'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 aria-selected:bg-brand-50 aria-selected:font-medium aria-selected:text-brand-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:aria-selected:bg-brand-600/20 dark:aria-selected:text-brand-100"
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="p-4 pt-3">
            {tab === 'fill' && <FillTab />}
            {tab === 'answers' && <AnswersTab />}
            {tab === 'notes' && <NotesTab />}
            {tab === 'clean' && <CleanTab />}
          </div>
        </>
      )}
    </main>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1.5 text-sm">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-brand-600" />
    </label>
  );
}

function FillTab() {
  const [tab, setTab] = useState<ActiveTab | null>(null);
  const [rule, setRule] = useState<SiteRule | null>(null);
  const [resumes, setResumes] = useState<ResumeMeta[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const t = await activeTab();
      const vault = getVault();
      const [r, list] = await Promise.all([t?.origin ? vault.getSiteRule(t.origin) : null, vault.listResumes()]);
      if (!alive) return;
      setTab(t);
      setRule(r);
      setResumes(list);
    })().catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, []);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!tab) return null;
  if (!tab.origin) return <Notice>VeroVault can't fill forms on this page. Open a website to use it.</Notice>;

  const update = async (patch: Partial<Pick<SiteRule, 'disabled' | 'alwaysCleanPaste'>>) => {
    setRule(await getVault().saveSiteRule({ origin: tab.origin!, ...patch }));
  };
  const enabled = !rule?.disabled;

  return (
    <div className="space-y-4">
      <Button
        className="w-full"
        disabled={!enabled}
        onClick={async () => {
          await sendToTab(tab.id, { type: 'command/fill-page' });
          window.close();
        }}
      >
        Autofill this page
      </Button>
      <p className="-mt-2 text-center text-xs text-slate-500">
        Shortcut: <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>
      </p>

      <section aria-label="This site" className="rounded-xl border border-slate-200 px-3 py-1.5 dark:border-slate-800">
        <p className="truncate pt-1 text-xs font-medium text-slate-500">{tab.host}</p>
        <Toggle label="VeroVault on this site" checked={enabled} onChange={(v) => void update({ disabled: !v })} />
        <Toggle label="Always clean paste here" checked={!!rule?.alwaysCleanPaste} onChange={(v) => void update({ alwaysCleanPaste: v })} />
      </section>

      {resumes.length > 0 && (
        <section aria-label="Resumes">
          <h2 className="mb-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">Resumes</h2>
          <ul className="space-y-1">
            {resumes.map((r) => (
              <li key={r.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-900">
                <span className="min-w-0 flex-1 truncate text-sm">
                  {r.name}
                  {r.isDefault && <span className="ml-1.5 text-xs text-brand-600">default</span>}
                </span>
                <Button
                  variant="secondary"
                  className="px-2 py-1 text-xs"
                  disabled={!enabled}
                  onClick={async () => {
                    await sendToTab(tab.id, { type: 'command/attach-resume', id: r.id });
                    window.close();
                  }}
                >
                  Attach
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      className="px-2 py-1 text-xs"
      disabled={!text}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
    >
      <CopyIcon />
      {copied ? 'Copied' : label}
    </Button>
  );
}

function AnswersTab() {
  const [answers, setAnswers] = useState<SavedAnswer[] | null>(null);
  const [query, setQuery] = useState('');
  useEffect(() => {
    let alive = true;
    void getVault()
      .listAnswers()
      .then((a) => alive && setAnswers(a.filter((x) => x.body.trim())));
    return () => {
      alive = false;
    };
  }, []);
  const shown = useMemo(() => (answers ? rankAnswers(query, answers, 20).map((r) => r.answer) : []), [answers, query]);

  if (!answers) return null;
  if (!answers.length) {
    return (
      <Notice>
        No saved answers yet.{' '}
        <button className="underline" onClick={() => void chrome.tabs.create({ url: chrome.runtime.getURL('src/options/index.html#answers') })}>
          Write your first one
        </button>
      </Notice>
    );
  }
  return (
    <div className="space-y-2">
      <input
        type="search"
        aria-label="Search answers"
        placeholder="Search answers"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className={inputClass}
        autoFocus
      />
      <ul className="max-h-80 space-y-1 overflow-y-auto">
        {shown.map((a) => (
          <li key={a.id} className="rounded-lg px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-900">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{a.title}</p>
                <p className="line-clamp-2 text-xs text-slate-500">{a.body}</p>
              </div>
              <CopyButton text={a.body} />
            </div>
          </li>
        ))}
        {shown.length === 0 && <li className="px-2 py-2 text-sm text-slate-500">No matches.</li>}
      </ul>
    </div>
  );
}

function CleanTab() {
  const [text, setText] = useState('');
  const [rules, setRules] = useState<Awaited<ReturnType<typeof getSettings>>['cleanPaste'] | null>(null);
  useEffect(() => {
    void getSettings().then((s) => setRules(s.cleanPaste));
  }, []);
  const cleaned = rules ? cleanText(text, rules) : text;
  return (
    <div className="space-y-2">
      <textarea
        aria-label="Text to clean"
        placeholder="Paste messy text here…"
        rows={5}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className={`${inputClass} resize-none`}
        autoFocus
      />
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500">{text ? `${text.length} → ${cleaned.length} characters` : 'Line breaks, spacing and bullets get tidied.'}</span>
        <CopyButton text={cleaned} label="Copy clean" />
      </div>
      {text && <pre aria-label="Cleaned text" className="max-h-36 overflow-auto rounded-lg bg-slate-50 p-2 text-xs whitespace-pre-wrap dark:bg-slate-900">{cleaned}</pre>}
    </div>
  );
}

function NotesTab() {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    let alive = true;
    void getVault()
      .listNotes()
      .then((n) => alive && setNotes(n));
    return () => {
      alive = false;
    };
  }, []);

  const add = async () => {
    const body = draft.trim();
    if (!body) return;
    const n = await getVault().saveNote({ title: '', body });
    setNotes((list) => [n, ...(list ?? [])]);
    setDraft('');
  };
  const shown = (notes ?? []).filter((n) => `${n.title}\n${n.body}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="space-y-2">
      <textarea
        aria-label="Quick note"
        placeholder="Jot something down…"
        rows={3}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void add();
        }}
        className={`${inputClass} resize-none`}
        autoFocus
      />
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500">⌘/Ctrl+Enter to save</span>
        <Button className="px-3 py-1 text-xs" disabled={!draft.trim()} onClick={() => void add()}>
          Save note
        </Button>
      </div>
      {notes && notes.length > 3 && (
        <input type="search" aria-label="Search notes" placeholder="Search notes" value={query} onChange={(e) => setQuery(e.target.value)} className={inputClass} />
      )}
      <ul aria-label="Notes" className="max-h-56 space-y-1 overflow-y-auto">
        {shown.map((n) => (
          <li key={n.id} className="flex items-start gap-2 rounded-lg px-2 py-2 hover:bg-slate-50 dark:hover:bg-slate-900">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {n.pinned && <span className="mr-1 text-amber-500">★</span>}
                {n.title.trim() || n.body.trim().split('\n')[0]}
              </p>
              {n.title.trim() && <p className="line-clamp-2 text-xs text-slate-500">{n.body}</p>}
            </div>
            <CopyButton text={n.body} />
          </li>
        ))}
      </ul>
      <button
        className="w-full text-center text-xs text-brand-600 hover:underline"
        onClick={() => void chrome.tabs.create({ url: chrome.runtime.getURL('src/options/index.html#notes') })}
      >
        Open Notepad
      </button>
    </div>
  );
}
