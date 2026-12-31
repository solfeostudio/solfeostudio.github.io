const CACHE_PREFIX = 'open-solfeo-studio-v5-cache-';
const CACHE_NAME = `${CACHE_PREFIX}v4`;
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon.svg'];
const INDEX_URL = new URL('./index.html', self.registration.scope).href;
const HOME_URL = new URL('./', self.registration.scope).href;

async function checkForAppUpdates() {
  try {
    const cache = await caches.open(CACHE_NAME);
    const cachedIndex = await cache.match(INDEX_URL);
    if (!cachedIndex) return;

    const updateUrl = new URL(INDEX_URL);
    updateUrl.searchParams.set('updateCheck', Date.now().toString());
    const response = await fetch(updateUrl, { cache: 'no-store' });
    if (!response.ok) throw new Error(`Update check failed with HTTP ${response.status}`);

    const [cachedHtml, latestHtml] = await Promise.all([
      cachedIndex.text(),
      response.clone().text()
    ]);
    if (cachedHtml === latestHtml) return;

    await Promise.all([
      cache.put(INDEX_URL, response.clone()),
      cache.put(HOME_URL, response.clone())
    ]);

    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    clients.forEach((client) => client.postMessage({ type: 'APP_UPDATE_AVAILABLE' }));
  } catch (error) {
    console.error('Unable to check for app updates:', error);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method === 'GET' && event.request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(event.request, { cache: 'no-store' });
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await Promise.all([
            cache.put(event.request, response.clone()),
            cache.put(INDEX_URL, response.clone()),
            cache.put(HOME_URL, response.clone())
          ]);
        }
        return response;
      } catch (error) {
        const cached = await caches.match(event.request) || await caches.match(INDEX_URL);
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'CHECK_FOR_APP_UPDATES') {
    event.waitUntil(checkForAppUpdates());
  }
});
