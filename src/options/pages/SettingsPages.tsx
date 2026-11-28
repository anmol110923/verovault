import { useCallback, useEffect, useRef, useState } from 'react';
import { BackupPasswordRequired, isEncryptedBackup, makeBackupFile, readBackupFile } from '../../shared/backup';
import type { CleanPasteRules, Settings, SiteRule } from '../../shared/schema';
import { updateSettings } from '../../shared/settings';
import { cleanText } from '../../shared/textClean';
import { getVault } from '../../shared/vaultClient';
import { Button, Notice, TextInput, errorMessage } from '../../ui/components';
import { Card, EmptyState, IconButton, PageHeader, TextAreaField, TrashIcon } from '../../ui/form';
import { useSettings } from '../state/settings';

function Switch({ label, description, checked, onChange }: { label: string; description?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2.5">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="block text-sm text-slate-500">{description}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-4 shrink-0 accent-brand-600" />
    </label>
  );
}

const save = (patch: Partial<Settings>) => void updateSettings(patch);

// ── Clean Paste ────────────────────────────────────────────────────────────

const RULES: Array<{ key: keyof CleanPasteRules; label: string; description: string }> = [
  { key: 'joinWrappedLines', label: 'Join wrapped lines', description: 'Removes line breaks inside paragraphs (common when copying from PDFs). Keeps blank lines and list items.' },
  { key: 'collapseSpaces', label: 'Collapse extra spaces', description: 'Turns runs of spaces and tabs into one space, and three or more blank lines into one.' },
  { key: 'trimLines', label: 'Trim lines', description: 'Removes spaces at the start and end of every line.' },
  { key: 'removeInvisible', label: 'Remove invisible characters', description: 'Strips zero-width characters and soft hyphens, and turns non-breaking spaces into normal ones.' },
  { key: 'normalizeBullets', label: 'Normalize bullets', description: '• ▪ ● and similar become “- ”.' },
  { key: 'fixHyphenation', label: 'Fix broken words', description: '“experi-\\nence” becomes “experience”.' },
  { key: 'asciiPunctuation', label: 'Plain punctuation', description: 'Curly quotes, dashes and ellipses become their plain-keyboard versions.' },
];

const SAMPLE = `•  Led   a team of five engineers to re-
build the payments platform,  cutting
checkout time by 40%.
▪ Shipped “one-click” refunds…`;

export function CleanPastePage() {
  const settings = useSettings();
  const [sample, setSample] = useState(SAMPLE);
  if (!settings) return null;
  const rules = settings.cleanPaste;
  const mac = /Mac/.test(navigator.platform);

  return (
    <div className="space-y-6">
      <PageHeader title="Clean Paste" description="Paste tidy plain text anywhere: no stray formatting, broken lines or double spaces." />
      <Card title="How to use it">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-600 dark:text-slate-300">
          <li>
            Press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>V</kbd>, then paste as usual ({mac ? '⌘V' : 'Ctrl+V'}).
          </li>
          {!mac && (
            <li>
              Or paste with <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>V</kbd>. VeroVault cleans the plain-text paste further.
            </li>
          )}
          <li>Or right-click a text field and choose VeroVault → Paste clean text.</li>
          <li>Turn on “Always clean paste here” for a site from the toolbar popup.</li>
        </ul>
        <div className="mt-3 border-t border-slate-200 dark:border-slate-800">
          <Switch
            label="Clean every paste, on every site"
            description="Every paste into a text field is cleaned automatically."
            checked={settings.cleanEveryPaste}
            onChange={(v) => save({ cleanEveryPaste: v })}
          />
        </div>
      </Card>
      <Card title="Rules">
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {RULES.map((r) => (
            <Switch
              key={r.key}
              label={r.label}
              description={r.description}
              checked={rules[r.key]}
              onChange={(v) => save({ cleanPaste: { ...rules, [r.key]: v } })}
            />
          ))}
        </div>
      </Card>
      <Card title="Try it">
        <div className="grid gap-4 md:grid-cols-2">
          <TextAreaField label="Before" value={sample} onChange={setSample} rows={7} />
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700 dark:text-slate-300">After</p>
            <pre aria-label="Cleaned preview" className="min-h-[10.5rem] rounded-lg bg-slate-50 p-3 text-sm whitespace-pre-wrap dark:bg-slate-900">
              {cleanText(sample, rules)}
            </pre>
          </div>
        </div>
      </Card>
    </div>
  );
}

// ── Sites & autofill ───────────────────────────────────────────────────────

export function SitesPage() {
  const settings = useSettings();
  const [rules, setRules] = useState<SiteRule[] | null>(null);
  const reload = useCallback(async () => setRules(await getVault().listSiteRules()), []);
  useEffect(() => {
    let alive = true;
    void getVault()
      .listSiteRules()
      .then((r) => alive && setRules(r));
    return () => {
      alive = false;
    };
  }, []);
  const patch = async (rule: SiteRule, p: Partial<SiteRule>) => {
    await getVault().saveSiteRule({ origin: rule.origin, ...p });
    await reload();
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Sites & autofill" description="How VeroVault behaves on web pages." />
      {settings && (
        <Card title="Autofill">
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            <Switch
              label="Show the Autofill button on forms"
              description="A small “Autofill” button appears at the bottom right of pages with a form VeroVault recognises. Click it to fill the form."
              checked={settings.showAutofillButton}
              onChange={(v) => save({ showAutofillButton: v })}
            />
            <Switch
              label="Show the V button in fields"
              description="A small button in recognised fields opens Saved Answers and “Fill this field with…”."
              checked={settings.showInlineBadge}
              onChange={(v) => save({ showInlineBadge: v })}
            />
            <Switch
              label="Replace values already in fields"
              description="Off: only empty fields are filled, so nothing you typed is overwritten."
              checked={settings.overwriteFilled}
              onChange={(v) => save({ overwriteFilled: v })}
            />
            <Switch
              label="Attach my default resume"
              description="When filling, attach your default resume to resume upload fields."
              checked={settings.attachResume}
              onChange={(v) => save({ attachResume: v })}
            />
            <Switch
              label="Highlight filled fields"
              description="Briefly outline each field VeroVault fills."
              checked={settings.highlightFilled}
              onChange={(v) => save({ highlightFilled: v })}
            />
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Never filled: passwords, card and bank details, ID numbers, and equal-opportunity questions (gender, race, veteran or disability status).
          </p>
        </Card>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Site rules</h2>
        {rules && rules.length === 0 && (
          <EmptyState title="No site rules yet">
            Turn VeroVault off for a site from the toolbar popup. Corrections you make with “Fill this field with…” are remembered here.
          </EmptyState>
        )}
        <ul className="space-y-2">
          {rules?.map((r) => {
            const learned = Object.keys(r.learnedMappings).length;
            return (
              <li key={r.id} aria-label={r.origin} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 truncate font-medium">{r.origin.replace(/^https?:\/\//, '')}</p>
                  <IconButton label={`Forget ${r.origin}`} tone="danger" onClick={() => void getVault().deleteSiteRule(r.id).then(reload)}>
                    <TrashIcon />
                  </IconButton>
                </div>
                <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={!r.disabled} onChange={(e) => void patch(r, { disabled: !e.target.checked })} className="size-4 accent-brand-600" />
                    Enabled
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input type="checkbox" checked={r.alwaysCleanPaste} onChange={(e) => void patch(r, { alwaysCleanPaste: e.target.checked })} className="size-4 accent-brand-600" />
                    Always clean paste
                  </label>
                  {learned > 0 && (
                    <span className="inline-flex items-center gap-2 text-slate-500">
                      {learned} remembered field{learned === 1 ? '' : 's'}
                      <button className="text-brand-600 underline" onClick={() => void patch(r, { learnedMappings: {} })}>
                        Forget
                      </button>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

// ── Backup ─────────────────────────────────────────────────────────────────

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function BackupPage() {
  const [exportPw, setExportPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [pending, setPending] = useState<unknown>(null);
  const [importPw, setImportPw] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setMsg(null);
    try {
      setMsg({ tone: 'success', text: await fn() });
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const doExport = () =>
    run(async () => {
      if (exportPw && exportPw.length < 8) throw new Error('Use at least 8 characters for the backup password, or leave it empty.');
      const file = await makeBackupFile(await getVault().exportData(), exportPw || undefined);
      download(`verovault-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(file));
      setExportPw('');
      return exportPw ? 'Encrypted backup downloaded.' : 'Backup downloaded. It is not encrypted, so store it somewhere safe.';
    });

  const doImport = (file: unknown, password?: string) =>
    run(async () => {
      try {
        const data = await readBackupFile(file, password);
        if (!confirm('Replace everything in VeroVault with this backup? Your current profile, resumes, answers and site rules will be overwritten.')) {
          return 'Import cancelled.';
        }
        await getVault().importData(data);
        setPending(null);
        setImportPw('');
        return `Restored ${data.resumes?.length ?? 0} resumes and ${data.answers?.length ?? 0} answers. Reload the other dashboard tabs to see them.`;
      } catch (err) {
        if (err instanceof BackupPasswordRequired) {
          setPending(file);
          return 'This backup is encrypted. Enter its password below.';
        }
        throw err;
      }
    });

  return (
    <div className="space-y-6">
      <PageHeader title="Backup" description="Move your vault to another browser or keep a copy. Backups are files on your computer; nothing is uploaded." />
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

      <Card title="Export" description="Your profile, resumes, saved answers and site rules, in one file.">
        <div className="flex flex-wrap items-end gap-3">
          <TextInput
            label="Backup password (optional)"
            type="password"
            autoComplete="new-password"
            hint="Encrypts the file. You'll need it to restore."
            value={exportPw}
            onChange={(e) => setExportPw(e.target.value)}
            className="min-w-60 flex-1"
          />
          <Button onClick={() => void doExport()} disabled={busy} className="mb-5">
            Download backup
          </Button>
        </div>
      </Card>

      <Card title="Import" description="Replaces your current data with the backup's contents. Your master password setting stays as it is.">
        <Button variant="secondary" onClick={() => fileInput.current?.click()} disabled={busy}>
          Choose backup file
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          aria-label="Backup file"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            let parsed: unknown;
            try {
              parsed = JSON.parse(await f.text());
            } catch {
              setMsg({ tone: 'error', text: 'That file is not a VeroVault backup.' });
              return;
            }
            if (isEncryptedBackup(parsed)) {
              setPending(parsed);
              setMsg(null);
            } else void doImport(parsed);
          }}
        />
        {pending !== null && (
          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void doImport(pending, importPw);
            }}
          >
            <TextInput
              label="Backup password"
              type="password"
              autoComplete="off"
              value={importPw}
              onChange={(e) => setImportPw(e.target.value)}
              className="min-w-60 flex-1"
            />
            <Button type="submit" disabled={busy || !importPw}>
              Restore
            </Button>
          </form>
        )}
      </Card>

      <Card title="Erase everything" description="Deletes all profile data, resumes, answers, site rules and the master password from this browser.">
        <Button
          variant="danger"
          onClick={async () => {
            if (!confirm('Erase everything in VeroVault? This cannot be undone.')) return;
            await getVault().wipeAll();
            await updateSettings({ onboardingComplete: false });
            location.hash = '';
            location.reload();
          }}
        >
          Erase all data
        </Button>
      </Card>
    </div>
  );
}
