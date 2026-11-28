import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Bytes, EncryptedBlob } from './crypto';

/**
 * IndexedDB layout. Every data record is an envelope that holds either the plain
 * value (`data`) or its AES-GCM ciphertext (`enc`) when a master password is set.
 * Record ids are opaque UUIDs (or the fixed id "main" for the profile), so nothing
 * readable, such as a site origin, sits outside the envelope.
 */
export interface StoredRecord {
  id: string;
  data?: unknown;
  enc?: EncryptedBlob;
}

/** Resume file bytes, kept apart from resume metadata so listing resumes never decrypts files. */
export interface StoredFile {
  id: string;
  data?: ArrayBuffer;
  enc?: EncryptedBlob;
}

export interface SecurityMeta {
  id: 'security';
  salt: Bytes;
  iterations: number;
  verifier: EncryptedBlob;
}

export interface VaultDB extends DBSchema {
  profile: { key: string; value: StoredRecord };
  resumes: { key: string; value: StoredRecord };
  files: { key: string; value: StoredFile };
  answers: { key: string; value: StoredRecord };
  sites: { key: string; value: StoredRecord };
  notes: { key: string; value: StoredRecord };
  meta: { key: string; value: SecurityMeta };
}

export const RECORD_STORES = ['profile', 'resumes', 'answers', 'sites', 'notes'] as const;
export type RecordStore = (typeof RECORD_STORES)[number];
export const ALL_STORES = [...RECORD_STORES, 'files', 'meta'] as const;

export const DB_NAME = 'verovault';
/** v2 added the notes store. Upgrades only ever add stores, so old data is kept. */
const DB_VERSION = 2;

export type VaultDatabase = IDBPDatabase<VaultDB>;

export function openVaultDB(name = DB_NAME): Promise<VaultDatabase> {
  return openDB<VaultDB>(name, DB_VERSION, {
    upgrade(db) {
      for (const store of ALL_STORES) {
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath: 'id' });
      }
    },
  });
}
