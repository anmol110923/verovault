/** Small pure helpers for the dashboard. Kept free of React and Chrome so they're unit-testable. */

export function moveItem<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return [...items];
  const next = [...items];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item as T);
  return next;
}

export function replaceAt<T>(items: readonly T[], index: number, item: T): T[] {
  return items.map((x, i) => (i === index ? item : x));
}

/** Adds https:// to bare domains ("github.com/ada" → "https://github.com/ada"). Leaves empty values alone. */
export function normalizeUrl(raw: string): string {
  const v = raw.trim();
  if (!v) return '';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v) || v.startsWith('mailto:')) return v;
  return `https://${v.replace(/^\/+/, '')}`;
}

export function isLikelyUrl(raw: string): boolean {
  const v = raw.trim();
  if (!v) return true;
  try {
    const u = new URL(normalizeUrl(v));
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname.includes('.');
  } catch {
    return false;
  }
}

export function isLikelyEmail(raw: string): boolean {
  const v = raw.trim();
  return !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** "2024-03" → "Mar 2024". Unparseable input is returned as is. */
export function formatMonth(value: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (!m) return value;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  return d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' });
}

export function dateRange(start: string, end: string, current: boolean): string {
  const s = formatMonth(start);
  const e = current ? 'Present' : formatMonth(end);
  if (!s && !e) return '';
  return [s, e].filter(Boolean).join(' – ');
}

export function splitLines(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

/** Case-insensitive match of every whitespace-separated term against any of the haystacks. */
export function matchesQuery(query: string, ...haystacks: Array<string | string[]>): boolean {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const text = haystacks.flat().join('\n').toLowerCase();
  return terms.every((t) => text.includes(t));
}

export const RESUME_ACCEPT = '.pdf,.doc,.docx,.odt,.rtf,.txt,application/pdf';

/** "Ada_Lovelace-Resume_2025.pdf" → "Ada Lovelace Resume 2025" */
export function resumeNameFromFile(fileName: string): string {
  return fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || fileName;
}
