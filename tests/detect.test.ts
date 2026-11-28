// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { classify, type Classification } from '../src/content/detect/classify';
import { findFields, fingerprint, questionText, type FoundField } from '../src/content/detect/signals';

const load = (name: string) => {
  const html = readFileSync(join(__dirname, 'fixtures', `${name}.html`), 'utf8');
  document.documentElement.innerHTML = html.replace(/<!doctype html>/i, '');
};

const visible = { isRendered: () => true };

function detect(): Array<{ id: string; field: FoundField; cls: Classification }> {
  return findFields(document, visible).map((field) => {
    const el = field.el;
    const id = el.id || el.getAttribute('name') || el.getAttribute('data-automation-id') || '';
    return { id, field, cls: classify(field) };
  });
}

const summary = (cls: Classification) =>
  cls.kind === 'profile' ? cls.key : cls.kind === 'blocked' ? `blocked:${cls.reason}` : cls.kind;

function byId() {
  return Object.fromEntries(detect().map((d) => [d.id, summary(d.cls)]));
}

describe('field detection: Greenhouse-style form', () => {
  beforeEach(() => load('greenhouse'));

  it('recognises every profile field', () => {
    expect(byId()).toMatchObject({
      first_name: 'firstName',
      last_name: 'lastName',
      email: 'email',
      phone: 'phone',
      q_linkedin: 'linkedin',
      q_website: 'website',
      q_country: 'country',
      q_sponsor: 'requiresSponsorship',
      auth: 'workAuthorization',
      resume: 'resume',
    });
  });

  it('treats open questions as Saved Answer candidates and skips EEO questions', () => {
    const r = byId();
    expect(r.q_why).toBe('question');
    expect(r.gender).toBe('blocked:eeo');
    expect(r.veteran).toBe('blocked:eeo');
    expect(r.cover_letter).toBe('unknown');
  });

  it('groups radios and reads the group question', () => {
    const auth = detect().find((d) => d.id === 'auth')!;
    expect(auth.field.radios).toHaveLength(2);
    expect(questionText(auth.field.signals)).toMatch(/legally authorized/);
  });

  it('gives fields stable fingerprints', () => {
    const a = detect().map((d) => fingerprint(d.field));
    load('greenhouse');
    expect(detect().map((d) => fingerprint(d.field))).toEqual(a);
    expect(new Set(a).size).toBe(a.length);
  });
});

describe('field detection: Workday-style form (div labels, automation ids)', () => {
  beforeEach(() => load('workday'));

  it('recognises fields without <label> elements', () => {
    expect(byId()).toMatchObject({
      legalNameSection_firstName: 'firstName',
      legalNameSection_lastName: 'lastName',
      addressSection_addressLine1: 'addressLine1',
      addressSection_city: 'city',
      addressSection_countryRegion: 'state',
      addressSection_postalCode: 'postalCode',
      countryPhoneCode: 'phoneCountryCode',
      'phone-number': 'phone',
      email: 'email',
    });
  });

  it('never fills secrets or ID numbers, and skips unrelated selects', () => {
    const r = byId();
    expect(r.password).toBeUndefined(); // password inputs are not even collected
    expect(r.ssn).toBe('blocked:sensitive');
    expect(r['phone-device-type']).not.toBe('phone');
  });
});

describe('field detection: generic careers form', () => {
  beforeEach(() => load('generic'));

  it('recognises common phrasings', () => {
    expect(byId()).toMatchObject({
      fullname: 'fullName',
      contact: 'email',
      mobile: 'phone',
      employer: 'currentCompany',
      jobtitle: 'currentTitle',
      uni: 'school',
      deg: 'degree',
      gradyear: 'graduationDate',
      notice: 'noticePeriod',
      ctc: 'salaryExpectation',
      gh: 'github',
      cardnumber: 'blocked:sensitive',
      badge: 'unknown',
      cover: 'question',
      about: 'question',
    });
  });

  it('lets a learned correction win and supports custom fields', () => {
    const badge = detect().find((d) => d.id === 'badge')!.field;
    expect(classify(badge, { learned: 'preferredName' })).toMatchObject({ kind: 'profile', key: 'preferredName' });
    expect(classify(badge, { custom: [{ path: 'custom.c1', label: 'T-shirt size', aliases: ['shirt size'] }] })).toMatchObject({
      kind: 'custom',
      path: 'custom.c1',
    });
  });
});
