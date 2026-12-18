/* FamilyFlow – App-Hülle.
   Netzwerk zuerst, damit eine neue Version nicht im alten Cache hängen bleibt.
   Externe Cloud-Aufrufe werden nicht abgefangen. */
const VERSION = 'familyflow-v2';
const SHELL = [
  './',
  'index.html',
  'offline.html',
  'styles.css',
  'config.js',
  'logic.js',
  'sync.js',
  'help.js',
  'app.js',
  'manifest.webmanifest',
  'vendor/qrcode.js',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(caches.open(VERSION).then(function (cache) {
    return cache.addAll(SHELL);
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (event) {
  event.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (key) { return key !== VERSION; }).map(function (key) { return caches.delete(key); }));
  }).then(function () { return self.clients.claim(); }));
});

async function networkFirst(request) {
  const cache = await caches.open(VERSION);
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok) cache.put(request, fresh.clone());
    return fresh;
  } catch (err) {
    const hit = await cache.match(request);
    if (hit) return hit;
    if (request.mode === 'navigate') {
      const offline = await cache.match('offline.html');
      if (offline) return offline;
    }
    throw err;
  }
}

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(networkFirst(request));
});
