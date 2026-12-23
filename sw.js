/**
 * Open Climb 3D — Hardened Offline-First Basement Gym Service Worker (v15)
 *
 * Strategy:
 *  - Pre-caches app shell & immutable 3D gym geometry/textures (including real
 *    three.module.js + three.core.js!) for instant QR launch and B1F offline use.
 *  - Navigation: Network-First with 3.5s Lie-Fi timeout; ONLY caches root/index
 *    HTML responses that are status 200, basic, non-redirected, text/html.
 *  - Heavy static media (textures/*.webp, gym_data.json, vendor/three/*, icons):
 *    Cache-First with strict status-200 basic non-redirected validation.
 *  - App shell JS/CSS/manifest: Network-First with 3.5s timeout + cache fallback
 *    on network error OR HTTP 5xx / captive portal errors.
 *  - STRICT BYPASS: Never intercepts cross-origin, /__/ reserved paths, or
 *    Firebase / Google Auth endpoints.
 */

const CACHE_VERSION = 'b-river-v55-vol-d-penta-v3';
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const MEDIA_CACHE = `${CACHE_VERSION}-media`;
const NET_TIMEOUT_MS = 3500;

const SHELL_URLS = [
  './',
  './index.html',
  './init-theme.js?v=32',
  './styles.css?v=50',
  './app.js?v=68',
  './share-cards.js?v=7',
  './icons.js?v=31',
  './i18n.js?v=44',
  './cloud.js?v=34',
  './qr.js?v=32',
  './firebase-config.js?v=10',
  './manifest.webmanifest',
];

const MEDIA_URLS = [
  './gym_data.json?v19',
  './vendor/three/three.module.js',
  './vendor/three/three.core.js',
  './vendor/three/OrbitControls.js',
  './icon.svg?v=23',
  './icon-192.png?v=23',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png?v=23',
  './textures/wall_A.webp?v19',
  './textures/wall_B.webp?v19',
  './textures/wall_C.webp?v19',
  './textures/wall_C_left.webp?v19',
  './textures/wall_D_left.webp?v19',
  './textures/wall_D_lower.webp?v19',
  './textures/wall_D_upper.webp?v19',
  './textures/wall_D_right.webp?v19',
  './textures/wall_E.webp?v19',
  './textures/wall_F.webp?v19',
  './textures/campus.webp?v19',
  './textures/vol_D_penta.webp?v19',
];

const BYPASS_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'www.googleapis.com',
  'apis.google.com',
  'accounts.google.com',
  'www.gstatic.com',
];

function isBypassedHost(hostname) {
  return BYPASS_HOSTS.some((h) => hostname === h || hostname.endsWith('.' + h));
}

function isCacheableBasicOk(res) {
  return Boolean(res && res.status === 200 && res.type === 'basic' && !res.redirected);
}

function isAppIndexPath(pathname) {
  try {
    const scopePath = new URL(self.registration.scope).pathname;
    return pathname === scopePath || pathname === scopePath + 'index.html';
  } catch (_) {
    return pathname === '/' || pathname.endsWith('/') || pathname.endsWith('/index.html');
  }
}

async function fetchWithTimeout(req, timeoutMs = NET_TIMEOUT_MS) {
  if (typeof AbortController !== 'function') return fetch(req);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(req, { signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function mustCacheUrl(cache, url) {
  const res = await fetch(new Request(url, { cache: 'reload' }));
  if (!isCacheableBasicOk(res)) throw new Error(`Shell precache failed: ${url}`);
  await cache.put(url, res);
}

async function safeCacheUrl(cache, url) {
  try {
    const res = await fetch(new Request(url, { cache: 'reload' }));
    if (isCacheableBasicOk(res)) {
      await cache.put(url, res);
    }
  } catch (_) {}
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL_CACHE);
      await Promise.all(SHELL_URLS.map((u) => mustCacheUrl(shell, u)));
      const media = await caches.open(MEDIA_CACHE);
      await Promise.allSettled(MEDIA_URLS.map((u) => safeCacheUrl(media, u)));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => (k.startsWith('open-climb-') || k.startsWith('b-river-')) && k !== SHELL_CACHE && k !== MEDIA_CACHE)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  try {
    if (event.source && event.source.url && new URL(event.source.url).origin !== self.location.origin) {
      return;
    }
  } catch (_) {
    return;
  }
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Strict bypass for cross-origin, Firebase Hosting /__/ reserved paths, and Google Auth/API hosts
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/__/')) return;
  if (isBypassedHost(url.hostname)) return;

  // Navigation requests (e.g. ./?wall=D or ./?c=abc): Network-First (3.5s Lie-Fi timeout) -> cached ./index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(SHELL_CACHE);
        try {
          const navReq = new Request(req, { cache: 'no-cache' });
          const fresh = await fetchWithTimeout(navReq);
          const ct = (fresh.headers.get('content-type') || '').toLowerCase();
          if (isCacheableBasicOk(fresh) && isAppIndexPath(url.pathname) && ct.includes('text/html')) {
            cache.put('./index.html', fresh.clone()).catch(() => {});
          }
          if (fresh && fresh.ok) return fresh;
          const fallback = (await cache.match('./index.html')) || (await cache.match('./'));
          return fallback || fresh;
        } catch (_) {
          const fallback = (await cache.match('./index.html')) || (await cache.match('./'));
          return fallback || Response.error();
        }
      })()
    );
    return;
  }

  const isHeavyMedia =
    url.pathname.includes('/textures/') ||
    url.pathname.includes('/vendor/') ||
    url.pathname.endsWith('/gym_data.json') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.webp') ||
    url.pathname.endsWith('.svg');

  if (isHeavyMedia) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(MEDIA_CACHE);
        const canonicalKey = url.pathname + (url.search === '?v16' ? '?v16' : '');
        const exactCached =
          (await cache.match(req, { ignoreSearch: false })) ||
          (await cache.match(canonicalKey, { ignoreSearch: false }));
        if (exactCached && !exactCached.redirected) return exactCached;
        try {
          const fresh = await fetch(req);
          if (isCacheableBasicOk(fresh)) {
            cache.put(canonicalKey, fresh.clone()).catch(() => {});
          }
          return fresh;
        } catch (_) {
          const fallback = await cache.match(req, { ignoreSearch: true });
          return (fallback && !fallback.redirected) ? fallback : Response.error();
        }
      })()
    );
    return;
  }

  // Known app shell assets only (avoid unbounded Cache Storage growth from arbitrary paths/queries)
  const isShellAsset =
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.webmanifest') ||
    url.pathname.endsWith('.html');

  if (!isShellAsset) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      const canonicalKey = url.pathname;
      try {
        const fresh = await fetchWithTimeout(req);
        if (isCacheableBasicOk(fresh)) {
          cache.put(canonicalKey, fresh.clone()).catch(() => {});
        }
        if (fresh && fresh.ok) return fresh;
        const cached =
          (await cache.match(req)) ||
          (await cache.match(canonicalKey)) ||
          (await cache.match(req, { ignoreSearch: true }));
        return cached || fresh;
      } catch (_) {
        const cached =
          (await cache.match(req)) ||
          (await cache.match(canonicalKey)) ||
          (await cache.match(req, { ignoreSearch: true }));
        return cached || Response.error();
      }
    })()
  );
});
