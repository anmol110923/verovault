// Zips dist/ into release/verovault-<version>.zip for the Chrome Web Store.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, existsSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('../dist/manifest.json', import.meta.url), 'utf8'));
mkdirSync('release', { recursive: true });
const out = `release/verovault-${version}.zip`;
if (existsSync(out)) rmSync(out);
execFileSync('zip', ['-r', '-X', '-q', `../${out}`, '.', '-x', '*.map', '.vite/*', '.DS_Store'], { cwd: 'dist', stdio: 'inherit' });
console.log(`Packaged ${out}`);
