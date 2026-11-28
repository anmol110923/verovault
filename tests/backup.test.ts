import { describe, expect, it } from 'vitest';
import { BackupPasswordRequired, InvalidBackupError, makeBackupFile, readBackupFile } from '../src/shared/backup';
import { ProfileSchema } from '../src/shared/schema';
import { bytes, makeVault, text } from './helpers';

async function seeded() {
  const v = makeVault();
  await v.vault.saveProfile(ProfileSchema.parse({ personal: { firstName: 'Ada' }, skills: ['TS', 'SQL'] }));
  await v.vault.saveAnswer({ title: 'Why us?', body: 'Because.' });
  await v.vault.addResume({ name: 'Main', fileName: 'a.pdf', mime: 'application/pdf', bytes: bytes('%PDF a') });
  await v.vault.saveSiteRule({ origin: 'https://x.example', disabled: true });
  await v.vault.saveNote({ title: 'Refs', body: 'Grace H.' });
  return v;
}

describe('backup', () => {
  it('round-trips a vault through an encrypted backup into an encrypted vault', async () => {
    const { vault } = await seeded();
    const file = await makeBackupFile(await vault.exportData(), 'backup-pass', 1000);
    expect(JSON.stringify(file)).not.toContain('Ada');
    await expect(readBackupFile(file)).rejects.toBeInstanceOf(BackupPasswordRequired);
    await expect(readBackupFile(file, 'nope-nope')).rejects.toBeInstanceOf(InvalidBackupError);

    const target = makeVault();
    await target.vault.enablePassword('target-master');
    await target.vault.saveAnswer({ title: 'Old', body: 'to be replaced' });
    await target.vault.importData(await readBackupFile(JSON.parse(JSON.stringify(file)), 'backup-pass'));

    expect((await target.vault.getProfile()).personal.firstName).toBe('Ada');
    expect((await target.vault.listAnswers()).map((a) => a.title)).toEqual(['Why us?']);
    const [r] = await target.vault.listResumes();
    expect(r).toMatchObject({ name: 'Main', isDefault: true });
    expect(text((await target.vault.getResumeFile(r!.id)).bytes)).toBe('%PDF a');
    expect((await target.vault.getSiteRule('https://x.example'))?.disabled).toBe(true);
    expect((await target.vault.listNotes()).map((n) => n.body)).toEqual(['Grace H.']);
    expect((await (await target.db).get('profile', 'main'))?.enc).toBeDefined();
  });

  it('rejects files that are not backups', async () => {
    await expect(readBackupFile({ hello: 1 })).rejects.toBeInstanceOf(InvalidBackupError);
  });

  it('joins list values like skills for autofill', async () => {
    const { vault } = await seeded();
    expect(await vault.getValues(['skills'])).toEqual({ skills: 'TS, SQL' });
  });
});
