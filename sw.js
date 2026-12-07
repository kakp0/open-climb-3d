/**
 * Open Climb 3D — Offline-First Basement Gym Service Worker (v13)
 *
 * Strategy:
 *  - Pre-caches app shell & immutable 3D gym geometry/textures for instant QR launch
 *    and reliable basement-gym (B1F) browsing even with weak/dropped mobile signal.
 *  - App shell (HTML/JS/CSS): Network-First with fast cache fallback so fresh deploys
 *    propagate immediately while remaining 100% usable offline.
 *  - Heavy static media (textures/*.webp, gym_data.json, vendor/three/*): Cache-First
 *    with background revalidation.
 *  - STRICT BYPASS: Never intercepts Firebase / Firestore / Google Auth / external APIs.
 */

const CACHE_VERSION = 'open-climb-v13-2';
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const MEDIA_CACHE = `${CACHE_VERSION}-media`;

const SHELL_URLS = [
  './',
  './index.html',
  './styles.css?v=19',
  './app.js?v=19',
  './i18n.js?v=19',
  './cloud.js?v=19',
  './qr.js?v=19',
  './firebase-config.js',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './apple-touch-icon.png',
];

const MEDIA_URLS = [
  './gym_data.json?v6',
  './vendor/three/three.module.min.js',
  './vendor/three/OrbitControls.js',
  './textures/wall_A.webp?v6',
  './textures/wall_B.webp?v6',
  './textures/wall_C.webp?v6',
  './textures/wall_C_left.webp?v6',
  './textures/wall_D_left.webp?v6',
  './textures/wall_D_lower.webp?v6',
  './textures/wall_D_upper.webp?v6',
  './textures/wall_D_right.webp?v6',
  './textures/wall_E.webp?v6',
  './textures/wall_F.webp?v6',
  './textures/campus.webp?v6',
];

const BYPASS_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'www.googleapis.com',
  'apis.google.com',
  'accounts.google.com',
  'www.gstatic.com',
  'firebaseapp.com',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL_CACHE);
      await Promise.allSettled(SHELL_URLS.map((u) => shell.add(u)));
      const media = await caches.open(MEDIA_CACHE);
      await Promise.allSettled(MEDIA_URLS.map((u) => media.add(u)));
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
          .filter((k) => k.startsWith('open-climb-') && k !== SHELL_CACHE && k !== MEDIA_CACHE)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Strict bypass for Firebase, Google Auth, and cross-origin endpoints
  if (url.origin !== self.location.origin) return;
  if (BYPASS_HOSTS.some((h) => url.hostname.endsWith(h))) return;

  // Navigation requests (e.g. ./?wall=D or ./?c=abc): Network-First -> cached ./index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.ok) {
            const cache = await caches.open(SHELL_CACHE);
            cache.put('./index.html', fresh.clone()).catch(() => {});
          }
          return fresh;
        } catch (_) {
          const cache = await caches.open(SHELL_CACHE);
          return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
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
    // Cache-First with silent background refresh
    event.respondWith(
      (async () => {
        const cache = await caches.open(MEDIA_CACHE);
        const cached = await cache.match(req, { ignoreSearch: false });
        if (cached) return cached;
        try {
          const fresh = await fetch(req);
          if (fresh && fresh.ok) {
            cache.put(req, fresh.clone()).catch(() => {});
          }
          return fresh;
        } catch (_) {
          const loose = await cache.match(req, { ignoreSearch: true });
          return loose || Response.error();
        }
      })()
    );
    return;
  }

  // App shell JS/CSS/manifest: Network-First so code updates take effect immediately,
  // with instant offline cache fallback when underground in the gym.
  event.respondWith(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch (_) {
        const cached = (await cache.match(req)) || (await cache.match(req, { ignoreSearch: true }));
        return cached || Response.error();
      }
    })()
  );
});
