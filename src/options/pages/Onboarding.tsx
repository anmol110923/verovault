import { useState, type FormEvent, type ReactNode } from 'react';
import { MIN_PASSWORD_LENGTH } from '../../shared/crypto';
import { updateSettings } from '../../shared/settings';
import { getVault } from '../../shared/vaultClient';
import { Button, Logo, Notice, TextInput, errorMessage } from '../../ui/components';
import { ProfileText, SaveIndicator } from '../components';
import { normalizeUrl } from '../lib';
import { ResumeDropZone, uploadResumes } from './ResumesPage';

const STEPS = ['About you', 'Resume', 'Security', 'Done'] as const;

const finish = () => updateSettings({ onboardingComplete: true });

export function Onboarding() {
  const [step, setStep] = useState(0);
  const next = () => setStep((s) => Math.min(s + 1, STEPS.length - 1));

  return (
    <div className="mx-auto max-w-xl px-4 py-10 sm:py-16">
      <header className="mb-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Logo size={36} />
          <div>
            <p className="text-lg font-semibold leading-tight">Welcome to VeroVault</p>
            <p className="text-sm text-slate-500">Fill once. Forget forever.</p>
          </div>
        </div>
        {step < STEPS.length - 1 && (
          <Button variant="ghost" className="text-xs" onClick={() => void finish()}>
            Skip setup
          </Button>
        )}
      </header>

      <ol aria-label="Setup progress" className="mb-8 grid grid-cols-4 gap-2">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined}>
            <div className={`h-1.5 rounded-full ${i <= step ? 'bg-brand-600' : 'bg-slate-200 dark:bg-slate-800'}`} />
            <span className={`mt-1.5 block text-xs ${i === step ? 'font-medium text-slate-900 dark:text-white' : 'text-slate-500'}`}>{label}</span>
          </li>
        ))}
      </ol>

      {step === 0 && <AboutStep onNext={next} />}
      {step === 1 && <ResumeStep onNext={next} />}
      {step === 2 && <SecurityStep onNext={next} />}
      {step === 3 && <DoneStep />}
    </div>
  );
}

function Step({ title, description, children, footer }: { title: string; description: ReactNode; children?: ReactNode; footer: ReactNode }) {
  return (
    <section aria-labelledby="step-title" className="space-y-6">
      <div>
        <h1 id="step-title" className="text-2xl font-semibold">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      {children}
      <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-800">{footer}</div>
    </section>
  );
}

function AboutStep({ onNext }: { onNext: () => void }) {
  return (
    <Step
      title="The basics"
      description="These are asked on nearly every form. You can add everything else from the dashboard later."
      footer={
        <>
          <SaveIndicator />
          <Button onClick={onNext}>Continue</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <ProfileText section="personal" field="firstName" label="First name" />
        <ProfileText section="personal" field="lastName" label="Last name" />
        <ProfileText section="personal" field="email" label="Email" type="email" inputMode="email" />
        <ProfileText section="personal" field="phone" label="Phone" type="tel" inputMode="tel" />
        <ProfileText
          section="links"
          field="linkedin"
          label="LinkedIn"
          type="url"
          inputMode="url"
          placeholder="linkedin.com/in/you"
          onBlurNormalize={normalizeUrl}
          className="sm:col-span-2"
        />
      </div>
    </Step>
  );
}

function ResumeStep({ onNext }: { onNext: () => void }) {
  const [added, setAdded] = useState<string[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  return (
    <Step
      title="Add your resume"
      description="It's stored only on this device. VeroVault can attach it to upload fields for you."
      footer={
        <>
          <span />
          <Button variant={added.length ? 'primary' : 'secondary'} onClick={onNext}>
            {added.length ? 'Continue' : 'Skip for now'}
          </Button>
        </>
      }
    >
      <ResumeDropZone
        compact
        onFiles={async (files) => {
          const errs = await uploadResumes(files);
          setErrors(errs);
          const failed = new Set(errs.map((e) => e.slice(0, e.indexOf(':'))));
          setAdded((a) => [...a, ...files.map((f) => f.name).filter((n) => !failed.has(n))]);
        }}
      />
      {added.length > 0 && <Notice tone="success">Added: {added.join(', ')}</Notice>}
      {errors.map((e) => (
        <Notice key={e} tone="error">
          {e}
        </Notice>
      ))}
    </Step>
  );
}

function SecurityStep({ onNext }: { onNext: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await getVault().enablePassword(password);
      onNext();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <Step
        title="Protect your vault (optional)"
        description="A master password encrypts everything with AES-256. You'll unlock it once per browser session."
        footer={
          <>
            <Button variant="ghost" onClick={onNext}>
              No password
            </Button>
            <Button type="submit" disabled={busy || !password}>
              {busy ? 'Encrypting…' : 'Set password'}
            </Button>
          </>
        }
      >
        <Notice tone="warning">Forgotten passwords can't be recovered. There are no servers and no reset link.</Notice>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            label="Master password"
            type="password"
            autoComplete="new-password"
            hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <TextInput
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        {error && <Notice tone="error">{error}</Notice>}
      </Step>
    </form>
  );
}

function DoneStep() {
  return (
    <Step
      title="You're set"
      description="Add experience, education and saved answers from the dashboard whenever you like."
      footer={
        <>
          <span />
          <Button onClick={() => void finish()}>Open dashboard</Button>
        </>
      }
    >
      <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
        <li>
          <kbd className="rounded border border-slate-300 px-1.5 py-0.5 text-xs dark:border-slate-700">Alt</kbd>+
          <kbd className="rounded border border-slate-300 px-1.5 py-0.5 text-xs dark:border-slate-700">Shift</kbd>+
          <kbd className="rounded border border-slate-300 px-1.5 py-0.5 text-xs dark:border-slate-700">F</kbd> fills the form on the current page.
        </li>
        <li>
          <kbd className="rounded border border-slate-300 px-1.5 py-0.5 text-xs dark:border-slate-700">Alt</kbd>+
          <kbd className="rounded border border-slate-300 px-1.5 py-0.5 text-xs dark:border-slate-700">Shift</kbd>+
          <kbd className="rounded border border-slate-300 px-1.5 py-0.5 text-xs dark:border-slate-700">V</kbd> pastes clean text.
        </li>
        <li>Nothing you save ever leaves this device.</li>
      </ul>
    </Step>
  );
}
