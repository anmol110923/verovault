/**
 * Clean Paste transforms. Pure and dependency-free: used by the content
 * script, the popup's Clean Text box and the settings preview.
 */

export interface CleanRules {
  collapseSpaces: boolean;
  joinWrappedLines: boolean;
  trimLines: boolean;
  removeInvisible: boolean;
  normalizeBullets: boolean;
  fixHyphenation: boolean;
  asciiPunctuation: boolean;
}

export const DEFAULT_CLEAN_RULES: CleanRules = {
  collapseSpaces: true,
  joinWrappedLines: true,
  trimLines: true,
  removeInvisible: true,
  normalizeBullets: true,
  fixHyphenation: true,
  asciiPunctuation: false,
};

const BULLET_START = /^[ \t]*[•◦▪▫‣⁃●○■□►▸·*–—][ \t]+/;
const LIST_ITEM = /^[ \t]*(- |\d{1,3}[.)] |[a-z][.)] )/i;

export function cleanText(input: string, rules: CleanRules = DEFAULT_CLEAN_RULES): string {
  let t = input.replace(/\r\n?/g, '\n');

  if (rules.removeInvisible) {
    t = t.replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, '').replace(/[\u00A0\u2007\u202F\u2009\u200A]/g, ' ');
  }
  if (rules.fixHyphenation) {
    // "experi-\nence" → "experience" (lowercase continuation only, so "Jean-\nPaul" stays).
    t = t.replace(/(\p{L})-[ \t]*\n[ \t]*(\p{Ll})/gu, '$1$2');
  }

  let lines = t.split('\n');
  if (rules.normalizeBullets) lines = lines.map((l) => l.replace(BULLET_START, '- '));
  if (rules.trimLines) lines = lines.map((l) => l.trim());

  if (rules.joinWrappedLines) {
    // Single newlines inside a paragraph are wraps; blank lines and list items are real breaks.
    const out: string[] = [];
    for (const line of lines) {
      const prev = out[out.length - 1];
      const joinable = prev !== undefined && prev.trim() !== '' && line.trim() !== '' && !LIST_ITEM.test(line);
      if (joinable) out[out.length - 1] = `${prev.replace(/[ \t]+$/, '')} ${line.replace(/^[ \t]+/, '')}`;
      else out.push(line);
    }
    lines = out;
  }
  t = lines.join('\n');

  if (rules.collapseSpaces) {
    t = t.replace(/[ \t]+/g, ' ').replace(/ +\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  }
  if (rules.asciiPunctuation) {
    t = t
      .replace(/[“”„‟″]/g, '"')
      .replace(/[‘’‚‛′]/g, "'")
      .replace(/[–—―]/g, '-')
      .replace(/…/g, '...');
  }
  return t.trim();
}
