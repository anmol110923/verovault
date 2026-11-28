import { useEffect, useState } from 'react';
import { Logo, UnlockForm, useVaultStatus } from '../ui/components';
import { AnswersPage } from './pages/AnswersPage';
import { EducationPage, ExperiencePage } from './pages/ExperiencePage';
import { LinksPage } from './pages/LinksPage';
import { NotesPage } from './pages/NotesPage';
import { Onboarding } from './pages/Onboarding';
import { ProfilePage } from './pages/ProfilePage';
import { ResumesPage } from './pages/ResumesPage';
import { SecurityPage } from './pages/SecurityPage';
import { BackupPage, CleanPastePage, SitesPage } from './pages/SettingsPages';
import { ProfileProvider } from './state/profile';
import { useSettings } from './state/settings';

const SECTIONS = [
  { id: 'profile', label: 'Profile', page: ProfilePage },
  { id: 'experience', label: 'Experience', page: ExperiencePage },
  { id: 'education', label: 'Education', page: EducationPage },
  { id: 'links', label: 'Links', page: LinksPage },
  { id: 'resumes', label: 'Resume Vault', page: ResumesPage },
  { id: 'answers', label: 'Saved Answers', page: AnswersPage },
  { id: 'notes', label: 'Notepad', page: NotesPage },
  { id: 'clean-paste', label: 'Clean Paste', page: CleanPastePage },
  { id: 'sites', label: 'Sites & autofill', page: SitesPage },
  { id: 'security', label: 'Security', page: SecurityPage },
  { id: 'backup', label: 'Backup', page: BackupPage },
] as const;

type SectionId = (typeof SECTIONS)[number]['id'];

function sectionFromHash(): SectionId {
  const id = location.hash.slice(1);
  return SECTIONS.some((s) => s.id === id) ? (id as SectionId) : 'profile';
}

export function App() {
  const { status } = useVaultStatus();
  const settings = useSettings();

  if (status === null || settings === null) return null;

  if (status.locked) {
    return (
      <main className="mx-auto mt-24 max-w-sm px-4">
        <div className="mb-6 flex items-center gap-3">
          <Logo size={36} />
          <h1 className="text-xl font-semibold">VeroVault is locked</h1>
        </div>
        <UnlockForm />
      </main>
    );
  }

  return (
    <ProfileProvider>
      {settings.onboardingComplete ? <Dashboard /> : <Onboarding />}
    </ProfileProvider>
  );
}

function Dashboard() {
  const [section, setSection] = useState<SectionId>(sectionFromHash);

  useEffect(() => {
    const onHash = () => {
      setSection(sectionFromHash());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const current = SECTIONS.find((s) => s.id === section)!;
  const Page = current.page;

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <nav
        aria-label="Sections"
        className="border-b border-slate-200 p-4 md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-r md:border-b-0 dark:border-slate-800"
      >
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <Logo />
          <span className="text-lg font-semibold">VeroVault</span>
        </div>
        <ul className="flex gap-1 overflow-x-auto md:flex-col">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                aria-current={section === s.id ? 'page' : undefined}
                className="block whitespace-nowrap rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 aria-[current=page]:bg-brand-50 aria-[current=page]:font-medium aria-[current=page]:text-brand-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:aria-[current=page]:bg-brand-600/20 dark:aria-[current=page]:text-brand-100"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 md:p-10">
        <div className={`mx-auto ${section === 'answers' || section === 'notes' ? 'max-w-5xl' : 'max-w-3xl'}`}>
          <Page />
        </div>
      </main>
    </div>
  );
}
