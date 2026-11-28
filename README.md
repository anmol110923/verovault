# VeroVault

Free, privacy-first personal autofill for Chrome. **Fill once. Forget forever.**

Save your details once, then fill job applications and other forms with one click. Everything stays on your device: there are no accounts, no servers and no analytics, and the extension makes no network requests. A lint rule bans network APIs in the source.

![One-click autofill on a job application](store/screenshot-1.png)

## Features

- **One-click Autofill.** An *Autofill* button appears on pages with a form VeroVault recognises; nothing is filled until you click it (or use the toolbar, <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>, or the right-click menu). Handles text fields, dropdowns (countries, states, yes/no), radio groups and rich-text boxes; works with React/Vue/Angular forms and embedded iframes (Greenhouse, Lever, Workday, Ashby, Google Forms). Never overwrites what you typed; Undo restores everything.
- **Learns from you.** "Fill this field with…" in the in-field **V** menu fills a field it didn't recognise and remembers that field for the site.
- **Personal Profile.** Contact, address, work authorization, sponsorship, salary, experience, education, skills, languages, links and custom fields, with a per-field autofill switch.
- **Resume Vault.** Store every resume version; the default is attached to resume upload fields when filling.
- **Saved Answers.** Reusable answers to common questions, suggested when an application asks something similar, with `{{company}}` and `{{role}}` filled in from the page.
- **Notepad.** Private notes for anything (recruiters, interview prep, links), with quick notes from the toolbar.
- **Clean Paste.** <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>V</kbd> then paste: removes formatting, broken PDF line wraps, double spaces and odd bullets.
- **Security.** Optional master password (PBKDF2-SHA256 600k → AES-256-GCM) with auto-lock. Never fills passwords, card, bank or ID-number fields, and skips equal-opportunity questions. Encrypted backups.

## Install

From the Chrome Web Store (once published), or build it yourself:

```bash
npm install
```

```bash
npm run build
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and choose `dist/`.

## Develop

```bash
npm run dev          # Vite + CRXJS with HMR; load dist/ unpacked
npm run lint         # ESLint (includes the network-API ban)
npm run typecheck
npm test             # unit tests (vitest + jsdom)
npm run e2e          # builds dist-e2e/ and runs Playwright against the real extension
npm run package      # release/verovault-<version>.zip for the Chrome Web Store
npm run store-assets # store/ screenshots and promo tile
```

## How it works

| Path | What |
| --- | --- |
| `src/shared/taxonomy.ts` | Every field type VeroVault fills and the phrases that identify it |
| `src/content/detect/` | Finds controls (incl. shadow DOM), gathers label/placeholder/nearby-text signals, classifies them |
| `src/content/fill/` | Framework-safe value setters, option matching (countries, states, yes/no), undo |
| `src/content/ui/overlay.ts` | In-page Autofill button, V badge, menus and toasts in a closed shadow root |
| `src/content/cleanPaste.ts` | Paste interception and cleaning |
| `src/shared/vault.ts` | The only gateway to stored data: lock/unlock, encryption, backup |
| `src/background/` | Service worker: message router (content scripts get only the values they need), context menus, shortcuts, auto-lock |
| `src/options/`, `src/popup/` | Dashboard and toolbar popup (React + Tailwind) |

## Privacy

See [PRIVACY.md](PRIVACY.md). In short: your data stays in your browser, and web pages only ever receive the values being filled into their fields.

## Publishing

`store/listing.md` has the store description, permission justifications and data-use answers. Upload `release/verovault-<version>.zip` in the [Chrome Web Store developer dashboard](https://chrome.google.com/webstore/devconsole).

## License

MIT
