import { describe, expect, it } from 'vitest';
import { routeMessage, type RouterContext } from '../src/background/router';
import { ProfileSchema } from '../src/shared/schema';
import { makeVault } from './helpers';

const EXT_ID = 'abcdefghijklmnop';
const EXT_ORIGIN = `chrome-extension://${EXT_ID}`;

async function setup() {
  const { vault } = makeVault();
  await vault.saveProfile(ProfileSchema.parse({ personal: { firstName: 'Ada', email: 'ada@example.com' } }));
  await vault.saveSiteRule({ origin: 'https://jobs.example.com', disabled: true });
  await vault.saveSiteRule({ origin: 'https://secret.example.com', alwaysCleanPaste: true });
  const ctx: RouterContext = { vault, extensionId: EXT_ID, extensionOrigin: EXT_ORIGIN };
  return { vault, ctx };
}

const page = (origin = 'https://jobs.example.com') => ({ id: EXT_ID, origin, url: `${origin}/apply` });

describe('routeMessage', () => {
  it('serves autofill values to content scripts', async () => {
    const { ctx } = await setup();
    const res = await routeMessage({ type: 'autofill/values', paths: ['personal.firstName'] }, page(), ctx);
    expect(res).toEqual({ ok: true, data: { 'personal.firstName': 'Ada' } });
  });

  it('rejects messages from other extensions', async () => {
    const { ctx } = await setup();
    const res = await routeMessage({ type: 'vault/status' }, { id: 'someone-else', origin: 'https://x.com' }, ctx);
    expect(res.ok).toBe(false);
  });

  it('rejects unknown message types', async () => {
    const { ctx } = await setup();
    const res = await routeMessage({ type: 'vault/dump' }, page(), ctx);
    expect(res).toMatchObject({ ok: false, error: { message: 'Unknown message.' } });
  });

  it('validates payloads', async () => {
    const { ctx } = await setup();
    const res = await routeMessage({ type: 'autofill/values', paths: 'personal.firstName' }, page(), ctx);
    expect(res.ok).toBe(false);
  });

  it("returns the sender's own site rule and ignores a requested origin", async () => {
    const { ctx } = await setup();
    const res = await routeMessage({ type: 'sites/current', origin: 'https://secret.example.com' }, page(), ctx);
    expect(res).toMatchObject({ ok: true, data: { origin: 'https://jobs.example.com', disabled: true } });
  });

  it('reports a locked vault as a typed error', async () => {
    const { vault, ctx } = await setup();
    await vault.enablePassword('long enough pw');
    await vault.lock();
    const res = await routeMessage({ type: 'autofill/values', paths: ['personal.firstName'] }, page(), ctx);
    expect(res).toMatchObject({ ok: false, error: { name: 'VaultLockedError' } });
  });

  it('treats extension pages as trusted', async () => {
    const { ctx } = await setup();
    const res = await routeMessage({ type: 'vault/status' }, { id: EXT_ID, origin: EXT_ORIGIN }, ctx);
    expect(res).toEqual({ ok: true, data: { encrypted: false, locked: false } });
  });
});

describe('routeMessage: autofill helpers', () => {
  it('learns corrections only for the sender origin and validates keys', async () => {
    const { vault, ctx } = await setup();
    expect(await routeMessage({ type: 'sites/learn', fingerprint: 'fabc', key: 'email' }, page(), ctx)).toEqual({ ok: true, data: null });
    expect((await vault.getSiteRule('https://jobs.example.com'))?.learnedMappings).toEqual({ fabc: 'email' });
    expect((await routeMessage({ type: 'sites/learn', fingerprint: 'f1', key: 'constructor' }, page(), ctx)).ok).toBe(false);
    await routeMessage({ type: 'sites/learn', fingerprint: 'fabc', key: null }, page(), ctx);
    expect((await vault.getSiteRule('https://jobs.example.com'))?.learnedMappings).toEqual({});
  });

  it('suggests answers with bodies, skipping empty ones', async () => {
    const { vault, ctx } = await setup();
    await vault.saveAnswer({ title: 'Tell me about yourself', body: 'I build engines.' });
    await vault.saveAnswer({ title: 'Why should we hire you?', body: '' });
    const res = await routeMessage({ type: 'answers/suggest', text: 'Introduce yourself: tell us about yourself' }, page(), ctx);
    expect(res).toMatchObject({ ok: true, data: [{ title: 'Tell me about yourself', body: 'I build engines.' }] });
  });

  it('lists custom field labels without values, and serves resume files', async () => {
    const { vault, ctx } = await setup();
    const p = await vault.getProfile();
    await vault.saveProfile({ ...p, customFields: [{ id: 'c1', label: 'Clearance', value: 'Secret', aliases: ['security clearance'] }] });
    const custom = await routeMessage({ type: 'autofill/customFields' }, page(), ctx);
    expect(custom).toEqual({ ok: true, data: [{ path: 'custom.c1', label: 'Clearance', aliases: ['security clearance'] }] });
    const r = await vault.addResume({ name: 'CV', fileName: 'cv.pdf', mime: 'application/pdf', bytes: new TextEncoder().encode('%PDF').buffer as ArrayBuffer });
    const file = await routeMessage({ type: 'resumes/file', id: r.id }, page(), ctx);
    expect(file).toEqual({ ok: true, data: { fileName: 'cv.pdf', mime: 'application/pdf', base64: btoa('%PDF') } });
  });
});
