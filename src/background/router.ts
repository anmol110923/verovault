import { toBase64 } from '../shared/crypto';
import { CONTENT_SCRIPT_MESSAGES, type Message, type MessageMap, type Result } from '../shared/messaging';
import { rankAnswers } from '../shared/matchAnswer';
import { FIELD_DEF_BY_KEY, type FieldKey } from '../shared/taxonomy';
import type { Vault } from '../shared/vault';

export interface SenderInfo {
  /** Extension id of the sender. Must be ours. */
  id?: string;
  /** Origin of the frame that sent the message. */
  origin?: string;
  url?: string;
}

export interface RouterContext {
  vault: Vault;
  extensionId: string;
  /** e.g. "chrome-extension://<id>" */
  extensionOrigin: string;
}

type Handlers = {
  [K in keyof MessageMap]: (
    msg: Extract<Message, { type: K }>,
    sender: SenderInfo,
    ctx: RouterContext,
  ) => Promise<MessageMap[K]['res']>;
};

const str = (v: unknown, name: string, max = 2000): string => {
  if (typeof v !== 'string') throw new TypeError(`${name} must be a string`);
  return v.slice(0, max);
};

const handlers: Handlers = {
  'vault/status': (_msg, _sender, { vault }) => vault.status(),

  'autofill/values': async (msg, _sender, { vault }) => {
    if (!Array.isArray(msg.paths) || msg.paths.some((p) => typeof p !== 'string')) {
      throw new TypeError('paths must be an array of strings');
    }
    return vault.getValues(msg.paths.slice(0, 200));
  },

  'autofill/customFields': async (_msg, _sender, { vault }) => {
    const profile = await vault.getProfile();
    const disabled = new Set(profile.autofillDisabled);
    return profile.customFields
      .filter((f) => f.label.trim() && f.value.trim() && !disabled.has(`custom.${f.id}`))
      .map((f) => ({ path: `custom.${f.id}`, label: f.label, aliases: f.aliases }));
  },

  'sites/current': async (_msg, sender, { vault }) => {
    const origin = senderOrigin(sender);
    return origin ? vault.getSiteRule(origin) : null;
  },

  'sites/learn': async (msg, sender, { vault }) => {
    const origin = senderOrigin(sender);
    if (!origin) return null;
    const fingerprint = str(msg.fingerprint, 'fingerprint', 64);
    const key = msg.key === null ? null : str(msg.key, 'key', 80);
    if (key !== null && !key.startsWith('custom.') && !Object.hasOwn(FIELD_DEF_BY_KEY, key)) throw new TypeError('Unknown field key');
    const rule = await vault.getSiteRule(origin);
    const learnedMappings = { ...(rule?.learnedMappings ?? {}) };
    if (key === null) delete learnedMappings[fingerprint];
    else learnedMappings[fingerprint] = key as FieldKey | `custom.${string}`;
    await vault.saveSiteRule({ origin, learnedMappings });
    return null;
  },

  'answers/suggest': async (msg, _sender, { vault }) => {
    const text = str(msg.text, 'text', 500);
    const limit = Math.min(Math.max(Number(msg.limit) || 5, 1), 20);
    const answers = (await vault.listAnswers()).filter((a) => a.body.trim());
    return rankAnswers(text, answers, limit).map(({ answer, score }) => ({
      id: answer.id,
      title: answer.title,
      body: answer.body,
      shortBody: answer.shortBody,
      score,
    }));
  },

  'answers/used': async (msg, _sender, { vault }) => {
    await vault.recordAnswerUse(str(msg.id, 'id', 64));
    return null;
  },

  'resumes/list': async (_msg, _sender, { vault }) =>
    (await vault.listResumes()).map((r) => ({ id: r.id, name: r.name, fileName: r.fileName, isDefault: r.isDefault })),

  'resumes/file': async (msg, _sender, { vault }) => {
    const { meta, bytes } = await vault.getResumeFile(str(msg.id, 'id', 64));
    return { fileName: meta.fileName, mime: meta.mime, base64: toBase64(new Uint8Array(bytes)) };
  },
};

function senderOrigin(sender: SenderInfo): string | null {
  if (sender.origin && sender.origin !== 'null') return sender.origin;
  try {
    return sender.url ? new URL(sender.url).origin : null;
  } catch {
    return null;
  }
}

function isMessage(value: unknown): value is Message {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { type?: unknown }).type === 'string' &&
    Object.prototype.hasOwnProperty.call(handlers, (value as { type: string }).type)
  );
}

/**
 * Validates and dispatches one runtime message. Accepts messages only from this
 * extension. Content scripts are limited to CONTENT_SCRIPT_MESSAGES.
 */
export async function routeMessage(raw: unknown, sender: SenderInfo, ctx: RouterContext): Promise<Result<unknown>> {
  try {
    if (sender.id !== ctx.extensionId) throw new Error('Rejected message from another extension.');
    if (!isMessage(raw)) throw new Error('Unknown message.');
    const fromExtensionPage = senderOrigin(sender) === ctx.extensionOrigin;
    if (!fromExtensionPage && !CONTENT_SCRIPT_MESSAGES.has(raw.type)) {
      throw new Error(`"${raw.type}" is not allowed from web pages.`);
    }
    const handler = handlers[raw.type] as (m: Message, s: SenderInfo, c: RouterContext) => Promise<unknown>;
    return { ok: true, data: await handler(raw, sender, ctx) };
  } catch (err) {
    const e = err instanceof Error ? err : new Error(String(err));
    return { ok: false, error: { name: e.name, message: e.message } };
  }
}
