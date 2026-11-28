import { useId, useState, type KeyboardEvent, type ReactNode, type SelectHTMLAttributes } from 'react';

export const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm shadow-xs outline-none placeholder:text-slate-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30 disabled:bg-slate-50 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:disabled:bg-slate-800/60';

interface FieldShellProps {
  id: string;
  label: string;
  hint?: ReactNode;
  /** Rendered at the right of the label row, e.g. an autofill toggle. */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}

function FieldShell({ id, label, hint, aside, className = '', children }: FieldShellProps) {
  return (
    <div className={className}>
      <div className="mb-1 flex min-h-5 items-center justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-slate-700 dark:text-slate-300">
          {label}
        </label>
        {aside}
      </div>
      {children}
      {hint && (
        <div id={`${id}-hint`} className="mt-1 text-xs text-slate-500">
          {hint}
        </div>
      )}
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  type?: 'text' | 'email' | 'tel' | 'url' | 'date' | 'month' | 'number';
  placeholder?: string;
  hint?: ReactNode;
  aside?: ReactNode;
  disabled?: boolean;
  className?: string;
  list?: string;
  inputMode?: 'text' | 'email' | 'tel' | 'url' | 'numeric' | 'decimal';
}

export function TextField({ label, value, onChange, hint, aside, className, ...rest }: TextFieldProps) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} aside={aside} className={className}>
      <input
        id={id}
        {...rest}
        type={rest.type ?? 'text'}
        // Stop Chrome's own autofill from popping over the vault editor.
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={inputClass}
      />
    </FieldShell>
  );
}

interface TextAreaFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
  hint?: ReactNode;
  aside?: ReactNode;
  className?: string;
  /** Show a live character and word count under the field. */
  counter?: boolean;
}

export function TextAreaField({ label, value, onChange, rows = 4, placeholder, hint, aside, className, counter }: TextAreaFieldProps) {
  const id = useId();
  const words = value.trim() ? value.trim().split(/\s+/).length : 0;
  const footer =
    counter || hint ? (
      <span className="flex justify-between gap-4">
        <span>{hint}</span>
        {counter && (
          <span className="shrink-0 tabular-nums">
            {value.length.toLocaleString()} chars · {words.toLocaleString()} words
          </span>
        )}
      </span>
    ) : undefined;
  return (
    <FieldShell id={id} label={label} hint={footer} aside={aside} className={className}>
      <textarea
        id={id}
        rows={rows}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={footer ? `${id}-hint` : undefined}
        className={`${inputClass} resize-y leading-relaxed`}
      />
    </FieldShell>
  );
}

interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
  hint?: ReactNode;
  aside?: ReactNode;
}

export function SelectField({ label, value, onChange, options, hint, aside, className, ...rest }: SelectFieldProps) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} aside={aside} className={className}>
      <select id={id} {...rest} value={value} onChange={(e) => onChange(e.target.value)} className={inputClass}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

export function Checkbox({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 rounded border-slate-300 accent-brand-600"
      />
      {label}
    </label>
  );
}

/** Chips with free-text entry. Enter or comma adds a tag, Backspace on empty removes the last one. */
export function TagInput({
  label,
  values,
  onChange,
  placeholder = 'Type and press Enter',
  hint,
  className,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  hint?: ReactNode;
  className?: string;
}) {
  const id = useId();
  const [draft, setDraft] = useState('');

  const commit = (raw: string) => {
    const additions = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!additions.length) return;
    const seen = new Set(values.map((v) => v.toLowerCase()));
    const next = [...values];
    for (const a of additions) {
      if (!seen.has(a.toLowerCase())) {
        next.push(a);
        seen.add(a.toLowerCase());
      }
    }
    onChange(next);
    setDraft('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commit(draft);
    } else if (e.key === 'Backspace' && !draft && values.length) {
      onChange(values.slice(0, -1));
    }
  };

  return (
    <FieldShell id={id} label={label} hint={hint} className={className}>
      <div className={`${inputClass} flex flex-wrap items-center gap-1.5 py-1.5`}>
        {values.map((v) => (
          <span
            key={v}
            className="inline-flex items-center gap-1 rounded-md bg-brand-50 py-0.5 pr-1 pl-2 text-xs font-medium text-brand-700 dark:bg-brand-600/20 dark:text-brand-100"
          >
            {v}
            <button
              type="button"
              aria-label={`Remove ${v}`}
              onClick={() => onChange(values.filter((x) => x !== v))}
              className="rounded px-1 text-brand-500 hover:bg-brand-100 hover:text-brand-700 dark:hover:bg-brand-600/30"
            >
              ×
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          autoComplete="off"
          placeholder={values.length ? '' : placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => commit(draft)}
          className="min-w-24 flex-1 bg-transparent py-0.5 text-sm outline-none placeholder:text-slate-400"
        />
      </div>
    </FieldShell>
  );
}

export function Card({ title, description, actions, children }: { title?: string; description?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/40">
      {(title || actions) && (
        <header className="mb-4 flex items-start justify-between gap-4">
          <div>
            {title && <h2 className="text-base font-semibold">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, description, aside }: { title: string; description?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>
      {aside}
    </header>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 px-6 py-10 text-center dark:border-slate-700">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-1 text-sm text-slate-500">{children}</div>}
    </div>
  );
}

export function IconButton({ label, onClick, disabled, children, tone = 'default' }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode; tone?: 'default' | 'danger' }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex size-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent dark:hover:bg-slate-800 ${tone === 'danger' ? 'hover:text-red-600' : 'hover:text-slate-900 dark:hover:text-white'}`}
    >
      {children}
    </button>
  );
}

/** Minimal inline icons (24px grid, stroke = currentColor). */
const icon = (d: string) =>
  function Icon() {
    return (
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={d} />
      </svg>
    );
  };

export const ArrowUpIcon = icon('M12 19V5M5 12l7-7 7 7');
export const ArrowDownIcon = icon('M12 5v14M19 12l-7 7-7-7');
export const TrashIcon = icon('M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6');
export const PlusIcon = icon('M12 5v14M5 12h14');
export const DownloadIcon = icon('M12 3v12M7 10l5 5 5-5M5 21h14');
export const EyeIcon = icon('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z');
export const StarIcon = icon('M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z');
export const SearchIcon = icon('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3');
export const CopyIcon = icon('M9 9h11v11H9zM5 15H4V4h11v1');
