import * as c from './crypto';
import { RECORD_STORES, type RecordStore, type SecurityMeta, type StoredFile, type StoredRecord, type VaultDatabase } from './db';
import {
  MAX_RESUME_BYTES,
  NoteSchema,
  ProfileSchema,
  ResumeMetaSchema,
  SavedAnswerSchema,
  SiteRuleSchema,
  newId,
  type Note,
  type Profile,
  type ResumeMeta,
  type SavedAnswer,
  type SiteRule,
} from './schema';

// ── Errors ─────────────────────────────────────────────────────────────────

export class VaultLockedError extends Error {
  override name = 'VaultLockedError';
  constructor(message = 'VeroVault is locked. Unlock it with your master password.') {
    super(message);
  }
}
export class WrongPasswordError extends Error {
  override name = 'WrongPasswordError';
  constructor(message = 'Incorrect master password.') {
    super(message);
  }
}
export class WeakPasswordError extends Error {
  override name = 'WeakPasswordError';
}
export class VaultStateError extends Error {
  override name = 'VaultStateError';
}
export class NotFoundError extends Error {
  override name = 'NotFoundError';
}

// ── Session (where the unlocked key lives) ─────────────────────────────────

export interface SessionState {
  /** Raw AES key, base64. */
  key: string;
  lastActive: number;
}

/** In the extension this is chrome.storage.session: memory-only and limited to trusted contexts. */
export interface SessionStore {
  load(): Promise<SessionState | null>;
  save(state: SessionState): Promise<void>;
  clear(): Promise<void>;
}

export interface VaultStatus {
  encrypted: boolean;
  locked: boolean;
}

export interface VaultOptions {
  db: VaultDatabase | Promise<VaultDatabase>;
  session: SessionStore;
  lockTimeoutMs: () => Promise<number>;
  /** PBKDF2 iterations for new keys. Tests lower this; production uses the default. */
  iterations?: number;
  now?: () => number;
}

export interface NewResume {
  name: string;
  fileName: string;
  mime: string;
  bytes: ArrayBuffer;
  tags?: string[];
}

export type AnswerInput = Pick<SavedAnswer, 'title' | 'body'> &
  Partial<Pick<SavedAnswer, 'id' | 'questionVariants' | 'shortBody' | 'tags'>>;

export interface BackupData {
  profile: Profile;
  answers: SavedAnswer[];
  resumes: Array<ResumeMeta & { data: string }>;
  sites: SiteRule[];
  /** Added in 1.0; older backups have none. */
  notes?: Note[];
}

export type NoteInput = Partial<Pick<Note, 'id' | 'title' | 'body' | 'pinned'>>;

export type SiteRuleInput = Pick<SiteRule, 'origin'> &
  Partial<Pick<SiteRule, 'disabled' | 'alwaysCleanPaste' | 'learnedMappings'>>;

interface Parser<T> {
  parse(value: unknown): T;
  safeParse(value: unknown): { success: true; data: T } | { success: false };
}

const PROFILE_ID = 'main';
const SECURITY_ID = 'security';
/** Throttle for persisting "last active" so every read doesn't write to session storage. */
const ACTIVITY_WRITE_INTERVAL_MS = 30_000;

export function assertPasswordStrength(password: string): void {
  if (password.length < c.MIN_PASSWORD_LENGTH) {
    throw new WeakPasswordError(`Use at least ${c.MIN_PASSWORD_LENGTH} characters.`);
  }
}

/**
 * The single gateway to stored data. The service worker, popup and options page
 * each create one. They share state through IndexedDB and the session store, so
 * locking in one context locks them all.
 */
export class Vault {
  private readonly dbp: Promise<VaultDatabase>;
  private readonly session: SessionStore;
  private readonly lockTimeoutMs: () => Promise<number>;
  private readonly iterations: number;
  private readonly now: () => number;
  private cachedKey: { b64: string; key: CryptoKey } | null = null;

  constructor(opts: VaultOptions) {
    this.dbp = Promise.resolve(opts.db);
    this.session = opts.session;
    this.lockTimeoutMs = opts.lockTimeoutMs;
    this.iterations = opts.iterations ?? c.PBKDF2_ITERATIONS;
    this.now = opts.now ?? Date.now;
  }

  // ── Lock state ───────────────────────────────────────────────────────────

  async status(): Promise<VaultStatus> {
    if (!(await this.securityMeta())) return { encrypted: false, locked: false };
    return { encrypted: true, locked: (await this.sessionKey(false)) === null };
  }

  async unlock(password: string): Promise<void> {
    const meta = await this.securityMeta();
    if (!meta) return;
    await this.startSession(await this.keyFromPassword(password, meta));
  }

  async lock(): Promise<void> {
    this.cachedKey = null;
    await this.session.clear();
  }

  /** Locks the vault if the inactivity timeout has passed. Run from a periodic alarm. */
  async enforceAutoLock(): Promise<void> {
    await this.sessionKey(false);
  }

  async enablePassword(password: string): Promise<void> {
    assertPasswordStrength(password);
    if (await this.securityMeta()) throw new VaultStateError('A master password is already set.');
    const { key, meta } = await this.newKey(password);
    await this.reencryptAll(null, key, meta);
    await this.startSession(key);
  }

  async changePassword(current: string, next: string): Promise<void> {
    assertPasswordStrength(next);
    const oldKey = await this.keyFromPassword(current);
    const { key, meta } = await this.newKey(next);
    await this.reencryptAll(oldKey, key, meta);
    await this.startSession(key);
  }

  async disablePassword(current: string): Promise<void> {
    const oldKey = await this.keyFromPassword(current);
    await this.reencryptAll(oldKey, null, null);
    await this.lock();
  }

  // ── Profile ──────────────────────────────────────────────────────────────

  async getProfile(): Promise<Profile> {
    return (await this.getRecord('profile', PROFILE_ID, ProfileSchema)) ?? ProfileSchema.parse({});
  }

  async saveProfile(profile: Profile): Promise<Profile> {
    const next = ProfileSchema.parse({ ...profile, updatedAt: this.now() });
    await this.putRecord('profile', PROFILE_ID, next);
    return next;
  }

  /**
   * Returns only the requested profile values, by dotted path
   * ("personal.email", "experience.0.company", "custom.<fieldId>").
   * Paths the user excluded from autofill and empty values are left out.
   * This is all a content script ever receives from the profile.
   */
  async getValues(paths: string[]): Promise<Record<string, string>> {
    const profile = await this.getProfile();
    const disabled = new Set(profile.autofillDisabled);
    const out: Record<string, string> = {};
    for (const path of paths) {
      if (disabled.has(path)) continue;
      let value = resolvePath(profile, path);
      if (Array.isArray(value) && value.every((v) => typeof v === 'string')) value = value.join(', ');
      if (typeof value === 'string' && value.trim()) out[path] = value;
    }
    return out;
  }

  // ── Resumes ──────────────────────────────────────────────────────────────

  async listResumes(): Promise<ResumeMeta[]> {
    const all = await this.allRecords('resumes', ResumeMetaSchema);
    return all.sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.updatedAt - a.updatedAt);
  }

  async addResume(input: NewResume): Promise<ResumeMeta> {
    if (input.bytes.byteLength === 0) throw new VaultStateError('That file is empty.');
    if (input.bytes.byteLength > MAX_RESUME_BYTES) {
      throw new VaultStateError(`Resumes must be ${MAX_RESUME_BYTES / 1024 / 1024} MB or smaller.`);
    }
    const now = this.now();
    const existing = await this.listResumes();
    const meta = ResumeMetaSchema.parse({
      id: newId(),
      name: input.name.trim() || input.fileName,
      tags: input.tags ?? [],
      fileName: input.fileName,
      mime: input.mime || 'application/octet-stream',
      size: input.bytes.byteLength,
      isDefault: existing.length === 0,
      createdAt: now,
      updatedAt: now,
    });
    const key = await this.dataKey();
    const rec = await seal(meta.id, meta, key);
    const file = await sealFile(meta.id, input.bytes, key);
    const db = await this.db();
    const tx = db.transaction(['resumes', 'files'], 'readwrite');
    void tx.objectStore('resumes').put(rec);
    void tx.objectStore('files').put(file);
    await tx.done;
    return meta;
  }

  async updateResume(id: string, patch: Partial<Pick<ResumeMeta, 'name' | 'tags'>>): Promise<ResumeMeta> {
    const meta = await this.requireRecord('resumes', id, ResumeMetaSchema);
    const next = ResumeMetaSchema.parse({ ...meta, ...patch, updatedAt: this.now() });
    await this.putRecord('resumes', id, next);
    return next;
  }

  async setDefaultResume(id: string): Promise<void> {
    const all = await this.listResumes();
    if (!all.some((r) => r.id === id)) throw new NotFoundError('Resume not found.');
    for (const r of all) {
      if (r.isDefault !== (r.id === id)) await this.putRecord('resumes', r.id, { ...r, isDefault: r.id === id });
    }
  }

  async deleteResume(id: string): Promise<void> {
    const meta = await this.getRecord('resumes', id, ResumeMetaSchema);
    const db = await this.db();
    const tx = db.transaction(['resumes', 'files'], 'readwrite');
    void tx.objectStore('resumes').delete(id);
    void tx.objectStore('files').delete(id);
    await tx.done;
    if (meta?.isDefault) {
      const [next] = await this.listResumes();
      if (next) await this.setDefaultResume(next.id);
    }
  }

  async getResumeFile(id: string): Promise<{ meta: ResumeMeta; bytes: ArrayBuffer }> {
    const meta = await this.requireRecord('resumes', id, ResumeMetaSchema);
    const file = await (await this.db()).get('files', id);
    if (!file) throw new NotFoundError('Resume file is missing.');
    return { meta, bytes: await unsealFile(file, await this.dataKey()) };
  }

  // ── Saved answers ────────────────────────────────────────────────────────

  async listAnswers(): Promise<SavedAnswer[]> {
    const all = await this.allRecords('answers', SavedAnswerSchema);
    return all.sort((a, b) => b.usageCount - a.usageCount || b.updatedAt - a.updatedAt);
  }

  async saveAnswer(input: AnswerInput): Promise<SavedAnswer> {
    const now = this.now();
    const existing = input.id ? await this.getRecord('answers', input.id, SavedAnswerSchema) : undefined;
    const answer = SavedAnswerSchema.parse({
      ...existing,
      ...input,
      id: existing?.id ?? newId(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
    await this.putRecord('answers', answer.id, answer);
    return answer;
  }

  async recordAnswerUse(id: string): Promise<void> {
    const answer = await this.requireRecord('answers', id, SavedAnswerSchema);
    await this.putRecord('answers', id, { ...answer, usageCount: answer.usageCount + 1 });
  }

  async deleteAnswer(id: string): Promise<void> {
    await (await this.db()).delete('answers', id);
  }

  // ── Notepad ──────────────────────────────────────────────────────────────

  /** Pinned notes first, then most recently edited. */
  async listNotes(): Promise<Note[]> {
    const all = await this.allRecords('notes', NoteSchema);
    return all.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
  }

  async saveNote(input: NoteInput): Promise<Note> {
    const now = this.now();
    const existing = input.id ? await this.getRecord('notes', input.id, NoteSchema) : undefined;
    const note = NoteSchema.parse({
      ...existing,
      ...input,
      id: existing?.id ?? input.id ?? newId(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
    await this.putRecord('notes', note.id, note);
    return note;
  }

  async deleteNote(id: string): Promise<void> {
    await (await this.db()).delete('notes', id);
  }

  // ── Site rules ───────────────────────────────────────────────────────────

  async listSiteRules(): Promise<SiteRule[]> {
    const all = await this.allRecords('sites', SiteRuleSchema);
    return all.sort((a, b) => a.origin.localeCompare(b.origin));
  }

  async getSiteRule(origin: string): Promise<SiteRule | null> {
    return (await this.allRecords('sites', SiteRuleSchema)).find((r) => r.origin === origin) ?? null;
  }

  async saveSiteRule(input: SiteRuleInput): Promise<SiteRule> {
    const existing = await this.getSiteRule(input.origin);
    const rule = SiteRuleSchema.parse({
      ...existing,
      ...input,
      id: existing?.id ?? newId(),
      updatedAt: this.now(),
    });
    await this.putRecord('sites', rule.id, rule);
    return rule;
  }

  async deleteSiteRule(id: string): Promise<void> {
    await (await this.db()).delete('sites', id);
  }

  // ── Backup ───────────────────────────────────────────────────────────────

  /** Everything in the vault, decrypted, with resume files as base64. */
  async exportData(): Promise<BackupData> {
    const resumes = await Promise.all(
      (await this.listResumes()).map(async (meta) => ({ ...meta, data: c.toBase64(new Uint8Array((await this.getResumeFile(meta.id)).bytes)) })),
    );
    return {
      profile: await this.getProfile(),
      answers: await this.listAnswers(),
      resumes,
      sites: await this.listSiteRules(),
      notes: await this.listNotes(),
    };
  }

  /**
   * Replaces all data with a backup's contents. The master password setting is
   * kept: imported records are encrypted under the current key if one is set.
   */
  async importData(data: BackupData): Promise<void> {
    const profile = ProfileSchema.parse(data.profile ?? {});
    const answers = (data.answers ?? []).map((a) => SavedAnswerSchema.parse(a));
    const sites = (data.sites ?? []).map((r) => SiteRuleSchema.parse(r));
    const notes = (data.notes ?? []).map((n) => NoteSchema.parse(n));
    const resumes = (data.resumes ?? []).map((r) => ({ meta: ResumeMetaSchema.parse(r), bytes: c.fromBase64(r.data).buffer }));
    if (resumes.length && !resumes.some((r) => r.meta.isDefault)) resumes[0]!.meta.isDefault = true;

    const key = await this.dataKey();
    const sealed = {
      profile: [await seal(PROFILE_ID, profile, key)],
      answers: await Promise.all(answers.map((a) => seal(a.id, a, key))),
      sites: await Promise.all(sites.map((r) => seal(r.id, r, key))),
      resumes: await Promise.all(resumes.map((r) => seal(r.meta.id, r.meta, key))),
      notes: await Promise.all(notes.map((n) => seal(n.id, n, key))),
    };
    const files = await Promise.all(resumes.map((r) => sealFile(r.meta.id, r.bytes, key)));

    const db = await this.db();
    const tx = db.transaction([...RECORD_STORES, 'files'], 'readwrite');
    for (const store of [...RECORD_STORES, 'files'] as const) void tx.objectStore(store).clear();
    for (const store of RECORD_STORES) for (const rec of sealed[store]) void tx.objectStore(store).put(rec);
    for (const f of files) void tx.objectStore('files').put(f);
    await tx.done;
  }

  // ── Danger zone ──────────────────────────────────────────────────────────

  /** Erases every stored record, including the master password, and locks. */
  async wipeAll(): Promise<void> {
    const db = await this.db();
    const stores = [...RECORD_STORES, 'files', 'meta'] as const;
    const tx = db.transaction(stores, 'readwrite');
    for (const s of stores) void tx.objectStore(s).clear();
    await tx.done;
    await this.lock();
  }

  // ── Internals ────────────────────────────────────────────────────────────

  private db(): Promise<VaultDatabase> {
    return this.dbp;
  }

  private async securityMeta(): Promise<SecurityMeta | undefined> {
    return (await this.db()).get('meta', SECURITY_ID);
  }

  private async newKey(password: string): Promise<{ key: CryptoKey; meta: SecurityMeta }> {
    const salt = c.randomBytes(16);
    const key = await c.deriveKey(password, salt, this.iterations);
    const meta: SecurityMeta = {
      id: SECURITY_ID,
      salt,
      iterations: this.iterations,
      verifier: await c.createVerifier(key),
    };
    return { key, meta };
  }

  private async keyFromPassword(password: string, known?: SecurityMeta): Promise<CryptoKey> {
    const meta = known ?? (await this.securityMeta());
    if (!meta) throw new VaultStateError('No master password is set.');
    const key = await c.deriveKey(password, meta.salt, meta.iterations);
    if (!(await c.verifyKey(key, meta.verifier))) throw new WrongPasswordError();
    return key;
  }

  private async startSession(key: CryptoKey): Promise<void> {
    const b64 = await c.exportKey(key);
    this.cachedKey = { b64, key };
    await this.session.save({ key: b64, lastActive: this.now() });
  }

  /** The unlocked key, or null when locked or timed out (which also locks). */
  private async sessionKey(touch: boolean): Promise<CryptoKey | null> {
    const state = await this.session.load();
    if (!state) {
      this.cachedKey = null;
      return null;
    }
    const now = this.now();
    if (now - state.lastActive > (await this.lockTimeoutMs())) {
      await this.lock();
      return null;
    }
    if (touch && now - state.lastActive > ACTIVITY_WRITE_INTERVAL_MS) {
      await this.session.save({ ...state, lastActive: now });
    }
    if (this.cachedKey?.b64 !== state.key) {
      this.cachedKey = { b64: state.key, key: await c.importKey(state.key) };
    }
    return this.cachedKey.key;
  }

  /** The key to read and write data with: null when no password is set. Throws if locked. */
  private async dataKey(): Promise<CryptoKey | null> {
    if (!(await this.securityMeta())) return null;
    const key = await this.sessionKey(true);
    if (!key) throw new VaultLockedError();
    return key;
  }

  private async getRecord<T>(store: RecordStore, id: string, schema: Parser<T>): Promise<T | undefined> {
    const rec = await (await this.db()).get(store, id);
    if (!rec) return undefined;
    return schema.parse(await unseal(rec, await this.dataKey()));
  }

  private async requireRecord<T>(store: RecordStore, id: string, schema: Parser<T>): Promise<T> {
    const value = await this.getRecord(store, id, schema);
    if (value === undefined) throw new NotFoundError('Item not found.');
    return value;
  }

  /** All valid records in a store. Records that fail validation are skipped rather than breaking the list. */
  private async allRecords<T>(store: RecordStore, schema: Parser<T>): Promise<T[]> {
    const recs = await (await this.db()).getAll(store);
    if (recs.length === 0) return [];
    const key = await this.dataKey();
    const out: T[] = [];
    for (const rec of recs) {
      const parsed = schema.safeParse(await unseal(rec, key));
      if (parsed.success) out.push(parsed.data);
    }
    return out;
  }

  private async putRecord(store: RecordStore, id: string, value: unknown): Promise<void> {
    const rec = await seal(id, value, await this.dataKey());
    await (await this.db()).put(store, rec);
  }

  /**
   * Rewrites every record under a new key, or under none. The crypto runs between
   * a read transaction and a write transaction, because IndexedDB transactions
   * auto-commit across non-IndexedDB awaits. The write is a single transaction,
   * so the vault is never left half-migrated.
   */
  private async reencryptAll(from: CryptoKey | null, to: CryptoKey | null, meta: SecurityMeta | null): Promise<void> {
    const db = await this.db();
    const read = db.transaction([...RECORD_STORES, 'files'], 'readonly');
    const [records, files] = await Promise.all([
      Promise.all(RECORD_STORES.map((s) => read.objectStore(s).getAll())),
      read.objectStore('files').getAll(),
    ]);
    await read.done;

    const resealed = await Promise.all(
      records.map((list) => Promise.all(list.map(async (rec) => seal(rec.id, await unseal(rec, from), to)))),
    );
    const resealedFiles = await Promise.all(files.map(async (f) => sealFile(f.id, await unsealFile(f, from), to)));

    const write = db.transaction([...RECORD_STORES, 'files', 'meta'], 'readwrite');
    RECORD_STORES.forEach((store, i) => {
      for (const rec of resealed[i] ?? []) void write.objectStore(store).put(rec);
    });
    for (const f of resealedFiles) void write.objectStore('files').put(f);
    if (meta) void write.objectStore('meta').put(meta);
    else void write.objectStore('meta').delete(SECURITY_ID);
    await write.done;
  }
}

// ── Envelope helpers ───────────────────────────────────────────────────────

async function seal(id: string, value: unknown, key: CryptoKey | null): Promise<StoredRecord> {
  return key ? { id, enc: await c.encryptJson(key, value) } : { id, data: value };
}

async function unseal(rec: StoredRecord, key: CryptoKey | null): Promise<unknown> {
  if (!rec.enc) return rec.data;
  if (!key) throw new VaultLockedError();
  return c.decryptJson(key, rec.enc);
}

async function sealFile(id: string, bytes: ArrayBuffer, key: CryptoKey | null): Promise<StoredFile> {
  return key ? { id, enc: await c.encryptBytes(key, bytes) } : { id, data: bytes };
}

async function unsealFile(file: StoredFile, key: CryptoKey | null): Promise<ArrayBuffer> {
  if (file.enc) {
    if (!key) throw new VaultLockedError();
    return c.decryptBytes(key, file.enc);
  }
  if (!file.data) throw new NotFoundError('Resume file is empty.');
  return file.data;
}

/** Resolves "a.b.0.c" in a profile. "custom.<id>" resolves a custom field by id. */
export function resolvePath(profile: Profile, path: string): unknown {
  if (path.startsWith('custom.')) {
    const fieldId = path.slice('custom.'.length);
    return profile.customFields.find((f) => f.id === fieldId)?.value;
  }
  let cur: unknown = profile;
  for (const part of path.split('.')) {
    if (cur === null || typeof cur !== 'object') return undefined;
    if (!Object.prototype.hasOwnProperty.call(cur, part)) return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}
