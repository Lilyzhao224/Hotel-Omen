
const CACHE_NAME = 'hotel-omen-models-v3';
const ROOM_MODEL = '/models/hotel-room-test.glb';

// Activate the Service Worker
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();

      for (const name of names) {
        if (
          name.startsWith('hotel-omen-models-') &&
          name !== CACHE_NAME
        ) {
          await caches.delete(name);
        }
      }

      await self.clients.claim();
    })()
  );
});

// Reuse a downloaded model when possible
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.endsWith('.glb')) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const saved = await cache.match(request);

      if (saved) return saved;

      const response = await fetch(request);

      if (response.ok && response.status === 200) {
        try {
          await cache.put(request, response.clone());
        } catch (error) {
          console.warn('Model cache unavailable:', error);
        }
      }

      return response;
    })()
  );
});

// Preload Page 2 model in the background
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'PRELOAD_ROOM') return;

  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        const saved = await cache.match(ROOM_MODEL);

        if (saved) return;

        const response = await fetch(ROOM_MODEL);

        if (response.ok && response.status === 200) {
          await cache.put(ROOM_MODEL, response);
        }
      } catch (error) {
        console.warn('Room preload failed:', error);
      }
    })()
  );
});
