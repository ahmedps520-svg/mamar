const scope = new URL(self.registration.scope).pathname;
const prefix = "stepsync:" + scope + ":";
const cacheName = prefix + "__VERSION__";
// Songs and backgrounds stay saved when the game itself is updated.
const mediaName = prefix + "media";
const files = __FILES__.map((name) => scope + name);
const media = __MEDIA__.map((name) => scope + name);
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cacheName)
      .then((cache) => cache.addAll(files))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(prefix) && name !== cacheName && name !== mediaName)
          await caches.delete(name);
      }
      const cache = await caches.open(mediaName);
      for (const request of await cache.keys())
        if (!media.includes(new URL(request.url).pathname))
          await cache.delete(request);
      await self.clients.claim();
    })(),
  ),
);
async function saved(name, key, request) {
  const cache = await caches.open(name);
  const match = await cache.match(key);
  if (match) return match;
  const response = await fetch(request);
  if (name === mediaName && response.status === 200)
    // A full disk must not stop the song.
    await cache.put(key, response.clone()).catch(() => {});
  return response;
}
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const key = url.pathname === scope ? scope + "index.html" : url.pathname;
  if (files.includes(key)) e.respondWith(saved(cacheName, key, e.request));
  else if (media.includes(key)) e.respondWith(saved(mediaName, key, e.request));
});
