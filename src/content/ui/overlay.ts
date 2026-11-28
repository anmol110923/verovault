/**
 * VeroVault's in-page UI: a toast, the inline badge on focused fields, and a
 * dropdown panel. Everything lives in one closed shadow root, so page CSS can't
 * restyle it and page scripts can't read it.
 */

type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown> & { class?: string; style?: string };

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k in el && k !== 'style') (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

const CSS = `
:host { all: initial; }
* { box-sizing: border-box; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483647; }
.layer > * { pointer-events: auto; }
:host { --bg: #fff; --fg: #0f172a; --muted: #64748b; --line: #e2e8f0; --hover: #f1f5f9; --brand: #4f46e5; --brand-fg: #fff; --brand-soft: #eef2ff; }
@media (prefers-color-scheme: dark) {
  :host { --bg: #0f172a; --fg: #f1f5f9; --muted: #94a3b8; --line: #1e293b; --hover: #1e293b; --brand: #6366f1; --brand-soft: rgba(99,102,241,.18); }
}
.toast { position: fixed; right: 16px; bottom: 16px; max-width: min(420px, calc(100vw - 32px)); display: flex; align-items: center; gap: 12px;
  padding: 10px 12px 10px 14px; border-radius: 12px; background: var(--fg); color: var(--bg); font-size: 13px; line-height: 1.4;
  box-shadow: 0 10px 30px rgba(15,23,42,.25); animation: in .18s ease-out; }
.toast .mark { width: 18px; height: 18px; flex: none; border-radius: 5px; background: linear-gradient(135deg,#4f46e5,#7c3aed); color: #fff;
  display: grid; place-items: center; font-weight: 700; font-size: 11px; }
.toast button { all: unset; cursor: pointer; font-weight: 600; color: #a5b4fc; padding: 2px 4px; border-radius: 6px; white-space: nowrap; }
.toast button:focus-visible { outline: 2px solid #a5b4fc; }
.fab { position: fixed; right: 16px; bottom: 16px; display: flex; align-items: center; border-radius: 999px; background: var(--bg); color: var(--fg);
  border: 1px solid var(--line); box-shadow: 0 8px 24px rgba(15,23,42,.18); animation: in .18s ease-out; font-size: 13px; }
.fab-main { all: unset; cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 8px 6px 8px 10px; font-weight: 600; border-radius: 999px; }
.fab-main .mark { width: 22px; height: 22px; border-radius: 6px; background: linear-gradient(135deg,#4f46e5,#7c3aed); color: #fff; display: grid; place-items: center; font-weight: 700; font-size: 12px; }
.fab-main:hover { color: var(--brand); }
.fab-main:focus-visible, .fab-x:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
.fab-x { all: unset; cursor: pointer; color: var(--muted); padding: 4px 10px 4px 6px; font-size: 15px; line-height: 1; border-radius: 999px; }
.fab-x:hover { color: var(--fg); }
.layer.has-toast .fab { bottom: 72px; }
@keyframes in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.badge { position: fixed; width: 22px; height: 22px; border-radius: 6px; border: 0; padding: 0; cursor: pointer;
  background: linear-gradient(135deg,#4f46e5,#7c3aed); color: #fff; font: 700 12px/22px system-ui, sans-serif; text-align: center;
  box-shadow: 0 1px 3px rgba(15,23,42,.3); opacity: .92; }
.badge:hover, .badge:focus-visible { opacity: 1; outline: 2px solid rgba(99,102,241,.5); outline-offset: 1px; }
.panel { position: fixed; width: 360px; max-width: calc(100vw - 16px); max-height: min(440px, 70vh); overflow: auto; border-radius: 12px;
  background: var(--bg); color: var(--fg); border: 1px solid var(--line); box-shadow: 0 16px 40px rgba(15,23,42,.22); font-size: 13px; animation: in .14s ease-out; }
.panel header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; border-bottom: 1px solid var(--line); font-weight: 600; }
.panel header small { color: var(--muted); font-weight: 400; }
.section { padding: 6px; }
.section + .section { border-top: 1px solid var(--line); }
.section h3 { margin: 6px 8px 4px; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); font-weight: 600; }
.item { all: unset; display: block; width: 100%; box-sizing: border-box; padding: 8px 10px; border-radius: 8px; cursor: pointer; }
.item:hover, .item:focus-visible { background: var(--hover); }
.item b { display: block; font-weight: 600; font-size: 13px; color: var(--fg); }
.item span { display: block; color: var(--muted); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.item.primary { background: var(--brand); color: var(--brand-fg); text-align: center; font-weight: 600; }
.item.primary:hover { filter: brightness(1.08); }
.muted { color: var(--muted); padding: 8px 10px; font-size: 12px; }
input.search, input.var { width: 100%; padding: 7px 9px; border-radius: 8px; border: 1px solid var(--line); background: var(--bg); color: var(--fg); font-size: 13px; outline: none; }
input.search:focus, input.var:focus { border-color: var(--brand); box-shadow: 0 0 0 2px rgba(99,102,241,.25); }
.vars { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 0 4px 6px; }
.vars label { font-size: 11px; color: var(--muted); display: grid; gap: 3px; }
.close { all: unset; cursor: pointer; color: var(--muted); padding: 2px 6px; border-radius: 6px; font-size: 16px; line-height: 1; }
.close:hover { background: var(--hover); }
`;

let layer: HTMLDivElement | null = null;
let hostEl: HTMLElement | null = null;

function getLayer(): HTMLDivElement {
  if (layer && hostEl?.isConnected) return layer;
  hostEl = document.createElement('vero-vault-ui');
  // Closed so pages can't read suggested answers. The e2e test build opens it so tests can see the UI.
  const shadow = hostEl.attachShadow({ mode: import.meta.env.MODE === 'e2e' ? 'open' : 'closed' });
  shadow.append(h('style', {}, CSS));
  layer = h('div', { class: 'layer' });
  shadow.append(layer);
  document.documentElement.append(hostEl);
  return layer;
}

/** Whether an event came from inside VeroVault's own UI. */
export function isOwnUi(target: EventTarget | null): boolean {
  return !!hostEl && target === hostEl;
}

// ── Toast ──────────────────────────────────────────────────────────────────

let toastEl: HTMLElement | null = null;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

export function toast(message: string, opts: { action?: { label: string; run: () => void }; ms?: number } = {}): void {
  clearTimeout(toastTimer);
  toastEl?.remove();
  const close = () => toastEl?.remove();
  toastEl = h(
    'div',
    { class: 'toast', role: 'status', 'aria-live': 'polite' },
    h('span', { class: 'mark', 'aria-hidden': 'true' }, 'V'),
    h('span', {}, message),
    opts.action &&
      h(
        'button',
        {
          type: 'button',
          onClick: () => {
            opts.action!.run();
            close();
          },
        },
        opts.action.label,
      ),
  );
  const l = getLayer();
  l.append(toastEl);
  l.classList.add('has-toast');
  toastTimer = setTimeout(() => {
    close();
    l.classList.remove('has-toast');
  }, opts.ms ?? (opts.action ? 8000 : 4500));
}

// ── Floating Autofill button ───────────────────────────────────────────────

let fabEl: HTMLElement | null = null;

export function showFab(onFill: () => void, onDismiss: () => void): void {
  if (fabEl?.isConnected) return;
  fabEl = h(
    'div',
    { class: 'fab', role: 'region', 'aria-label': 'VeroVault' },
    h('button', { class: 'fab-main', type: 'button', title: 'Fill this form with your VeroVault profile', onClick: onFill }, h('span', { class: 'mark', 'aria-hidden': 'true' }, 'V'), 'Autofill'),
    h('button', { class: 'fab-x', type: 'button', 'aria-label': 'Hide the Autofill button on this page', title: 'Hide on this page', onClick: onDismiss }, '×'),
  );
  getLayer().append(fabEl);
}

export function hideFab(): void {
  fabEl?.remove();
  fabEl = null;
}

// ── Badge ──────────────────────────────────────────────────────────────────

let badgeEl: HTMLButtonElement | null = null;
let badgeFor: HTMLElement | null = null;
let raf = 0;

function placeBadge(): void {
  if (!badgeEl || !badgeFor) return;
  const r = badgeFor.getBoundingClientRect();
  if (!r.width || r.bottom < 0 || r.top > innerHeight) {
    badgeEl.style.display = 'none';
    return;
  }
  badgeEl.style.display = '';
  const size = 22;
  const top = badgeFor instanceof HTMLTextAreaElement || badgeFor.isContentEditable ? r.top + 6 : r.top + (r.height - size) / 2;
  badgeEl.style.top = `${Math.round(top)}px`;
  badgeEl.style.left = `${Math.round(r.right - size - 6)}px`;
}

function track(): void {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    placeBadge();
    placePanel();
  });
}
addEventListener('scroll', track, true);
addEventListener('resize', track);

export function showBadge(field: HTMLElement, label: string, onActivate: () => void): void {
  hideBadge();
  badgeFor = field;
  badgeEl = h(
    'button',
    {
      class: 'badge',
      type: 'button',
      title: label,
      'aria-label': label,
      // Keep focus in the field while clicking the badge.
      onMousedown: (e: Event) => e.preventDefault(),
      onClick: onActivate,
    },
    'V',
  );
  getLayer().append(badgeEl);
  placeBadge();
}

export function hideBadge(): void {
  badgeEl?.remove();
  badgeEl = null;
  badgeFor = null;
}

export function badgeTarget(): HTMLElement | null {
  return badgeFor;
}

// ── Panel ──────────────────────────────────────────────────────────────────

let panelEl: HTMLElement | null = null;
let panelFor: HTMLElement | null = null;

function placePanel(): void {
  if (!panelEl || !panelFor) return;
  const r = panelFor.getBoundingClientRect();
  const width = Math.min(360, innerWidth - 16);
  const left = Math.max(8, Math.min(r.left, innerWidth - width - 8));
  const below = innerHeight - r.bottom;
  panelEl.style.left = `${Math.round(left)}px`;
  if (below >= 260 || below >= r.top) {
    panelEl.style.top = `${Math.round(r.bottom + 6)}px`;
    panelEl.style.bottom = '';
  } else {
    panelEl.style.top = '';
    panelEl.style.bottom = `${Math.round(innerHeight - r.top + 6)}px`;
  }
}

function onOutside(e: Event): void {
  if (!panelEl) return;
  if (isOwnUi(e.target) || e.target === panelFor) return;
  closePanel();
}
function onKey(e: KeyboardEvent): void {
  if (e.key === 'Escape' && panelEl) {
    e.stopPropagation();
    const anchor = panelFor;
    closePanel();
    anchor?.focus();
  }
}

export function openPanel(anchor: HTMLElement, title: string, ...sections: Child[]): HTMLElement {
  closePanel();
  panelFor = anchor;
  panelEl = h(
    'div',
    { class: 'panel', role: 'dialog', 'aria-label': `VeroVault: ${title}` },
    h('header', {}, h('span', {}, 'VeroVault ', h('small', {}, `· ${title}`)), h('button', { class: 'close', type: 'button', 'aria-label': 'Close', onClick: closePanel }, '×')),
    ...sections,
  );
  getLayer().append(panelEl);
  placePanel();
  document.addEventListener('mousedown', onOutside, true);
  document.addEventListener('keydown', onKey, true);
  return panelEl;
}

export function closePanel(): void {
  panelEl?.remove();
  panelEl = null;
  panelFor = null;
  document.removeEventListener('mousedown', onOutside, true);
  document.removeEventListener('keydown', onKey, true);
}

export function panelOpen(): boolean {
  return !!panelEl;
}

export function section(title: string | null, ...children: Child[]): HTMLElement {
  return h('div', { class: 'section' }, title && h('h3', {}, title), ...children);
}

export function item(title: string, detail: string | null, onPick: () => void, primary = false): HTMLButtonElement {
  return h(
    'button',
    { class: primary ? 'item primary' : 'item', type: 'button', onMousedown: (e: Event) => e.preventDefault(), onClick: onPick },
    primary ? title : h('b', {}, title),
    !primary && detail ? h('span', {}, detail) : null,
  );
}
