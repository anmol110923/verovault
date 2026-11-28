import { openVaultDB } from './db';
import { getSettings } from './settings';
import { Vault, type SessionState, type SessionStore } from './vault';

/**
 * Wires the Vault to Chrome storage. Use it only in trusted extension contexts
 * (service worker, popup, options page). Content scripts go through messaging.
 */

const SESSION_KEY = 'vv.session';

/**
 * chrome.storage.session lives in memory only and is cleared when the browser
 * restarts. Its default access level, TRUSTED_CONTEXTS, keeps it hidden from
 * content scripts.
 */
export const chromeSessionStore: SessionStore = {
  async load() {
    const got = await chrome.storage.session.get(SESSION_KEY);
    const v = got[SESSION_KEY] as SessionState | undefined;
    return v && typeof v.key === 'string' && typeof v.lastActive === 'number' ? v : null;
  },
  async save(state) {
    await chrome.storage.session.set({ [SESSION_KEY]: state });
  },
  async clear() {
    await chrome.storage.session.remove(SESSION_KEY);
  },
};

let instance: Vault | null = null;

export function getVault(): Vault {
  instance ??= new Vault({
    db: openVaultDB(),
    session: chromeSessionStore,
    lockTimeoutMs: async () => (await getSettings()).lockTimeoutMinutes * 60_000,
  });
  return instance;
}

/** Fires when the vault locks or unlocks in any extension context. */
export function onLockStateChanged(cb: () => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area !== 'session' || !(SESSION_KEY in changes)) return;
    const change = changes[SESSION_KEY];
    // Ignore "last active" heartbeats; only react to lock/unlock.
    const before = (change?.oldValue as SessionState | undefined)?.key;
    const after = (change?.newValue as SessionState | undefined)?.key;
    if (before !== after) cb();
  };
  chrome.storage.onChanged.addListener(listener);
  return () => chrome.storage.onChanged.removeListener(listener);
}
