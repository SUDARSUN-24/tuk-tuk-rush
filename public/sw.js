/**
 * Service worker: makes Tuk-Tuk Rush work offline after the first visit.
 *  - Page (navigation): network first, so a new version shows up at once; the cached copy
 *    is used when offline.
 *  - Files under /assets have a content hash in their name, so they never change:
 *    cache first.
 *  - The leaderboard API is never cached (it needs live data).
 * The version comes from the registration URL (sw.js?v=<build time>); a new build installs
 * a new worker, which deletes the old caches.
 */
const VERSION = new URL(self.location).searchParams.get('v') || 'dev';
const CACHE = `tuktuk-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './manifest.webmanifest', './icons/icon-192.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tuktuk-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./', copy));
          return res;
        })
        .catch(() => caches.match('./')),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    })),
  );
});
