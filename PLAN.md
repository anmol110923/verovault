# VeroVault: Chrome Extension Build Plan

> *Fill once. Forget forever.*

## Context
People type the same details into job applications and other web forms over and over: name, contact info, links, education, work history, resumes, and long-form answers. VeroVault is a free, privacy-first Chrome extension (Manifest V3) that stores all of this **only on the user's device** and fills it in for them. It makes no network calls, uses no accounts and has no analytics. This is a new project in `~/Developer/claude/verovault` (its own git repo).

**Decisions made:** React + TypeScript + Vite (CRXJS). An optional master password (AES-GCM, off by default). Field detection uses local heuristics only, with no AI and no network.

---

## Architecture

```
verovault/
├── manifest.config.ts          # CRXJS typed MV3 manifest
├── src/
│   ├── background/             # service worker: the only code that touches the vault
│   │   ├── index.ts            # message router, commands, context menus
│   │   ├── vault.ts            # read/write + lock/unlock, wraps db + crypto
│   │   └── contextMenus.ts     # "Paste clean", "Insert saved answer ▸", "Fill this page"
│   ├── content/                # injected into pages (all_frames)
│   │   ├── index.ts            # bootstrap, MutationObserver for SPAs / multi-step forms
│   │   ├── detect/             # field scanning + classification
│   │   │   ├── collectSignals.ts
│   │   │   ├── classify.ts
│   │   │   └── matchAnswer.ts  # long-question → Saved Answer ranking
│   │   ├── fill/               # value setters for input/select/radio/checkbox/contenteditable/file
│   │   ├── cleanPaste.ts
│   │   └── ui/                 # inline badge + picker, rendered in a closed Shadow DOM
│   ├── popup/                  # React: "Fill this page", lock state, quick answer search, Clean Text box
│   ├── options/                # React dashboard (full tab)
│   │   └── pages/ Profile, Experience, Education, Links, Resumes, Answers, CleanPaste, Sites, Security, Backup
│   └── shared/
│       ├── types.ts / schema.ts   # zod schemas for every stored entity
│       ├── taxonomy.ts            # field keys + synonym dictionaries (the detection brain)
│       ├── textClean.ts           # pure clean-paste transforms
│       ├── db.ts                  # IndexedDB via `idb`
│       ├── crypto.ts              # WebCrypto PBKDF2 → AES-GCM
│       └── messaging.ts           # typed chrome.runtime message contracts
└── tests/ (vitest unit + HTML form fixtures, Playwright e2e)
```

**Data flow:** content script scans the page → asks the service worker for the values it needs over a typed message → fills the fields. Content scripts never get the whole vault, only the values for the fields that were detected. Resumes go to the page as bytes only when the user clicks "Attach".

**Dependencies (kept minimal):** react, react-dom, @crxjs/vite-plugin, vite, typescript, tailwindcss, idb, zod. Dev: vitest, jsdom, @playwright/test. No other runtime dependencies.

**Manifest permissions:** `storage`, `unlimitedStorage`, `contextMenus`, `activeTab`, `scripting`. Content script on `<all_urls>` with `all_frames: true`, which is needed because Greenhouse, Lever and Workday embed their forms in iframes. Strict extension CSP: `script-src 'self'`, no remote code, no `connect-src` to anything. Keyboard commands: `Alt+Shift+F` fills the page and `Alt+Shift+V` does a clean paste.

---

## Data Model (`shared/schema.ts`)
- **Profile**: first/middle/last/preferred name, pronouns, email, phone (+country code), address (line1, line2, city, state, postal, country), date-of-birth (optional, off for autofill by default), work authorization, sponsorship needed, notice period, salary expectation, willing to relocate.
- **Links**: LinkedIn, GitHub, portfolio, personal site, Twitter/X, plus a custom list.
- **Experience[]**: company, title, location, start/end, current flag, description/bullets.
- **Education[]**: school, degree, field of study, start/end, GPA.
- **Skills[]**, **Languages[]**.
- **CustomFields[]**: `{ label, value, aliases[] }`. Users can add anything, and the aliases feed into detection.
- **Resume**: `{ id, name, tags[], fileName, mime, size, blob, isDefault, createdAt }`, with Blob data stored in IndexedDB.
- **SavedAnswer**: `{ id, title, questionVariants[], body, shortBody?, tags[], usageCount, updatedAt }`. Bodies support `{{company}}`/`{{role}}` placeholders that the user confirms before inserting.
- **SiteRule**: `{ origin, disabled, learnedMappings: { selectorFingerprint → fieldKey } }`.
- **Settings**: autofill mode (`suggest` | `auto-on-click`), badge on/off, clean-paste rules, lock timeout.

Settings and the lock state live in `chrome.storage.local`. Everything else lives in IndexedDB (`verovault` DB, one object store per entity), which the service worker owns.

---

## Security (`shared/crypto.ts`, `background/vault.ts`)
- **Default (no password):** data is stored in plain form in the extension's IndexedDB, which only VeroVault can read.
- **Master password enabled:** PBKDF2-SHA256 (600k iterations, random 16-byte salt) derives an AES-GCM-256 key. Every record is encrypted with its own random IV. An encrypted verifier blob checks the password.
- The derived key stays only in `chrome.storage.session`, which is in memory and cleared when the browser restarts, so the service worker can restart without forcing a re-prompt. An auto-lock timer (default 30 min) and a "Lock now" button clear it.
- Turning encryption on or off re-encrypts every record in one transaction. A forgotten password means the data is lost, and the UI says so clearly.
- **Hard denylist, never filled:** `type=password`, credit-card fields (`cc-*` autocomplete, card/cvv/expiry patterns), SSN/national ID/passport fields, and anything inside a payment iframe. EEO/demographic fields (gender, race, veteran, disability) are skipped by default and need an explicit opt-in per field.

---

## Feature 1: Smart Autofill (`content/detect`, `content/fill`)

**Signal collection.** Each candidate element (input, textarea, select, contenteditable) records:
1. `autocomplete` attribute (strongest signal, mapped directly)
2. `<label for>`, wrapping `<label>`, `aria-label`, `aria-labelledby`
3. `placeholder`, `name`, `id`, `title`, `data-*` test ids
4. Nearby text: the previous sibling's text, the closest heading, and the `<legend>` of the fieldset
5. `type`, `maxlength`, input mode, and the `<option>` text of selects

Open shadow roots are walked recursively. Hidden, disabled and read-only fields are skipped.

**Classification (`classify.ts`).** Text is normalized (lowercased, split on camelCase and snake_case, stop-words removed) and scored against `taxonomy.ts`. Each field key (for example `firstName`, `email`, `linkedinUrl`, `currentCompany`, `gradYear`, `workAuthorization`) has weighted synonym phrases and regexes. Each signal source has its own weight. Combo rules handle cases like a single "Name" field becoming `fullName`, or "Name" next to a "Last name" field becoming `firstName`. Fields below the confidence threshold are left alone. Learned per-site mappings in `SiteRule` override heuristics: when a user corrects a fill or picks a field manually from the badge, that choice is remembered for the domain.

**Long questions.** Textareas, or inputs with long labels, that match no profile key go to `matchAnswer.ts`. It ranks Saved Answers by token-overlap/BM25-lite similarity against `questionVariants`. The best match is **suggested, never auto-inserted**. If `maxlength` is set and `shortBody` exists, the short version is preferred.

**Filling (`fill/`).**
- Text: uses the native value setter (`Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set`) and then dispatches `input`, `change` and `blur`. This works with React, Vue and Angular controlled inputs.
- Select: fuzzy-matches option text or value (for example "United States" ↔ "US" ↔ "USA", "California" ↔ "CA").
- Radio/checkbox: matches each choice's label against the value (Yes/No for authorization and sponsorship).
- Contenteditable: `execCommand('insertText')` with fallbacks.
- Dates: format chosen from the `type`/pattern of the field.
- Filled fields get a soft highlight. Undo restores the values from before the fill.

**Triggers.** Clicking the inline badge, the popup "Fill this page" button, `Alt+Shift+F`, or the context menu. A MutationObserver (debounced) rescans when SPA steps change, which covers multi-page flows like Workday.

---

## Feature 2: Personal Profile (`options/pages/Profile…`)
- The options dashboard has a sidebar with sections for Profile, Experience, Education and Links. The add/reorder/remove lists use zod-validated forms that autosave.
- A "Custom fields" editor where users add their own labels and aliases.
- A per-field "Use for autofill" toggle (sensitive fields default to off).
- A first-run onboarding wizard: a 3-step quick profile, an optional resume upload, and an optional password.

## Feature 3: Resume Vault
- A drag-and-drop upload for PDF/DOCX (10 MB cap each). Users can name, tag, set a default, rename, preview the PDF in a new extension tab via a blob URL, download, or delete.
- **On pages:** an "Attach resume ▾" chip appears next to `input[type=file]` fields that look like resume or CV upload slots. Picking a version builds a `File` and sets it with `DataTransfer` (`input.files = dt.files` plus a `change` event). Drop zones without a real input get a fallback that dispatches a synthetic `drop` event.
- The popup lists resumes for quick download or drag.

## Feature 4: Saved Answers
- A CRUD list with search, tags, question variants ("Tell me about yourself" / "Introduce yourself"), an optional short version, and a live character count.
- Ships with starter templates (prompts only, no filler text) for common questions: tell me about yourself, why this company, why should we hire you, strengths/weaknesses, salary expectations, notice period, and so on.
- **Insert paths:** an inline badge picker on textareas (ranked suggestions plus search), the "Insert saved answer ▸" context menu, and the popup's quick search with a copy button. `{{company}}`/`{{role}}` are pre-guessed from the page title or `og:site_name`, and the user confirms them in the picker.
- Usage counts drive the sort order.

## Feature 5: Clean Paste (`shared/textClean.ts`, `content/cleanPaste.ts`)
- **Pure transforms**, each with a toggle in settings:
  - Strip formatting, keeping plain text only
  - Collapse repeated spaces and tabs
  - Remove line breaks inside paragraphs while keeping paragraph breaks
  - Trim lines
  - Remove zero-width and non-breaking characters
  - Convert smart quotes and dashes to ASCII (optional)
  - Normalize bullets (`•`, `◦`, `▪` → `-`)
  - Fix PDF hyphenation (`experi-\nence` → `experience`)
- **Triggers:**
  - `Alt+Shift+V` arms a one-shot mode. The next `paste` event is intercepted, `clipboardData.getData('text/plain')` is cleaned, and the result is inserted with `insertText`. Using the event's own data means no `clipboardRead` permission is needed.
  - A "Paste clean" context menu item on editable fields.
  - An optional "always clean paste on this site" rule.
  - The popup's **Clean Text** box: paste in, get clean text out, copy.

---

## Supporting Pieces
- **Site controls:** popup toggle "Disable on this site"; Sites page to manage rules & learned mappings.
- **Backup:** export a JSON file (encrypted with the master password if one is set, resumes base64-encoded) and import with a schema check. The download is generated locally, so nothing touches a server.
- **Privacy page / store listing:** "No data leaves your device. No accounts. No analytics." The manifest has no host fetches and the code makes no `fetch()` calls (enforced by a lint rule).

---

## Build Phases
1. **Scaffold:** Vite + CRXJS + React + TS + Tailwind, manifest, ESLint (with `no-restricted-globals: fetch`), vitest, Playwright, git init.
2. **Data layer:** `schema.ts`, `db.ts`, `crypto.ts`, `vault.ts`, typed messaging, with unit tests for crypto round-trips and lock/unlock.
3. **Options dashboard:** Profile, Experience, Education, Links, Custom fields, Resumes and Answers CRUD, and onboarding.
4. **Detection engine:** `taxonomy.ts`, `collectSignals`, `classify`, tested against a fixture suite of saved HTML forms (Greenhouse-, Lever-, Workday-, Ashby- and generic-style).
5. **Fill engine + in-page UI:** setters, the badge and picker in Shadow DOM, the popup fill button, the shortcut, undo, highlights, learned mappings and the resume attach chip.
6. **Saved-answer matching + Clean Paste:** `matchAnswer`, `textClean` (pure and heavily unit-tested), paste interception and context menus.
7. **Security & polish:** the master password flow, auto-lock, backup import/export, site rules, dark mode, accessibility (keyboard-navigable picker), icons and the store listing assets.

---

## Verification
- `npm run test`: vitest for `textClean`, `classify` (every fixture form must reach ≥95% correct field mapping with zero false fills on denylisted fields), `matchAnswer` ranking and crypto round-trips.
- `npm run build`, then load `dist/` unpacked in `chrome://extensions`.
- `npm run e2e`: Playwright `launchPersistentContext` with `--load-extension=dist`. It seeds a profile, opens each fixture page, triggers the fill, and asserts the values, the React-controlled input updates, select/radio choices, resume attachment (`input.files[0].name`), clean paste output, and that password/card fields stay empty.
- Manual smoke test on real application pages (Greenhouse, Lever, Workday, Ashby, a Google Form), plus a check that the DevTools Network tab shows **zero** requests from the extension.
- Lock test: enable the password, restart the browser, confirm the vault is locked and fill prompts for unlock, then wrong-password rejection and auto-lock after the timeout.
