/* Centrum Badminton Arena — minimal hand-rolled service worker */
const CACHE = "cba-v10";
// Static offline shell: HTML + its stylesheet, both precached at install
// (the old /offline route depended on the Tailwind stylesheet, which is
// exactly what fails to load while offline). Inline <style> cannot be
// used here — prod CSP style-src is 'self' + per-request nonce, which a
// cached static file can never match; external CSS passes 'self'.
const OFFLINE_URL = "/offline.html";
const OFFLINE_CSS_URL = "/offline.css";
const MAX_STATIC_ENTRIES = 120;

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  // Delete oldest entries first
  for (const key of keys.slice(0, keys.length - maxEntries)) {
    await cache.delete(key);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL, OFFLINE_CSS_URL]))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Navigations: network-first with offline fallback.
  // Authenticated /app pages are NEVER cached: on a shared device the
  // cached HTML could leak one account's data into another's offline
  // session. Only the static /offline shell is pre-cached at install.
  if (req.mode === "navigate") {
    if (url.pathname.startsWith("/app")) {
      event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
      return;
    }
    event.respondWith(
      fetch(req).catch(async () => {
        const cached = await caches.match(req);
        return cached || caches.match(OFFLINE_URL);
      })
    );
    return;
  }

  // Next.js build chunks: cache-first. Chunk URLs are content-hashed
  // and served immutable, so a cached entry can never be stale — a new
  // deploy ships new filenames. (Network-first here made every hard
  // load revalidate each chunk over the network for nothing; the stale
  // bundles seen historically came from cached HTML, which this worker
  // never caches for /app navigations.)
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches
              .open(CACHE)
              .then((c) => c.put(req, copy))
              .then(() => trimCache(CACHE, MAX_STATIC_ENTRIES))
              .catch(() => {});
            return res;
          })
      )
    );
    return;
  }

  // Static assets: cache-first (images, icons, fonts — content-addressed or rarely changed)
  const isStatic =
    url.pathname.startsWith("/icons/") ||
    /\.(png|jpg|jpeg|svg|woff2?|ico|css)$/.test(url.pathname);

  if (isStatic) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches
              .open(CACHE)
              .then((c) => c.put(req, copy))
              .then(() => trimCache(CACHE, MAX_STATIC_ENTRIES))
              .catch(() => {});
            return res;
          })
      )
    );
  }
});

/* Push notifications (VAPID) */
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {}
  const title = data.title || "Centrum Badminton";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url || "/app" },
      tag: data.tag,
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/app";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ("focus" in client) {
          client.navigate(url).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
