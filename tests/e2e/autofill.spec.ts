import { readFileSync } from 'node:fs';
import { expect, test, type SeedData } from './fixtures';

const ADA: SeedData = {
  profile: {
    personal: { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', phone: '555 0100', phoneCountryCode: '+1' },
    address: { line1: '12 Engine Row', city: 'Austin', state: 'Texas', postalCode: '73301', country: 'United States' },
    work: { workAuthorization: 'Authorized to work in the US', requiresSponsorship: 'no' },
    links: { linkedin: 'https://linkedin.com/in/ada', website: 'https://ada.dev', github: 'https://github.com/ada' },
    experience: [{ id: 'e1', company: 'Analytical Engines', title: 'Programmer' }],
    education: [{ id: 'd1', school: 'University of London', degree: 'BSc', endDate: '2019-06' }],
  },
  answers: [
    { title: 'Why do you want to work here?', questionVariants: ['Why do you want to work at this company?'], body: 'I admire what {{company}} is building.' },
    { title: 'Tell me about yourself', body: 'I write programs for engines.' },
  ],
  resumes: [{ name: 'Ada Main', fileName: 'ada.pdf', text: '%PDF-1.4 ada' }],
};

const GH = 'https://boards.greenhouse.io/acmerobotics/jobs/1';
const toast = (page: import('@playwright/test').Page) => page.getByRole('status').filter({ hasText: /./ }).last();

test('fills a Greenhouse-style form, attaches the resume, skips EEO, and undoes', async ({ seed, openFixture, command }) => {
  await seed(ADA);
  const page = await openFixture('greenhouse', GH);
  await command({ type: 'command/fill-page' });

  await expect(page.locator('#first_name')).toHaveValue('Ada');
  await expect(page.locator('#last_name')).toHaveValue('Lovelace');
  await expect(page.locator('#email')).toHaveValue('ada@example.com');
  await expect(page.locator('#phone')).toHaveValue('+1 555 0100');
  await expect(page.locator('#q_linkedin')).toHaveValue('https://linkedin.com/in/ada');
  await expect(page.locator('#q_website')).toHaveValue('https://ada.dev');
  await expect(page.locator('#q_country')).toHaveValue('US');
  await expect(page.locator('#q_sponsor')).toHaveValue('No');
  await expect(page.getByRole('radio', { name: 'Yes' })).toBeChecked();
  expect(await page.locator('#resume').evaluate((el: HTMLInputElement) => el.files?.[0]?.name)).toBe('ada.pdf');
  expect(await page.locator('#cover_letter').evaluate((el: HTMLInputElement) => el.files?.length)).toBe(0);
  await expect(page.locator('#gender')).toHaveValue('');
  await expect(page.locator('#q_why')).toHaveValue('');
  await expect(page.locator('#q_hear')).toHaveValue('');

  await expect(toast(page)).toContainText('Filled 10 fields');
  await expect(toast(page)).toContainText('attached “Ada Main”');
  await expect(toast(page)).toContainText('1 question matches');

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('#first_name')).toHaveValue('');
  await expect(page.locator('#q_country')).toHaveValue('');
});

test('does not overwrite what the user typed', async ({ seed, openFixture, command }) => {
  await seed(ADA);
  const page = await openFixture('greenhouse', GH);
  await page.locator('#email').fill('work@ada.dev');
  await command({ type: 'command/fill-page' });
  await expect(page.locator('#first_name')).toHaveValue('Ada');
  await expect(page.locator('#email')).toHaveValue('work@ada.dev');
});

test('updates React-style controlled inputs and keeps secrets empty (Workday-style)', async ({ seed, openFixture, command }) => {
  await seed(ADA);
  const page = await openFixture('workday', 'https://globex.wd1.myworkdayjobs.com/en-US/careers/job/apply');
  await command({ type: 'command/fill-page' });
  await expect(page.locator('#state')).toContainText('"legalNameSection_firstName":"Ada"');
  const state = JSON.parse((await page.locator('#state').textContent())!);
  expect(state).toMatchObject({
    legalNameSection_firstName: 'Ada',
    legalNameSection_lastName: 'Lovelace',
    addressSection_addressLine1: '12 Engine Row',
    addressSection_city: 'Austin',
    addressSection_postalCode: '73301',
    countryPhoneCode: '+1',
    // The form has its own country-code field, so the number goes in without it.
    'phone-number': '555 0100',
    email: 'ada@example.com',
  });
  await expect(page.locator('[data-automation-id="addressSection_countryRegion"]')).toHaveValue('TX');
  await expect(page.locator('[data-automation-id="password"]')).toHaveValue('');
  await expect(page.locator('[data-automation-id="ssn"]')).toHaveValue('');
});

test('inline badge inserts a matching saved answer with the company filled in', async ({ seed, openFixture }) => {
  await seed(ADA);
  const page = await openFixture('greenhouse', GH);
  await page.locator('#q_why').focus();
  await page.getByRole('button', { name: 'VeroVault: insert a saved answer' }).click();
  const panel = page.getByRole('dialog', { name: 'VeroVault: Saved answers' });
  await expect(panel.getByLabel('Company')).toHaveValue('Acme Robotics');
  await panel.getByRole('button', { name: /Why do you want to work here\?/ }).click();
  await expect(page.locator('#q_why')).toHaveValue('I admire what Acme Robotics is building.');
});

test('"Fill this field with" fills a field and remembers it for the site', async ({ seed, openFixture, command, page: _unused }) => {
  void _unused;
  await seed(ADA);
  const url = 'https://careers.initech.example/apply';
  let page = await openFixture('generic', url);
  await page.locator('input[name="badge"]').focus();
  await command({ type: 'command/answer-picker' });
  const panel = page.getByRole('dialog', { name: /VeroVault/ });
  await panel.getByRole('button', { name: /^Email/ }).click();
  await expect(page.locator('input[name="badge"]')).toHaveValue('ada@example.com');
  await expect(toast(page)).toContainText('remember this field on careers.initech.example');

  await page.close();
  page = await openFixture('generic', url);
  await command({ type: 'command/fill-page' });
  await expect(page.locator('input[name="fullname"]')).toHaveValue('Ada Lovelace');
  await expect(page.locator('input[name="badge"]')).toHaveValue('ada@example.com');
  await expect(page.locator('input[name="cardnumber"]')).toHaveValue('');
  await expect(page.locator('input[name="gradyear"]')).toHaveValue('2019');
});

test('clean paste after the shortcut, and only then', async ({ seed, openFixture, command }) => {
  await seed(ADA);
  const page = await openFixture('generic', 'https://careers.initech.example/apply');
  const paste = (text: string) =>
    page.locator('textarea[name="cover"]').evaluate((el, t) => {
      const dt = new DataTransfer();
      dt.setData('text/plain', t);
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    }, text);

  const box = page.locator('textarea[name="cover"]');
  await box.focus();
  await paste('not   armed');
  await expect(box).toHaveValue(''); // synthetic paste with no handler inserts nothing

  await command({ type: 'command/clean-paste' });
  await expect(toast(page)).toContainText('Clean paste is ready');
  await box.focus();
  await paste('•  Led   a team to re-\nbuild payments,  cutting\ncheckout time.');
  await expect(box).toHaveValue('- Led a team to rebuild payments, cutting checkout time.');
});

test('respects a site being turned off', async ({ seed, openFixture, command }) => {
  await seed({ ...ADA, sites: [{ origin: 'https://boards.greenhouse.io', disabled: true }] });
  const page = await openFixture('greenhouse', GH);
  await command({ type: 'command/fill-page' });
  await expect(toast(page)).toContainText('turned off for this site');
  await expect(page.locator('#first_name')).toHaveValue('');
});

test('tells the user when the vault is locked', async ({ seed, openExtensionPage, openFixture, command }) => {
  await seed(ADA);
  const options = await openExtensionPage('src/options/index.html#security');
  await options.getByRole('button', { name: 'Set password' }).click();
  await options.getByLabel('New password', { exact: true }).fill('correct horse battery');
  await options.getByLabel('Confirm new password').fill('correct horse battery');
  await options.getByRole('button', { name: 'Encrypt vault' }).click();
  await expect(options.getByText('Master password set.')).toBeVisible({ timeout: 15_000 });
  const popup = await openExtensionPage('src/popup/index.html');
  await popup.getByRole('button', { name: 'Lock' }).click();
  await expect(popup.getByText('Your vault is locked.')).toBeVisible();

  const page = await openFixture('greenhouse', GH);
  await command({ type: 'command/fill-page' });
  await expect(toast(page)).toContainText('VeroVault is locked');
  await expect(page.locator('#first_name')).toHaveValue('');
});

test('settings pages: clean paste preview, sites list, backup download', async ({ seed, openExtensionPage }) => {
  await seed({ ...ADA, sites: [{ origin: 'https://boards.greenhouse.io', learnedMappings: { f1: 'email' } }] });
  const page = await openExtensionPage('src/options/index.html#clean-paste');
  await expect(page.getByLabel('Cleaned preview')).toContainText('- Led a team of five engineers to rebuild the payments platform');
  await page.getByRole('switch', { name: /Plain punctuation/ }).click();
  await expect(page.getByRole('switch', { name: /Plain punctuation/ })).toBeChecked();
  await expect(page.getByLabel('Cleaned preview')).toContainText('"one-click" refunds...');

  await page.getByRole('link', { name: 'Sites & autofill' }).click();
  const site = page.getByRole('listitem', { name: 'https://boards.greenhouse.io' });
  await expect(site).toContainText('1 remembered field');
  await site.getByRole('button', { name: 'Forget', exact: true }).click();
  await expect(site).not.toContainText('remembered field');

  await page.getByRole('link', { name: 'Backup' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download backup' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^verovault-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const file = JSON.parse(readFileSync(await download.path(), 'utf8'));
  expect(file).toMatchObject({ format: 'verovault-backup', encrypted: false, data: { profile: { personal: { firstName: 'Ada' } } } });
});

test('the floating Autofill button fills the form in one click, and only on forms', async ({ seed, openFixture, context }) => {
  await seed(ADA);
  const page = await openFixture('greenhouse', GH);
  const button = page.getByRole('button', { name: 'Autofill', exact: true });
  await expect(button).toBeVisible();
  await expect(page.locator('#first_name')).toHaveValue(''); // nothing happens until the click
  await button.click();
  await expect(page.locator('#first_name')).toHaveValue('Ada');
  await expect(toast(page)).toContainText('Filled 10 fields');
  await expect(button).toHaveCount(0); // everything is filled now

  // A page with only a search box gets no button.
  await context.route('https://news.example/', (r) => r.fulfill({ contentType: 'text/html', body: '<input type="text" name="q" placeholder="Search">' }));
  const other = await context.newPage();
  await other.goto('https://news.example/');
  await other.waitForTimeout(1500);
  await expect(other.getByRole('button', { name: 'Autofill', exact: true })).toHaveCount(0);
});

test('the Autofill button can be dismissed and turned off', async ({ seed, openFixture, openExtensionPage }) => {
  await seed(ADA);
  const page = await openFixture('greenhouse', GH);
  await page.getByRole('button', { name: 'Hide the Autofill button on this page' }).click();
  await expect(page.getByRole('button', { name: 'Autofill', exact: true })).toHaveCount(0);

  const options = await openExtensionPage('src/options/index.html#sites');
  await options.getByRole('switch', { name: /Show the Autofill button on forms/ }).click();
  await expect(options.getByRole('switch', { name: /Show the Autofill button on forms/ })).not.toBeChecked();
  const again = await openFixture('greenhouse', GH);
  await again.waitForTimeout(1500);
  await expect(again.getByRole('button', { name: 'Autofill', exact: true })).toHaveCount(0);
});
