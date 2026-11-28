/**
 * The detection brain: every kind of field VeroVault knows how to fill, the
 * profile paths it reads, and the phrases that identify it. Patterns run
 * against normalized text (lowercase, camelCase and punctuation split into
 * spaces). See `normalizeText`.
 *
 * This module must stay free of runtime dependencies, because it ships inside
 * the content script that runs on every page.
 */

export type FieldKey =
  | 'firstName'
  | 'middleName'
  | 'lastName'
  | 'fullName'
  | 'preferredName'
  | 'pronouns'
  | 'email'
  | 'phone'
  | 'phoneCountryCode'
  | 'dateOfBirth'
  | 'addressLine1'
  | 'addressLine2'
  | 'city'
  | 'state'
  | 'postalCode'
  | 'country'
  | 'linkedin'
  | 'github'
  | 'portfolio'
  | 'website'
  | 'twitter'
  | 'currentCompany'
  | 'currentTitle'
  | 'school'
  | 'degree'
  | 'fieldOfStudy'
  | 'graduationDate'
  | 'gpa'
  | 'workAuthorization'
  | 'requiresSponsorship'
  | 'willingToRelocate'
  | 'noticePeriod'
  | 'salaryExpectation'
  | 'skills';

export interface FieldDef {
  key: FieldKey;
  /** Human label, shown in the in-page "Fill with…" menu. */
  label: string;
  /** Profile paths this field's value is built from. */
  paths: string[];
  /** HTML autocomplete tokens that identify the field outright. */
  autocomplete?: string[];
  include: RegExp[];
  exclude?: RegExp[];
}

export const FIELD_DEFS: FieldDef[] = [
  {
    key: 'firstName',
    label: 'First name',
    paths: ['personal.firstName'],
    autocomplete: ['given-name'],
    include: [/\b(first|given|fore) ?name\b/, /\bfname\b/, /\bname first\b/],
    exclude: [/\b(company|school|reference|emergency|manager|parent|spouse)\b/],
  },
  {
    key: 'middleName',
    label: 'Middle name',
    paths: ['personal.middleName'],
    autocomplete: ['additional-name'],
    include: [/\bmiddle (name|initial)s?\b/, /\bmname\b/],
  },
  {
    key: 'lastName',
    label: 'Last name',
    paths: ['personal.lastName'],
    autocomplete: ['family-name'],
    include: [/\b(last|family|sur) ?name\b/, /\blname\b/],
    exclude: [/\b(company|school|reference|emergency|manager|parent|spouse)\b/],
  },
  {
    key: 'fullName',
    label: 'Full name',
    paths: ['personal.firstName', 'personal.lastName'],
    autocomplete: ['name'],
    include: [/^(your |full |legal |candidate |applicant )?name$/, /\bfull (legal )?name\b/, /\byour (full )?name\b/, /\bname surname\b/],
    exclude: [/\b(company|school|university|employer|reference|emergency|manager|user|nick|first|last|middle|preferred|file|project|business|account)\b/],
  },
  {
    key: 'preferredName',
    label: 'Preferred name',
    paths: ['personal.preferredName'],
    autocomplete: ['nickname'],
    include: [/\b(preferred|nick) ?name\b/, /\bgo by\b/],
  },
  {
    key: 'pronouns',
    label: 'Pronouns',
    paths: ['personal.pronouns'],
    include: [/\bpronouns?\b/],
  },
  {
    key: 'email',
    label: 'Email',
    paths: ['personal.email'],
    autocomplete: ['email'],
    include: [/\be ?mail\b/, /\bemail address\b/],
    exclude: [/\b(reference|manager|referr(er|al)|recommender|friend)\b/],
  },
  {
    key: 'phoneCountryCode',
    label: 'Phone country code',
    paths: ['personal.phoneCountryCode'],
    autocomplete: ['tel-country-code'],
    include: [/\b(country|dial(ing)?|calling|phone|isd) ?code\b/],
  },
  {
    key: 'phone',
    label: 'Phone',
    paths: ['personal.phone', 'personal.phoneCountryCode'],
    autocomplete: ['tel', 'tel-national'],
    include: [/\b(phone|mobile|cell|telephone|tel|contact number|phone number)\b/],
    exclude: [/\b(country|dial|calling|isd) ?code\b/, /\bext(ension)?\b/, /\b(reference|manager|emergency)\b/, /\btype\b/],
  },
  {
    key: 'dateOfBirth',
    label: 'Date of birth',
    paths: ['personal.dateOfBirth'],
    autocomplete: ['bday'],
    include: [/\b(date of birth|birth ?date|dob|birthday)\b/],
  },
  {
    key: 'addressLine1',
    label: 'Address line 1',
    paths: ['address.line1'],
    autocomplete: ['address-line1', 'street-address'],
    include: [/\b(street )?address( line)? ?1?\b/, /\bstreet\b/],
    exclude: [/line ?2|address ?2|\b2\b|\b(apt|apartment|suite|unit|e ?mail|url|web|ip|city|zip|postal|state|country|billing|company)\b/],
  },
  {
    key: 'addressLine2',
    label: 'Address line 2',
    paths: ['address.line2'],
    autocomplete: ['address-line2'],
    include: [/\b(address|street)( line)? ?2\b/, /\b(apt|apartment|suite|unit)\b/],
  },
  {
    key: 'city',
    label: 'City',
    paths: ['address.city'],
    autocomplete: ['address-level2'],
    include: [/\b(city|town|locality|suburb)\b/],
    exclude: [/\b(birth|citizenship)\b/],
  },
  {
    key: 'state',
    label: 'State / province',
    paths: ['address.state'],
    autocomplete: ['address-level1'],
    include: [/\b(state|province|region|county|prefecture)\b/],
    exclude: [/\bunited states\b/, /\bstate (of|your|why|how|briefly)\b/, /\bplease state\b/],
  },
  {
    key: 'postalCode',
    label: 'Postal code',
    paths: ['address.postalCode'],
    autocomplete: ['postal-code'],
    include: [/\b(zip|postal|post ?code|postcode|pin ?code)\b/],
  },
  {
    key: 'country',
    label: 'Country',
    paths: ['address.country'],
    autocomplete: ['country', 'country-name'],
    include: [/\bcountry\b/, /\bcountry of residence\b/],
    exclude: [/\bcode\b/, /\b(citizenship|birth|countries|nationality)\b/],
  },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    paths: ['links.linkedin'],
    include: [/\blinked ?in\b/],
  },
  {
    key: 'github',
    label: 'GitHub',
    paths: ['links.github'],
    include: [/\bgit ?hub\b/],
  },
  {
    key: 'portfolio',
    label: 'Portfolio',
    paths: ['links.portfolio'],
    include: [/\bportfolio\b/],
  },
  {
    key: 'website',
    label: 'Website',
    paths: ['links.website'],
    autocomplete: ['url'],
    include: [/\b(website|web site|personal site|homepage|personal url|blog)\b/],
    exclude: [/\b(linked ?in|git ?hub|portfolio|company|employer|twitter)\b/],
  },
  {
    key: 'twitter',
    label: 'X / Twitter',
    paths: ['links.twitter'],
    include: [/\btwitter\b/, /\bx (handle|profile|com)\b/],
  },
  {
    key: 'currentCompany',
    label: 'Current company',
    paths: ['experience.0.company'],
    autocomplete: ['organization'],
    include: [/\b(current|present|recent|latest) (company|employer|organi[sz]ation)\b/, /^(company|employer|organi[sz]ation)( name)?$/],
    exclude: [/\b(previous|former|reference|website|address|phone|size|type)\b/],
  },
  {
    key: 'currentTitle',
    label: 'Current title',
    paths: ['experience.0.title'],
    autocomplete: ['organization-title'],
    include: [/\b(current|present|recent|latest) (job )?(title|position|role|designation)\b/, /^(job )?title$/, /\bjob title\b/],
    exclude: [/\b(mr|mrs|salutation|prefix|honorific|applying|apply|desired|interested|previous|former)\b/],
  },
  {
    key: 'school',
    label: 'School',
    paths: ['education.0.school'],
    include: [/\b(school|university|college|institution|alma mater)\b/],
    exclude: [/\b(year|date|degree|major|gpa|high school (diploma|graduate)|graduat)/],
  },
  {
    key: 'degree',
    label: 'Degree',
    paths: ['education.0.degree'],
    include: [/\b(degree|qualification)\b/],
    exclude: [/\b(field|major|year|date|discipline|study)\b/],
  },
  {
    key: 'fieldOfStudy',
    label: 'Field of study',
    paths: ['education.0.fieldOfStudy'],
    include: [/\b(field of study|major|discipline|area of study|specialization|specialisation|concentration)\b/],
  },
  {
    key: 'graduationDate',
    label: 'Graduation date',
    paths: ['education.0.endDate'],
    include: [/\bgraduat(ion|ed|e|ing)\b.*\b(date|year|month)\b/, /\b(grad|graduation|completion) (date|year)\b/, /\bexpected graduation\b/],
  },
  {
    key: 'gpa',
    label: 'GPA',
    paths: ['education.0.gpa'],
    include: [/\b(gpa|grade point|cgpa)\b/],
  },
  {
    key: 'workAuthorization',
    label: 'Work authorization',
    paths: ['work.workAuthorization'],
    include: [/\b(authori[sz]ed|authori[sz]ation|eligible|eligibility|legally)\b.*\bwork\b/, /\bwork (authori[sz]ation|permit|eligibility)\b/, /\bright to work\b/],
    exclude: [/\bsponsor/],
  },
  {
    key: 'requiresSponsorship',
    label: 'Requires sponsorship',
    paths: ['work.requiresSponsorship'],
    include: [/\bsponsor(ship)?\b/],
  },
  {
    key: 'willingToRelocate',
    label: 'Willing to relocate',
    paths: ['work.willingToRelocate'],
    include: [/\breloca(te|tion|ting)\b/],
  },
  {
    key: 'noticePeriod',
    label: 'Notice period',
    paths: ['work.noticePeriod'],
    include: [/\bnotice( period)?\b/],
  },
  {
    key: 'salaryExpectation',
    label: 'Salary expectation',
    paths: ['work.salaryExpectation'],
    include: [
      /\b(salary|compensation|pay|ctc)\b.*\b(expect|expectation|expectations|desired|requirement|requirements|range)\b/,
      /\b(expected|desired|target) (salary|compensation|ctc|pay)\b/,
    ],
  },
  {
    key: 'skills',
    label: 'Skills',
    paths: ['skills'],
    include: [/^(your |key |technical |relevant )?skills?$/, /\b(key|technical) skills\b/],
  },
];

export const FIELD_DEF_BY_KEY: Record<FieldKey, FieldDef> = Object.fromEntries(FIELD_DEFS.map((d) => [d.key, d])) as Record<
  FieldKey,
  FieldDef
>;

/** Payment, identity and secret fields. VeroVault never fills these. */
export const SENSITIVE_PATTERNS: RegExp[] = [
  /\b(card|credit|debit|cvv|cvc|csc|cvn|expir(y|ation)|iban|swift|routing|sort code|account (number|no))\b/,
  /\b(ssn|social security|national (id|insurance)|passport|tax (id|number)|tin|aadhaar|aadhar|pan (number|card))\b/,
  /\b(password|passcode|passphrase|security (question|answer)|otp|one time|verification code|captcha)\b/,
];
export const SENSITIVE_AUTOCOMPLETE = /^(cc-|current-password|new-password|one-time-code|transaction-)/;

/** Equal-opportunity and demographic questions. Skipped unless the user fills them in. */
export const EEO_PATTERNS: RegExp[] = [
  /\b(gender|sex|race|racial|ethnic|ethnicity|hispanic|latin[oax]|veteran|disabilit(y|ies)|disabled|sexual orientation|transgender|religio(n|us)|marital)\b/,
];

/** "firstName" / "first_name" / "First-Name:" → "first name" */
export function normalizeText(raw: string): string {
  return raw
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([a-zA-Z])(\d)/g, '$1 $2')
    .toLowerCase()
    .replace(/[_\-.[\]:*()/#?!,;"'’|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(text));
}
