const CACHE_PREFIX = "sr-just-nu-";
const CACHE_NAME = `${CACHE_PREFIX}v5`;
const SHELL_FILES = [
  "./",
  "./index.html",
  "./site.webmanifest",
  "./favicon.svg",
  "./apple-touch-icon.png",
  "./icon-192.png",
  "./icon-512.png",
  "./recent.json",
];

function markCached(response) {
  const headers = new Headers(response.headers);
  headers.set("X-SR-Just-Nu-Cache", "fallback");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(SHELL_FILES.map(file => new URL(file, self.registration.scope).href)))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const scope = new URL(self.registration.scope);
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  const recentPath = new URL("./recent.json", scope).pathname;
  if (url.pathname === recentPath) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
          return response;
        }
        const cached = await caches.match(request);
        return cached ? markCached(cached) : response;
      } catch (error) {
        const cached = await caches.match(request);
        if (cached) return markCached(cached);
        throw error;
      }
    })());
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch (error) {
        const cached = await caches.match(new URL("./index.html", scope).href);
        if (cached) return cached;
        throw error;
      }
    })());
  }
});
