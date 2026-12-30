const SHELL_CACHE = 'mahasangh-shell-v37';
const ASSET_CACHE = 'mahasangh-assets-v37';
const MEDIA_CACHE = 'mahasangh-media-v37';
const ACTIVE_CACHES = [SHELL_CACHE, ASSET_CACHE, MEDIA_CACHE];

const MAX_ASSET_ENTRIES = 50;
const MAX_MEDIA_ENTRIES = 90;
const NAV_NETWORK_TIMEOUT_MS = 900;

const CORE_SHELL_ASSETS = [
  '/',
  '/offline.html',
  '/logo-opt.webp',
  '/logo.png',
  '/president.webp',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/favicon.ico',
];

async function trimCache(cacheName, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    const keys = await cache.keys();
    if (keys.length <= maxEntries) return;
    const excess = keys.length - maxEntries;
    await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
  } catch {
    // Ignore storage quota cleanup errors
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => Promise.allSettled(CORE_SHELL_ASSETS.map((asset) => cache.add(asset))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (!ACTIVE_CACHES.includes(key)) {
              return caches.delete(key);
            }
            return undefined;
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Never intercept non-GET requests or non-media backend API routes
  const isImmutableMediaRoute =
    url.pathname.startsWith('/api/media/file/') && !event.request.headers.get('range');
  if (event.request.method !== 'GET' || (url.pathname.startsWith('/api/') && !isImmutableMediaRoute)) {
    return;
  }

  // Never intercept service worker itself or manifest files (always fresh for PWABuilder & updates)
  if (url.pathname === '/sw.js' || url.pathname.includes('manifest')) {
    return;
  }

  // Immutable hashed Vite JS/CSS chunks (/assets/*): Cache-First for instant repeat opens
  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/') && url.pathname.match(/\.(js|mjs|css)$/i)) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(ASSET_CACHE).then((cache) => {
              cache.put(event.request, responseClone).then(() => trimCache(ASSET_CACHE, MAX_ASSET_ENTRIES));
            });
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // Skip source maps and non-hashed dev scripts
  if (url.pathname.match(/\.(js|mjs|css|map)$/i)) {
    return;
  }

  // Images, immutable MySQL media files, and Google Fonts: Cache-First with bounded storage
  if (
    isImmutableMediaRoute ||
    url.pathname.match(/\.(png|jpg|jpeg|webp|svg|ico|woff|woff2|ttf)$/i) ||
    url.origin.includes('fonts.gstatic.com') ||
    url.origin.includes('fonts.googleapis.com')
  ) {
    event.respondWith(
      caches.match(event.request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
              const responseClone = networkResponse.clone();
              caches.open(MEDIA_CACHE).then((cache) => {
                cache.put(event.request, responseClone).then(() => trimCache(MEDIA_CACHE, MAX_MEDIA_ENTRIES));
              });
            }
            return networkResponse;
          })
          .catch(() => new Response('', { status: 404, statusText: 'Offline Asset' }));
      })
    );
    return;
  }

  // HTML page navigations: Fast Network-First (max 900ms) -> instant cached App Shell fallback on slow mobile networks, refreshing cache in background
  if (event.request.mode === 'navigate' || (event.request.headers.get('accept') || '').includes('text/html')) {
    const networkFetch = fetch(event.request).then((networkResponse) => {
      if (networkResponse && networkResponse.status === 200) {
        const contentType = networkResponse.headers.get('content-type') || '';
        if (contentType.includes('text/html')) {
          const responseClone = networkResponse.clone();
          caches.open(SHELL_CACHE).then((cache) => {
            cache.put('/index.html', responseClone);
          });
        }
      }
      return networkResponse;
    });

    event.waitUntil(networkFetch.catch(() => {}));

    event.respondWith(
      caches
        .open(SHELL_CACHE)
        .then((cache) =>
          cache.match('/index.html').then((cached) => cached || cache.match('/'))
        )
        .then((cachedShell) => {
          if (!cachedShell) {
            return networkFetch.catch(() =>
              caches.match('/offline.html').then((offlinePage) => offlinePage || new Response('Offline', { status: 503 }))
            );
          }

          return new Promise((resolve) => {
            let settled = false;
            const timerId = setTimeout(() => {
              if (!settled) {
                settled = true;
                resolve(cachedShell);
              }
            }, NAV_NETWORK_TIMEOUT_MS);

            networkFetch
              .then((networkResponse) => {
                clearTimeout(timerId);
                if (!settled) {
                  settled = true;
                  resolve(networkResponse);
                }
              })
              .catch(() => {
                clearTimeout(timerId);
                if (!settled) {
                  settled = true;
                  caches
                    .match('/offline.html')
                    .then((offlinePage) => resolve(offlinePage || cachedShell));
                }
              });
          });
        })
    );
    return;
  }
});

// =========================================================================
// Web Push Notifications (Works on Web Browsers & Play Store TWA App)
// =========================================================================
self.addEventListener('push', (event) => {
  let data = {
    id: `push-${Date.now()}`,
    title: 'महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ',
    body: 'महासंघाची नवीन महत्त्वाची सूचना प्रसिद्ध झाली आहे.',
    url: '/',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    timestamp: Date.now(),
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        data = {
          id: String(parsed.id || `push-${parsed.timestamp || Date.now()}`),
          title: String(parsed.title || data.title),
          body: String(parsed.body || data.body),
          url: typeof parsed.url === 'string' && parsed.url.startsWith('/') ? parsed.url : '/',
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          timestamp: Number(parsed.timestamp) || Date.now(),
        };
      }
    } catch {
      const txt = event.data.text();
      if (txt) data.body = txt;
    }
  }

  const options = {
    body: data.body,
    icon: data.icon,
    badge: data.badge,
    vibrate: [200, 100, 200],
    tag: `mahasangh-${data.id}`,
    renotify: true,
    timestamp: data.timestamp,
    data: {
      id: data.id,
      url: data.url,
    },
  };

  const notifyClients = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clientList) => {
      for (const client of clientList) {
        try {
          client.postMessage({ type: 'MAHASANGH_PUSH_RECEIVED', url: data.url, id: data.id });
        } catch {
          // ignore client postMessage error
        }
      }
    })
    .catch(() => {});

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title, options),
      notifyClients,
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification?.data?.url;
  const safePath =
    typeof rawUrl === 'string' && rawUrl.startsWith('/') && !rawUrl.startsWith('//')
      ? rawUrl
      : '/';
  const targetUrl = new URL(safePath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
