import { openVaultDB } from '../src/shared/db';
import { Vault, type SessionState, type SessionStore } from '../src/shared/vault';

export class MemorySession implements SessionStore {
  state: SessionState | null = null;
  async load() {
    return this.state;
  }
  async save(state: SessionState) {
    this.state = { ...state };
  }
  async clear() {
    this.state = null;
  }
}

let dbCounter = 0;

/** A vault on a fresh in-memory database, a controllable clock and fast PBKDF2. */
export function makeVault(opts: { timeoutMs?: number } = {}) {
  const clock = { now: 1_700_000_000_000 };
  const session = new MemorySession();
  const db = openVaultDB(`vv-test-${++dbCounter}`);
  const make = () =>
    new Vault({
      db,
      session,
      lockTimeoutMs: async () => opts.timeoutMs ?? 30 * 60_000,
      iterations: 1_000,
      now: () => clock.now,
    });
  return { vault: make(), makeSibling: make, session, db, clock };
}

export const bytes = (s: string) => new TextEncoder().encode(s).buffer as ArrayBuffer;
export const text = (b: ArrayBuffer) => new TextDecoder().decode(b);
