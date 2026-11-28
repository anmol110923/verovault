import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

// Privacy guarantee enforced in code: VeroVault never talks to the network.
const networkBan = {
  'no-restricted-globals': [
    'error',
    { name: 'fetch', message: 'VeroVault makes no network requests.' },
    { name: 'XMLHttpRequest', message: 'VeroVault makes no network requests.' },
    { name: 'WebSocket', message: 'VeroVault makes no network requests.' },
    { name: 'EventSource', message: 'VeroVault makes no network requests.' },
  ],
  'no-restricted-properties': [
    'error',
    { object: 'navigator', property: 'sendBeacon', message: 'VeroVault makes no network requests.' },
    { object: 'window', property: 'fetch', message: 'VeroVault makes no network requests.' },
    { object: 'globalThis', property: 'fetch', message: 'VeroVault makes no network requests.' },
    { object: 'self', property: 'fetch', message: 'VeroVault makes no network requests.' },
  ],
};

export default tseslint.config(
  { ignores: ['dist', 'dist-e2e', 'release', 'node_modules', 'scripts', 'test-results'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.serviceworker, chrome: 'readonly' } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...networkBan,
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['tests/**/*.ts', '*.config.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
);
