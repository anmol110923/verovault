import * as c from './crypto';
import type { BackupData } from './vault';

/**
 * Backup file format. Optionally encrypted with its own password (PBKDF2 → AES-GCM),
 * separate from the master password, so a backup can be restored anywhere.
 */
export const BACKUP_FORMAT = 'verovault-backup';

interface Base {
  format: typeof BACKUP_FORMAT;
  version: 1;
  exportedAt: string;
}
export type BackupFile =
  | (Base & { encrypted: false; data: BackupData })
  | (Base & { encrypted: true; salt: string; iterations: number; iv: string; ct: string });

export class BackupPasswordRequired extends Error {
  override name = 'BackupPasswordRequired';
  constructor() {
    super('This backup is encrypted. Enter its password.');
  }
}
export class InvalidBackupError extends Error {
  override name = 'InvalidBackupError';
}

export async function makeBackupFile(data: BackupData, password?: string, iterations = c.PBKDF2_ITERATIONS): Promise<BackupFile> {
  const base: Base = { format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString() };
  if (!password) return { ...base, encrypted: false, data };
  const salt = c.randomBytes(16);
  const key = await c.deriveKey(password, salt, iterations);
  const blob = await c.encryptJson(key, data);
  return {
    ...base,
    encrypted: true,
    salt: c.toBase64(salt),
    iterations,
    iv: c.toBase64(blob.iv),
    ct: c.toBase64(new Uint8Array(blob.ct)),
  };
}

export function isEncryptedBackup(file: unknown): boolean {
  return typeof file === 'object' && file !== null && (file as { encrypted?: unknown }).encrypted === true;
}

export async function readBackupFile(file: unknown, password?: string): Promise<BackupData> {
  const f = file as Partial<BackupFile> | null;
  if (!f || f.format !== BACKUP_FORMAT || f.version !== 1) throw new InvalidBackupError('This is not a VeroVault backup file.');
  if (!f.encrypted) {
    const data = (f as { data?: BackupData }).data;
    if (!data || typeof data !== 'object') throw new InvalidBackupError('The backup file is empty or damaged.');
    return data;
  }
  if (!password) throw new BackupPasswordRequired();
  const enc = f as Extract<BackupFile, { encrypted: true }>;
  const key = await c.deriveKey(password, c.fromBase64(enc.salt), enc.iterations);
  try {
    return (await c.decryptJson(key, { iv: c.fromBase64(enc.iv), ct: c.fromBase64(enc.ct).buffer })) as BackupData;
  } catch {
    throw new InvalidBackupError('Wrong backup password, or the file is damaged.');
  }
}
