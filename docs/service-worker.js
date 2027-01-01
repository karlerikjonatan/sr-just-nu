const CACHE_PREFIX = "sr-just-nu-";
const CACHE_NAME = `${CACHE_PREFIX}offline`;
const PAGE = "./";
const RECENT = "./recent.json";
// The offline copy: refreshed on every online visit, and served when the network fails.
const OFFLINE_FILES = [PAGE, RECENT];

// The capture time of the newest headline that set the badge. The page reads it to know when to clear the badge.
// The name lacks the prefix, so that it is never removed with older offline copies.
const BADGE_CACHE = "badge-sr-just-nu";
const BADGE_TIMESTAMP = "./badge-timestamp";

const siteUrl = file => new URL(file, self.registration.scope).href;

function offlineFile(url) {
  const { origin, pathname } = new URL(url);
  const address = origin + pathname;
  if (address === siteUrl("./index.html")) return PAGE;
  return OFFLINE_FILES.find(file => siteUrl(file) === address);
}

async function save(file, response) {
  try {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(siteUrl(file), response);
  } catch (error) {
    // The visitor already has the live response, so a full disk must not break the visit.
    console.error("Could not save offline copy:", error);
  }
}

// The header tells the page that the headlines may be out of date.
async function readOfflineCopy(file) {
  const cache = await caches.open(CACHE_NAME);
  const response = await cache.match(siteUrl(file));
  if (!response) return null;
  const headers = new Headers(response.headers);
  headers.set("X-SR-Just-Nu-Cache", "fallback");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function respond(event, file) {
  let response;
  try {
    response = await fetch(event.request);
  } catch (error) {
    // Any other address opened offline shows the page.
    const copy = await readOfflineCopy(file || PAGE);
    if (copy) return copy;
    throw error;
  }
  if (!file) return response;
  if (response.ok) {
    event.waitUntil(save(file, response.clone()));
    return response;
  }
  // A missing page is shown as missing, but headlines are kept whatever the error is.
  if (response.status >= 500 || file === RECENT) return await readOfflineCopy(file) || response;
  return response;
}

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(OFFLINE_FILES.map(siteUrl)))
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
  const { request } = event;
  if (request.method !== "GET") return;
  const file = offlineFile(request.url);
  if (file || (request.mode === "navigate" && request.url.startsWith(self.registration.scope))) {
    event.respondWith(respond(event, file));
  }
});

async function saveBadgeTimestamp(timestamp) {
  try {
    const cache = await caches.open(BADGE_CACHE);
    const saved = await cache.match(siteUrl(BADGE_TIMESTAMP));
    if (saved && Number(await saved.text()) >= timestamp) return;
    await cache.put(siteUrl(BADGE_TIMESTAMP), new Response(String(timestamp)));
  } catch (error) {
    console.error("Could not save badge timestamp:", error);
  }
}

// Saves first, so that a page opened in between does not clear the badge too early.
async function setBadge(timestamp) {
  if (!self.navigator || !("setAppBadge" in self.navigator)) return;
  if (Number.isFinite(timestamp)) await saveBadgeTimestamp(timestamp);
  try {
    // Always 1, not a count: iOS draws no badge without a number.
    await self.navigator.setAppBadge(1);
  } catch (error) {
    console.error("Could not set badge:", error);
  }
}

// One at a time, so that an older headline never replaces a newer one.
let badgeQueue = Promise.resolve();

self.addEventListener("push", event => {
  let message = {};
  try {
    message = event.data.json() || {};
  } catch {
    // Browsers require a visible notification for every push, so show a generic one.
  }
  event.waitUntil(self.registration.showNotification(message.title || "Just nu: Sveriges Radio", {
    body: message.title ? message.body : "En ny rubrik har arkiverats.",
    tag: message.tag || "just-nu",
    timestamp: message.timestamp || Date.now(),
    lang: "sv",
    icon: new URL("./icon-192.png", self.registration.scope).href,
    data: { url: message.url || null },
  }));
  badgeQueue = badgeQueue.then(() => setBadge(message.timestamp));
  event.waitUntil(badgeQueue);
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  let target = self.registration.scope;
  try {
    const url = new URL(event.notification.data.url);
    if (["http:", "https:"].includes(url.protocol)) target = url.href;
  } catch {
    // Headlines without an article link open the archive.
  }
  event.waitUntil(self.clients.openWindow(target));
});
