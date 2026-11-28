/**
 * WebCrypto helpers for the optional master password.
 *
 * Password → PBKDF2-SHA256 (600k iterations, 16-byte random salt) → AES-GCM-256 key.
 * Every encrypted value gets its own random 12-byte IV.
 */

export const PBKDF2_ITERATIONS = 600_000;
export const MIN_PASSWORD_LENGTH = 8;

export type Bytes = Uint8Array<ArrayBuffer>;

export interface EncryptedBlob {
  iv: Bytes;
  ct: ArrayBuffer;
}

export class DecryptError extends Error {
  override name = 'DecryptError';
}

const VERIFIER_PLAINTEXT = 'verovault:key-check:v1';
const enc = new TextEncoder();
const dec = new TextDecoder();

export function randomBytes(length: number): Bytes {
  return crypto.getRandomValues(new Uint8Array(length));
}

export async function deriveKey(password: string, salt: Bytes, iterations = PBKDF2_ITERATIONS): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    // Extractable so the unlocked key can live in chrome.storage.session (memory-only,
    // trusted contexts only) and survive service-worker restarts without re-prompting.
    true,
    ['encrypt', 'decrypt'],
  );
}

export async function exportKey(key: CryptoKey): Promise<string> {
  return toBase64(new Uint8Array(await crypto.subtle.exportKey('raw', key)));
}

export async function importKey(b64: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', fromBase64(b64), { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
}

export async function encryptBytes(key: CryptoKey, data: BufferSource): Promise<EncryptedBlob> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
  return { iv, ct };
}

export async function decryptBytes(key: CryptoKey, blob: EncryptedBlob): Promise<ArrayBuffer> {
  try {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: blob.iv }, key, blob.ct);
  } catch {
    throw new DecryptError('Could not decrypt vault data with this key.');
  }
}

export async function encryptJson(key: CryptoKey, value: unknown): Promise<EncryptedBlob> {
  return encryptBytes(key, enc.encode(JSON.stringify(value)));
}

export async function decryptJson(key: CryptoKey, blob: EncryptedBlob): Promise<unknown> {
  return JSON.parse(dec.decode(await decryptBytes(key, blob)));
}

export function createVerifier(key: CryptoKey): Promise<EncryptedBlob> {
  return encryptBytes(key, enc.encode(VERIFIER_PLAINTEXT));
}

export async function verifyKey(key: CryptoKey, verifier: EncryptedBlob): Promise<boolean> {
  try {
    return dec.decode(await decryptBytes(key, verifier)) === VERIFIER_PLAINTEXT;
  } catch {
    return false;
  }
}

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

export function fromBase64(b64: string): Bytes {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
