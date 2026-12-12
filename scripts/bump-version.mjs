import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { APP_VERSION } = require('../price-utils.js');
const manifestPath = resolve(root, 'manifest.json');
const readmePath = resolve(root, 'README.md');
const workerPath = resolve(root, 'service-worker.js');
const appPath = resolve(root, 'moneynest-app.html');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
manifest.description = String(manifest.description || '').replace(/^MoneyNest v\S+ — /, '');
const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
if (await readFile(manifestPath, 'utf8') !== manifestText) await writeFile(manifestPath, manifestText);
const readme = await readFile(readmePath, 'utf8');
if (!/^App version: .+$/m.test(readme)) throw new Error('README app version marker is missing');
const updatedReadme = readme.replace(/^App version: .+$/m, `App version: ${APP_VERSION}`);
if (readme !== updatedReadme) await writeFile(readmePath, updatedReadme);
const worker = await readFile(workerPath, 'utf8');
const appHtml = await readFile(appPath, 'utf8');
const shell = worker.match(/const APP_SHELL\s*=\s*\[([\s\S]*?)\];/);
const fallback = worker.match(/const OFFLINE_FALLBACK_URL\s*=\s*["']([^"']+)["']/);
if (!shell || !fallback) throw new Error('Could not locate APP_SHELL or offline fallback');
const assets = shell[1].split(',').map(part => part.trim()).filter(Boolean).map(part => {
  if (part === 'OFFLINE_FALLBACK_URL') return fallback[1];
  const match = part.match(/^["']([^"']+)["']$/);
  if (!match) throw new Error(`Unsupported APP_SHELL entry: ${part}`);
  return match[1];
});
const hash = createHash('sha256');
for (const asset of assets) {
  const filePath = asset.split('?')[0];
  const file = resolve(root, filePath === './' ? 'index.html' : filePath);
  if (!file.startsWith(root + sep)) throw new Error(`Asset is outside the project: ${asset}`);
  let contents = await readFile(file);
  if (file === appPath) contents = Buffer.from(contents.toString('utf8').replace(/(\.js\?v=)[^"'&]+/g, '$1__APP_BUILD_VERSION__'));
  const normalizedAsset = asset.replace(/(\.js\?v=)[^"'&]+$/, '$1__APP_BUILD_VERSION__');
  hash.update(`${normalizedAsset}\0${contents.length}\0`);
  hash.update(contents);
}
const normalizedWorker = worker
  .replace(/const VERSION = "[^"]+";/, 'const VERSION = "__APP_BUILD_VERSION__";')
  .replace(/(\.js\?v=)[^"'&]+/g, '$1__APP_BUILD_VERSION__');
hash.update('service-worker.js\0');
hash.update(normalizedWorker);
const version = `moneynest-${hash.digest('hex').slice(0, 8)}`;
if (!/const VERSION = "[^"]+";/.test(worker)) throw new Error('Service worker version marker is missing');
const updateBuildScriptUrl = (url) => {
  const path = url.split('?')[0];
  if (/^[a-z][a-z\d+.-]*:/i.test(path) || path.startsWith('/') || !path.endsWith('.js')) return url;
  return `${path}?v=${version}`;
};
const updatedAppHtml = appHtml.replace(/(<script\b[^>]*\bsrc=["'])([^"']+)(["'][^>]*>)/g, (match, before, url, after) => `${before}${updateBuildScriptUrl(url)}${after}`);
const updatedWorker = worker
  .replace(/(["'])(\.?\/[^"'?#]+\.js)(?:\?v=[^"']*)?\1/g, (match, quote, path) => `${quote}${path}?v=${version}${quote}`)
  .replace(/const VERSION = "[^"]+";/, `const VERSION = "${version}";`);
if (worker !== updatedWorker) await writeFile(workerPath, updatedWorker);
if (appHtml !== updatedAppHtml) await writeFile(appPath, updatedAppHtml);
console.log(`App ${APP_VERSION}; cache ${version}`);
