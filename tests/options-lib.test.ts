import { describe, expect, it } from 'vitest';
import {
  dateRange,
  formatBytes,
  isLikelyEmail,
  isLikelyUrl,
  matchesQuery,
  moveItem,
  normalizeUrl,
  resumeNameFromFile,
  splitLines,
} from '../src/options/lib';

describe('dashboard helpers', () => {
  it('moves list items and ignores moves past the ends', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });

  it('normalizes bare domains to https', () => {
    expect(normalizeUrl('github.com/ada')).toBe('https://github.com/ada');
    expect(normalizeUrl('  linkedin.com/in/ada ')).toBe('https://linkedin.com/in/ada');
    expect(normalizeUrl('http://old.example.com')).toBe('http://old.example.com');
    expect(normalizeUrl('')).toBe('');
  });

  it('flags things that are not URLs or emails', () => {
    expect(isLikelyUrl('github.com/ada')).toBe(true);
    expect(isLikelyUrl('')).toBe(true);
    expect(isLikelyUrl('not a url')).toBe(false);
    expect(isLikelyUrl('javascript:alert(1)')).toBe(false);
    expect(isLikelyEmail('ada@example.com')).toBe(true);
    expect(isLikelyEmail('ada@')).toBe(false);
  });

  it('formats sizes and date ranges', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB');
    expect(dateRange('', '', false)).toBe('');
    expect(dateRange('2020-01', '', true)).toMatch(/2020 – Present$/);
  });

  it('derives a resume name from its file name', () => {
    expect(resumeNameFromFile('Ada_Lovelace-Resume_2025.pdf')).toBe('Ada Lovelace Resume 2025');
    expect(resumeNameFromFile('.pdf')).toBe('.pdf');
  });

  it('splits lines and searches across fields', () => {
    expect(splitLines(' a \n\n b\n')).toEqual(['a', 'b']);
    expect(matchesQuery('hire why', 'Why should we hire you?')).toBe(true);
    expect(matchesQuery('salary', 'Why us?', ['tags', 'salary'])).toBe(true);
    expect(matchesQuery('nope', 'Why us?')).toBe(false);
    expect(matchesQuery('  ', 'anything')).toBe(true);
  });
});
