import { verified, type Part } from './cache';
import flights from '../../data/flights/manifest.json';
import type { Point, Site } from './scene';

export type Source = { date:string; width:number; file:string; sha256:string; size:number; grid?:number[]; credit:string; displayMetres:number; gsd:number };
export const defaults={layer:'history',provider:'off',lighting:false,shadows:false,sky:false,hour:10,quality:'auto'};
export type Options=typeof defaults;
let catalog:Record<string,Source>|undefined;
let regions:Record<string,Source>|undefined;

async function remote(site:Site,provider:string,signal:AbortSignal) {
  // The operator proxy stays on this origin and never sends its credential to the page.
  const demo=provider==='demo';
  const response=provider==='quota'?new Response(null,{status:429}):
    await fetch(demo?'../atlas/'+site.id+'.webp':'../provider/'+site.id+'.webp',
      {cache:'no-store',credentials:'omit',redirect:'error',signal});
  if (response.status===429) throw Error('额度不足');
  if (!response.ok||!response.headers.get('content-type')?.startsWith('image/webp'))throw Error('服务未授权或不可用');
  if(!demo&&(!response.headers.get('X-Attribution')||!response.headers.get('X-Capture-Date')))
    throw Error('服务缺少日期或署名');
  const blob=await response.blob();
  if(blob.size>16*1024*1024)throw Error('图层超出预算');
  const bmp=await createImageBitmap(blob);
  const {width,height}=bmp;
  bmp.close();
  if(width!==height||width>8192||width<256)throw Error('图层尺寸不符');
  return {blob,width,gsd:demo?catalog![site.id].gsd:undefined,displayMetres:demo?catalog![site.id].displayMetres:undefined,layer:demo?'demo':'proxy',date:demo?catalog![site.id].date:response.headers.get('X-Capture-Date')!,
    credit:demo?'示例服务 · '+catalog![site.id].credit:response.headers.get('X-Attribution')!,notice:''};
}

export async function streets(id:string,signal:AbortSignal){
  const base='../atlas/streets/';
  const item:Part&{west:number;east:number;north:number;south:number;width:number}=
    (await (await fetch(base+'manifest.json',{signal})).json())[id];
  if(item.path!==id+'.webp')throw Error('道路图层不匹配');
  const bytes=await verified(await fetch(base+item.path,{signal}),item);
  return {...item,blob:new Blob([bytes],{type:'image/webp'})};
}

export { flights };
export const aerial=['park','cathedral','riverfront',...flights.map(f=>f.id)];
export const flightCity=(key:string)=>flights.find(f=>f.id===key)?.city??'kyiv';

export async function sheet(site:Site,key:string,signal:AbortSignal){
  const base=new URL('../atlas/sharp/'+key+'/',document.baseURI).href;
  const res=await fetch(base+'metadata.json',{signal});
  if(!res.ok)throw Error('缺少图层');
  const meta:{grid?:number[];n:number;tileSize:number;tiles:{file:string;x:number;y:number}[];
    west:number;east:number;south:number;north:number;focus?:Point;date:string;credit:string;displayMetres:number;gsd:number}=await res.json();
  const {n,tileSize,tiles,focus}=meta;
  if(!Number.isInteger(n)||n<1||n>16||tileSize!==2048||tiles.length!==n*n||
    tiles.some(t=>t.file!==t.x+'-'+t.y+'.webp'))throw Error('分片不匹配');
  if(aerial.includes(key)){
    if(site.id!==flightCity(key)||!focus||!(meta.west<focus[0]&&focus[0]<meta.east&&meta.south<focus[1]&&focus[1]<meta.north))
      throw Error('航拍范围不匹配');
  }else if(JSON.stringify(meta.grid)!==JSON.stringify(site.grid))throw Error('分区不匹配');
  const depth=Math.ceil(Math.log2(n));
  const file=(x:number,y:number,z:number)=>base+(z===depth?'':z+'/')+x+'-'+y+'.webp';
  return {...meta,key,depth,file,texture:base+'{folder}/{x}-{y}.webp'};
}

export async function surface(site:Site,opts:Options,signal:AbortSignal) {
  if(opts.layer==='history'||opts.layer==='buildings')return;
  const regional=!site.city&&site.id!=='world';
  const base=regional?'../atlas/regions/':'../atlas/';
  let notice='';
  const key=site.id!=='world'?site.id:opts.layer==='winter'?'january':'july';
  try {
    if(regional)regions??=await (await fetch(base+'sources.json',{signal})).json();
    else catalog??=await (await fetch(base+'sources.json',{signal})).json();
    const item=(regional?regions:catalog)![key];
    if (!item||item.file!==key+'.webp'||site.id!=='world'&&JSON.stringify(item.grid)!==JSON.stringify(site.grid))
      throw Error('影像网格不匹配');
    if(site.city&&opts.provider!=='off'){
      try{return await remote(site,opts.provider,signal)}
      catch(e){signal.throwIfAborted();notice=(e as Error).message+' · 已恢复开放影像'}
    }
    const res=await fetch(base+item.file,{signal});
    if(!res.ok)throw Error('影像未下载');
    const bytes=await verified(res,{...item,path:item.file});
    return {blob:new Blob([bytes],{type:'image/webp'}),width:item.width,displayMetres:item.displayMetres,gsd:item.gsd,layer:key,date:item.date,credit:item.credit,notice,fused:site.city};
  } catch(e) {
    signal.throwIfAborted();
    return {notice:(e as Error).message+' · 回退至示意底图'};
  }
}
