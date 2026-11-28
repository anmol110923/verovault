import { expect as baseExpect, test as base, chromium, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIST = fileURLToPath(new URL('../../dist-e2e', import.meta.url));

interface Fixtures {
  context: BrowserContext;
  serviceWorker: Worker;
  extensionId: string;
  /** Opens an extension page, e.g. `openExtensionPage('src/options/index.html#profile')`. */
  openExtensionPage: (path: string) => Promise<Page>;
  /** Marks onboarding as done so tests land on the dashboard. */
  skipOnboarding: () => Promise<void>;
  /** Writes vault records directly (unencrypted vault) and skips onboarding. */
  seed: (data: SeedData) => Promise<void>;
  /** Sends a command to every frame of every tab, like the keyboard shortcut does. */
  command: (cmd: { type: string; id?: string }) => Promise<void>;
  /** Serves a fixture from tests/fixtures at a realistic URL and opens it. */
  openFixture: (name: string, url: string) => Promise<Page>;
}

export interface SeedData {
  profile?: Record<string, unknown>;
  answers?: Array<{ title: string; body: string; questionVariants?: string[]; shortBody?: string }>;
  resumes?: Array<{ name: string; fileName: string; text: string; isDefault?: boolean }>;
  sites?: Array<{ origin: string; disabled?: boolean; alwaysCleanPaste?: boolean; learnedMappings?: Record<string, string> }>;
}

const expect = baseExpect;
export { expect };

/** Launches Chromium with the e2e build of the extension (`npm run build:e2e`). */
export const test = base.extend<Fixtures>({
  // eslint-disable-next-line no-empty-pattern
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      headless: !process.env.HEADED,
      args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`],
    });
    await use(context);
    await context.close();
  },
  serviceWorker: async ({ context }, use) => {
    await use(context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker')));
  },
  extensionId: async ({ serviceWorker }, use) => {
    await use(new URL(serviceWorker.url()).host);
  },
  openExtensionPage: async ({ context, extensionId }, use) => {
    await use(async (path) => {
      const page = await context.newPage();
      await page.goto(`chrome-extension://${extensionId}/${path}`);
      return page;
    });
  },
  skipOnboarding: async ({ serviceWorker }, use) => {
    await use(async () => {
      await serviceWorker.evaluate(() => chrome.storage.local.set({ 'vv.settings': { onboardingComplete: true } }));
    });
  },
  seed: async ({ openExtensionPage, skipOnboarding }, use) => {
    await use(async (data) => {
      await skipOnboarding();
      const page = await openExtensionPage('src/options/index.html#security');
      await page.getByRole('heading', { name: 'Security' }).waitFor();
      await page.evaluate(async (d) => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
          const r = indexedDB.open('verovault');
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        });
        const tx = db.transaction(['profile', 'answers', 'resumes', 'files', 'sites'], 'readwrite');
        const now = Date.now();
        if (d.profile) tx.objectStore('profile').put({ id: 'main', data: d.profile });
        d.answers?.forEach((a, i) => {
          const id = `a${i}`;
          tx.objectStore('answers').put({
            id,
            data: { id, questionVariants: [], shortBody: '', tags: [], usageCount: 0, createdAt: now, updatedAt: now, ...a },
          });
        });
        d.resumes?.forEach((r, i) => {
          const id = `r${i}`;
          const bytes = new TextEncoder().encode(r.text).buffer;
          tx.objectStore('resumes').put({
            id,
            data: { id, name: r.name, fileName: r.fileName, mime: 'application/pdf', tags: [], size: bytes.byteLength, isDefault: r.isDefault ?? i === 0, createdAt: now, updatedAt: now },
          });
          tx.objectStore('files').put({ id, data: bytes });
        });
        d.sites?.forEach((s, i) => {
          const id = `s${i}`;
          tx.objectStore('sites').put({ id, data: { id, disabled: false, alwaysCleanPaste: false, learnedMappings: {}, updatedAt: now, ...s } });
        });
        await new Promise((resolve, reject) => {
          tx.oncomplete = resolve;
          tx.onerror = () => reject(tx.error);
        });
      }, data);
      await page.close();
    });
  },
  command: async ({ serviceWorker }, use) => {
    await use(async (cmd) => {
      await serviceWorker.evaluate(async (c) => {
        const tabs = await chrome.tabs.query({});
        await Promise.all(tabs.map((t) => chrome.tabs.sendMessage(t.id!, c).catch(() => null)));
      }, cmd);
    });
  },
  openFixture: async ({ context, serviceWorker }, use) => {
    await use(async (name, url) => {
      const html = readFileSync(fileURLToPath(new URL(`../fixtures/${name}.html`, import.meta.url)), 'utf8');
      await context.route(url, (route) => route.fulfill({ contentType: 'text/html', body: html }));
      const page = await context.newPage();
      await page.goto(url);
      await page.bringToFront();
      // The content script registers its listener asynchronously; wait until it answers.
      await expect
        .poll(() =>
          serviceWorker.evaluate(async (u) => {
            const tabs = await chrome.tabs.query({});
            const replies = await Promise.all(tabs.map((t) => chrome.tabs.sendMessage(t.id!, { type: 'command/ping' }).catch(() => null)));
            return replies.filter(Boolean).length > 0 && !!u;
          }, url),
        )
        .toBe(true);
      return page;
    });
  },
});



/** Waits until the profile autosave has flushed. */
export async function waitForSaved(page: Page) {
  await expect(page.getByRole('status').filter({ hasText: 'All changes saved' }).first()).toBeVisible({ timeout: 10_000 });
}
