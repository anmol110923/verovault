import { expect, test, waitForSaved } from './fixtures';

const pdf = (name: string, body = '%PDF-1.4 test') => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(body) });

test('onboarding: basics, resume, no password, then dashboard', async ({ openExtensionPage }) => {
  const page = await openExtensionPage('src/options/index.html');
  await expect(page.getByRole('heading', { name: 'The basics' })).toBeVisible();
  await page.getByLabel('First name').fill('Ada');
  await page.getByLabel('Email').fill('ada@example.com');
  await page.getByLabel('LinkedIn').fill('linkedin.com/in/ada');
  await page.getByLabel('LinkedIn').blur();
  await expect(page.getByLabel('LinkedIn')).toHaveValue('https://linkedin.com/in/ada');
  await waitForSaved(page);
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Add your resume' })).toBeVisible();
  await page.getByLabel('Upload resumes').setInputFiles(pdf('Ada_Resume.pdf'));
  await expect(page.getByText('Added: Ada_Resume.pdf')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  await page.getByRole('button', { name: 'No password' }).click();
  await page.getByRole('button', { name: 'Open dashboard' }).click();

  await expect(page.getByRole('navigation', { name: 'Sections' })).toBeVisible();
  await expect(page.getByLabel('First name')).toHaveValue('Ada');
  await page.reload();
  await expect(page.getByLabel('Email')).toHaveValue('ada@example.com');
  await page.getByRole('link', { name: 'Resume Vault' }).click();
  await expect(page.getByRole('listitem', { name: 'Ada Resume' })).toBeVisible();
});

test('profile autosaves and remembers autofill toggles', async ({ openExtensionPage, skipOnboarding }) => {
  await skipOnboarding();
  const page = await openExtensionPage('src/options/index.html#profile');

  await page.getByLabel('Last name').fill('Lovelace');
  await page.getByLabel('City').fill('London');
  await page.getByRole('combobox', { name: 'Requires visa sponsorship' }).selectOption('no');

  // Date of birth starts excluded from autofill; email starts included.
  const dobToggle = page.getByRole('button', { name: 'Use for autofill: Autofill off' });
  await expect(dobToggle).toHaveCount(1);
  await dobToggle.click();
  await expect(page.getByRole('button', { name: 'Use for autofill: Autofill off' })).toHaveCount(0);

  await page.getByLabel('Skills').fill('TypeScript, Figma');
  await page.getByLabel('Skills').press('Enter');
  await expect(page.getByRole('button', { name: 'Remove Figma' })).toBeVisible();
  await waitForSaved(page);

  await page.reload();
  await expect(page.getByLabel('Last name')).toHaveValue('Lovelace');
  await expect(page.getByLabel('City')).toHaveValue('London');
  await expect(page.getByRole('combobox', { name: 'Requires visa sponsorship' })).toHaveValue('no');
  await expect(page.getByRole('button', { name: 'Use for autofill: Autofill off' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Remove TypeScript' })).toBeVisible();
});

test('experience entries can be added, reordered and removed', async ({ openExtensionPage, skipOnboarding }) => {
  await skipOnboarding();
  const page = await openExtensionPage('src/options/index.html#experience');

  await page.getByRole('button', { name: 'Add position' }).click();
  // Cards are named after their content, so address them by position while typing.
  await page.getByRole('article').nth(0).getByLabel('Job title').fill('Engineer');
  await page.getByRole('article').nth(0).getByLabel('Company').fill('Acme');
  const card = page.getByRole('article', { name: 'Engineer at Acme' });
  await card.getByLabel('I currently work here').check();
  await expect(card.getByLabel('End')).toBeDisabled();

  await page.getByRole('button', { name: 'Add position' }).click();
  await page.getByRole('article').nth(1).getByLabel('Job title').fill('Intern');
  await page.getByRole('article').nth(1).getByLabel('Company').fill('Startup');

  await page.getByRole('button', { name: 'Move Intern at Startup up' }).click();
  await expect(page.getByRole('article').first()).toHaveAccessibleName('Intern at Startup');
  await waitForSaved(page);

  await page.reload();
  await expect(page.getByRole('article').first()).toHaveAccessibleName('Intern at Startup');
  await page.getByRole('button', { name: 'Remove Intern at Startup' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await waitForSaved(page);
  await page.reload();
  await expect(page.getByRole('article', { name: 'Engineer at Acme' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Engineer at Acme' }).getByLabel('I currently work here')).toBeChecked();
});

test('resume vault: upload, default, rename, delete', async ({ openExtensionPage, skipOnboarding }) => {
  await skipOnboarding();
  const page = await openExtensionPage('src/options/index.html#resumes');
  await expect(page.getByText('No resumes yet')).toBeVisible();

  await page.getByLabel('Upload resumes').setInputFiles([pdf('frontend.pdf'), pdf('design.pdf')]);
  const frontend = page.getByRole('listitem', { name: 'frontend' });
  const design = page.getByRole('listitem', { name: 'design' });
  await expect(frontend.getByText('Default', { exact: true })).toBeVisible();
  await expect(design.getByText('Default', { exact: true })).toHaveCount(0);

  await design.getByRole('button', { name: 'Make default' }).click();
  await expect(page.getByRole('listitem', { name: 'design' }).getByText('Default', { exact: true })).toBeVisible();
  await expect(page.getByRole('main').getByRole('listitem').first()).toHaveAccessibleName('design');

  const nameInput = page.getByRole('textbox', { name: 'Name of frontend' });
  await nameInput.fill('Frontend 2025');
  await nameInput.press('Enter');
  await expect(page.getByRole('listitem', { name: 'Frontend 2025' })).toBeVisible();

  // Rejects oversized files.
  await page.getByLabel('Upload resumes').setInputFiles(pdf('huge.pdf', 'x'.repeat(11 * 1024 * 1024)));
  await expect(page.getByRole('alert')).toContainText('huge.pdf: larger than 10.0 MB');

  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Delete design' }).click();
  await expect(page.getByRole('listitem', { name: 'design' })).toHaveCount(0);
  // The remaining resume becomes the default.
  await expect(page.getByRole('listitem', { name: 'Frontend 2025' }).getByText('Default', { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('listitem', { name: 'Frontend 2025' })).toBeVisible();
});

test('saved answers: starter, edit, search, delete', async ({ openExtensionPage, skipOnboarding }) => {
  await skipOnboarding();
  const page = await openExtensionPage('src/options/index.html#answers');

  const starters = page.getByRole('region', { name: 'Starter questions' });
  await starters.getByRole('button', { name: '+ Tell me about yourself' }).click();
  await expect(page.getByLabel('Question', { exact: true })).toHaveValue('Tell me about yourself');
  await expect(page.getByLabel("Other ways it's asked")).toHaveValue(/Introduce yourself/);
  await page.getByLabel('Answer', { exact: true }).fill('I build analytical engines and write their programs.');
  await expect(page.getByText('8 words')).toBeVisible();

  await page.getByRole('button', { name: 'New answer' }).click();
  await expect(page.getByLabel('Question', { exact: true })).toHaveValue('Untitled question');
  await page.getByLabel('Question', { exact: true }).fill('Notice period');
  await page.getByLabel('Answer', { exact: true }).fill('Two weeks.');
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();

  await page.getByLabel('Search answers').fill('engines');
  const list = page.getByRole('list', { name: 'Answers' });
  await expect(list.getByRole('button')).toHaveCount(1);
  await expect(list.getByRole('button')).toContainText('Tell me about yourself');
  await page.getByLabel('Search answers').fill('');

  await page.reload();
  await expect(page.getByRole('list', { name: 'Answers' }).getByRole('button')).toHaveCount(2);
  await page.getByRole('list', { name: 'Answers' }).getByRole('button', { name: /Tell me about yourself/ }).click();
  await expect(page.getByLabel('Answer', { exact: true })).toHaveValue('I build analytical engines and write their programs.');

  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Delete answer' }).click();
  await expect(page.getByRole('list', { name: 'Answers' }).getByRole('button')).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole('list', { name: 'Answers' }).getByRole('button')).toHaveCount(1);
});

test('notepad: create, autosave, pin, search, delete; quick notes in the popup', async ({ openExtensionPage, skipOnboarding }) => {
  await skipOnboarding();
  const page = await openExtensionPage('src/options/index.html#notes');
  await expect(page.getByText('No notes yet')).toBeVisible();

  await page.getByRole('button', { name: 'New note' }).click();
  await page.getByLabel('Note title').fill('Recruiters');
  await page.getByLabel('Note', { exact: true }).fill('Jane at Acme: jane@acme.example');
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();

  await page.getByRole('button', { name: 'New note' }).click();
  await expect(page.getByLabel('Note title')).toHaveValue('');
  await page.getByLabel('Note', { exact: true }).fill('Interview with Globex on Tuesday');
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();

  // Pin the first note: it moves to the top.
  await page.getByRole('list', { name: 'Notes' }).getByRole('button', { name: /Recruiters/ }).click();
  await page.getByRole('button', { name: 'Pin note' }).click();
  await expect(page.getByRole('list', { name: 'Notes' }).getByRole('button').first()).toContainText('Recruiters');

  await page.getByLabel('Search notes').fill('globex');
  await expect(page.getByRole('list', { name: 'Notes' }).getByRole('button')).toHaveCount(1);
  await page.getByLabel('Search notes').fill('');

  await page.reload();
  await expect(page.getByRole('list', { name: 'Notes' }).getByRole('button')).toHaveCount(2);
  await expect(page.getByLabel('Note', { exact: true })).toHaveValue('Jane at Acme: jane@acme.example');

  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Delete note' }).click();
  await expect(page.getByRole('list', { name: 'Notes' }).getByRole('button')).toHaveCount(1);

  const popup = await openExtensionPage('src/popup/index.html');
  await popup.getByRole('tab', { name: 'Notes' }).click();
  await popup.getByLabel('Quick note').fill('Call back Friday');
  await popup.getByRole('button', { name: 'Save note' }).click();
  await expect(popup.getByRole('list', { name: 'Notes' })).toContainText('Call back Friday');
  await expect(popup.getByRole('list', { name: 'Notes' })).toContainText('Interview with Globex');
  await page.reload();
  await expect(page.getByRole('list', { name: 'Notes' }).getByRole('button')).toHaveCount(2);
});
