// Offline navigation is opt-in and scoped to this experiment.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  const root = new URL('../', self.registration.scope);
  if (event.request.method !== 'GET' || event.request.cache === 'no-store' || !url.href.startsWith(root.href) ||
      url.pathname.endsWith('.zip') || url.pathname.endsWith('/install.json')) return;
  event.respondWith(fetch(event.request).then(r => {
    if (!r.ok || (r.headers.get('Content-Type')?.startsWith('text/html') && event.request.mode !== 'navigate'))
      throw Error('resource unavailable');
    return r;
  }).catch(async () => {
    const cache = await caches.open('atlas-lab-parts');
    const response = await cache.match(self.registration.scope + 'active');
    if (response) {
      const path = event.request.mode === 'navigate' ? 'lab/index.html' : url.pathname.slice(root.pathname.length);
      const item = (await response.json()).parts.find(p => p.path === path);
      if (item) {
        const hit = await cache.match(new URL(path+'?sha='+item.sha256,root));
        if (hit) return hit;
      }
    }
    return Response.error();
  }));
});
