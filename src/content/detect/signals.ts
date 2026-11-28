/**
 * Finds form controls on a page (including open shadow roots) and gathers the
 * text around each one that hints at what it's for.
 */

export type FieldKind = 'text' | 'textarea' | 'select' | 'radio' | 'file' | 'editable';

export interface Signals {
  autocomplete: string;
  type: string;
  /** <label for>, wrapping <label>, aria-label, aria-labelledby. */
  label: string;
  placeholder: string;
  /** name, id and common test-id attributes. */
  attrs: string;
  title: string;
  /** Text between the previous form control and this one. */
  preceding: string;
  legend: string;
}

export interface FoundField {
  el: HTMLElement;
  kind: FieldKind;
  /** All radios in the group, for kind "radio". `el` is the first. */
  radios?: HTMLInputElement[];
  signals: Signals;
}

const SKIP_INPUT_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image', 'checkbox', 'range', 'color', 'search', 'password']);
const CONTROL_SELECTOR = 'input, select, textarea, [contenteditable=""], [contenteditable="true"], [role="textbox"]';
const MAX_TEXT = 160;

export interface FindOptions {
  /** Whether an element is rendered. Defaults to a layout check; tests pass () => true. */
  isRendered?: (el: Element) => boolean;
}

export function defaultIsRendered(el: Element): boolean {
  if ((el as HTMLElement).hidden || el.closest('[hidden], [aria-hidden="true"]')) return false;
  const style = getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  return el.getClientRects().length > 0;
}

/** Every control in `root`, descending into open shadow roots. */
export function allControls(root: ParentNode): HTMLElement[] {
  const out: HTMLElement[] = [];
  const visit = (node: ParentNode) => {
    out.push(...Array.from(node.querySelectorAll<HTMLElement>(CONTROL_SELECTOR)));
    for (const el of Array.from(node.querySelectorAll('*'))) {
      if (el.shadowRoot) visit(el.shadowRoot);
    }
  };
  visit(root);
  return out;
}

export function kindOf(el: HTMLElement): FieldKind | null {
  if (el instanceof HTMLInputElement) {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    if (SKIP_INPUT_TYPES.has(type)) return null;
    if (type === 'radio') return 'radio';
    if (type === 'file') return 'file';
    return 'text';
  }
  if (el instanceof HTMLTextAreaElement) return 'textarea';
  if (el instanceof HTMLSelectElement) return 'select';
  if (el.isContentEditable || el.getAttribute('contenteditable') === 'true' || el.getAttribute('role') === 'textbox') {
    // Skip editable containers nested in another editable (rich-text internals).
    if (el.parentElement?.closest('[contenteditable="true"]')) return null;
    return 'editable';
  }
  return null;
}

/** Fillable fields in `root`. Radios are grouped by name. */
export function findFields(root: ParentNode = document, opts: FindOptions = {}): FoundField[] {
  const isRendered = opts.isRendered ?? defaultIsRendered;
  const fields: FoundField[] = [];
  const radioGroups = new Map<string, FoundField>();

  for (const el of allControls(root)) {
    const kind = kindOf(el);
    if (!kind) continue;
    if ((el as HTMLInputElement).disabled || (el as HTMLInputElement).readOnly) continue;
    // File inputs are routinely hidden behind a styled button; keep them.
    if (kind !== 'file' && !isRendered(el)) continue;

    if (kind === 'radio') {
      const input = el as HTMLInputElement;
      const form = input.form ?? input.getRootNode();
      const groupKey = input.name ? `${input.name}` : `__solo_${fields.length}`;
      const mapKey = `${groupKey}::${form instanceof Node ? nodeId(form) : ''}`;
      const existing = radioGroups.get(mapKey);
      if (existing) {
        existing.radios!.push(input);
        continue;
      }
      const field: FoundField = { el: input, kind, radios: [input], signals: collectRadioSignals(input) };
      radioGroups.set(mapKey, field);
      fields.push(field);
      continue;
    }

    fields.push({ el, kind, signals: collectSignals(el) });
  }
  return fields;
}

const ids = new WeakMap<object, number>();
let nextId = 1;
function nodeId(node: object): number {
  let id = ids.get(node);
  if (!id) ids.set(node, (id = nextId++));
  return id;
}

function clean(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
}

function textOfIds(el: Element, attr: string): string {
  const ids = el.getAttribute(attr);
  if (!ids) return '';
  const root = el.getRootNode() as Document | ShadowRoot;
  return ids
    .split(/\s+/)
    .map((id) => root.getElementById?.(id)?.textContent ?? '')
    .join(' ');
}

function labelText(el: HTMLElement): string {
  const parts: string[] = [];
  const labels = (el as HTMLInputElement).labels;
  if (labels) for (const l of Array.from(labels)) parts.push(labelOwnText(l, el));
  parts.push(el.getAttribute('aria-label') ?? '');
  parts.push(textOfIds(el, 'aria-labelledby'));
  return clean(parts.filter(Boolean).join(' '));
}

/** A label's text without the text of controls nested inside it (e.g. select options). */
function labelOwnText(label: HTMLLabelElement, control: HTMLElement): string {
  if (!label.contains(control)) return label.textContent ?? '';
  const clone = label.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('select, textarea, input, option').forEach((n) => n.remove());
  return clone.textContent ?? '';
}

/**
 * Text that appears after the previous form control and before this one,
 * searching up to four ancestors. This catches labels styled as plain divs
 * (Google Forms, Workday, custom ATS markup).
 */
export function precedingText(el: Element): string {
  let ancestor: Element | null = el.parentElement;
  for (let depth = 0; ancestor && depth < 4; depth++, ancestor = ancestor.parentElement) {
    const walker = (el.ownerDocument ?? document).createTreeWalker(ancestor, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let acc: string[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node === el) break;
      if (node.nodeType === Node.ELEMENT_NODE) {
        const e = node as Element;
        if (e.matches('input:not([type=hidden]), select, textarea') && !e.contains(el)) acc = [];
        continue;
      }
      if (node.parentElement?.closest('script, style, option, noscript')) continue;
      const t = node.textContent?.trim();
      if (t) acc.push(t);
    }
    const text = clean(acc.join(' ').slice(-MAX_TEXT));
    if (text) return text;
  }
  return '';
}

function legendText(el: Element): string {
  const fieldset = el.closest('fieldset');
  const legend = fieldset?.querySelector('legend');
  const group = el.closest('[role="radiogroup"], [role="group"]');
  return clean([legend?.textContent ?? '', group?.getAttribute('aria-label') ?? '', group ? textOfIds(group, 'aria-labelledby') : ''].join(' '));
}

function attrText(el: Element): string {
  return clean(
    ['name', 'id', 'data-automation-id', 'data-testid', 'data-test', 'data-qa', 'data-field']
      .map((a) => el.getAttribute(a) ?? '')
      .join(' '),
  );
}

export function collectSignals(el: HTMLElement): Signals {
  return {
    autocomplete: (el.getAttribute('autocomplete') ?? '').toLowerCase(),
    type: (el.getAttribute('type') ?? el.tagName).toLowerCase(),
    label: labelText(el),
    placeholder: clean(el.getAttribute('placeholder') ?? el.getAttribute('data-placeholder')),
    attrs: attrText(el),
    title: clean(el.getAttribute('title')),
    preceding: precedingText(el),
    legend: legendText(el),
  };
}

/** A radio group's question lives around the group, not on each option's label. */
function collectRadioSignals(first: HTMLInputElement): Signals {
  const group = first.closest('[role="radiogroup"], fieldset');
  return {
    autocomplete: '',
    type: 'radio',
    label: group ? clean(group.getAttribute('aria-label') ?? textOfIds(group, 'aria-labelledby')) : '',
    placeholder: '',
    attrs: clean(first.name),
    title: '',
    preceding: precedingText(group ?? first),
    legend: legendText(first),
  };
}

/** Visible text of a radio's own option label ("Yes", "No"). */
export function radioOptionText(radio: HTMLInputElement): string {
  const label = radio.labels?.[0]?.textContent ?? radio.getAttribute('aria-label') ?? '';
  return clean(label || radio.value);
}

/** The best human-readable question for a field, used for answer matching and menus. */
export function questionText(s: Signals): string {
  return s.label || s.legend || s.preceding || s.placeholder || s.title || '';
}

/** Stable-ish identity of a field on a site, for remembering the user's corrections. */
export function fingerprint(field: FoundField): string {
  const s = field.signals;
  const basis = [field.kind, s.attrs || '', (s.label || s.placeholder || s.preceding).toLowerCase().slice(0, 60)].join('|');
  let h = 5381;
  for (let i = 0; i < basis.length; i++) h = ((h << 5) + h + basis.charCodeAt(i)) | 0;
  return `f${(h >>> 0).toString(36)}`;
}
