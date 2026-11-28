import { describe, expect, it } from 'vitest';
import { cleanText, DEFAULT_CLEAN_RULES } from '../src/shared/textClean';
import { CONFIDENT_MATCH, fillPlaceholders, hasPlaceholders, rankAnswers, similarity } from '../src/shared/matchAnswer';

describe('cleanText', () => {
  it('joins PDF-wrapped lines, fixes hyphenation and bullets', () => {
    const input = '•  Led   a team of five engineers to re-\nbuild the payments platform,  cutting\ncheckout time by 40%.\n▪ Shipped refunds';
    expect(cleanText(input)).toBe('- Led a team of five engineers to rebuild the payments platform, cutting checkout time by 40%.\n- Shipped refunds');
  });

  it('keeps paragraph breaks and numbered lists', () => {
    expect(cleanText('Para one\nstill one\n\n\n\nPara two\n1. first\n2. second')).toBe('Para one still one\n\nPara two\n1. first\n2. second');
  });

  it('removes invisible characters', () => {
    expect(cleanText('a​b c﻿')).toBe('ab c');
  });

  it('only applies enabled rules', () => {
    const rules = { ...DEFAULT_CLEAN_RULES, joinWrappedLines: false, asciiPunctuation: true };
    expect(cleanText('“Hi” — there…\nnext', rules)).toBe('"Hi" - there...\nnext');
    expect(cleanText('Jean-\nPaul')).toBe('Jean-\nPaul'.replace('\n', ' '));
  });
});

describe('answer matching', () => {
  const answers = [
    { id: '1', title: 'Tell me about yourself', questionVariants: ['Introduce yourself'], tags: ['intro'], body: 'I build things.' },
    { id: '2', title: 'Why should we hire you?', questionVariants: ['What makes you a good fit for this role?'], tags: [], body: 'Because.' },
    { id: '3', title: 'Salary expectations', questionVariants: [], tags: ['salary'], body: 'Market rate.' },
  ];

  it('ranks the right answer first for differently-worded questions', () => {
    expect(rankAnswers('Please introduce yourself briefly', answers)[0]?.answer.id).toBe('1');
    expect(rankAnswers('Why should we hire you for this position?', answers)[0]?.answer.id).toBe('2');
    expect(rankAnswers('What makes you a good fit?', answers)[0]?.answer.id).toBe('2');
    expect(rankAnswers('What are your salary expectations?', answers)[0]?.answer.id).toBe('3');
  });

  it('is confident on close matches only', () => {
    expect(rankAnswers('Tell us about yourself', answers)[0]!.score).toBeGreaterThanOrEqual(CONFIDENT_MATCH);
    expect(similarity('Do you have a driving license?', 'Tell me about yourself')).toBe(0);
  });

  it('searches answer bodies and lists everything for an empty query', () => {
    expect(rankAnswers('market', answers)[0]?.answer.id).toBe('3');
    expect(rankAnswers('', answers)).toHaveLength(3);
  });

  it('fills placeholders', () => {
    expect(fillPlaceholders('Join {{company}} as {{ Role }}', { company: 'Acme', role: 'Engineer' })).toBe('Join Acme as Engineer');
    expect(fillPlaceholders('Hi {{company}}', { company: '' })).toBe('Hi {{company}}');
    expect(hasPlaceholders('x {{role}}')).toBe(true);
  });
});
