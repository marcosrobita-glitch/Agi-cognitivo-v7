// Cognitive AGI v7.4 Edge PWA Service Worker
const CACHE_NAME = 'cogni-agi-edge-v7.4';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cache) => {
          if (cache !== CACHE_NAME) {
            return caches.delete(cache);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API or Vite dev module URLs
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/@vite/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname === '/sw.js'
  ) {
    return;
  }

  // Navigation requests: always fetch fresh HTML so hashed chunk references stay valid
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', clone)).catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Static assets: never return HTML fallback for CSS/JS/wasm assets (prevents blank screen on MIME mismatch)
  event.respondWith(
    fetch(req).then((response) => {
      const ct = (response.headers.get('content-type') || '').toLowerCase();
      const isStaticAsset = /\.(js|mjs|css|map|wasm|json|png|jpg|jpeg|svg|ico|woff2?)$/i.test(url.pathname);
      if (response.ok && response.type === 'basic' && !(isStaticAsset && ct.includes('text/html'))) {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
      }
      return response;
    }).catch(() => caches.match(req))
  );
});
