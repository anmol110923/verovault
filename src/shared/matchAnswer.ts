/**
 * Ranks Saved Answers against a question found on a page. Plain token overlap
 * (cosine over word sets, light stemming) is enough: answers are few, the
 * questions are short, and it all runs on-device.
 */

const STOP = new Set([
  'a', 'an', 'the', 'to', 'of', 'in', 'for', 'on', 'at', 'is', 'are', 'be', 'do', 'does', 'did', 'and', 'or',
  'this', 'that', 'it', 'its', 'with', 'as', 'by', 'from', 'please', 'any', 'some', 'can', 'could', 'would',
  'will', 'have', 'has', 'i', 'me', 'my', 'us', 'our', 'briefly', 'describe', 'explain', 'share', 'give',
  'provide', 'answer', 'question', 'optional', 'required', 'words', 'characters', 'max', 'maximum', 'least',
]);

function stem(w: string): string {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('es')) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

export function tokens(text: string): Set<string> {
  const out = new Set<string>();
  for (const raw of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (!raw || STOP.has(raw) || raw.length < 2) continue;
    out.add(stem(raw));
  }
  return out;
}

export function similarity(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let shared = 0;
  for (const t of A) if (B.has(t)) shared++;
  return shared / Math.sqrt(A.size * B.size);
}

export interface Rankable {
  id: string;
  title: string;
  questionVariants: string[];
  tags: string[];
  body: string;
}

export interface Ranked<T> {
  answer: T;
  score: number;
}

/** Answers ordered by how well they fit `question`. Scores are 0–1 (tag bonus can push slightly above). */
export function rankAnswers<T extends Rankable>(question: string, answers: T[], limit = 5): Ranked<T>[] {
  const q = question.trim();
  if (!q) return answers.slice(0, limit).map((answer) => ({ answer, score: 0 }));
  const qTokens = tokens(q);
  return answers
    .map((answer) => {
      let score = Math.max(...[answer.title, ...answer.questionVariants].map((v) => similarity(q, v)), 0);
      if (answer.tags.some((t) => tokens(t).size && [...tokens(t)].every((x) => qTokens.has(x)))) score += 0.1;
      // Searching by words in the answer body helps the picker's search box.
      if (score < 0.2 && q.length >= 3 && answer.body.toLowerCase().includes(q.toLowerCase())) score = 0.2;
      return { answer, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/** Score above which a suggestion is shown as a confident match. */
export const CONFIDENT_MATCH = 0.5;

/** Fills {{company}} and {{role}} placeholders. Unknown placeholders are left for the user to see. */
export function fillPlaceholders(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, name: string) => vars[name.toLowerCase()]?.trim() || m);
}

export function hasPlaceholders(text: string): boolean {
  return /\{\{\s*\w+\s*\}\}/.test(text);
}
