import { readPackage, limit } from '../campaign/archive';
import { shelf, type Book } from '../campaign/session';
import { parseDocument } from '../campaign/scenario';
import type { CampaignPackage } from '../campaign/model';
import { create, restore, validateModel, type Experiment } from './session';
import { template } from './engine';

export type Saved={doc:Experiment;rain:string;when:string;selected:string;updated:number};

export function download(name:string, text:string) {
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;
  a.download=name;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}

export function vault<T>(operation:(s:IDBObjectStore)=>IDBRequest<T>,write=false):Promise<T> {
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('atlas-experiments',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('runs',{keyPath:'doc.id'});
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      try {
        const tx=db.transaction('runs',write?'readwrite':'readonly');
        const req=operation(tx.objectStore('runs'));
        tx.oncomplete=()=>resolve(req.result);
        tx.onabort=()=>reject(tx.error);
      } catch(e) {reject(e)}
      finally{db.close()}
    };
  });
}
export async function save(entry:Saved) {
  if(new TextEncoder().encode(JSON.stringify(entry.doc)).length>limit)throw Error('超出归档预算');
  await vault(s=>s.put(entry),true);
}
export const read=async(id:string)=>{
  const entry=await vault<Saved>(s=>s.get(id));
  if(!entry)throw Error('本机找不到该分支');
  return {...entry,doc:restore(entry.doc)};
};
export function fresh(doc:Experiment):Saved {
  const next=doc.model.orders.find(o=>o.field==='rain'&&o.step>doc.checkpoint.step);
  return {doc,rain:String(next?.value??4),when:String(next?.step??doc.checkpoint.step+1),
    selected:doc.model.nodes[0].id,updated:Date.now()};
}

function fromMap(pack:CampaignPackage,page=0) {
  const city=pack.cities?.find(c=>c.geography?.some(g=>g.kind==='building'));
  if(!city)throw Error('此战役没有逐栋轮廓。请补录地图或单独新建雾河城。');
  const model=template({...pack,cities:[city]});
  model.start=(pack.snapshots[page]??pack.snapshots[0]).date.slice(0,10);
  model.orders.push({id:'rain.12',step:12,target:'*',field:'rain',value:4});
  validateModel(model);
  return fresh(create(model));
}
export async function fog() {
  const response=await fetch('../city-template.json');
  if(!response.ok)throw Error('本机缺少雾河城模板');
  return fromMap(await response.json());
}
export async function initial() {
  const query=new URLSearchParams(location.search);
  const run=query.get('run'),book=query.get('book');
  if(run)return read(run);
  if(book) {
    const entry=await shelf<Book>(s=>s.get(book));
    if(!entry)throw Error('找不到源战役。请在原浏览器进入或导入原包。');
    if(!confirm('只复制地图几何和浏览日，使用新设的虚构连通、资源、天气和设备。原有战役、进度和待执行队列均保留在原包，是否创建独立实验？'))
      throw Error('已取消创建，原战役未改动');
    return fromMap(entry.pack,Number(query.get('page')));
  }
  return fog();
}
export async function importRun(file:File) {
  const raw=JSON.parse(await readPackage(file));
  if(raw?.schema==='atlas-run-v1') {
    const doc=restore(raw);
    if(await vault(s=>s.getKey(doc.id)).catch(()=>null)) doc.id=crypto.randomUUID();
    return fresh(doc);
  }
  const {pack}=parseDocument(raw);
  if(!confirm('这是旧战役或台账包。只复制现有轮廓，明确采用虚构初态和连通表。原始进度、队列请通过战役库读取。继续？'))
    throw Error('已取消，原存档保留。');
  return fromMap(pack);
}
