import { useEffect, useState, type FormEvent } from 'react';
import { MIN_PASSWORD_LENGTH } from '../../shared/crypto';
import { getSettings, updateSettings } from '../../shared/settings';
import { getVault } from '../../shared/vaultClient';
import { Button, Notice, TextInput, errorMessage, useVaultStatus } from '../../ui/components';

type Mode = 'idle' | 'enable' | 'change' | 'disable';

export function SecurityPage() {
  const { status } = useVaultStatus();
  const [mode, setMode] = useState<Mode>('idle');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [timeout, setTimeoutMinutes] = useState<number | null>(null);

  useEffect(() => {
    void getSettings().then((s) => setTimeoutMinutes(s.lockTimeoutMinutes));
  }, []);

  const reset = (m: Mode = 'idle') => {
    setMode(m);
    setCurrent('');
    setNext('');
    setConfirm('');
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setDone(null);
    if ((mode === 'enable' || mode === 'change') && next !== confirm) {
      setError('The new passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const vault = getVault();
      if (mode === 'enable') await vault.enablePassword(next);
      if (mode === 'change') await vault.changePassword(current, next);
      if (mode === 'disable') await vault.disablePassword(current);
      setDone(
        mode === 'enable'
          ? 'Master password set. Your vault is now encrypted.'
          : mode === 'change'
            ? 'Master password changed.'
            : 'Master password removed. Your vault is no longer encrypted.',
      );
      reset();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!status) return null;
  const needsNew = mode === 'enable' || mode === 'change';
  const needsCurrent = mode === 'change' || mode === 'disable';

  return (
    <section className="space-y-8">
      <header>
        <h1 className="text-2xl font-semibold">Security</h1>
        <p className="mt-1 text-sm text-slate-500">
          Your data never leaves this device. A master password adds encryption at rest.
        </p>
      </header>

      <div className="space-y-4 rounded-xl border border-slate-200 p-5 dark:border-slate-800">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Master password</h2>
            <p className="mt-1 text-sm text-slate-500">
              {status.encrypted
                ? 'On. Your vault is encrypted with AES-256 and locks after inactivity.'
                : 'Off. Your vault is stored unencrypted in this browser profile.'}
            </p>
          </div>
          {mode === 'idle' &&
            (status.encrypted ? (
              <div className="flex shrink-0 gap-2">
                <Button variant="secondary" onClick={() => reset('change')}>
                  Change
                </Button>
                <Button variant="secondary" onClick={() => reset('disable')}>
                  Turn off
                </Button>
              </div>
            ) : (
              <Button className="shrink-0" onClick={() => reset('enable')}>
                Set password
              </Button>
            ))}
        </div>

        {done && <Notice tone="success">{done}</Notice>}

        {mode !== 'idle' && (
          <form onSubmit={submit} className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            {mode === 'enable' && (
              <Notice tone="warning">
                If you forget this password, your data cannot be recovered. VeroVault has no servers and no reset link.
              </Notice>
            )}
            {needsCurrent && (
              <TextInput
                label="Current password"
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
              />
            )}
            {needsNew && (
              <>
                <TextInput
                  label="New password"
                  type="password"
                  autoComplete="new-password"
                  hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
                  value={next}
                  onChange={(e) => setNext(e.target.value)}
                />
                <TextInput
                  label="Confirm new password"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </>
            )}
            {error && <Notice tone="error">{error}</Notice>}
            <div className="flex gap-2">
              <Button type="submit" variant={mode === 'disable' ? 'danger' : 'primary'} disabled={busy}>
                {busy ? 'Working…' : mode === 'enable' ? 'Encrypt vault' : mode === 'change' ? 'Change password' : 'Remove password'}
              </Button>
              <Button variant="ghost" onClick={() => reset()} disabled={busy}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </div>

      {status.encrypted && timeout !== null && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-5 dark:border-slate-800">
          <label htmlFor="lock-timeout" className="min-w-0">
            <span className="block text-base font-semibold">Auto-lock</span>
            <span className="block text-sm text-slate-500">Lock after this long without use.</span>
          </label>
          <select
            id="lock-timeout"
            value={timeout}
            onChange={async (e) => setTimeoutMinutes((await updateSettings({ lockTimeoutMinutes: Number(e.target.value) })).lockTimeoutMinutes)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            {[5, 15, 30, 60, 240, 1440].map((m) => (
              <option key={m} value={m}>
                {m < 60 ? `${m} minutes` : m === 1440 ? '24 hours' : `${m / 60} hour${m > 60 ? 's' : ''}`}
              </option>
            ))}
          </select>
        </div>
      )}
    </section>
  );
}
