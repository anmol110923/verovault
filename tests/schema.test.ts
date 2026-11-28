import { describe, expect, it } from 'vitest';
import { ProfileSchema, SettingsSchema } from '../src/shared/schema';
import { DEFAULT_SETTINGS } from '../src/shared/settingsLite';
import { DEFAULT_CLEAN_RULES } from '../src/shared/textClean';

describe('schemas', () => {
  it('builds a complete empty profile from nothing', () => {
    const p = ProfileSchema.parse({});
    expect(p.personal.firstName).toBe('');
    expect(p.address.country).toBe('');
    expect(p.links.other).toEqual([]);
    expect(p.experience).toEqual([]);
    expect(p.autofillDisabled).toContain('personal.dateOfBirth');
  });

  it('fills in fields missing from older records', () => {
    const p = ProfileSchema.parse({ personal: { firstName: 'Ada' } });
    expect(p.personal.firstName).toBe('Ada');
    expect(p.personal.email).toBe('');
    expect(p.work.requiresSponsorship).toBe('');
  });

  it('content-script defaults match the schema', () => {
    expect(DEFAULT_SETTINGS).toEqual(SettingsSchema.parse({}));
    expect(DEFAULT_CLEAN_RULES).toEqual(SettingsSchema.parse({}).cleanPaste);
  });

  it('has privacy-friendly default settings', () => {
    const s = SettingsSchema.parse({});
    expect(s.overwriteFilled).toBe(false);
    expect(s.cleanEveryPaste).toBe(false);
    expect(s.lockTimeoutMinutes).toBe(30);
    expect(s.cleanPaste.collapseSpaces).toBe(true);
  });
});
