// Service worker: precaches the app shell so Setto works fully offline.
// When you change any file below, bump CACHE_VERSION (and APP_VERSION in js/version.js).
// tests/precache.test.mjs checks that every app file is listed here.

const CACHE_VERSION = 'setto-v0.12.0';

const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'data/catalog.json',
  'icons/setto.svg',
  'icons/setto-192.png',
  'icons/setto-512.png',
  'icons/setto-maskable-192.png',
  'icons/setto-maskable-512.png',
  'icons/setto-favicon-32.png',
  'icons/setto-apple-touch-180.png',
  'js/app.js',
  'js/backup.js',
  'js/catalog.js',
  'js/chart.js',
  'js/db.js',
  'js/i18n.js',
  'js/i18n/de.js',
  'js/i18n/en.js',
  'js/i18n/sv.js',
  'js/illustrations.js',
  'js/progress.js',
  'js/router.js',
  'js/store.js',
  'js/ui.js',
  'js/util.js',
  'js/version.js',
  'js/views/common.js',
  'js/views/history.js',
  'js/views/machines.js',
  'js/views/progress.js',
  'js/views/settings.js',
  'js/views/workout.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(ASSETS.map((a) => new Request(a, { cache: 'reload' })))),
  );
  // First install activates right away; updates wait until the user taps "Update".
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('setto-') && k !== CACHE_VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

// Cache first: the app shell never needs the network once installed.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION);
    // Answer every request, page loads included, with the cached copy of that exact file.
    // Opening an icon URL (as iOS and Firefox do for the home-screen icon) must get the
    // image, not the app page.
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      return await fetch(request);
    } catch (err) {
      // Offline and not cached: show the app for page loads, fail for everything else.
      if (request.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
      throw err;
    }
  })());
});
