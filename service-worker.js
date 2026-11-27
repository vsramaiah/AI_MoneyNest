// Bump VERSION on every deploy. The app shell (HTML + JS) is served from this versioned cache so the
// pages and scripts always match; users get the new version through the in-app update banner.
const VERSION = "moneynest-v2.0-offline-r149";
const STATIC_CACHE = `${VERSION}-static`;
const RUNTIME_CACHE = `${VERSION}-runtime`;
const FONT_CACHE = 'moneynest-fonts-v2';
const FONT_ASSETS = ['./fonts/Inter-Variable.ttf', './fonts/MaterialSymbolsRounded-MoneyNest-v1.woff2'];
const OFFLINE_FALLBACK_URL = "./offline.html";
const APP_SHELL = [
  "./",
  "./index.html",
  "./moneynest-app.html",
  "./local-store.js",
  "./ui-shell.js",
  "./app-state.js",
  "./backup-restore.js",
  "./pwa.js",
  "./manifest.json",
  OFFLINE_FALLBACK_URL,
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable.png"
];

function isCacheableResponse(response) {
  return !!response && response.ok && (response.type === "basic" || response.type === "default");
}

function absolute(path) {
  return new URL(path, self.registration.scope).href;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    // The shell is required: if a file is missing the install fails instead of caching a broken app.
    const shell = await caches.open(STATIC_CACHE);
    await shell.addAll(APP_SHELL.map((asset) => new Request(asset, { cache: "reload" })));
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

// App shell: always answered from the versioned cache so HTML and scripts never get out of step.
async function shellFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) cache.put(request, response.clone());
    return response;
  } catch {
    if (request.mode === "navigate") {
      return (await cache.match(OFFLINE_FALLBACK_URL)) || Response.error();
    }
    return new Response("Offline", { status: 503, statusText: "Service Unavailable" });
  }
}

async function fontFirst(request) {
  const cache = await caches.open(FONT_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) cache.put(request, response.clone());
    return response;
  } catch {
    return new Response("Offline", { status: 503, statusText: "Service Unavailable" });
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  const fetchPromise = fetch(request)
    .then((response) => {
      if (isCacheableResponse(response)) cache.put(request, response.clone());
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
    event.respondWith(fontFirst(request));
    return;
  }

  if (request.mode === "navigate" || APP_SHELL.some((asset) => url.href === absolute(asset))) {
    event.respondWith(shellFirst(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});
