// Minimal pass-through Service Worker for PWA installability and Web Share Target
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Pass-through to network so Drive API and ?v= cache-busted assets stay fresh
  event.respondWith(fetch(event.request));
});
