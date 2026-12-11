/* UpZe service worker — caches the app shell so the player opens instantly and
   works offline (your downloaded songs live in IndexedDB, not here). */

const VERSION = 'upze-v2.0.3';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'assets/css/app.css?v=3',
  'assets/js/00-core.js?v=3',
  'assets/js/01-sources.js?v=3',
  'assets/js/02-audio.js?v=3',
  'assets/js/03-player.js?v=3',
  'assets/js/04-playerui.js?v=3',
  'assets/js/05-components.js?v=3',
  'assets/js/06-screens.js?v=3',
  'assets/js/07-settings.js?v=3',
  'assets/js/08-app.js?v=3',
  'assets/icons/icon.svg',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-180.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never touch catalogue, audio or API traffic: those must always be live.
  if (url.origin !== self.location.origin) return;

  // Navigations: network-first so a new deploy is picked up immediately.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) { const c = res.clone(); caches.open(VERSION).then((cc) => cc.put('./', c)); }
        return res;
      }).catch(() => caches.match('./'))
    );
    return;
  }
  // Shell assets (versioned ?v=): cache-first, refresh in the background.
  if (/\.(css|js|svg|png|webmanifest)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then((hit) => {
        const fresh = fetch(req)
          .then((res) => {
            if (res && res.ok) caches.open(VERSION).then((c) => c.put(req, res.clone()));
            return res;
          })
          .catch(() => hit);
        return hit || fresh;
      })
    );
  }
});
