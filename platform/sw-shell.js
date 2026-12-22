/* Mamar — the service worker behind the installable apps (/admin/ and /manage/). Each app's own sw.js names its
   cache version and its files, then loads this:
     · its static files, network first (a deploy shows up at once), the saved copy when the network or host fails
     · Web Push, and what happens when a notification is tapped
   API calls and other sites are never touched. */
/* global MAMAR */
const { app: APP, version: VERSION, shell: SHELL } = self.MAMAR;
const HOME = `/${APP}/`;
const CACHE = `mamar-${APP}-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // One missing file must not break the install.
    await Promise.all(SHELL.map((u) => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith(`mamar-${APP}-`) && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const ours = (url) => url.origin === self.location.origin
  && (url.pathname.startsWith(HOME) || url.pathname.startsWith('/platform/'))
  && !url.pathname.includes('/server/');

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !ours(new URL(req.url))) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const page = req.mode === 'navigate';
    let res = null;
    try { res = await fetch(req); } catch { /* offline */ }
    if (res?.ok) {
      if (res.type === 'basic') event.waitUntil(cache.put(page ? HOME : req, res.clone()).catch(() => {}));
      return res;
    }
    // Offline, or the host answered with an error page: one bad file must not stop the whole app.
    return (await cache.match(page ? HOME : req, { ignoreSearch: true })) || res || Response.error();
  })());
});

/* ---------- push ---------- */

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : '' }; }
  const lang = d.lang === 'en' ? 'en' : 'ar';
  event.waitUntil((async () => {
    await self.registration.showNotification(d.title || (lang === 'en' ? 'Mamar' : 'ممر'), {
      body: d.body || '',
      icon: `${HOME}icons/icon-192.png`,
      badge: '/admin/icons/badge-72.png',
      tag: d.tag || undefined,
      renotify: !!d.tag,
      lang,
      dir: lang === 'en' ? 'ltr' : 'rtl',
      timestamp: Date.now(),
      vibrate: [60, 40, 60],
      data: { url: d.url || HOME },
    });
    // Tell open windows to refresh straight away.
    for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ type: 'push' });
    try {
      const n = (await self.registration.getNotifications()).length;
      if (n && self.navigator.setAppBadge) await self.navigator.setAppBadge(n);
    } catch { /* no badging API */ }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || HOME, self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = wins.find((c) => new URL(c.url).pathname.startsWith(HOME));
    if (!win) { await self.clients.openWindow(target); return; }
    await win.focus().catch(() => {});
    try {
      if ('navigate' in win && win.url !== target) await win.navigate(target);
    } catch {
      win.postMessage({ type: 'navigate', url: target });   // uncontrolled window: let the app route itself
    }
  })());
});
