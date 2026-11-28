import { describe, expect, it } from 'vitest';
import {
  DecryptError,
  createVerifier,
  decryptBytes,
  decryptJson,
  deriveKey,
  encryptBytes,
  encryptJson,
  exportKey,
  fromBase64,
  importKey,
  randomBytes,
  toBase64,
  verifyKey,
} from '../src/shared/crypto';

const salt = randomBytes(16);

describe('crypto', () => {
  it('round-trips JSON through AES-GCM', async () => {
    const key = await deriveKey('correct horse', salt, 1000);
    const value = { name: 'Ada', tags: ['a', 'b'], n: 3 };
    const blob = await encryptJson(key, value);
    expect(await decryptJson(key, blob)).toEqual(value);
  });

  it('uses a fresh IV for every encryption', async () => {
    const key = await deriveKey('pw-pw-pw-pw', salt, 1000);
    const a = await encryptJson(key, 'same');
    const b = await encryptJson(key, 'same');
    expect(toBase64(a.iv)).not.toBe(toBase64(b.iv));
  });

  it('rejects the wrong key', async () => {
    const right = await deriveKey('right password', salt, 1000);
    const wrong = await deriveKey('wrong password', salt, 1000);
    const blob = await encryptBytes(right, new Uint8Array([1, 2, 3]));
    await expect(decryptBytes(wrong, blob)).rejects.toBeInstanceOf(DecryptError);
    const verifier = await createVerifier(right);
    expect(await verifyKey(right, verifier)).toBe(true);
    expect(await verifyKey(wrong, verifier)).toBe(false);
  });

  it('detects tampered ciphertext', async () => {
    const key = await deriveKey('pw-pw-pw-pw', salt, 1000);
    const blob = await encryptBytes(key, new Uint8Array([9, 9, 9, 9]));
    new Uint8Array(blob.ct)[0]! ^= 0xff;
    await expect(decryptBytes(key, blob)).rejects.toBeInstanceOf(DecryptError);
  });

  it('exports and re-imports keys', async () => {
    const key = await deriveKey('pw-pw-pw-pw', salt, 1000);
    const again = await importKey(await exportKey(key));
    expect(await decryptJson(again, await encryptJson(key, 42))).toBe(42);
  });

  it('base64 handles large buffers', () => {
    const big = Uint8Array.from({ length: 200_000 }, (_, i) => (i * 31) & 0xff);
    expect(fromBase64(toBase64(big))).toEqual(big);
  });
});
