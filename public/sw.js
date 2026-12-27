// Installed explicitly from the library. Keep map experiments on their own version and scope.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  const req=e.request;
  const root=self.registration.scope;
  if(req.method!=='GET'||req.cache==='no-store'||!req.url.startsWith(root))return;
  let path=req.url.slice(root.length).split('?')[0];
  if(path.startsWith('lab/')||path.startsWith('provider/'))return;
  if(!path||path.endsWith('/'))path+='index.html';
  e.respondWith(fetch(req).then(r=>{
    if(!r.ok||(req.mode!=='navigate'&&r.headers.get('Content-Type')?.startsWith('text/html')))throw Error('unavailable');
    return r;
  }).catch(async()=>{
    const cache=await caches.open('atlas-reader-parts');
    const active=await cache.match(root+'reader-active');
    const part=active&&(await active.json()).parts.find(item=>item.path===path);
    if(part){
      const hit=await cache.match(root+path+'?sha='+part.sha256);
      if(hit)return hit;
    }
    return Response.error();
  }));
});
