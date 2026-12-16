// Spellslinger Duels — lightweight network-first service worker for PWA installability.
// Always fetches fresh game files from the network so players never run stale scripts.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* pass through directly to network/HTTP cache */ });
