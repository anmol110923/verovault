# VeroVault Privacy Policy

_Last updated: 28 November 2026_

VeroVault is a browser extension that stores your personal details, resumes, saved answers and notes so it can fill web forms for you. It is built so that **your data never leaves your device**.

## What VeroVault stores

- Profile details you enter (name, contact details, address, work preferences, links, experience, education, skills, languages and custom fields).
- Resume files you upload.
- Saved answers and notes you write.
- Per-site preferences (whether VeroVault is on for a site, and which fields you have told it how to fill).
- Settings such as the auto-lock time.

All of this is stored locally in your browser profile (IndexedDB and `chrome.storage`). If you set a master password, everything except settings is encrypted with AES-256-GCM using a key derived from your password (PBKDF2-SHA256, 600,000 iterations). The unlocked key is kept only in memory and is cleared when the browser closes or the vault auto-locks.

## What VeroVault does not do

- It does not send your data anywhere. VeroVault has no servers, no accounts and no analytics, and it makes no network requests.
- It does not sell, share or transfer your data to anyone.
- It does not use your data for advertising, creditworthiness or any purpose other than filling forms for you.
- It never fills password, payment-card, bank or government-ID fields.

## Website access

VeroVault runs on the websites you visit so it can recognise form fields and fill them **when you ask** (the Autofill button, the toolbar popup, the keyboard shortcut or the right-click menu). A web page only ever receives the specific values that are being filled into its fields. VeroVault does not read or record page content for any other purpose.

## Your control

- Export your data at any time from **Dashboard → Backup**. The file is created on your computer and can be encrypted with a password.
- Erase everything from **Dashboard → Backup → Erase all data**, or by removing the extension.

## Contact

Questions or concerns: open an issue at https://github.com/anmol110923/verovault/issues
