import type { Settings } from '../shared/schema';
import { cleanText } from '../shared/textClean';
import { insertText } from './fill/fill';
import { toast } from './ui/overlay';

/**
 * Clean Paste intercepts the browser's own paste event and inserts cleaned plain
 * text instead. It reads only the text the user is already pasting, so no
 * clipboard permission is needed. It triggers when:
 *  - the user pressed Alt+Shift+V (or used the context menu) in the last 15 s,
 *  - the paste is Ctrl/Cmd+Shift+V (the browser's "paste as plain text"),
 *  - "always clean paste" is on for this site, or "clean every paste" is on.
 */

const ARM_MS = 15_000;
const SHIFT_PASTE_MS = 800;
let armedUntil = 0;
let shiftPasteAt = 0;

function isEditable(el: EventTarget | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) {
    return !el.readOnly && !el.disabled && /^(text|search|email|url|tel|)$/.test(el.type);
  }
  return el.isContentEditable;
}

/** Deepest focused element, through open shadow roots. */
export function deepActiveElement(): Element | null {
  let el: Element | null = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el;
}

export function armCleanPaste(): boolean {
  if (!document.hasFocus()) return false;
  armedUntil = Date.now() + ARM_MS;
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  toast(`Clean paste is ready. Press ${mac ? '⌘V' : 'Ctrl+V'} to paste tidy text.`, { ms: 6000 });
  return true;
}

export function installCleanPaste(ctx: () => { settings: Settings; siteAlways: boolean; siteDisabled: boolean }): void {
  document.addEventListener(
    'keydown',
    (e) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.key === 'v' || e.key === 'V')) shiftPasteAt = Date.now();
    },
    true,
  );

  document.addEventListener(
    'paste',
    (e) => {
      const { settings, siteAlways, siteDisabled } = ctx();
      if (siteDisabled) return;
      const now = Date.now();
      const armed = now < armedUntil;
      const wanted = armed || now - shiftPasteAt < SHIFT_PASTE_MS || siteAlways || settings.cleanEveryPaste;
      if (!wanted) return;
      const target = (e.composedPath()[0] as EventTarget | undefined) ?? e.target;
      if (!isEditable(target)) return;
      const raw = e.clipboardData?.getData('text/plain');
      if (!raw) return;
      const cleaned = cleanText(raw, settings.cleanPaste);
      e.preventDefault();
      e.stopImmediatePropagation();
      armedUntil = 0;
      insertText(target, cleaned);
      if (armed) toast('Pasted clean text.', { ms: 2500 });
    },
    true,
  );
}
