import {
  EEO_PATTERNS,
  FIELD_DEFS,
  SENSITIVE_AUTOCOMPLETE,
  SENSITIVE_PATTERNS,
  matchesAny,
  normalizeText,
  type FieldKey,
} from '../../shared/taxonomy';
import type { FoundField, Signals } from './signals';

/** How much each kind of hint counts. Autocomplete is authoritative. */
const WEIGHTS: Record<Exclude<keyof Signals, 'autocomplete' | 'type'>, number> = {
  label: 10,
  legend: 6,
  placeholder: 8,
  attrs: 7,
  title: 6,
  preceding: 6,
};
const MIN_SCORE = 6;

export interface CustomFieldHint {
  path: string;
  label: string;
  aliases: string[];
}

export type Classification =
  | { kind: 'profile'; key: FieldKey; score: number }
  | { kind: 'custom'; path: string; score: number }
  | { kind: 'resume' }
  | { kind: 'question' }
  | { kind: 'blocked'; reason: 'sensitive' | 'eeo' }
  | { kind: 'unknown' };

function texts(s: Signals): Array<[keyof typeof WEIGHTS, string]> {
  return (Object.keys(WEIGHTS) as Array<keyof typeof WEIGHTS>).map((k) => [k, normalizeText(s[k])]);
}

export function isSensitive(s: Signals): boolean {
  if (SENSITIVE_AUTOCOMPLETE.test(s.autocomplete)) return true;
  return texts(s).some(([source, t]) => source !== 'preceding' && matchesAny(t, SENSITIVE_PATTERNS)) ||
    matchesAny(normalizeText(s.preceding.slice(-60)), SENSITIVE_PATTERNS);
}

export function isEeo(s: Signals): boolean {
  return texts(s).some(([source, t]) => (source === 'preceding' ? matchesAny(t.slice(-80), EEO_PATTERNS) : matchesAny(t, EEO_PATTERNS)));
}

/** Scores every profile key against a field's signals. Highest first. */
export function scoreKeys(s: Signals): Array<{ key: FieldKey; score: number }> {
  const ac = s.autocomplete.split(/\s+/).filter((t) => t && t !== 'on' && t !== 'off');
  const normalized = texts(s);
  const out: Array<{ key: FieldKey; score: number }> = [];
  for (const def of FIELD_DEFS) {
    let score = 0;
    if (def.autocomplete && ac.some((t) => def.autocomplete!.includes(t))) score += 100;
    for (const [source, text] of normalized) {
      if (!text) continue;
      if (matchesAny(text, def.include) && !(def.exclude && matchesAny(text, def.exclude))) score += WEIGHTS[source];
    }
    if (def.key === 'email' && s.type === 'email') score += 8;
    if ((def.key === 'phone' || def.key === 'phoneCountryCode') && s.type === 'tel') score += 3;
    if (score > 0) out.push({ key: def.key, score });
  }
  return out.sort((a, b) => b.score - a.score);
}

function scoreCustom(s: Signals, hints: CustomFieldHint[]): { path: string; score: number } | null {
  const normalized = texts(s);
  let best: { path: string; score: number } | null = null;
  for (const h of hints) {
    const phrases = [h.label, ...h.aliases].map(normalizeText).filter((p) => p.length >= 3);
    let score = 0;
    for (const [source, text] of normalized) {
      if (text && phrases.some((p) => text === p || (text.includes(p) && p.length >= 5))) score += WEIGHTS[source];
    }
    if (score > (best?.score ?? 0)) best = { path: h.path, score };
  }
  return best && best.score >= MIN_SCORE ? best : null;
}

const RESUME = /\b(resume|résumé|cv|curriculum vitae)\b/;
const NOT_RESUME = /\b(cover|letter|transcript|photo|portfolio|writing sample)\b/;

/**
 * Decides what a field is. `learned` holds the user's corrections for this site
 * (fingerprint → profile key or "custom.<id>"), which beat the heuristics.
 */
export function classify(field: FoundField, opts: { custom?: CustomFieldHint[]; learned?: string } = {}): Classification {
  const s = field.signals;
  if (isSensitive(s)) return { kind: 'blocked', reason: 'sensitive' };

  if (field.kind === 'file') {
    const all = texts(s).map(([, t]) => t).join(' ');
    return RESUME.test(all) && !NOT_RESUME.test(all) ? { kind: 'resume' } : { kind: 'unknown' };
  }

  if (opts.learned) {
    return opts.learned.startsWith('custom.')
      ? { kind: 'custom', path: opts.learned, score: 1000 }
      : { kind: 'profile', key: opts.learned as FieldKey, score: 1000 };
  }

  if (isEeo(s)) return { kind: 'blocked', reason: 'eeo' };

  const [best] = scoreKeys(s);
  const custom = opts.custom?.length ? scoreCustom(s, opts.custom) : null;

  if (custom && (!best || custom.score > best.score)) return { kind: 'custom', ...custom };
  if (best && best.score >= MIN_SCORE) return { kind: 'profile', key: best.key, score: best.score };

  // Unmatched free-text fields with a real question become Saved Answer candidates.
  const q = (s.label || s.legend || s.preceding).trim();
  if ((field.kind === 'textarea' || field.kind === 'editable') && q.length >= 8) return { kind: 'question' };
  if (field.kind === 'text' && q.split(/\s+/).length >= 6) return { kind: 'question' };
  return { kind: 'unknown' };
}
