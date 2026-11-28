import type { ReactNode } from 'react';
import type { Profile } from '../shared/schema';
import { Button } from '../ui/components';
import { ArrowDownIcon, ArrowUpIcon, EmptyState, IconButton, PlusIcon, SelectField, TextField, TrashIcon } from '../ui/form';
import { moveItem, replaceAt } from './lib';
import { useAutofillFlag, useProfile, useSection } from './state/profile';

/** Small switch in a field's label row: is this value used for autofill? */
export function AutofillToggle({ path }: { path: string }) {
  const [enabled, toggle] = useAutofillFlag(path);
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      title={enabled ? 'Used for autofill. Click to exclude.' : 'Not used for autofill. Click to include.'}
      className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
        enabled
          ? 'text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800'
          : 'bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-200'
      }`}
    >
      <span className="sr-only">Use for autofill: </span>
      {enabled ? 'Autofill on' : 'Autofill off'}
    </button>
  );
}

type FlatSection = 'personal' | 'address' | 'work' | 'links';
type StringKeys<S extends FlatSection> = {
  [K in keyof Profile[S]]: Profile[S][K] extends string ? K : never;
}[keyof Profile[S]] &
  string;

/** A text input bound to `profile[section][field]`, with its autofill toggle. */
export function ProfileText<S extends FlatSection>({
  section,
  field,
  label,
  onBlurNormalize,
  ...rest
}: {
  section: S;
  field: StringKeys<S>;
  label: string;
  type?: 'text' | 'email' | 'tel' | 'url' | 'date';
  placeholder?: string;
  hint?: ReactNode;
  className?: string;
  inputMode?: 'text' | 'email' | 'tel' | 'url' | 'numeric';
  list?: string;
  /** Applied when the field loses focus, e.g. adding https:// to links. */
  onBlurNormalize?: (value: string) => string;
}) {
  const [data, set] = useSection(section);
  const value = data[field as keyof typeof data] as unknown as string;
  const setValue = (v: string) => set(field as keyof Profile[S], v as Profile[S][keyof Profile[S]]);
  return (
    <TextField
      {...rest}
      label={label}
      value={value}
      onChange={setValue}
      onBlur={
        onBlurNormalize
          ? () => {
              const n = onBlurNormalize(value);
              if (n !== value) setValue(n);
            }
          : undefined
      }
      aside={<AutofillToggle path={`${section}.${field}`} />}
    />
  );
}

export const YES_NO_OPTIONS = [
  { value: '', label: 'Not set' },
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
] as const;

export function ProfileYesNo({ field, label }: { field: 'requiresSponsorship' | 'willingToRelocate'; label: string }) {
  const [work, set] = useSection('work');
  return (
    <SelectField
      label={label}
      value={work[field]}
      onChange={(v) => set(field, v as '' | 'yes' | 'no')}
      options={YES_NO_OPTIONS}
      aside={<AutofillToggle path={`work.${field}`} />}
    />
  );
}

/** "Saving… / Saved / error" next to page titles. */
export function SaveIndicator() {
  const { saveState, saveError } = useProfile();
  const text =
    saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'All changes saved' : saveState === 'error' ? `Not saved: ${saveError}` : '';
  return (
    <p
      role="status"
      aria-live="polite"
      className={`text-xs ${saveState === 'error' ? 'text-red-600' : 'text-slate-500'}`}
    >
      {text}
    </p>
  );
}

/**
 * Editable list of cards with add, remove and reorder. Used for experience,
 * education, languages, custom fields and extra links.
 */
export function ListEditor<T extends { id: string }>({
  items,
  onChange,
  create,
  render,
  itemLabel,
  addLabel,
  emptyTitle,
  emptyHint,
}: {
  items: T[];
  onChange: (items: T[]) => void;
  create: () => T;
  render: (item: T, set: (next: T) => void, index: number) => ReactNode;
  /** Accessible name for an item, used in the reorder and remove buttons. */
  itemLabel: (item: T, index: number) => string;
  addLabel: string;
  emptyTitle: string;
  emptyHint?: ReactNode;
}) {
  return (
    <div className="space-y-3">
      {items.length === 0 && <EmptyState title={emptyTitle}>{emptyHint}</EmptyState>}
      {items.map((item, i) => {
        const name = itemLabel(item, i);
        return (
          <article
            key={item.id}
            aria-label={name}
            className="relative rounded-xl border border-slate-200 bg-white p-5 pt-4 dark:border-slate-800 dark:bg-slate-900/40"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">{name}</h3>
              <div className="flex shrink-0">
                <IconButton label={`Move ${name} up`} disabled={i === 0} onClick={() => onChange(moveItem(items, i, -1))}>
                  <ArrowUpIcon />
                </IconButton>
                <IconButton
                  label={`Move ${name} down`}
                  disabled={i === items.length - 1}
                  onClick={() => onChange(moveItem(items, i, 1))}
                >
                  <ArrowDownIcon />
                </IconButton>
                <IconButton label={`Remove ${name}`} tone="danger" onClick={() => onChange(items.filter((x) => x.id !== item.id))}>
                  <TrashIcon />
                </IconButton>
              </div>
            </div>
            {render(item, (next) => onChange(replaceAt(items, i, next)), i)}
          </article>
        );
      })}
      <Button variant="secondary" onClick={() => onChange([...items, create()])}>
        <PlusIcon />
        {addLabel}
      </Button>
    </div>
  );
}
