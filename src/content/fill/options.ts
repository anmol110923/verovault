/**
 * Picks the right <option> or radio for a profile value: "United States" ↔ "USA",
 * "California" ↔ "CA", "yes" ↔ "Yes, I will require sponsorship".
 */

export function normalizeOption(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();
}

const PLACEHOLDER = /^(|select|select one|select an option|please select|choose|choose one|choose an option|none selected|pick one|\d+ select)$/;

const COUNTRY_GROUPS: string[][] = [
  ['united states', 'united states of america', 'usa', 'us', 'u s a', 'u s', 'america'],
  ['united kingdom', 'uk', 'u k', 'great britain', 'gb', 'britain'],
  ['united arab emirates', 'uae'],
  ['india', 'ind', 'in'],
  ['canada', 'can', 'ca'],
  ['germany', 'deutschland', 'de'],
  ['netherlands', 'the netherlands', 'holland', 'nl'],
  ['south korea', 'korea republic of', 'republic of korea', 'korea'],
  ['russia', 'russian federation'],
  ['vietnam', 'viet nam'],
  ['czech republic', 'czechia'],
  ['turkey', 'turkiye'],
  ['ireland', 'republic of ireland'],
  ['australia', 'aus', 'au'],
  ['new zealand', 'nz'],
  ['singapore', 'sg'],
  ['china', 'people s republic of china', 'prc'],
  ['taiwan', 'taiwan province of china', 'republic of china'],
  ['hong kong', 'hong kong sar', 'hong kong sar china'],
];

const US_STATES: Array<[string, string]> = [
  ['alabama', 'al'], ['alaska', 'ak'], ['arizona', 'az'], ['arkansas', 'ar'], ['california', 'ca'],
  ['colorado', 'co'], ['connecticut', 'ct'], ['delaware', 'de'], ['district of columbia', 'dc'], ['florida', 'fl'],
  ['georgia', 'ga'], ['hawaii', 'hi'], ['idaho', 'id'], ['illinois', 'il'], ['indiana', 'in'], ['iowa', 'ia'],
  ['kansas', 'ks'], ['kentucky', 'ky'], ['louisiana', 'la'], ['maine', 'me'], ['maryland', 'md'],
  ['massachusetts', 'ma'], ['michigan', 'mi'], ['minnesota', 'mn'], ['mississippi', 'ms'], ['missouri', 'mo'],
  ['montana', 'mt'], ['nebraska', 'ne'], ['nevada', 'nv'], ['new hampshire', 'nh'], ['new jersey', 'nj'],
  ['new mexico', 'nm'], ['new york', 'ny'], ['north carolina', 'nc'], ['north dakota', 'nd'], ['ohio', 'oh'],
  ['oklahoma', 'ok'], ['oregon', 'or'], ['pennsylvania', 'pa'], ['rhode island', 'ri'], ['south carolina', 'sc'],
  ['south dakota', 'sd'], ['tennessee', 'tn'], ['texas', 'tx'], ['utah', 'ut'], ['vermont', 'vt'],
  ['virginia', 'va'], ['washington', 'wa'], ['west virginia', 'wv'], ['wisconsin', 'wi'], ['wyoming', 'wy'],
];

const YES = ['yes', 'y', 'true', 'i am', 'i do', 'i will', 'i would', 'i have', 'i can', 'authorized', 'authorised'];
const NO = ['no', 'n', 'false', 'i am not', 'i do not', 'i will not', 'i would not', 'i don t', 'i cannot', 'not'];

export function yesNoOf(value: string): 'yes' | 'no' | null {
  const v = normalizeOption(value);
  if (!v) return null;
  if (NO.some((n) => v === n || v.startsWith(`${n} `))) return 'no';
  if (YES.some((y) => v === y || v.startsWith(`${y} `))) return 'yes';
  return null;
}

/** True when the choices are a yes/no pair (possibly with extra words). */
export function looksYesNo(options: string[]): boolean {
  const kinds = new Set(options.map((o) => yesNoOf(o)).filter(Boolean));
  return kinds.has('yes') && kinds.has('no');
}

/** All spellings that should be considered equal to `value`. */
export function candidatesFor(value: string): string[] {
  const v = normalizeOption(value);
  if (!v) return [];
  const out = new Set([v]);
  for (const group of COUNTRY_GROUPS) if (group.includes(v)) group.forEach((g) => out.add(g));
  for (const [name, abbr] of US_STATES) {
    if (v === name || v === abbr) {
      out.add(name);
      out.add(abbr);
    }
  }
  return [...out];
}

/**
 * Index of the option best matching `value`, or -1. Placeholder options are never chosen.
 * Free-text answers to yes/no questions (e.g. a work authorization sentence) count as "yes"
 * unless they start with a negative.
 */
export function bestOptionIndex(optionTexts: string[], value: string): number {
  const opts = optionTexts.map(normalizeOption);
  const usable = (i: number) => !PLACEHOLDER.test(opts[i]!);
  let cands = candidatesFor(value);
  if (!cands.length) return -1;

  if (looksYesNo(optionTexts)) {
    const yn = yesNoOf(value) ?? (/^(no|not|none|n a)\b/.test(cands[0]!) ? 'no' : 'yes');
    const idx = opts.findIndex((o, i) => usable(i) && yesNoOf(o) === yn);
    if (idx >= 0) return idx;
    cands = [yn];
  }

  // 1. exact
  for (let i = 0; i < opts.length; i++) if (usable(i) && cands.includes(opts[i]!)) return i;
  // 2. prefix either way ("California (CA)", "Bachelor's" vs "Bachelor's degree")
  for (let i = 0; i < opts.length; i++) {
    const o = opts[i]!;
    if (usable(i) && cands.some((c) => c.length >= 2 && (o.startsWith(`${c} `) || c.startsWith(`${o} `)))) return i;
  }
  // 3. whole-word containment for longer values
  for (let i = 0; i < opts.length; i++) {
    const o = ` ${opts[i]!} `;
    if (usable(i) && cands.some((c) => c.length >= 4 && o.includes(` ${c} `))) return i;
  }
  return -1;
}
