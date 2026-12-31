const CACHE_NAME = 'silver-red-store-v2';
const STATIC_ASSETS = [
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/apple-touch-icon.png',
  '/logo.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        ),
      self.registration.navigationPreload
        ? self.registration.navigationPreload.enable().catch(() => {})
        : Promise.resolve(),
    ]).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API calls, APK/file downloads, admin or freelancer pages
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/d/') ||
    url.pathname.startsWith('/admin') ||
    url.pathname === '/studio' ||
    url.pathname.startsWith('/studio/')
  ) {
    return;
  }

  // Stale-while-revalidate for static assets
  if (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/assets/') ||
    url.pathname === '/logo.png'
  ) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(request).then((cached) => {
          const networkPromise = fetch(request)
            .then((response) => {
              if (response && response.ok) {
                cache.put(request, response.clone());
              }
              return response;
            })
            .catch(() => cached);
          return cached || networkPromise;
        })
      )
    );
    return;
  }

  // Network-first with navigation preload so SW boot never delays page loads
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const preload = await event.preloadResponse;
          if (preload) return preload;
          return await fetch(request);
        } catch {
          return new Response(
            `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline — Silver Red Store</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#2b1f1a;color:#fbf1dc;font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:24px}main{max-width:360px}h1{font-size:1.25rem;margin:0 0 8px}p{color:#c9ad85;font-size:.95rem;margin:0 0 20px}button{background:#e8b339;color:#241812;border:2px solid #1a110d;border-radius:8px;padding:10px 18px;font-weight:700;font-size:.95rem;cursor:pointer}</style></head><body><main><h1>You're offline</h1><p>Connect to the internet to browse and download apps from Silver Red Store.</p><button onclick="location.reload()">Try again</button></main></body></html>`,
            {
              status: 503,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            }
          );
        }
      })()
    );
  }
});
