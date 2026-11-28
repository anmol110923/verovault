import { FIELD_DEF_BY_KEY } from '../../shared/taxonomy';
import type { Classification } from '../detect/classify';
import type { FoundField } from '../detect/signals';

/** Profile paths needed to fill a classified field. */
export function pathsFor(c: Classification): string[] {
  if (c.kind === 'profile') return FIELD_DEF_BY_KEY[c.key].paths;
  if (c.kind === 'custom') return [c.path];
  return [];
}

export interface ValueContext {
  /** The form has its own country-code field, so phone numbers go in without the code. */
  separateCountryCode: boolean;
}

/** The text to put into a field, or null when the profile has nothing for it. */
export function valueFor(c: Classification, values: Record<string, string>, field: FoundField, ctx: ValueContext): string | null {
  if (c.kind === 'custom') return values[c.path] ?? null;
  if (c.kind !== 'profile') return null;
  const get = (p: string) => values[p]?.trim() ?? '';

  switch (c.key) {
    case 'fullName':
      return [get('personal.firstName'), get('personal.lastName')].filter(Boolean).join(' ') || null;
    case 'phone': {
      const phone = get('personal.phone');
      const code = get('personal.phoneCountryCode');
      if (!phone) return null;
      if (ctx.separateCountryCode || !code || phone.startsWith('+') || field.kind === 'select') return phone;
      return `${code.startsWith('+') ? code : `+${code}`} ${phone}`;
    }
    case 'graduationDate':
    case 'dateOfBirth': {
      const v = get(FIELD_DEF_BY_KEY[c.key].paths[0]!);
      return v ? formatDate(v, field) : null;
    }
    default:
      return get(FIELD_DEF_BY_KEY[c.key].paths[0]!) || null;
  }
}

/** Formats "YYYY-MM" or "YYYY-MM-DD" for the field's type, placeholder or label. */
export function formatDate(value: string, field: FoundField): string {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value);
  if (!m) return value;
  const [, y, mo, d = '01'] = m;
  const type = field.signals.type;
  if (type === 'date') return `${y}-${mo}-${d}`;
  if (type === 'month') return `${y}-${mo}`;
  const hint = `${field.signals.placeholder} ${field.signals.label}`.toLowerCase();
  if (/dd\s*\/\s*mm\s*\/\s*yyyy/.test(hint)) return `${d}/${mo}/${y}`;
  if (/mm\s*\/\s*dd\s*\/\s*yyyy/.test(hint)) return `${mo}/${d}/${y}`;
  if (/mm\s*\/\s*yyyy/.test(hint)) return `${mo}/${y}`;
  if (/\byear\b|yyyy/.test(hint) && !/month|mm/.test(hint)) return y!;
  return m[3] ? `${y}-${mo}-${d}` : `${y}-${mo}`;
}
