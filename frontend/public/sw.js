const version = "humsafar-offline-v2";
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(version)
      .then((cache) => cache.add("/offline.html"))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    Promise.all([caches.delete("humsafar-offline-v1"), self.clients.claim()]),
  ),
);
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (
    req.method !== "GET" ||
    req.mode !== "navigate" ||
    new URL(req.url).origin !== self.location.origin ||
    new URL(req.url).pathname.startsWith("/api/")
  )
    return;
  event.respondWith(fetch(req).catch(() => caches.match("/offline.html")));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/inbox"));
});

self.addEventListener("message", (event) => {
  if (
    event.data?.type === "locale" &&
    ["en", "hi", "mr"].includes(event.data.language)
  ) {
    event.waitUntil(
      caches.open(version).then(async (cache) => {
        if (event.data.language === "en") await cache.delete("/offline-locale");
        else
          await cache.put("/offline-locale", new Response(event.data.language));
      }),
    );
  }
});
self.addEventListener("push", (event) => {
  event.waitUntil(
    caches
      .match("/offline-locale")
      .then((value) => value?.text())
      .catch(() => "en")
      .then((language) =>
        self.registration.showNotification("HumSafar", {
          body:
            language === "hi"
              ? "यात्रा की नई जानकारी। इनबॉक्स खोलें।"
              : language === "mr"
                ? "प्रवासाची नवीन माहिती. इनबॉक्स उघडा."
                : "New trip activity. Open your inbox.",
          tag: "humsafar-alerts",
          icon: "/icons/route-192.png",
        }),
      ),
  );
});
