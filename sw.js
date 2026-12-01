// sw.js – "Service Worker": sorgt dafür, dass die App auch ohne Internet startet.
// Strategie: erst das Netz versuchen (damit Updates sofort ankommen), sonst den Zwischenspeicher nutzen.
// Wenn du Dateien hinzufügst, trag sie unten ein und erhöhe die Versionsnummer.

const CACHE = 'zyklus-v8';
const FILES = [
  './',
  'index.html',
  'style.css',
  'storage.js',
  'cycle.js',
  'nutrition.js',
  'reminders.js',
  'app.js',
  'manifest.json',
  'icons/icon-192.png?v=2',
  'icons/icon-512.png?v=2',
  'icons/apple-touch-icon.png?v=2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true }))
  );
});
