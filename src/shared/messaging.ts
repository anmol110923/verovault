import type { SiteRule } from './schema';
import type { VaultStatus } from './vault';

export interface CustomFieldHintDTO {
  path: string;
  label: string;
  aliases: string[];
}

export interface SuggestedAnswer {
  id: string;
  title: string;
  body: string;
  shortBody: string;
  score: number;
}

export interface ResumeSummary {
  id: string;
  name: string;
  fileName: string;
  isDefault: boolean;
}

export interface ResumeFileDTO {
  fileName: string;
  mime: string;
  /** File bytes, base64 (runtime messages carry JSON only). */
  base64: string;
}

/**
 * Typed contract for messages that content scripts send to the service worker.
 * Extension pages (popup, options) use the Vault directly and don't need these.
 */
export interface MessageMap {
  'vault/status': { req: Record<string, never>; res: VaultStatus };
  /** Returns only the requested profile values. Content scripts never see the whole vault. */
  'autofill/values': { req: { paths: string[] }; res: Record<string, string> };
  /** Labels and aliases of custom fields (no values), for detection. */
  'autofill/customFields': { req: Record<string, never>; res: CustomFieldHintDTO[] };
  /** The rule for the sender's own origin. A page can't ask about other sites. */
  'sites/current': { req: Record<string, never>; res: SiteRule | null };
  /** Remember (or forget, with key null) what a field on the sender's site is. */
  'sites/learn': { req: { fingerprint: string; key: string | null }; res: null };
  'answers/suggest': { req: { text: string; limit?: number }; res: SuggestedAnswer[] };
  'answers/used': { req: { id: string }; res: null };
  'resumes/list': { req: Record<string, never>; res: ResumeSummary[] };
  'resumes/file': { req: { id: string }; res: ResumeFileDTO };
}

export type MessageType = keyof MessageMap;

export type Message = {
  [K in MessageType]: { type: K } & MessageMap[K]['req'];
}[MessageType];

export type MessageOf<K extends MessageType> = Extract<Message, { type: K }>;

export interface SerializedError {
  name: string;
  message: string;
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: SerializedError };

/** Message types a content script may send. Anything else is rejected by the router. */
export const CONTENT_SCRIPT_MESSAGES: ReadonlySet<MessageType> = new Set<MessageType>([
  'vault/status',
  'autofill/values',
  'autofill/customFields',
  'sites/current',
  'sites/learn',
  'answers/suggest',
  'answers/used',
  'resumes/list',
  'resumes/file',
]);

export class RemoteError extends Error {
  constructor(error: SerializedError) {
    super(error.message);
    this.name = error.name;
  }
}

export async function send<K extends MessageType>(
  type: K,
  ...payload: MessageMap[K]['req'] extends Record<string, never> ? [] : [MessageMap[K]['req']]
): Promise<MessageMap[K]['res']> {
  const result = (await chrome.runtime.sendMessage({ type, ...(payload[0] ?? {}) })) as
    | Result<MessageMap[K]['res']>
    | undefined;
  if (!result) throw new RemoteError({ name: 'NoResponse', message: 'VeroVault background did not respond.' });
  if (!result.ok) throw new RemoteError(result.error);
  return result.data;
}

/** Commands the service worker or popup sends to content scripts in a tab. */
export type TabCommand =
  | { type: 'command/fill-page' }
  | { type: 'command/clean-paste' }
  | { type: 'command/answer-picker' }
  | { type: 'command/attach-resume'; id: string }
  /** Readiness check; answered with { ok: true }. */
  | { type: 'command/ping' };

export interface FillReport {
  ok: true;
  /** Fields this frame recognised. */
  found: number;
  filled: number;
}
