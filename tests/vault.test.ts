import { describe, expect, it } from 'vitest';
import { ProfileSchema } from '../src/shared/schema';
import { VaultLockedError, WeakPasswordError, WrongPasswordError } from '../src/shared/vault';
import { bytes, makeVault, text } from './helpers';

const PW = 'hunter2-but-longer';

async function seed(vault: ReturnType<typeof makeVault>['vault']) {
  const profile = ProfileSchema.parse({
    personal: { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com', dateOfBirth: '1815-12-10' },
    experience: [{ id: 'e1', company: 'Analytical Engines', title: 'Programmer' }],
    customFields: [{ id: 'c1', label: 'Favourite number', value: '42' }],
  });
  await vault.saveProfile(profile);
  const answer = await vault.saveAnswer({ title: 'Tell me about yourself', body: 'I write programs for engines.' });
  const resume = await vault.addResume({ name: 'Main', fileName: 'ada.pdf', mime: 'application/pdf', bytes: bytes('%PDF ada') });
  await vault.saveSiteRule({ origin: 'https://jobs.example.com', disabled: true });
  return { answer, resume };
}

describe('Vault without a master password', () => {
  it('starts empty and unlocked', async () => {
    const { vault } = makeVault();
    expect(await vault.status()).toEqual({ encrypted: false, locked: false });
    expect((await vault.getProfile()).personal.firstName).toBe('');
    expect(await vault.listResumes()).toEqual([]);
  });

  it('stores profile, answers, resumes and site rules', async () => {
    const { vault } = makeVault();
    const { answer, resume } = await seed(vault);
    expect((await vault.getProfile()).personal.lastName).toBe('Lovelace');
    expect((await vault.listAnswers())[0]?.id).toBe(answer.id);
    expect(resume.isDefault).toBe(true);
    expect(text((await vault.getResumeFile(resume.id)).bytes)).toBe('%PDF ada');
    expect((await vault.getSiteRule('https://jobs.example.com'))?.disabled).toBe(true);
    expect(await vault.getSiteRule('https://other.example.com')).toBeNull();
  });

  it('stores data in plain form', async () => {
    const { vault, db } = makeVault();
    await seed(vault);
    const rec = await (await db).get('profile', 'main');
    expect(rec?.enc).toBeUndefined();
    expect(JSON.stringify(rec?.data)).toContain('Lovelace');
  });
});

describe('getValues (what content scripts receive)', () => {
  it('returns only the requested non-empty values', async () => {
    const { vault } = makeVault();
    await seed(vault);
    const values = await vault.getValues([
      'personal.firstName',
      'personal.middleName',
      'experience.0.company',
      'custom.c1',
      'nope.nothing',
    ]);
    expect(values).toEqual({
      'personal.firstName': 'Ada',
      'experience.0.company': 'Analytical Engines',
      'custom.c1': '42',
    });
  });

  it('never returns paths excluded from autofill', async () => {
    const { vault } = makeVault();
    await seed(vault);
    expect(await vault.getValues(['personal.dateOfBirth'])).toEqual({});
  });

  it('does not walk into prototypes', async () => {
    const { vault } = makeVault();
    await seed(vault);
    expect(await vault.getValues(['constructor.name', '__proto__.toString'])).toEqual({});
  });
});

describe('Vault with a master password', () => {
  it('encrypts every existing record when a password is enabled', async () => {
    const { vault, db } = makeVault();
    await seed(vault);
    await vault.enablePassword(PW);
    expect(await vault.status()).toEqual({ encrypted: true, locked: false });

    const d = await db;
    for (const store of ['profile', 'answers', 'resumes', 'sites'] as const) {
      for (const rec of await d.getAll(store)) {
        expect(rec.data).toBeUndefined();
        expect(rec.enc).toBeDefined();
      }
    }
    const file = (await d.getAll('files'))[0];
    expect(file?.data).toBeUndefined();
    expect(text(file!.enc!.ct)).not.toContain('%PDF');

    // Still readable while unlocked.
    expect((await vault.getProfile()).personal.firstName).toBe('Ada');
  });

  it('refuses access while locked and recovers on unlock', async () => {
    const { vault } = makeVault();
    const { resume } = await seed(vault);
    await vault.enablePassword(PW);
    await vault.lock();
    expect(await vault.status()).toEqual({ encrypted: true, locked: true });
    await expect(vault.getProfile()).rejects.toBeInstanceOf(VaultLockedError);
    await expect(vault.getValues(['personal.email'])).rejects.toBeInstanceOf(VaultLockedError);
    await expect(vault.unlock('wrong password!')).rejects.toBeInstanceOf(WrongPasswordError);
    await vault.unlock(PW);
    expect(text((await vault.getResumeFile(resume.id)).bytes)).toBe('%PDF ada');
  });

  it('shares lock state across contexts (popup, options, service worker)', async () => {
    const { vault, makeSibling } = makeVault();
    await seed(vault);
    await vault.enablePassword(PW);
    const other = makeSibling();
    expect((await other.getProfile()).personal.firstName).toBe('Ada');
    await other.lock();
    await expect(vault.getProfile()).rejects.toBeInstanceOf(VaultLockedError);
  });

  it('auto-locks after the inactivity timeout', async () => {
    const { vault, clock } = makeVault({ timeoutMs: 60_000 });
    await seed(vault);
    await vault.enablePassword(PW);
    clock.now += 45_000;
    await vault.getProfile(); // activity extends the session
    clock.now += 45_000;
    expect((await vault.status()).locked).toBe(false);
    clock.now += 61_000;
    await vault.enforceAutoLock();
    expect((await vault.status()).locked).toBe(true);
  });

  it('changes the password and re-encrypts', async () => {
    const { vault } = makeVault();
    await seed(vault);
    await vault.enablePassword(PW);
    await expect(vault.changePassword('not it at all', 'new-password-1')).rejects.toBeInstanceOf(WrongPasswordError);
    await vault.changePassword(PW, 'new-password-1');
    await vault.lock();
    await expect(vault.unlock(PW)).rejects.toBeInstanceOf(WrongPasswordError);
    await vault.unlock('new-password-1');
    expect((await vault.getProfile()).personal.firstName).toBe('Ada');
  });

  it('decrypts everything when the password is removed', async () => {
    const { vault, db } = makeVault();
    const { resume } = await seed(vault);
    await vault.enablePassword(PW);
    await vault.disablePassword(PW);
    expect(await vault.status()).toEqual({ encrypted: false, locked: false });
    expect((await (await db).get('profile', 'main'))?.enc).toBeUndefined();
    expect(text((await vault.getResumeFile(resume.id)).bytes)).toBe('%PDF ada');
  });

  it('rejects weak passwords', async () => {
    const { vault } = makeVault();
    await expect(vault.enablePassword('short')).rejects.toBeInstanceOf(WeakPasswordError);
    expect((await vault.status()).encrypted).toBe(false);
  });

  it('writes new records encrypted', async () => {
    const { vault, db } = makeVault();
    await vault.enablePassword(PW);
    const a = await vault.saveAnswer({ title: 'Why us?', body: 'Because.' });
    const rec = await (await db).get('answers', a.id);
    expect(rec?.data).toBeUndefined();
    expect((await vault.listAnswers())[0]?.body).toBe('Because.');
  });
});

describe('Resume Vault', () => {
  it('keeps exactly one default and reassigns it on delete', async () => {
    const { vault, clock } = makeVault();
    const a = await vault.addResume({ name: 'A', fileName: 'a.pdf', mime: 'application/pdf', bytes: bytes('a') });
    clock.now += 1;
    const b = await vault.addResume({ name: 'B', fileName: 'b.pdf', mime: 'application/pdf', bytes: bytes('b') });
    expect(b.isDefault).toBe(false);
    await vault.setDefaultResume(b.id);
    expect((await vault.listResumes()).map((r) => [r.name, r.isDefault])).toEqual([
      ['B', true],
      ['A', false],
    ]);
    await vault.deleteResume(b.id);
    const left = await vault.listResumes();
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ id: a.id, isDefault: true });
  });

  it('rejects empty and oversized files', async () => {
    const { vault } = makeVault();
    await expect(vault.addResume({ name: 'x', fileName: 'x.pdf', mime: '', bytes: new ArrayBuffer(0) })).rejects.toThrow(/empty/);
    await expect(
      vault.addResume({ name: 'x', fileName: 'x.pdf', mime: '', bytes: new ArrayBuffer(11 * 1024 * 1024) }),
    ).rejects.toThrow(/10 MB/);
  });
});

describe('Saved answers', () => {
  it('upserts by id, keeping creation time and usage', async () => {
    const { vault, clock } = makeVault();
    const a = await vault.saveAnswer({ title: 'Strengths', body: 'v1' });
    await vault.recordAnswerUse(a.id);
    clock.now += 1000;
    const b = await vault.saveAnswer({ id: a.id, title: 'Strengths', body: 'v2' });
    expect(b).toMatchObject({ id: a.id, body: 'v2', createdAt: a.createdAt, usageCount: 1 });
    expect(b.updatedAt).toBeGreaterThan(a.updatedAt);
    expect(await vault.listAnswers()).toHaveLength(1);
  });

  it('sorts by usage', async () => {
    const { vault } = makeVault();
    await vault.saveAnswer({ title: 'Rare', body: '' });
    const common = await vault.saveAnswer({ title: 'Common', body: '' });
    await vault.recordAnswerUse(common.id);
    expect((await vault.listAnswers()).map((a) => a.title)).toEqual(['Common', 'Rare']);
  });
});

describe('wipeAll', () => {
  it('removes data and the password', async () => {
    const { vault } = makeVault();
    await seed(vault);
    await vault.enablePassword(PW);
    await vault.wipeAll();
    expect(await vault.status()).toEqual({ encrypted: false, locked: false });
    expect(await vault.listResumes()).toEqual([]);
    expect((await vault.getProfile()).personal.firstName).toBe('');
  });
});

describe('Notepad', () => {
  it('saves, pins, sorts and deletes notes', async () => {
    const { vault, clock } = makeVault();
    const a = await vault.saveNote({ title: 'Recruiter', body: 'Jane, 555-0199' });
    clock.now += 10;
    const b = await vault.saveNote({ body: 'Interview Tuesday 3pm' });
    expect((await vault.listNotes()).map((n) => n.id)).toEqual([b.id, a.id]);
    clock.now += 10;
    await vault.saveNote({ id: a.id, pinned: true });
    const list = await vault.listNotes();
    expect(list[0]).toMatchObject({ id: a.id, pinned: true, title: 'Recruiter', body: 'Jane, 555-0199', createdAt: a.createdAt });
    await vault.deleteNote(b.id);
    expect(await vault.listNotes()).toHaveLength(1);
  });

  it('encrypts notes with the master password', async () => {
    const { vault, db } = makeVault();
    const n = await vault.saveNote({ body: 'secret plans' });
    await vault.enablePassword(PW);
    const rec = await (await db).get('notes', n.id);
    expect(rec?.data).toBeUndefined();
    expect(rec?.enc).toBeDefined();
    await vault.lock();
    await expect(vault.listNotes()).rejects.toBeInstanceOf(VaultLockedError);
    await vault.unlock(PW);
    expect((await vault.listNotes())[0]?.body).toBe('secret plans');
  });
});
