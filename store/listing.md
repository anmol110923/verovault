# Chrome Web Store listing: VeroVault

## Name
VeroVault: Private Autofill for Job Applications

## Summary (132 characters max)
Fill job applications and forms in one click. Profile, resumes, saved answers and notes stay on your device. No account, no tracking.

## Category
Productivity → Tools (Workflow & Planning)

## Language
English

## Description
Fill once. Forget forever.

VeroVault is a free, privacy-first autofill assistant. Save your details once, then fill forms and job applications with one click. Everything stays on your device: there are no accounts, no servers and no tracking.

★ ONE-CLICK AUTOFILL
• An “Autofill” button appears on pages with a form. Click it to fill everything VeroVault recognises.
• Understands labels, placeholders and field names on Greenhouse, Lever, Workday, Ashby, Google Forms and custom forms.
• Fills text fields, dropdowns (countries, states, yes/no questions), radio buttons and rich-text boxes.
• Never overwrites what you've typed, and Undo puts everything back.
• Teach it once: use “Fill this field with…” and VeroVault remembers that field on that site.

★ PERSONAL PROFILE
Contact details, address, work authorization, sponsorship, notice period, salary expectation, experience, education, skills, languages, LinkedIn, GitHub, portfolio and your own custom fields. Turn any field off for autofill.

★ RESUME VAULT
Keep every version of your resume. VeroVault attaches your default resume to upload fields, or pick another from the toolbar.

★ SAVED ANSWERS
Write your best answers to “Tell me about yourself”, “Why should we hire you?” and other common questions once. VeroVault suggests the right one when an application asks something similar, and fills in the company and role for you.

★ NOTEPAD
Keep anything handy, such as recruiter contacts, interview notes and links, in a private notepad. Quick notes from the toolbar.

★ CLEAN PASTE
Paste tidy plain text: no stray formatting, broken PDF lines, double spaces or odd bullets. Press Alt+Shift+V before pasting, or turn it on for a site.

★ PRIVATE BY DESIGN
• No account, no sign-up, no servers, no analytics. VeroVault makes no network requests.
• Optional master password encrypts your vault with AES-256.
• Never fills passwords, card numbers, bank details or ID numbers, and skips equal-opportunity questions.
• Export an (optionally encrypted) backup any time.

Free and open source: https://github.com/anmol110923/verovault

## Privacy policy URL
https://anmol110923.github.io/verovault/privacy.html

## Single purpose (for the Privacy practices tab)
VeroVault fills web forms with personal details, resumes and saved answers that the user stores locally in the extension.

## Permission justifications
- **Host access (content script on all sites):** VeroVault must recognise and fill form fields on whichever site the user applies on. It acts only when the user clicks Autofill, uses the toolbar, the keyboard shortcut or the right-click menu, or pastes with Clean Paste.
- **storage / unlimitedStorage:** saves the user's profile, resume files (up to 10 MB each), saved answers, notes and settings locally.
- **contextMenus:** adds “Fill this form”, “Insert saved answer…” and “Paste clean text” to the right-click menu.
- **activeTab:** lets the toolbar popup show and toggle settings for the current site and send it fill commands.
- **alarms:** auto-locks the vault after the inactivity period the user chooses.

## Remote code
No. All code is bundled in the package.

## Data usage disclosures
Data types handled: personally identifiable information, personal communications (saved answers and notes the user writes), website content (form field labels, read locally to recognise fields).
Certify: not sold to third parties; not used or transferred for purposes unrelated to the item's single purpose; not used or transferred to determine creditworthiness or for lending.
All data is stored locally and never transmitted.

## Assets in this folder
- `screenshot-1.png` … `screenshot-5.png`: 1280×800
- `promo-small.png`: 440×280 small promo tile
- Store icon: `public/icons/icon-128.png`
