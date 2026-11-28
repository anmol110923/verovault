import type { Settings } from './schema';
import { DEFAULT_CLEAN_RULES } from './textClean';

/**
 * Settings without zod, for the content script (which runs on every page and
 * should stay small). Must match SettingsSchema defaults; a unit test checks.
 */
export const SETTINGS_KEY = 'vv.settings';

export const DEFAULT_SETTINGS: Settings = {
  overwriteFilled: false,
  showAutofillButton: true,
  showInlineBadge: true,
  highlightFilled: true,
  attachResume: true,
  cleanEveryPaste: false,
  lockTimeoutMinutes: 30,
  onboardingComplete: false,
  cleanPaste: { ...DEFAULT_CLEAN_RULES },
};

export async function readSettingsLite(): Promise<Settings> {
  const got = await chrome.storage.local.get(SETTINGS_KEY);
  const raw = (got[SETTINGS_KEY] ?? {}) as Partial<Settings>;
  return { ...DEFAULT_SETTINGS, ...raw, cleanPaste: { ...DEFAULT_CLEAN_RULES, ...(raw.cleanPaste ?? {}) } };
}

export function onSettingsLiteChanged(cb: () => void): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && SETTINGS_KEY in changes) cb();
  });
}
