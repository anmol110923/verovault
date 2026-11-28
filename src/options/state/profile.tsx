import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Profile } from '../../shared/schema';
import { getVault } from '../../shared/vaultClient';
import { errorMessage } from '../../ui/components';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

interface ProfileContextValue {
  profile: Profile;
  update: (fn: (p: Profile) => Profile) => void;
  saveState: SaveState;
  saveError: string | null;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);
const SAVE_DELAY_MS = 400;

/**
 * Loads the profile once and autosaves edits after a short pause. Pending edits
 * are flushed when the page is hidden or closed, so nothing typed is lost.
 */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const latest = useRef<Profile | null>(null);
  const pending = useRef<Profile | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    getVault()
      .getProfile()
      .then((p) => {
        if (!alive) return;
        latest.current = p;
        setProfile(p);
      })
      .catch((err) => alive && setLoadError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, []);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const toSave = pending.current;
    if (!toSave) return;
    pending.current = null;
    setSaveState('saving');
    try {
      await getVault().saveProfile(toSave);
      // Only report "saved" if nothing newer is waiting.
      if (!pending.current) setSaveState('saved');
      setSaveError(null);
    } catch (err) {
      pending.current ??= toSave; // retry on next edit or flush
      setSaveState('error');
      setSaveError(errorMessage(err));
    }
  }, []);

  const update = useCallback(
    (fn: (p: Profile) => Profile) => {
      if (!latest.current) return;
      const next = fn(latest.current);
      latest.current = next;
      pending.current = next;
      setProfile(next);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush],
  );

  useEffect(() => {
    const onHide = () => void flush();
    const onVisibility = () => document.visibilityState === 'hidden' && onHide();
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
      void flush();
    };
  }, [flush]);

  if (loadError) return <p className="p-10 text-sm text-red-600">Could not load your profile: {loadError}</p>;
  if (!profile) return null;
  return (
    <ProfileValue profile={profile} update={update} saveState={saveState} saveError={saveError}>
      {children}
    </ProfileValue>
  );
}

function ProfileValue({ children, ...ctx }: ProfileContextValue & { children: ReactNode }) {
  const { profile, update, saveState, saveError } = ctx;
  const value = useMemo(() => ({ profile, update, saveState, saveError }), [profile, update, saveState, saveError]);
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside <ProfileProvider>');
  return ctx;
}

type ObjectSection = 'personal' | 'address' | 'work' | 'links';

/** Read and write one flat section of the profile, e.g. `useSection('personal')`. */
export function useSection<S extends ObjectSection>(section: S) {
  const { profile, update } = useProfile();
  const set = useCallback(
    <K extends keyof Profile[S]>(key: K, value: Profile[S][K]) =>
      update((p) => ({ ...p, [section]: { ...p[section], [key]: value } })),
    [section, update],
  );
  return [profile[section], set] as const;
}

/** Whether a profile path is used for autofill, plus a toggle. */
export function useAutofillFlag(path: string) {
  const { profile, update } = useProfile();
  const enabled = !profile.autofillDisabled.includes(path);
  const toggle = useCallback(
    () =>
      update((p) => ({
        ...p,
        autofillDisabled: p.autofillDisabled.includes(path)
          ? p.autofillDisabled.filter((x) => x !== path)
          : [...p.autofillDisabled, path],
      })),
    [path, update],
  );
  return [enabled, toggle] as const;
}
