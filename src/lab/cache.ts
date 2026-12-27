export type Part = { path: string; size: number; sha256: string };
const cacheName = 'atlas-lab-parts';
const root = new URL('../', document.baseURI);
const url = (path: string) => new URL(path, root).href;
const key = (part: Part) => url(part.path) + '?sha=' + part.sha256;

export async function verified(response: Response, part: Part) {
  if (!response.ok) throw Error('读取失败 ' + response.status);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== part.size) throw Error('分片长度不符 ' + part.path);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hex = Array.from(digest, n => n.toString(16).padStart(2,'0')).join('');
  if (hex !== part.sha256) throw Error('校验失败 ' + part.path);
  return bytes;
}

export async function region(item: Part, signal: AbortSignal) {
  const part = {...item, path:'m3/'+item.path};
  const cache = await caches.open(cacheName).catch(()=>null);
  const hit = await cache?.match(key(part));
  if (hit) {
    try { return { bytes: await verified(hit, part), source: '离线分片' }; }
    catch { /* Retry only this shard. Never replace it until verification succeeds. */ }
  }
  const response = await fetch(url(part.path), {signal,cache:'no-store'});
  const bytes = await verified(response.clone(), part);
  signal.throwIfAborted();
  if (hit) await cache?.put(key(part),response);
  return { bytes, source: hit ? '已修复损坏分片' : '按需读取' };
}

export function installControl(button: HTMLButtonElement, notice: HTMLElement, manage: HTMLButtonElement, reader=false) {
  const base = new URL(reader?'./':'../',document.baseURI);
  const path = (p:string)=>new URL(p,base).href;
  const active = path(reader?'reader-active':'lab/active');
  const address = (p:Part)=>path(p.path)+'?sha='+p.sha256;
  const allowed = reader ? /^(?:geo|assets|art|sim)\/[\w./-]+$|^(?:favicon\.svg|index\.html|city-template\.json)$/ :
    /^(?:lab|m3|assets|cesium|scan|atlas)\/[\w./-]+$|^favicon\.svg$/;
  let job: AbortController | undefined;
  const store = reader?'atlas-reader-parts':cacheName;
  manage.onclick = async () => {
    manage.disabled=button.disabled=true;
    try {
      const cache=await caches.open(store);
      const current=await (await cache.match(active))?.json();
      const entries=(await cache.keys()).filter(r=>{
        if(!r.url.startsWith(base.href))return false;
        const [file,query]=r.url.slice(base.href.length).split('?');
        return allowed.test(file)&&/^sha=[a-f0-9]{64}$/.test(query);
      });
      const storage=await navigator.storage?.estimate?.().catch(()=>undefined);
      const free=storage?.quota!=null&&storage.usage!=null?Math.floor((storage.quota-storage.usage)/1048576)+' MiB':'未知';
      const title=(reader?'回放与推演':'三维地图')+' · '+(current?.version??'尚未安装')+' · '+entries.length+' 片';
      const info=title+' · 站点可用约 '+free;
      notice.textContent=info;
      if(!entries.length&&!current)return;
      if(!confirm(info+'\n清理后相关页面需要联网或启动本机服务。已保存的情景和战役不受影响。确定清理此包的缓存？'))return;
      await cache.delete(active);
      for(const entry of entries)await cache.delete(entry);
      notice.textContent='已清理离线缓存，战役和情景仍保留。';
      button.textContent=reader?'缓存回放与工坊':'缓存离线包';
    } catch {notice.textContent='无法管理缓存，请检查浏览器存储权限。'}
    finally {manage.disabled=button.disabled=false}
  };
  button.onclick = async () => {
    if (job) { job.abort(); return; }
    job = new AbortController();
    manage.disabled=true;
    const signal = job.signal;
    button.textContent = '取消下载';
    let old = false;
    try {
      const cache = await caches.open(store);
      old = !!await cache.match(active);
      const index = await fetch(path(reader?'reader.json':'lab/install.json'), {signal,cache:'no-store'});
      if (!index.ok || !index.headers.get('Content-Type')?.includes('json')) throw Error('请使用本地构建预览');
      const catalog: {version:string;parts:Part[]} = await index.json();
      const parts = catalog.parts;
      if (!Array.isArray(parts) || !parts.length || parts.length>(reader?4000:10000) || parts.some(p=>
        typeof p.path!=='string' || !allowed.test(p.path) || p.path.includes('..') ||
        !/^[a-f0-9]{64}$/.test(p.sha256) || !Number.isSafeInteger(p.size) || p.size<0 || p.size>16*1024*1024
      )) throw Error('离线清单不合法');
      await navigator.serviceWorker.register('./sw.js');
      await navigator.serviceWorker.ready;
      const size = (parts.reduce((s,p)=>s+p.size,0)/1048576).toFixed(1);
      let fixed = 0, count = 0;
      async function install(part:Part) {
        signal.throwIfAborted();
        const hit = await cache.match(address(part));
        if (hit) {
          try { await verified(hit,part); return; }
          catch { fixed++; }
        }
        const response = await fetch(path(part.path), {signal,cache:'no-store'});
        await verified(response.clone(),part);
        signal.throwIfAborted();
        await cache.put(address(part), response);
      }
      while(count<parts.length){
        signal.throwIfAborted();
        notice.textContent = '正在下载 '+size+' MiB · '+count+' / '+parts.length;
        const batch=parts.slice(count,count+(reader?1:5));
        const result=await Promise.allSettled(batch.map(install));
        const failed=result.find(row=>row.status==='rejected');
        if(failed)throw failed.reason;
        count+=batch.length;
      }
      signal.throwIfAborted();
      await cache.put(active,new Response(JSON.stringify(catalog)));
      button.textContent='校验并修复';
      notice.textContent='离线包已就绪 · '+size+' MiB · 已修复 '+fixed+' 片';
    } catch (error) {
      const message = error instanceof DOMException && error.name === 'QuotaExceededError' ? '存储空间不足'
        : error instanceof TypeError ? '网络或本地缓存不可用' : error instanceof Error ? error.message : '无法写入缓存';
      notice.textContent=(signal.aborted?'已暂停，可续传':message)+(old?' · 保留原版本':'');
      button.textContent='继续下载';
    } finally { job = undefined; manage.disabled=false; }
  };
}
