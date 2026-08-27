const CACHE_NAME = 'yanime-pwa-v4';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js?v=4',
  './personal-catalog.example.json',
  './personal-catalog.json',
  './manifest.webmanifest',
  './assets/yanime-logo.svg',
  './privacy.html',
  './terms.html',
  './contact.html',
  './ads.txt',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') {
    return;
  }

  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
