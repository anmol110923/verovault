// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { bestOptionIndex, candidatesFor, looksYesNo, yesNoOf } from '../src/content/fill/options';
import { formatDate, valueFor } from '../src/content/fill/values';
import { fitLength } from '../src/content/fill/fill';
import { guessJobContext } from '../src/content/jobContext';
import type { FoundField } from '../src/content/detect/signals';

const field = (over: Partial<FoundField['signals']> = {}, kind: FoundField['kind'] = 'text'): FoundField => ({
  el: document.createElement('input'),
  kind,
  signals: { autocomplete: '', type: 'text', label: '', placeholder: '', attrs: '', title: '', preceding: '', legend: '', ...over },
});

describe('option matching', () => {
  it('matches countries and states by alias', () => {
    expect(bestOptionIndex(['Please select', 'Canada', 'United States', 'United Kingdom'], 'USA')).toBe(2);
    expect(bestOptionIndex(['Select One', 'California', 'New York'], 'CA')).toBe(1);
    expect(bestOptionIndex(['--', 'US', 'GB'], 'United States')).toBe(1);
    expect(candidatesFor('uk')).toContain('united kingdom');
  });

  it('answers yes/no questions from yes/no or free-text values', () => {
    const opts = ['Select', 'Yes, I will require sponsorship', 'No, I will not'];
    expect(looksYesNo(opts)).toBe(true);
    expect(bestOptionIndex(opts, 'no')).toBe(2);
    expect(bestOptionIndex(['Yes', 'No'], 'Authorized to work in the US')).toBe(0);
    expect(bestOptionIndex(['Yes', 'No'], 'Not authorized')).toBe(1);
    expect(yesNoOf('I am not')).toBe('no');
  });

  it('never picks a placeholder and returns -1 when nothing fits', () => {
    expect(bestOptionIndex(['Please select', 'Male', 'Female'], 'Robotics')).toBe(-1);
    expect(bestOptionIndex(['Select', "Bachelor's degree", "Master's degree"], "Master's")).toBe(2);
  });
});

describe('values', () => {
  it('formats dates for the field', () => {
    expect(formatDate('2021-06', field({ type: 'date' }))).toBe('2021-06-01');
    expect(formatDate('2021-06', field({ type: 'month' }))).toBe('2021-06');
    expect(formatDate('2021-06', field({ placeholder: 'YYYY' }))).toBe('2021');
    expect(formatDate('2021-06', field({ placeholder: 'MM/YYYY' }))).toBe('06/2021');
    expect(formatDate('1990-03-09', field({ placeholder: 'dd/mm/yyyy' }))).toBe('09/03/1990');
  });

  it('builds full names and phone numbers', () => {
    const values = { 'personal.firstName': 'Ada', 'personal.lastName': 'Lovelace', 'personal.phone': '555 0100', 'personal.phoneCountryCode': '1' };
    expect(valueFor({ kind: 'profile', key: 'fullName', score: 10 }, values, field(), { separateCountryCode: false })).toBe('Ada Lovelace');
    expect(valueFor({ kind: 'profile', key: 'phone', score: 10 }, values, field(), { separateCountryCode: false })).toBe('+1 555 0100');
    expect(valueFor({ kind: 'profile', key: 'phone', score: 10 }, values, field(), { separateCountryCode: true })).toBe('555 0100');
  });

  it('trims to maxlength at a word boundary', () => {
    expect(fitLength('one two three four', 13)).toBe('one two three');
    expect(fitLength('short', 100)).toBe('short');
    expect(fitLength('abc', -1)).toBe('abc');
  });
});

describe('job context', () => {
  const doc = (title: string, og?: string) => {
    const d = document.implementation.createHTMLDocument(title);
    if (og) d.head.insertAdjacentHTML('beforeend', `<meta property="og:site_name" content="${og}">`);
    return d;
  };

  it('reads Greenhouse, Lever and Workday pages', () => {
    expect(guessJobContext(doc('Job Application for Senior Engineer at Acme Robotics'), 'https://boards.greenhouse.io/acmerobotics/jobs/1')).toEqual({
      company: 'Acme Robotics',
      role: 'Senior Engineer',
    });
    expect(guessJobContext(doc('Globex - Product Designer'), 'https://jobs.lever.co/globex/abc')).toEqual({ company: 'Globex', role: 'Product Designer' });
    expect(guessJobContext(doc('Apply'), 'https://initech.wd5.myworkdayjobs.com/en-US/careers').company).toBe('Initech');
    expect(guessJobContext(doc('Apply - Product Designer - Globex'), 'https://globex.wd1.myworkdayjobs.com/x')).toEqual({ company: 'Globex', role: 'Product Designer' });
  });

  it('falls back to og:site_name', () => {
    expect(guessJobContext(doc('Careers', 'Initech'), 'https://initech.example/careers').company).toBe('Initech');
  });
});
