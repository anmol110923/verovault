import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { MAX_RESUME_BYTES, type ResumeMeta } from '../../shared/schema';
import { getVault } from '../../shared/vaultClient';
import { Button, Notice, errorMessage } from '../../ui/components';
import { DownloadIcon, EmptyState, EyeIcon, IconButton, PageHeader, StarIcon, TagInput, TrashIcon } from '../../ui/form';
import { RESUME_ACCEPT, formatBytes, resumeNameFromFile } from '../lib';

/** Stores each file in the vault. Returns one error message per file that failed. */
export async function uploadResumes(files: Iterable<File>): Promise<string[]> {
  const errors: string[] = [];
  for (const file of files) {
    if (file.size > MAX_RESUME_BYTES) {
      errors.push(`${file.name}: larger than ${formatBytes(MAX_RESUME_BYTES)}.`);
      continue;
    }
    try {
      await getVault().addResume({
        name: resumeNameFromFile(file.name),
        fileName: file.name,
        mime: file.type,
        bytes: await file.arrayBuffer(),
      });
    } catch (err) {
      errors.push(`${file.name}: ${errorMessage(err)}`);
    }
  }
  return errors;
}

async function resumeBlobUrl(id: string): Promise<{ url: string; meta: ResumeMeta }> {
  const { meta, bytes } = await getVault().getResumeFile(id);
  return { url: URL.createObjectURL(new Blob([bytes], { type: meta.mime })), meta };
}

/** Drag-and-drop or click-to-browse upload area. */
export function ResumeDropZone({ onFiles, compact = false }: { onFiles: (files: File[]) => void; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    onFiles([...e.dataTransfer.files]);
  };
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={`rounded-xl border-2 border-dashed text-center transition ${compact ? 'px-4 py-6' : 'px-6 py-10'} ${
        over ? 'border-brand-500 bg-brand-50 dark:bg-brand-600/10' : 'border-slate-300 dark:border-slate-700'
      }`}
    >
      <p className="font-medium">Drop resumes here</p>
      <p className="mt-1 text-sm text-slate-500">PDF, DOCX, DOC, ODT, RTF or TXT, up to {formatBytes(MAX_RESUME_BYTES)} each</p>
      <Button variant="secondary" className="mt-4" onClick={() => input.current?.click()}>
        Choose files
      </Button>
      <input
        ref={input}
        type="file"
        multiple
        accept={RESUME_ACCEPT}
        aria-label="Upload resumes"
        className="sr-only"
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
    </div>
  );
}

export function ResumesPage() {
  const [resumes, setResumes] = useState<ResumeMeta[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => setResumes(await getVault().listResumes()), []);
  useEffect(() => {
    let alive = true;
    void getVault()
      .listResumes()
      .then((r) => alive && setResumes(r));
    return () => {
      alive = false;
    };
  }, []);

  const run = async (fn: () => Promise<unknown>) => {
    setErrors([]);
    try {
      await fn();
    } catch (err) {
      setErrors([errorMessage(err)]);
    }
    await reload();
  };

  const onFiles = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setErrors(await uploadResumes(files));
    await reload();
    setBusy(false);
  };

  const preview = (id: string) =>
    run(async () => {
      const { url } = await resumeBlobUrl(id);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    });

  const download = (id: string) =>
    run(async () => {
      const { url, meta } = await resumeBlobUrl(id);
      const a = document.createElement('a');
      a.href = url;
      a.download = meta.fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resume Vault"
        description="Keep every version on this device. The default is offered first on upload fields."
      />
      <ResumeDropZone onFiles={(f) => void onFiles(f)} />
      {busy && <Notice>Saving…</Notice>}
      {errors.map((e) => (
        <Notice key={e} tone="error">
          {e}
        </Notice>
      ))}

      {resumes && resumes.length === 0 && <EmptyState title="No resumes yet">Upload one above to get started.</EmptyState>}

      <ul className="space-y-3">
        {resumes?.map((r) => (
          <ResumeRow
            key={r.id}
            resume={r}
            onRename={(name) => run(() => getVault().updateResume(r.id, { name }))}
            onTags={(tags) => run(() => getVault().updateResume(r.id, { tags }))}
            onDefault={() => run(() => getVault().setDefaultResume(r.id))}
            onPreview={() => void preview(r.id)}
            onDownload={() => void download(r.id)}
            onDelete={() => {
              if (confirm(`Delete “${r.name}”? This removes the file from VeroVault.`)) void run(() => getVault().deleteResume(r.id));
            }}
          />
        ))}
      </ul>
    </div>
  );
}

function ResumeRow({
  resume: r,
  onRename,
  onTags,
  onDefault,
  onPreview,
  onDownload,
  onDelete,
}: {
  resume: ResumeMeta;
  onRename: (name: string) => Promise<void>;
  onTags: (tags: string[]) => Promise<void>;
  onDefault: () => void;
  onPreview: () => void;
  onDownload: () => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(r.name);
  const added = new Date(r.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' });

  return (
    <li aria-label={r.name} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/40">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <input
              aria-label={`Name of ${r.name}`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => {
                const next = name.trim();
                if (!next) setName(r.name);
                else if (next !== r.name) void onRename(next);
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              className="w-full min-w-0 rounded-md border border-transparent bg-transparent px-1 py-0.5 text-base font-semibold outline-none hover:border-slate-300 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 dark:hover:border-slate-700"
            />
            {r.isDefault && (
              <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-600/20 dark:text-brand-100">
                Default
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate px-1 text-xs text-slate-500">
            {r.fileName} · {formatBytes(r.size)} · added {added}
          </p>
        </div>
        <div className="flex shrink-0 items-center">
          {!r.isDefault && (
            <Button variant="ghost" className="px-2 py-1 text-xs" onClick={onDefault}>
              <StarIcon />
              Make default
            </Button>
          )}
          <IconButton label={`Preview ${r.name}`} onClick={onPreview}>
            <EyeIcon />
          </IconButton>
          <IconButton label={`Download ${r.name}`} onClick={onDownload}>
            <DownloadIcon />
          </IconButton>
          <IconButton label={`Delete ${r.name}`} tone="danger" onClick={onDelete}>
            <TrashIcon />
          </IconButton>
        </div>
      </div>
      <TagInput
        label="Tags"
        values={r.tags}
        onChange={(tags) => void onTags(tags)}
        placeholder="e.g. frontend, design, 1-page"
        className="mt-3"
      />
    </li>
  );
}
