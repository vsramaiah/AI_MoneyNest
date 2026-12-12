// App shell (HTML + JS) is fetched from the network first, so a new deploy shows up on the next online
// launch; the copy in the cache is only used when offline or on a very slow connection.
// The release script derives VERSION from the app-shell contents.
const VERSION = "moneynest-ae0b7026";
const NETWORK_TIMEOUT_MS = 4000;
const STATIC_CACHE = `${VERSION}-static`;
const RUNTIME_CACHE = `${VERSION}-runtime`;
const FONT_CACHE = "moneynest-fonts";
const FONT_ASSETS = [
  './fonts/Alata-Regular.ttf',
  './fonts/InstrumentSans-Variable.ttf',
  './fonts/SplineSansMono-Variable.ttf',
  './fonts/MaterialSymbolsRounded-MoneyNest-v2.woff2'
];
const OFFLINE_FALLBACK_URL = "./offline.html";
const APP_SHELL = [
  "./",
  "./index.html",
  "./moneynest-app.html",
  "./fonts/icons.js?v=moneynest-ae0b7026",
  "./money.js?v=moneynest-ae0b7026",
  "./accounts.js?v=moneynest-ae0b7026",
  "./reminder-utils.js?v=moneynest-ae0b7026",
  "./report-utils.js?v=moneynest-ae0b7026",
  "./local-store.js?v=moneynest-ae0b7026",
  "./ui-shell.js?v=moneynest-ae0b7026",
  "./app-state.js?v=moneynest-ae0b7026",
  "./backup-restore.js?v=moneynest-ae0b7026",
  "./price-utils.js?v=moneynest-ae0b7026",
  "./grocery-catalog.js?v=moneynest-ae0b7026",
  "./pwa.js?v=moneynest-ae0b7026",
  "./fonts/Alata-Regular.ttf",
  "./fonts/InstrumentSans-Variable.ttf",
  "./fonts/SplineSansMono-Variable.ttf",
  "./fonts/MaterialSymbolsRounded-MoneyNest-v2.woff2",
  "./manifest.json",
  "./money-nest-mark.png",
  OFFLINE_FALLBACK_URL,
  "./icon-32.png",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable.png"
];

function isCacheableResponse(response) {
  return !!response && response.status === 200 && (response.type === "basic" || response.type === "default");
}

function cacheResponse(event, cache, request, response) {
  if (!isCacheableResponse(response)) return;
  event.waitUntil(cache.put(request, response.clone()).catch((error) => {
    console.warn("MoneyNest cache update failed", request.url, error);
  }));
}

function absolute(path) {
  return new URL(path, self.registration.scope).href;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    // The shell is required: if a file is missing the install fails instead of caching a broken app.
    const shell = await caches.open(STATIC_CACHE);
    const shellAssets = APP_SHELL.filter((asset) => !FONT_ASSETS.includes(asset));
    await shell.addAll(shellAssets.map((asset) => new Request(asset, { cache: "reload" })));
    // Fonts are cached best-effort; a failure here is retried on first use.
    const fonts = await caches.open(FONT_CACHE);
    await Promise.all(FONT_ASSETS.map(async (asset) => {
      try {
        if (!await fonts.match(asset)) await fonts.add(asset);
      } catch (error) {
        console.warn("MoneyNest font precache failed", asset, error);
      }
    }));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith('moneynest-') && ![STATIC_CACHE, RUNTIME_CACHE, FONT_CACHE].includes(key))
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

// App shell: newest copy from the network (revalidated), falling back to the cached copy.
// Every successful fetch refreshes the cache, so offline use always has the last version you opened.
async function shellNetworkFirst(request, event) {
  const cache = await caches.open(STATIC_CACHE);
  try {
    const response = await withTimeout(fetch(request, { cache: "no-cache" }), NETWORK_TIMEOUT_MS);
    cacheResponse(event, cache, request, response);
    return response;
  } catch {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === "navigate") {
      return (await cache.match(OFFLINE_FALLBACK_URL)) || Response.error();
    }
    return new Response("Offline", { status: 503, statusText: "Service Unavailable" });
  }
}

async function fontFirst(request, event) {
  const cache = await caches.open(FONT_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    cacheResponse(event, cache, request, response);
    return response;
  } catch {
    return new Response("Offline", { status: 503, statusText: "Service Unavailable" });
  }
}

async function staleWhileRevalidate(request, event) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request)
    .then((response) => {
      cacheResponse(event, cache, request, response);
      return response;
    })
    .catch(() => null);
  return cached || (await fetchPromise) || new Response("Offline", { status: 503, statusText: "Service Unavailable" });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") {
    return;
  }

  if (request.cache === "only-if-cached" && request.mode !== "same-origin") {
    return;
  }

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    return;
  }

  if (FONT_ASSETS.some((asset) => url.href === absolute(asset))) {
    event.respondWith(fontFirst(request, event));
    return;
  }

  if (request.mode === "navigate" || APP_SHELL.some((asset) => url.href === absolute(asset))) {
    event.respondWith(shellNetworkFirst(request, event));
    return;
  }

  event.respondWith(staleWhileRevalidate(request, event));
});
