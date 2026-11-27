// MyDesk Service Worker - Offline Cache & PWA Support
const CACHE_NAME = 'mydesk-cache-v1.0.2';

const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/app.js',
  './js/db.js',
  './js/store.js',
  './js/google.js',
  './js/github.js',
  './js/supabase.js',
  './js/sync.js',
  './js/ui/dashboard.js',
  './js/ui/tasks.js',
  './js/ui/files.js',
  './js/ui/links.js',
  './js/ui/projects.js',
  './js/ui/notes.js',
  './js/ui/trash.js',
  './js/ui/settings.js',
  './js/ui/modal.js'
];

// Install: Cache core application shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    }).then(() => self.skipWaiting())
  );
});

// Activate: Clean up older cache versions
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: Network bypass for Google APIs; Stale-While-Revalidate for app assets
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Always bypass cache for Google Identity and Google Drive API endpoints
  if (
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('accounts.google.com') ||
    url.hostname.includes('googleusercontent.com') ||
    url.hostname === 'api.github.com' ||
    url.hostname.endsWith('.supabase.co')
  ) {
    return; // allow browser network request directly
  }

  // Non-GET requests should not be cached
  if (event.request.method !== 'GET') {
    return;
  }

  // Stale-While-Revalidate strategy for local app assets
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.match(event.request).then((cachedResponse) => {
        const fetchPromise = fetch(event.request)
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => {
            // Return cached response if network fails
            return cachedResponse;
          });

        return cachedResponse || fetchPromise;
      });
    })
  );
});
