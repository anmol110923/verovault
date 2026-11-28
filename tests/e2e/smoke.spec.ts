import { expect, test } from './fixtures';

test('opens onboarding on install', async ({ context, extensionId }) => {
  const optionsUrl = `chrome-extension://${extensionId}/src/options/index.html`;
  await expect.poll(() => context.pages().some((p) => p.url().startsWith(optionsUrl))).toBe(true);
  const opened = context.pages().find((p) => p.url().startsWith(optionsUrl))!;
  await expect(opened.getByRole('heading', { name: 'The basics' })).toBeVisible();
});

test('master password: enable, lock, unlock, change, disable', async ({ context, extensionId, skipOnboarding }) => {
  await skipOnboarding();
  const external: string[] = [];
  context.on('request', (r) => {
    if (!r.url().startsWith('chrome-extension://')) external.push(r.url());
  });

  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/src/options/index.html#security`);
  await expect(options.getByRole('heading', { name: 'Security' })).toBeVisible();
  await expect(options.getByText('Off. Your vault is stored unencrypted')).toBeVisible();

  // Enable
  await options.getByRole('button', { name: 'Set password' }).click();
  await options.getByLabel('New password', { exact: true }).fill('correct horse battery');
  await options.getByLabel('Confirm new password').fill('correct horse battery');
  await options.getByRole('button', { name: 'Encrypt vault' }).click();
  await expect(options.getByText('Master password set.')).toBeVisible({ timeout: 15_000 });
  await expect(options.getByLabel('Auto-lock')).toHaveValue('30');

  // Lock from the popup; the dashboard follows.
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/src/popup/index.html`);
  await popup.getByRole('button', { name: 'Lock' }).click();
  await expect(popup.getByText('Your vault is locked.')).toBeVisible();
  await expect(options.getByRole('heading', { name: 'VeroVault is locked' })).toBeVisible();

  // Wrong password, then the right one.
  await popup.getByLabel('Master password').fill('nope nope nope');
  await popup.getByRole('button', { name: 'Unlock' }).click();
  await expect(popup.getByRole('alert')).toHaveText('Incorrect master password.', { timeout: 15_000 });
  await popup.getByLabel('Master password').fill('correct horse battery');
  await popup.getByRole('button', { name: 'Unlock' }).click();
  await expect(popup.getByRole('tab', { name: 'Fill' })).toBeVisible({ timeout: 15_000 });
  await expect(options.getByRole('heading', { name: 'Security' })).toBeVisible();

  // Change
  await options.getByRole('button', { name: 'Change' }).click();
  await options.getByLabel('Current password').fill('correct horse battery');
  await options.getByLabel('New password', { exact: true }).fill('another long password');
  await options.getByLabel('Confirm new password').fill('another long password');
  await options.getByRole('button', { name: 'Change password' }).click();
  await expect(options.getByText('Master password changed.')).toBeVisible({ timeout: 15_000 });

  // Disable
  await options.getByRole('button', { name: 'Turn off' }).click();
  await options.getByLabel('Current password').fill('another long password');
  await options.getByRole('button', { name: 'Remove password' }).click();
  await expect(options.getByText('Master password removed.')).toBeVisible({ timeout: 15_000 });
  await expect(options.getByText('Off. Your vault is stored unencrypted')).toBeVisible();

  expect(external).toEqual([]);
});

test('content script answers commands on web pages', async ({ openFixture, command, serviceWorker }) => {
  await openFixture('generic', 'https://jobs.example.test/apply');
  void command;
  const replies = await serviceWorker.evaluate(async () => {
    const tabs = await chrome.tabs.query({});
    const results = await Promise.all(tabs.map((t) => chrome.tabs.sendMessage(t.id!, { type: 'command/fill-page' }).catch(() => null)));
    return results.filter(Boolean);
  });
  // Only the web page has the content script. Its vault is empty, so it recognises fields but fills none.
  expect(replies).toHaveLength(1);
  expect(replies[0]).toMatchObject({ ok: true, filled: 0 });
});
