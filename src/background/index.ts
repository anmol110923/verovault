import type { TabCommand } from '../shared/messaging';
import { getVault } from '../shared/vaultClient';
import { routeMessage } from './router';

const vault = getVault();
const AUTOLOCK_ALARM = 'vv-autolock';

// Keep the unlocked key out of reach of content scripts. This is Chrome's default; set explicitly.
void chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });

type Contexts = NonNullable<chrome.contextMenus.CreateProperties['contexts']>;
const PAGE = ['page', 'editable', 'frame'] as unknown as Contexts;
const EDITABLE = ['editable'] as unknown as Contexts;

const MENUS: Array<{ id: string; title: string; contexts: Contexts; command: TabCommand }> = [
  { id: 'vv-fill', title: 'Fill this form', contexts: PAGE, command: { type: 'command/fill-page' } },
  { id: 'vv-answer', title: 'Insert saved answer…', contexts: EDITABLE, command: { type: 'command/answer-picker' } },
  { id: 'vv-clean', title: 'Paste clean text', contexts: EDITABLE, command: { type: 'command/clean-paste' } },
];

function setup(): void {
  void chrome.alarms.create(AUTOLOCK_ALARM, { periodInMinutes: 1 });
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'vv-root', title: 'VeroVault', contexts: PAGE });
    for (const m of MENUS) chrome.contextMenus.create({ id: m.id, parentId: 'vv-root', title: m.title, contexts: m.contexts });
  });
}

chrome.runtime.onInstalled.addListener((details) => {
  setup();
  if (details.reason === 'install') void chrome.runtime.openOptionsPage();
});
chrome.runtime.onStartup.addListener(setup);

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === AUTOLOCK_ALARM) void vault.enforceAutoLock();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  routeMessage(message, sender, {
    vault,
    extensionId: chrome.runtime.id,
    extensionOrigin: new URL(chrome.runtime.getURL('')).origin,
  }).then(sendResponse);
  return true; // async response
});

/** Pages where content scripts can't run (chrome://, the Web Store) have no receiver. That's expected. */
function sendToTab(tabId: number, msg: TabCommand, frameId?: number): void {
  const opts = frameId !== undefined ? { frameId } : {};
  chrome.tabs.sendMessage(tabId, msg, opts).catch(() => undefined);
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const menu = MENUS.find((m) => m.id === info.menuItemId);
  if (!menu || tab?.id === undefined) return;
  // Fill goes to every frame (forms are often embedded); the rest go to the clicked frame.
  sendToTab(tab.id, menu.command, menu.id === 'vv-fill' ? undefined : info.frameId);
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  const target = tab ?? (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (target?.id === undefined) return;
  if (command === 'fill-page') sendToTab(target.id, { type: 'command/fill-page' });
  if (command === 'clean-paste') sendToTab(target.id, { type: 'command/clean-paste' });
});
