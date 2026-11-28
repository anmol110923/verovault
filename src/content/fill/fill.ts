import type { FoundField } from '../detect/signals';
import { radioOptionText } from '../detect/signals';
import { bestOptionIndex } from './options';

/**
 * Writes values into page controls in a way frameworks notice. React, Vue and
 * Angular track input values themselves, so we call the native value setter and
 * then dispatch the events they listen for.
 */

export type Undo = () => void;

function fire(el: Element, ...types: string[]): void {
  for (const type of types) el.dispatchEvent(new Event(type, { bubbles: true, composed: true }));
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
}

/** Trims to maxlength, preferring a word boundary. */
export function fitLength(value: string, maxLength: number): string {
  if (maxLength <= 0 || value.length <= maxLength) return value;
  const cut = value.slice(0, maxLength);
  const space = cut.lastIndexOf(' ');
  return space > maxLength * 0.7 ? cut.slice(0, space) : cut;
}

export function isEmptyField(f: FoundField): boolean {
  const el = f.el;
  if (f.kind === 'radio') return !f.radios!.some((r) => r.checked);
  if (f.kind === 'file') return !(el as HTMLInputElement).files?.length;
  if (el instanceof HTMLSelectElement) {
    const opt = el.selectedOptions[0];
    return !opt || !el.value || el.selectedIndex <= 0 && /select|choose|please|^\s*-*\s*$/i.test(opt.textContent ?? '');
  }
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return !el.value.trim();
  return !(el.textContent ?? '').trim();
}

export function fillText(el: HTMLInputElement | HTMLTextAreaElement, value: string): Undo | null {
  const before = el.value;
  const next = fitLength(value, el.maxLength);
  if (before === next) return null;
  setNativeValue(el, next);
  fire(el, 'input', 'change');
  el.dispatchEvent(new FocusEvent('blur'));
  return () => {
    setNativeValue(el, before);
    fire(el, 'input', 'change');
  };
}

export function fillSelect(el: HTMLSelectElement, value: string): Undo | null {
  const idx = bestOptionIndex(
    Array.from(el.options).map((o) => o.textContent || o.value),
    value,
  );
  if (idx < 0 || idx === el.selectedIndex) {
    // Also try matching against option values ("US", "CA").
    const byValue = bestOptionIndex(Array.from(el.options).map((o) => o.value), value);
    if (byValue < 0 || byValue === el.selectedIndex) return null;
    return selectIndex(el, byValue);
  }
  return selectIndex(el, idx);
}

function selectIndex(el: HTMLSelectElement, idx: number): Undo {
  const before = el.selectedIndex;
  el.selectedIndex = idx;
  fire(el, 'input', 'change');
  return () => {
    el.selectedIndex = before;
    fire(el, 'input', 'change');
  };
}

export function fillRadio(radios: HTMLInputElement[], value: string): Undo | null {
  const idx = bestOptionIndex(radios.map(radioOptionText), value);
  const target = radios[idx];
  if (!target || target.checked) return null;
  const before = radios.find((r) => r.checked);
  target.click();
  if (!target.checked) {
    target.checked = true;
    fire(target, 'input', 'change');
  }
  return () => {
    if (before) before.click();
    else {
      target.checked = false;
      fire(target, 'change');
    }
  };
}

export function fillEditable(el: HTMLElement, value: string): Undo | null {
  const before = el.innerHTML;
  el.focus();
  const sel = el.ownerDocument.getSelection();
  if (sel) {
    const range = el.ownerDocument.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
  }
  // execCommand keeps rich-text editors' own state in sync and preserves their undo stack.
  const ok = el.ownerDocument.execCommand?.('insertText', false, value);
  if (!ok) {
    el.textContent = value;
    fire(el, 'input');
  }
  return () => {
    el.innerHTML = before;
    fire(el, 'input');
  };
}

/** Inserts text at the caret (or replaces the selection), like typing it. */
export function insertText(el: HTMLElement, text: string): Undo | null {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (!el.value) return fillText(el, text);
    const before = el.value;
    el.focus();
    const ok = el.ownerDocument.execCommand?.('insertText', false, text);
    if (!ok) {
      const start = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? start;
      const next = before.slice(0, start) + text + before.slice(end);
      setNativeValue(el, fitLength(next, el.maxLength));
      fire(el, 'input', 'change');
    }
    return () => {
      setNativeValue(el, before);
      fire(el, 'input', 'change');
    };
  }
  if (el.isContentEditable) {
    const before = el.innerHTML;
    el.focus();
    if (!el.ownerDocument.execCommand?.('insertText', false, text)) {
      el.textContent = (el.textContent ?? '') + text;
      fire(el, 'input');
    }
    return () => {
      el.innerHTML = before;
      fire(el, 'input');
    };
  }
  return null;
}

export function attachFile(input: HTMLInputElement, file: File): Undo | null {
  const before = input.files;
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  fire(input, 'input', 'change');
  return () => {
    if (before) input.files = before;
    fire(input, 'change');
  };
}

/** A brief outline so the user can see what was filled. Restores the element's own style. */
export function highlight(el: HTMLElement, ms = 2200): void {
  const target = el instanceof HTMLInputElement && (el.type === 'radio' || el.type === 'file') ? el.parentElement ?? el : el;
  const prev = target.style.getPropertyValue('box-shadow');
  const prevPriority = target.style.getPropertyPriority('box-shadow');
  target.style.setProperty('box-shadow', '0 0 0 2px rgba(99,102,241,.75)', 'important');
  setTimeout(() => target.style.setProperty('box-shadow', prev, prevPriority), ms);
}
