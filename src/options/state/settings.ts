import { useEffect, useState } from 'react';
import type { Settings } from '../../shared/schema';
import { getSettings, onSettingsChanged } from '../../shared/settings';

/** Live settings, updated when any extension context changes them. */
export function useSettings(): Settings | null {
  const [settings, setSettings] = useState<Settings | null>(null);
  useEffect(() => {
    let alive = true;
    void getSettings().then((s) => alive && setSettings(s));
    const off = onSettingsChanged((s) => alive && setSettings(s));
    return () => {
      alive = false;
      off();
    };
  }, []);
  return settings;
}
