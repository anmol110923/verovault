/**
 * Common application questions offered as starting points. Only prompts and
 * phrasings ship here, never pre-written answers: the words should be yours.
 */
export interface StarterQuestion {
  title: string;
  variants: string[];
  tip: string;
  tags: string[];
}

export const STARTER_QUESTIONS: StarterQuestion[] = [
  {
    title: 'Tell me about yourself',
    variants: ['Introduce yourself', 'Give us a brief summary about you', 'Describe your background'],
    tip: 'Present, past, future: what you do now, how you got here, and what you want next. Aim for 4–6 sentences.',
    tags: ['intro'],
  },
  {
    title: 'Why should we hire you?',
    variants: ['What makes you a good fit for this role?', 'Why are you the right candidate?', 'What would you bring to the team?'],
    tip: 'Pick two or three strengths and back each one with a specific result.',
    tags: ['fit'],
  },
  {
    title: 'Why do you want to work here?',
    variants: ['Why are you interested in this company?', 'Why this company?', 'What attracts you to this role?'],
    tip: 'Use {{company}} and {{role}}. VeroVault fills them in from the page when you insert the answer.',
    tags: ['motivation'],
  },
  {
    title: 'What are your greatest strengths?',
    variants: ['What are your key strengths?', 'What are you best at?'],
    tip: 'Two or three strengths, each with a one-line example.',
    tags: ['strengths'],
  },
  {
    title: 'What is your greatest weakness?',
    variants: ['What areas are you working to improve?', 'Describe a weakness'],
    tip: 'A real weakness, plus what you are actively doing about it.',
    tags: ['weakness'],
  },
  {
    title: 'Describe a challenge you overcame',
    variants: ['Tell us about a difficult situation at work', 'Describe a time you faced a setback'],
    tip: 'Situation, task, action, result (STAR). Keep the result measurable.',
    tags: ['behavioral'],
  },
  {
    title: 'What is your proudest achievement?',
    variants: ['Describe an accomplishment you are proud of', 'What is your biggest professional achievement?'],
    tip: 'Name the impact in numbers where you can.',
    tags: ['behavioral'],
  },
  {
    title: 'Why are you leaving your current job?',
    variants: ['Why are you looking for a new opportunity?', 'Reason for leaving'],
    tip: 'Stay positive and forward-looking. Focus on what you are moving toward.',
    tags: ['motivation'],
  },
  {
    title: 'Where do you see yourself in five years?',
    variants: ['What are your career goals?', 'What are your long-term goals?'],
    tip: 'Connect your growth to the kind of role you are applying for.',
    tags: ['goals'],
  },
  {
    title: 'Cover letter',
    variants: ['Cover letter', 'Additional information', 'Anything else you would like to share?', 'Message to the hiring manager'],
    tip: 'A reusable base letter. Use {{company}} and {{role}} for the parts that change.',
    tags: ['cover-letter'],
  },
];
