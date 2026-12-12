const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const workerSource = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');

function loadWorkerContext(extra = {}) {
  const listeners = {};
  const context = {
    URL,
    console,
    self: {
      location: { origin: 'https://moneynest.test' },
      registration: { scope: 'https://moneynest.test/' },
      addEventListener: (name, callback) => { listeners[name] = callback; }
    },
    ...extra
  };
  vm.createContext(context);
  vm.runInContext(workerSource, context);
  return { context, listeners };
}

function localAssetUrls(html) {
  const urls = new Set();
  for (const match of html.matchAll(/\b(?:src|href)=["']([^"']+)["']/gi)) urls.add(match[1]);
  for (const match of html.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) urls.add(match[1]);
  return [...urls].filter((value) => value && !/^(?:blob$|[a-z][a-z\d+.-]*:|\/\/|#|[\w$]+\.href$)/i.test(value));
}

test('all local HTML scripts and assets are listed in APP_SHELL', () => {
  const { context } = loadWorkerContext();
  const appShell = vm.runInContext('APP_SHELL', context);
  const shellUrls = new Set(appShell.map((asset) => new URL(asset, 'https://moneynest.test/').href));
  for (const htmlFile of ['index.html', 'moneynest-app.html', 'offline.html']) {
    const html = fs.readFileSync(path.join(root, htmlFile), 'utf8');
    const pageUrl = new URL(htmlFile, 'https://moneynest.test/');
    for (const asset of localAssetUrls(html)) {
      assert.ok(shellUrls.has(new URL(asset, pageUrl).href), `${htmlFile} asset missing from APP_SHELL: ${asset}`);
    }
  }
});

test('cache writes use waitUntil and accept only successful 200 responses', async () => {
  const { context } = loadWorkerContext();
  const helpers = vm.runInContext('({ isCacheableResponse, cacheResponse })', context);
  assert.equal(helpers.isCacheableResponse({ status: 200, type: 'basic' }), true);
  assert.equal(helpers.isCacheableResponse({ status: 206, type: 'basic' }), false);
  assert.equal(helpers.isCacheableResponse({ status: 201, type: 'default' }), false);

  let writes = 0;
  let waited = null;
  const response = { status: 200, type: 'basic', clone() { return this; } };
  const cache = { put: async () => { writes += 1; } };
  const event = { waitUntil(promise) { waited = promise; } };
  helpers.cacheResponse(event, cache, { url: '/asset.js' }, response);
  assert.ok(waited instanceof Promise);
  await waited;
  assert.equal(writes, 1);

  waited = null;
  helpers.cacheResponse(event, cache, { url: '/partial.js' }, { ...response, status: 206 });
  assert.equal(waited, null);
  assert.equal(writes, 1);
});

test('font cache remains unversioned and install guidance covers iOS without a prompt', () => {
  const html = fs.readFileSync(path.join(root, 'moneynest-app.html'), 'utf8');
  const pwa = fs.readFileSync(path.join(root, 'pwa.js'), 'utf8');
  assert.match(workerSource, /const FONT_CACHE = "moneynest-fonts"/);
  assert.match(pwa, /isIOS/);
  assert.match(pwa, /installHelp\.hidden=false/);
  assert.match(html, /On iPhone or iPad, tap Share, then choose “Add to Home Screen\.”/);
});

test('offline retry reloads the app when online and reports unavailable responses', () => {
  const offline = fs.readFileSync(path.join(root, 'offline.html'), 'utf8');
  assert.match(offline, /<button id="retryButton" type="button">Retry MoneyNest<\/button>/);
  assert.match(offline, /fetch\('\.\/moneynest-app\.html',\{method:'HEAD',cache:'no-store'\}\)/);
  assert.match(offline, /response\.status===200/);
  assert.match(offline, /window\.addEventListener\('online',retryMoneyNest\)/);
});
