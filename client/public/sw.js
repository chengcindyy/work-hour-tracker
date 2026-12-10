const CACHE_NAME = "work-hour-tracker-v3";
const urlsToCache = ["/", "/index.html", "/manifest.json"];

// Install
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(urlsToCache);
    })
  );
  self.skipWaiting();
});

// Activate: remove old caches
self.addEventListener("activate", event => {
  event.waitUntil(
    caches
      .keys()
      .then(cacheNames => {
        return Promise.all(
          cacheNames.map(cacheName => {
            if (cacheName !== CACHE_NAME) {
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

// Development (localhost): don't intercept, so requests go straight to the dev server and stale HMR WebSocket config isn't cached
const isDev =
  self.location.hostname === "localhost" ||
  self.location.hostname === "127.0.0.1";

// Offline fallbacks, so respondWith never receives undefined (which throws a TypeError)
const OFFLINE_HTML = new Response(
  '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>離線 · Offline</title></head><body style="font-family:system-ui;padding:2rem;text-align:center"><h1>目前無法連線 · You are offline</h1><p>請檢查網路連線後再試。<br>Check your connection and try again.</p></body></html>',
  {
    headers: { "Content-Type": "text/html; charset=utf-8" },
    status: 503,
    statusText: "Service Unavailable",
  }
);
const OFFLINE_JSON = new Response(
  JSON.stringify({
    error: "offline",
    message: "Check your connection and try again.",
  }),
  {
    headers: { "Content-Type": "application/json" },
    status: 503,
    statusText: "Service Unavailable",
  }
);

// Fetch handling
self.addEventListener("fetch", event => {
  const { request } = event;

  // Skip in development so caching doesn't point the HMR WebSocket at the wrong port
  if (isDev) {
    return;
  }

  // Only handle GET requests
  if (request.method !== "GET") {
    return;
  }

  // API requests: network first, so online users always get fresh data
  if (request.url.includes("/api/")) {
    event.respondWith(
      fetch(request)
        .then(response => {
          // Clone the response so it can be cached
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(request, responseClone);
          });
          return response;
        })
        .catch(() =>
          caches.match(request).then(cached => cached ?? OFFLINE_JSON)
        )
    );
    return;
  }

  // HTML / navigation: network first, so users get a new deploy right away
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { cache: "reload" })
        .then(response => {
          if (
            response &&
            response.status === 200 &&
            response.type !== "error"
          ) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, clone));
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request)
            .then(c => c ?? caches.match("/"))
            .then(c => c ?? caches.match("/index.html"))
            .then(c => c ?? OFFLINE_HTML)
        )
    );
    return;
  }

  // Static assets (JS, CSS, etc.): cache first, fall back to network
  event.respondWith(
    caches.match(request).then(response => {
      if (response) {
        return response;
      }

      return fetch(request)
        .then(response => {
          // Don't cache unsuccessful responses
          if (
            !response ||
            response.status !== 200 ||
            response.type === "error"
          ) {
            return response;
          }

          // Clone the response so it can be cached
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(request, responseClone);
          });

          return response;
        })
        .catch(() =>
          caches.match(request).then(cached => cached ?? OFFLINE_HTML)
        );
    })
  );
});

// Push notifications (fallback copy is used only if the payload is missing)
self.addEventListener("push", event => {
  let title = "工時登記系統";
  let body = "別忘了登記今天的工時喔！";
  let tag = "work-hour-reminder";
  if (event.data) {
    try {
      const data = event.data.json();
      if (data.title) title = data.title;
      if (data.body) body = data.body;
      if (data.tag) tag = data.tag;
    } catch {
      body = event.data.text() || body;
    }
  }
  const options = {
    body,
    icon: "/android-chrome-192x192.png",
    badge: "/android-chrome-192x192.png",
    tag,
    renotify: true,
    vibrate: [200, 100, 200],
    silent: false,
    requireInteraction: false,
  };

  event.waitUntil(
    self.registration.showNotification(title, options).then(() => {
      if (navigator.setAppBadge) {
        return navigator.setAppBadge();
      }
    })
  );
});

// Notification click: focus an open window or open the app
self.addEventListener("notificationclick", event => {
  event.notification.close();

  event.waitUntil(
    Promise.resolve()
      .then(() => {
        if (navigator.clearAppBadge) {
          return navigator.clearAppBadge();
        }
      })
      .then(() => clients.matchAll({ type: "window" }))
      .then(clientList => {
        const origin = self.location.origin;
        for (let i = 0; i < clientList.length; i++) {
          const client = clientList[i];
          if (client.url.startsWith(origin) && "focus" in client) {
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow("/");
        }
      })
  );
});

// Background sync (placeholder for syncing data entered offline)
self.addEventListener("sync", event => {
  if (event.tag === "sync-work-records") {
    event.waitUntil(syncWorkRecords());
  }
});

async function syncWorkRecords() {
  try {
    // Offline sync logic would go here,
    // e.g. read pending entries from local storage and send them to the server
    console.log("Syncing work records...");
  } catch (error) {
    console.error("Sync failed:", error);
  }
}
