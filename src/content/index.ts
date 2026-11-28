import { fromBase64 } from '../shared/crypto';
import { CONFIDENT_MATCH, fillPlaceholders, hasPlaceholders } from '../shared/matchAnswer';
import { send, type FillReport, type SuggestedAnswer, type TabCommand } from '../shared/messaging';
import type { Settings, SiteRule } from '../shared/schema';
import { DEFAULT_SETTINGS, onSettingsLiteChanged, readSettingsLite } from '../shared/settingsLite';
import { FIELD_DEFS, type FieldKey } from '../shared/taxonomy';
import { armCleanPaste, deepActiveElement, installCleanPaste } from './cleanPaste';
import { classify, type Classification } from './detect/classify';
import { collectSignals, findFields, fingerprint, kindOf, questionText, type FoundField } from './detect/signals';
import { attachFile, fillEditable, fillRadio, fillSelect, fillText, highlight, insertText, isEmptyField, type Undo } from './fill/fill';
import { pathsFor, valueFor } from './fill/values';
import { guessJobContext } from './jobContext';
import * as ui from './ui/overlay';

/**
 * Content script: runs in every frame, does nothing until the user acts
 * (shortcut, toolbar, context menu, inline badge or paste). Values come from the
 * service worker on demand, and only the ones the detected fields need.
 */

const isTop = window === window.top;
const LOCKED_MSG = 'VeroVault is locked. Click the VeroVault icon in the toolbar to unlock it.';

let settings: Settings = DEFAULT_SETTINGS;
const loadSettings = () => readSettingsLite().then((s) => (settings = s));
void loadSettings();
onSettingsLiteChanged(() => void loadSettings());

// ── Site rule (cached) ─────────────────────────────────────────────────────

let site: { rule: SiteRule | null; at: number } | null = null;

async function siteRule(fresh = false): Promise<SiteRule | null> {
  if (!fresh && site && Date.now() - site.at < 30_000) return site.rule;
  try {
    const rule = await send('sites/current');
    site = { rule, at: Date.now() };
    return rule;
  } catch {
    return site?.rule ?? null;
  }
}

const isLocked = (err: unknown) => err instanceof Error && err.name === 'VaultLockedError';

// ── Detection ──────────────────────────────────────────────────────────────

interface Classified {
  field: FoundField;
  cls: Classification;
  fp: string;
}

async function detect(): Promise<Classified[]> {
  const fields = findFields(document);
  if (!fields.length) return [];
  const [custom, rule] = await Promise.all([send('autofill/customFields'), siteRule(true)]);
  const learned = rule?.learnedMappings ?? {};
  return fields.map((field) => {
    const fp = fingerprint(field);
    return { field, fp, cls: classify(field, { custom, learned: learned[fp] }) };
  });
}

function fillOne(field: FoundField, value: string): Undo | null {
  switch (field.kind) {
    case 'text':
    case 'textarea':
      return fillText(field.el as HTMLInputElement | HTMLTextAreaElement, value);
    case 'select':
      return fillSelect(field.el as HTMLSelectElement, value);
    case 'radio':
      return fillRadio(field.radios!, value);
    case 'editable':
      return fillEditable(field.el, value);
    default:
      return null;
  }
}

async function resumeFile(id: string): Promise<{ file: File; name: string }> {
  const [dto, list] = await Promise.all([send('resumes/file', { id }), send('resumes/list')]);
  const bytes = fromBase64(dto.base64);
  return { file: new File([bytes], dto.fileName, { type: dto.mime }), name: list.find((r) => r.id === id)?.name ?? dto.fileName };
}

// ── Fill the page ──────────────────────────────────────────────────────────

let lastUndo: Undo[] = [];

function undoAll(): void {
  for (const u of [...lastUndo].reverse()) u();
  lastUndo = [];
  ui.toast('Restored the previous values.');
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

async function fillPage(): Promise<FillReport> {
  const report: FillReport = { ok: true, found: 0, filled: 0 };
  const rule = await siteRule(true);
  if (rule?.disabled) {
    if (isTop) ui.toast('VeroVault is turned off for this site. Turn it back on from the toolbar popup.');
    return report;
  }

  let items: Classified[];
  try {
    items = await detect();
  } catch (err) {
    if (isLocked(err) && (isTop || findFields(document).length)) ui.toast(LOCKED_MSG);
    return report;
  }

  if (!items.length) {
    // Embedded application forms live in iframes, which answer for themselves.
    if (isTop && !document.querySelector('iframe')) ui.toast('No form fields found on this page.');
    return report;
  }

  const fillable = items.filter((i) => i.cls.kind === 'profile' || i.cls.kind === 'custom' || i.cls.kind === 'resume');
  report.found = fillable.length;
  const paths = [...new Set(fillable.flatMap((i) => pathsFor(i.cls)))];
  const values = paths.length ? await send('autofill/values', { paths }) : {};
  const separateCountryCode = items.some((i) => i.cls.kind === 'profile' && i.cls.key === 'phoneCountryCode');

  const undos: Undo[] = [];
  const touched: HTMLElement[] = [];
  for (const { field, cls } of fillable) {
    if (cls.kind === 'resume') continue;
    if (!settings.overwriteFilled && !isEmptyField(field)) continue;
    const value = valueFor(cls, values, field, { separateCountryCode });
    if (!value) continue;
    const undo = fillOne(field, value);
    if (undo) {
      undos.push(undo);
      touched.push(field.el);
    }
  }

  let attached = '';
  if (settings.attachResume) {
    const slot = fillable.find((i) => i.cls.kind === 'resume' && isEmptyField(i.field));
    if (slot) {
      const list = await send('resumes/list');
      const pick = list.find((r) => r.isDefault) ?? list[0];
      if (pick) {
        const { file, name } = await resumeFile(pick.id);
        const undo = attachFile(slot.field.el as HTMLInputElement, file);
        if (undo) {
          undos.push(undo);
          touched.push(slot.field.el);
          attached = name;
        }
      }
    }
  }

  if (settings.highlightFilled) touched.forEach((el) => highlight(el));
  report.filled = undos.length;

  let matched = 0;
  for (const q of items.filter((i) => i.cls.kind === 'question' && isEmptyField(i.field)).slice(0, 10)) {
    const [top] = await send('answers/suggest', { text: questionText(q.field.signals), limit: 1 });
    if (top && top.score >= CONFIDENT_MATCH) matched++;
  }

  if (undos.length || matched || fillable.length) {
    lastUndo = undos;
    const parts = [undos.length ? `Filled ${plural(undos.length, 'field')}` : 'Everything here is already filled'];
    if (attached) parts.push(`attached “${attached}”`);
    if (matched) parts.push(`${plural(matched, 'question')} ${matched === 1 ? 'matches' : 'match'} your saved answers. Click into it to insert one`);
    ui.toast(`${parts.join(' · ')}.`, undos.length ? { action: { label: 'Undo', run: undoAll } } : {});
  } else if (isTop && !document.querySelector('iframe')) {
    ui.toast("VeroVault didn't recognise any fields here. Click into a field and use the V button to fill it.");
  }
  return report;
}

// ── Inline badge and menu ──────────────────────────────────────────────────

function fieldFor(el: HTMLElement): FoundField | null {
  const kind = kindOf(el);
  if (!kind || kind === 'radio' || kind === 'file' || kind === 'select') return null;
  if ((el as HTMLInputElement).disabled || (el as HTMLInputElement).readOnly) return null;
  return { el, kind, signals: collectSignals(el) };
}

async function onFocus(el: HTMLElement): Promise<void> {
  void siteRule(); // warm the cache for Clean Paste
  if (!settings.showInlineBadge || ui.badgeTarget() === el) return;
  const field = fieldFor(el);
  if (!field) return;
  const cls = classify(field);
  const long = field.kind !== 'text' || cls.kind === 'question';
  if (cls.kind === 'blocked' || (!long && cls.kind === 'unknown')) {
    ui.hideBadge();
    return;
  }
  const rule = await siteRule();
  if (rule?.disabled || deepActiveElement() !== el) return;
  ui.showBadge(el, long ? 'VeroVault: insert a saved answer' : 'VeroVault: fill this form', () => void openMenu(field));
}

document.addEventListener(
  'focusin',
  (e) => {
    if (ui.isOwnUi(e.target)) return;
    const t = e.composedPath()[0];
    if (t instanceof HTMLElement) void onFocus(t);
  },
  true,
);

document.addEventListener(
  'focusout',
  () => {
    setTimeout(() => {
      const target = ui.badgeTarget();
      if (target && deepActiveElement() !== target && !ui.panelOpen()) ui.hideBadge();
    }, 150);
  },
  true,
);

const truncate = (s: string, n = 70) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

async function openMenu(field: FoundField): Promise<void> {
  const el = field.el;
  const locked = await send('vault/status').then(
    (s) => s.locked,
    () => true,
  );
  if (locked) {
    ui.openPanel(el, 'Locked', ui.section(null, ui.h('div', { class: 'muted' }, LOCKED_MSG)));
    return;
  }

  const fp = fingerprint(field);
  const [custom, rule] = await Promise.all([send('autofill/customFields'), siteRule(true)]);
  const cls = classify(field, { custom, learned: rule?.learnedMappings[fp] });
  const long = field.kind !== 'text' || cls.kind === 'question';

  const sections: HTMLElement[] = [
    ui.section(null, ui.item('Fill this form', null, () => {
      ui.closePanel();
      void fillPage();
    }, true)),
  ];
  if (long) sections.push(await answersSection(field));
  sections.push(await fillWithSection(field, fp, cls, custom));
  const panel = ui.openPanel(el, long ? 'Saved answers' : 'Autofill', ...sections);
  panel.querySelector<HTMLInputElement>('input.search')?.focus();
}

async function answersSection(field: FoundField): Promise<HTMLElement> {
  const el = field.el;
  const question = questionText(field.signals);
  const ctx = guessJobContext();
  const company = ui.h('input', { class: 'var', value: ctx.company, placeholder: 'Company', 'aria-label': 'Company' });
  const role = ui.h('input', { class: 'var', value: ctx.role, placeholder: 'Role', 'aria-label': 'Role' });
  const vars = ui.h('div', { class: 'vars' }, ui.h('label', {}, 'Company', company), ui.h('label', {}, 'Role', role));
  const list = ui.h('div');
  const search = ui.h('input', { class: 'search', type: 'search', placeholder: 'Search saved answers', 'aria-label': 'Search saved answers' });

  const insert = (a: SuggestedAnswer) => {
    const max = (el as HTMLTextAreaElement).maxLength;
    const raw = a.shortBody.trim() && max > 0 && a.body.length > max ? a.shortBody : a.body;
    const text = fillPlaceholders(raw, { company: company.value, role: role.value });
    ui.closePanel();
    const undo = insertText(el, text);
    el.focus();
    void send('answers/used', { id: a.id }).catch(() => undefined);
    if (undo) ui.toast(`Inserted “${truncate(a.title, 40)}”.`, { action: { label: 'Undo', run: undo } });
  };

  const render = async (text: string) => {
    const res = await send('answers/suggest', { text, limit: 6 });
    vars.style.display = res.some((a) => hasPlaceholders(a.body) || hasPlaceholders(a.shortBody)) ? '' : 'none';
    list.replaceChildren(
      ...(res.length
        ? res.map((a) => ui.item(a.title, truncate(a.body.replace(/\s+/g, ' ')), () => insert(a)))
        : [ui.h('div', { class: 'muted' }, text ? 'No matching answers. Try other words.' : 'No saved answers yet. Add some in the VeroVault dashboard.')]),
    );
  };

  let t: ReturnType<typeof setTimeout> | undefined;
  search.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(() => void render(search.value.trim() || question), 150);
  });
  await render(question);
  return ui.section('Saved answers', ui.h('div', { style: 'padding:0 4px 6px' }, search), vars, list);
}

async function fillWithSection(field: FoundField, fp: string, cls: Classification, custom: Array<{ path: string; label: string }>): Promise<HTMLElement> {
  const paths = [...new Set([...FIELD_DEFS.flatMap((d) => d.paths), ...custom.map((c) => c.path)])];
  const values = await send('autofill/values', { paths });
  const ctx = { separateCountryCode: false };
  const options: Array<{ key: string; label: string; value: string }> = [];
  for (const d of FIELD_DEFS) {
    const value = valueFor({ kind: 'profile', key: d.key, score: 0 }, values, field, ctx);
    if (value) options.push({ key: d.key, label: d.label, value });
  }
  for (const c of custom) {
    const value = values[c.path];
    if (value) options.push({ key: c.path, label: c.label, value });
  }
  const current = cls.kind === 'profile' ? cls.key : cls.kind === 'custom' ? cls.path : null;
  options.sort((a, b) => Number(b.key === current) - Number(a.key === current));

  const pick = (o: { key: string; label: string; value: string }) => {
    ui.closePanel();
    const undo = fillOne(field, o.value);
    field.el.focus();
    if (settings.highlightFilled) highlight(field.el);
    void send('sites/learn', { fingerprint: fp, key: o.key as FieldKey }).catch(() => undefined);
    ui.toast(`Filled ${o.label}. VeroVault will remember this field on ${location.hostname}.`, undo ? { action: { label: 'Undo', run: undo } } : {});
  };

  return ui.section(
    'Fill this field with',
    ...(options.length
      ? options.map((o) => ui.item(o.key === current ? `${o.label} (detected)` : o.label, truncate(o.value, 60), () => pick(o)))
      : [ui.h('div', { class: 'muted' }, 'Your profile is empty. Add details in the VeroVault dashboard.')]),
  );
}

// ── Resume attach (from popup) ─────────────────────────────────────────────

async function attachResume(id: string): Promise<void> {
  const fields = findFields(document).filter((f) => f.kind === 'file');
  if (!fields.length) {
    if (isTop && !document.querySelector('iframe')) ui.toast('No file upload field found on this page.');
    return;
  }
  const slot = fields.find((f) => classify(f).kind === 'resume') ?? (fields.length === 1 ? fields[0] : null);
  if (!slot) {
    if (isTop) ui.toast("Couldn't tell which upload field is for your resume. Use the site's upload button instead.");
    return;
  }
  try {
    const { file, name } = await resumeFile(id);
    const undo = attachFile(slot.el as HTMLInputElement, file);
    if (settings.highlightFilled) highlight(slot.el);
    ui.toast(`Attached “${name}”.`, undo ? { action: { label: 'Undo', run: undo } } : {});
  } catch (err) {
    ui.toast(isLocked(err) ? LOCKED_MSG : "Couldn't attach the resume.");
  }
}

// ── Commands ───────────────────────────────────────────────────────────────

function openPickerForFocused(): void {
  if (!document.hasFocus()) return;
  const el = deepActiveElement();
  if (!(el instanceof HTMLElement)) return;
  const field = fieldFor(el);
  if (field) void openMenu(field);
  else ui.toast('Click into a text field first.');
}

chrome.runtime.onMessage.addListener((message: TabCommand, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return;
  switch (message.type) {
    case 'command/fill-page':
      fillPage().then(sendResponse, () => sendResponse({ ok: true, found: 0, filled: 0 } satisfies FillReport));
      return true;
    case 'command/clean-paste':
      if (document.hasFocus()) armCleanPaste();
      break;
    case 'command/answer-picker':
      openPickerForFocused();
      break;
    case 'command/attach-resume':
      void attachResume(message.id);
      break;
  }
  sendResponse({ ok: true });
});

// ── Floating Autofill button ───────────────────────────────────────────────

/** Show the button only where there's clearly a form to fill: 3+ empty fields we recognise. */
const FAB_MIN_FIELDS = 3;
let fabDismissed = false;
let fabScanTimer: ReturnType<typeof setTimeout> | undefined;

function emptyRecognisedFields(): number {
  let n = 0;
  for (const field of findFields(document)) {
    const cls = classify(field);
    if ((cls.kind === 'profile' || cls.kind === 'resume') && isEmptyField(field)) n++;
  }
  return n;
}

async function updateFab(): Promise<void> {
  if (fabDismissed || !settings.showAutofillButton) {
    ui.hideFab();
    return;
  }
  // Cheap pre-check so busy pages without forms never pay for a full scan.
  if (document.querySelectorAll('input, select, textarea').length < FAB_MIN_FIELDS || emptyRecognisedFields() < FAB_MIN_FIELDS) {
    ui.hideFab();
    return;
  }
  const rule = await siteRule();
  if (rule?.disabled) return;
  ui.showFab(
    () => {
      ui.hideFab();
      void fillPage().then(() => scheduleFabScan());
    },
    () => {
      fabDismissed = true;
      ui.hideFab();
    },
  );
}

function scheduleFabScan(delay = 700): void {
  clearTimeout(fabScanTimer);
  fabScanTimer = setTimeout(() => void updateFab(), delay);
}

// Multi-step and single-page-app forms add fields later, so rescan (debounced) when the page changes.
new MutationObserver((records) => {
  if (records.some((r) => r.addedNodes.length || r.removedNodes.length)) scheduleFabScan(900);
}).observe(document.documentElement, { childList: true, subtree: true });
onSettingsLiteChanged(() => scheduleFabScan(0));
scheduleFabScan(300);

installCleanPaste(() => ({
  settings,
  siteAlways: site?.rule?.alwaysCleanPaste ?? false,
  siteDisabled: site?.rule?.disabled ?? false,
}));
