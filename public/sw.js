const version = "xiaoma-shell-m15-04";
const shell = [
  "./",
  "./index.html",
  "./app.js",
  "./ai.js",
  "./course.js",
  "./training.js",
  "./pronunciation.js",
  "./views.js",
  "./lesson.js",
  "./ui.js",
  "./store.js",
  "./speech.js",
  "./recording.js",
  "./style.css",
  "./app.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
];
const urls = new Set(shell.map((path) => new URL(path, self.location).href));
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches.open(version).then((cache) =>
      cache.addAll(
        shell.map(
          (path) =>
            new Request(path, {
              cache: "reload",
              credentials: "same-origin",
            }),
        ),
      ),
    ),
  ),
);
self.addEventListener("message", (e) => {
  if (e.data === "activate") e.waitUntil(self.skipWaiting());
});
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("xiaoma-shell-") && name !== version)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (
    r.method !== "GET" ||
    r.headers.has("Authorization") ||
    !urls.has(r.url.split("?")[0])
  )
    return;
  e.respondWith(
    caches
      .open(version)
      .then(
        async (c) => (await c.match(r, { ignoreSearch: true })) || fetch(r),
      ),
  );
});
