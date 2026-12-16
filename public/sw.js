// Moodle+ service worker (docs/app-polish.md). Registered only in the preview (the owner for now); everyone else's app
// unregisters it. Two jobs:
//  1. The app shell (page, script, styles, icons) opens from this device at once and is refreshed in the background
//     (stale-while-revalidate). When a refresh brings a new version, open pages are told, and switch to it the next
//     time they go to the background. /api/* is never touched here: the app keeps its own copy of the last data.
//  2. Push notifications: show them, and open the right screen when one is tapped.
const SHELL = 'mo-shell-v2'; // v1 never refreshed its copies (2026-11-26): a new name drops them
const ASSETS = ['/', '/app.js', '/style.css', '/mac.css', '/viewer.js', '/zip.js', '/learn-check.js', '/themes.css', '/logo.svg', '/icon-192.png', '/apple-touch-icon.png', '/manifest.webmanifest'];
const KEEP = new Set([SHELL, 'mo-data']);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => Promise.all(ASSETS.map((a) => c.add(a).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('mo-') && !KEEP.has(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// The landing page (/welcome/, docs/landing/plan.md) is a plain website: never cached here (its video needs byte ranges).
const isShell = (url) => url.origin === self.location.origin && !url.pathname.startsWith('/api/') && !url.pathname.startsWith('/welcome/') && url.pathname !== '/sw.js';

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!isShell(url)) return;
  // The app is the page at "/" (index.html); other pages (the guide) go to the network as usual.
  if (req.mode === 'navigate' && url.pathname !== '/' && url.pathname !== '/index.html') return;
  const key = req.mode === 'navigate' ? '/' : url.pathname;
  e.respondWith((async () => {
    const cache = await caches.open(SHELL);
    const hit = await cache.match(key);
    const fresh = fetch(req.mode === 'navigate' ? '/' : req, { cache: 'no-cache' }).then(async (res) => {
      if (res.ok && res.type === 'basic') {
        // Compare with a fresh read of the cache: `hit` itself went to the page and its body is used up.
        const old = hit && ASSETS.includes(key) ? await cache.match(key) : null;
        const changed = !!old && (await res.clone().text()) !== (await old.text());
        await cache.put(key, res.clone());
        if (changed) (await self.clients.matchAll({ type: 'window' })).forEach((c) => c.postMessage({ type: 'updated' }));
      }
      return res;
    });
    if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
    return fresh;
  })());
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data?.text() || '' }; }
  // A notification may carry a count for the app's icon (the morning news: 1). iOS only lets a Home Screen app set its
  // badge while it runs or as a notification arrives.
  const badge = Number(d.badge) > 0 && self.navigator?.setAppBadge ? self.navigator.setAppBadge(Number(d.badge)).catch(() => {}) : null;
  e.waitUntil(Promise.all([badge, self.registration.showNotification(d.title || 'Moodle+', {
    body: d.body || '', tag: d.tag || undefined, data: { url: d.url || '/#/today' },
    icon: '/icon-192.png', badge: '/icon-192.png', lang: 'he', dir: 'rtl',
  })]));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || '/#/today', self.location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find((c) => new URL(c.url).origin === self.location.origin);
    if (w) { await w.focus(); w.postMessage({ type: 'open', url: target }); return; }
    await self.clients.openWindow(target);
  })());
});
