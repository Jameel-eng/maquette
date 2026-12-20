// Network first, so updates always arrive; the saved copy is only used offline.
const C = 'maquette-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !(u.origin === location.origin || /(^|\.)(googleapis|gstatic)\.com$/.test(u.hostname))) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(C).then((x) => x.put(e.request, c))); } return r; }).catch(async () => (await caches.match(e.request)) || Response.error()));
});
