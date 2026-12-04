// HUD Desk share target's service worker (bridge/share-app.mjs). Chrome on Android does not need one to
// install the app (the fetch-handler requirement went in Chrome 108); it is here so the share page opens
// from its cache, and can say that the bridge did not answer, while the PC is off or out of reach.
// - Scope /share/ only (its own folder): it never controls the HUD Desk app at /.
// - Pages and files under /share/ come from the cache first (a query such as the shared link is ignored
//   when matching); everything else, POST /api/reader/link included, goes to the network untouched.
// - The bridge puts a hash of every share file in place of the mark below when it serves this file, so a
//   bridge update installs a new worker, which caches the new files and deletes the old cache.
const VERSION = '@SHARE_VERSION@';
const PREFIX = 'hud-desk-share-';
const CACHE = PREFIX + VERSION;
const SHELL = ['/share/', '/share/receive', '/share/common.js', '/share/setup.js', '/share/receive.js', '/share/send-core.js',
  '/share/share.css', '/share/manifest.webmanifest', '/share/icon-192.png', '/share/icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== CACHE).map(name => caches.delete(name))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/share/') || url.pathname === '/share/sw.js') return;
  event.respondWith(caches.open(CACHE)
    .then(cache => cache.match(request, { ignoreSearch: true }))
    .then(hit => hit || fetch(request)));
});
