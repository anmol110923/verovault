import { defineManifest } from '@crxjs/vite-plugin';
import pkg from './package.json' with { type: 'json' };

const icons = {
  16: 'icons/icon-16.png',
  32: 'icons/icon-32.png',
  48: 'icons/icon-48.png',
  128: 'icons/icon-128.png',
};

export default defineManifest((env) => ({
  manifest_version: 3,
  name: 'VeroVault',
  short_name: 'VeroVault',
  description: 'Free, privacy-first autofill for forms and job applications. Fill once. Forget forever.',
  version: pkg.version,
  homepage_url: 'https://github.com/anmol110923/verovault',
  icons,
  action: {
    default_title: 'VeroVault',
    default_popup: 'src/popup/index.html',
    default_icon: icons,
  },
  options_ui: {
    page: 'src/options/index.html',
    open_in_tab: true,
  },
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  content_scripts: [
    {
      matches: ['<all_urls>'],
      js: ['src/content/index.ts'],
      all_frames: true,
      run_at: 'document_idle',
    },
  ],
  permissions: ['storage', 'unlimitedStorage', 'contextMenus', 'activeTab', 'alarms'],
  commands: {
    'fill-page': {
      suggested_key: { default: 'Alt+Shift+F' },
      description: 'Fill the form on this page',
    },
    'clean-paste': {
      suggested_key: { default: 'Alt+Shift+V' },
      description: 'Clean-paste into the focused field',
    },
  },
  // Built extensions lock extension pages down: no remote code, no outbound connections.
  // Dev builds need the Vite HMR websocket, so CRXJS's defaults apply there.
  ...(env.command === 'build'
    ? {
        content_security_policy: {
          extension_pages:
            "default-src 'self'; script-src 'self'; object-src 'none'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-src 'self' blob:; base-uri 'none'; form-action 'none'",
        },
      }
    : {}),
}));
