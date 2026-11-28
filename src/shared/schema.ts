import { z } from 'zod';

/**
 * Every entity VeroVault stores. Schemas use defaults throughout so that
 * `Schema.parse({})` yields a valid empty entity, and records written by an
 * older version gain new fields automatically when read back.
 */

const str = () => z.string().default('');
const id = () => z.string().min(1);
const yesNo = () => z.enum(['', 'yes', 'no']).default('');

// ── Profile ────────────────────────────────────────────────────────────────

export const PersonalSchema = z.object({
  firstName: str(),
  middleName: str(),
  lastName: str(),
  preferredName: str(),
  pronouns: str(),
  email: str(),
  phone: str(),
  phoneCountryCode: str(),
  dateOfBirth: str(),
});

export const AddressSchema = z.object({
  line1: str(),
  line2: str(),
  city: str(),
  state: str(),
  postalCode: str(),
  country: str(),
});

export const WorkPrefsSchema = z.object({
  workAuthorization: str(),
  requiresSponsorship: yesNo(),
  willingToRelocate: yesNo(),
  noticePeriod: str(),
  salaryExpectation: str(),
});

export const LinkSchema = z.object({ id: id(), label: str(), url: str() });

export const LinksSchema = z.object({
  linkedin: str(),
  github: str(),
  portfolio: str(),
  website: str(),
  twitter: str(),
  other: z.array(LinkSchema).default([]),
});

export const ExperienceSchema = z.object({
  id: id(),
  company: str(),
  title: str(),
  location: str(),
  startDate: str(),
  endDate: str(),
  current: z.boolean().default(false),
  description: str(),
});

export const EducationSchema = z.object({
  id: id(),
  school: str(),
  degree: str(),
  fieldOfStudy: str(),
  startDate: str(),
  endDate: str(),
  gpa: str(),
});

export const LanguageSchema = z.object({ id: id(), language: str(), proficiency: str() });

export const CustomFieldSchema = z.object({
  id: id(),
  label: str(),
  value: str(),
  /** Extra phrases that should match this field during detection. */
  aliases: z.array(z.string()).default([]),
});

/** Profile paths that are never autofilled unless the user explicitly turns them on. */
export const SENSITIVE_DEFAULT_OFF = ['personal.dateOfBirth'] as const;

export const ProfileSchema = z.object({
  personal: PersonalSchema.prefault({}),
  address: AddressSchema.prefault({}),
  work: WorkPrefsSchema.prefault({}),
  links: LinksSchema.prefault({}),
  experience: z.array(ExperienceSchema).default([]),
  education: z.array(EducationSchema).default([]),
  skills: z.array(z.string()).default([]),
  languages: z.array(LanguageSchema).default([]),
  customFields: z.array(CustomFieldSchema).default([]),
  /** Dotted profile paths excluded from autofill. */
  autofillDisabled: z.array(z.string()).default([...SENSITIVE_DEFAULT_OFF]),
  updatedAt: z.number().default(0),
});

// ── Resumes ────────────────────────────────────────────────────────────────

export const MAX_RESUME_BYTES = 10 * 1024 * 1024;

export const ResumeMetaSchema = z.object({
  id: id(),
  name: z.string().min(1),
  tags: z.array(z.string()).default([]),
  fileName: z.string().min(1),
  mime: z.string().default('application/octet-stream'),
  size: z.number().int().nonnegative().max(MAX_RESUME_BYTES),
  isDefault: z.boolean().default(false),
  createdAt: z.number(),
  updatedAt: z.number(),
});

// ── Saved answers ──────────────────────────────────────────────────────────

export const SavedAnswerSchema = z.object({
  id: id(),
  title: z.string().min(1),
  /** Different phrasings of the question this answers, used for matching. */
  questionVariants: z.array(z.string()).default([]),
  body: str(),
  /** Optional condensed version for fields with a low character limit. */
  shortBody: str(),
  tags: z.array(z.string()).default([]),
  usageCount: z.number().int().nonnegative().default(0),
  createdAt: z.number(),
  updatedAt: z.number(),
});

// ── Notepad ────────────────────────────────────────────────────────────────

export const NoteSchema = z.object({
  id: id(),
  title: str(),
  body: str(),
  pinned: z.boolean().default(false),
  createdAt: z.number(),
  updatedAt: z.number(),
});

// ── Per-site rules ─────────────────────────────────────────────────────────

export const SiteRuleSchema = z.object({
  id: id(),
  origin: z.string().min(1),
  disabled: z.boolean().default(false),
  alwaysCleanPaste: z.boolean().default(false),
  /** Field fingerprint → profile path, learned from the user's corrections. */
  learnedMappings: z.record(z.string(), z.string()).default({}),
  updatedAt: z.number(),
});

// ── Settings (chrome.storage.local, never secret) ──────────────────────────

export const CleanPasteRulesSchema = z.object({
  collapseSpaces: z.boolean().default(true),
  joinWrappedLines: z.boolean().default(true),
  trimLines: z.boolean().default(true),
  removeInvisible: z.boolean().default(true),
  normalizeBullets: z.boolean().default(true),
  fixHyphenation: z.boolean().default(true),
  asciiPunctuation: z.boolean().default(false),
});

export const SettingsSchema = z.object({
  /** Replace values already typed into a field. Off: only empty fields are filled. */
  overwriteFilled: z.boolean().default(false),
  /** Floating “Autofill” button on pages with a recognisable form. */
  showAutofillButton: z.boolean().default(true),
  showInlineBadge: z.boolean().default(true),
  highlightFilled: z.boolean().default(true),
  /** Attach the default resume to resume upload fields when filling. */
  attachResume: z.boolean().default(true),
  /** Clean every paste on every site, not only after the shortcut. */
  cleanEveryPaste: z.boolean().default(false),
  lockTimeoutMinutes: z.number().int().min(1).max(24 * 60).default(30),
  onboardingComplete: z.boolean().default(false),
  cleanPaste: CleanPasteRulesSchema.prefault({}),
});

export type Personal = z.infer<typeof PersonalSchema>;
export type Address = z.infer<typeof AddressSchema>;
export type WorkPrefs = z.infer<typeof WorkPrefsSchema>;
export type Links = z.infer<typeof LinksSchema>;
export type Experience = z.infer<typeof ExperienceSchema>;
export type Education = z.infer<typeof EducationSchema>;
export type CustomField = z.infer<typeof CustomFieldSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
export type ResumeMeta = z.infer<typeof ResumeMetaSchema>;
export type SavedAnswer = z.infer<typeof SavedAnswerSchema>;
export type SiteRule = z.infer<typeof SiteRuleSchema>;
export type Note = z.infer<typeof NoteSchema>;
export type CleanPasteRules = z.infer<typeof CleanPasteRulesSchema>;
export type Settings = z.infer<typeof SettingsSchema>;

export const newId = (): string => crypto.randomUUID();
