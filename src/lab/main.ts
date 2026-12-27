import 'maplibre-gl/dist/maplibre-gl.css';
import './lab.css';
import { roofMesh } from './roof';
import { globe } from './globe';
import { libre } from './libre';
import { sceneData, resolution, type Data, type Hooks, type Point, type Renderer, type Site, type View } from './scene';
import { installControl } from './cache';
import { aerial, defaults, flights, flightCity } from './surface';
import { shelf, type Book } from '../campaign/session';
import { hundredDays } from '../campaign/hundredDays';

const $ = <E extends HTMLElement=HTMLElement>(selector:string)=>document.querySelector<E>(selector)!;
const button=(selector:string)=>$<HTMLButtonElement>(selector);
const host=$('.lab-map'), main=$('main'), pins=$('.pins'), state=$('.lab-state');
const outline=document.querySelector<SVGPathElement>('.selection-outline path')!;
let outlined:Data['blocks'][number]|undefined;
const params=new URLSearchParams(location.search);
const day=params.get('date')??'2022-02-24';
const book=params.get('book');
const atlas=params.get('atlas')==='1';
const surface=$<HTMLSelectElement>('#surface');
const option=(id:string)=>$<HTMLInputElement>('#'+id);
const opts={...defaults};
if(atlas) {
  surface.value=opts.layer='photo';
  option('sky').checked=opts.sky=true;
  option('roam').checked=true;
}
for(const f of flights)surface.add(new Option('航拍 · '+f.label+'（距市中心 '+f.distanceKm+' km）',f.id));
const initial=params.get('layer')??'';
if(aerial.includes(initial)&&params.get('site')===flightCity(initial))surface.value=opts.layer=initial;
if(params.get('layer')==='buildings'){
  surface.value=opts.layer='buildings';
  option('shadows').checked=opts.shadows=true;
}
$('time').textContent=/^\d{4}-\d\d-\d\d$/.test(day)?day:'日期未指定';
let engine=params.get('engine')==='maplibre'?'maplibre':'cesium';
let renderer:Renderer|undefined, data:Data|undefined, controller:AbortController|undefined;
let route:Site[], selected='', records:{point:Point;name:string}[]=[];
let first=0,frames=0,previousTime=0,times:number[]=[];
let shown=true,tilted=true;
type Stop={id:string;engine:string;view:View;selected:string;focus?:boolean};
let current:Stop;
const trail:(Stop&{layer:string})[]=[];
const viewOf=(s:Site):View=>{
  const reference=atlas&&s.city&&(['photo','winter'].includes(opts.layer)||s.id!==flightCity(opts.layer)&&aerial.includes(opts.layer));
  const zoom=reference?Math.max(12.45,Math.min(14.2,12+Math.log2(host.clientWidth/460))):s.zoom;
  return {lon:s.lon,lat:s.lat,bearing:0,pitch:reference?12:s.pitch,zoom};
};
const aerialView=([lon,lat]:Point):View=>({lon,lat,zoom:18.25,pitch:12,bearing:0});
const site=(id:string)=>route.find(s=>s.id===id)!;
const position=()=>({...current,layer:opts.layer,view:renderer?.view()??current.view,selected});
const scanView:View={lon:0,lat:0,zoom:0,pitch:0,bearing:0};

function markers(){
  pins.replaceChildren();
  outlined=undefined;
  outline.removeAttribute('d');
  if(!data)return;
  const points:{point:Point;name:string;id?:string;target?:string;z?:number}[]=[];
  if(data.site.city){
    const blocks=data.blocks;
    const chosen=blocks.find(b=>b.id===selected)??blocks[0];
    if(selected)outlined=chosen;
    if(chosen)points.push({point:chosen.center,id:chosen.id,z:chosen.base+chosen.height,name:selected?'已选建筑':'点选建筑'});
  }else if(data.site.id==='world'||data.site.id==='east'){
    for(const s of route.slice(1))if(s.id!==data.site.id&&s.id!=='river')
      points.push({point:[s.lon,s.lat],name:s.label,target:s.id});
    points.unshift(...records);
  }else points.push({point:[data.site.lon,data.site.lat],name:data.site.label});
  for(const {point,name,target,id,z} of points){
    const pin=document.createElement('button');
    pin.className='pin'+(selected===id?' chosen':'');
    pin.textContent=name;
    pin.dataset.geo=JSON.stringify([...point,z??data.height(...point)??0]);
    if(target)pin.onclick=()=>go(target);
    else if(id){pin.dataset.pick=id;pin.onclick=()=>pick(id)}
    else {pin.tabIndex=-1;pin.style.pointerEvents='none'}
    pins.append(pin);
  }
  arrange();
}
function arrange(){
  if(!renderer)return;
  if(outlined){
    const z=outlined.base+(engine==='cesium'?(roofMesh(outlined)?.eaves??outlined.height):outlined.height);
    let path='';
    for(const ring of [outlined.ring,...outlined.holes??[]]){
      const points=ring.map(q=>renderer!.project(q,z));
      if(points.includes(undefined)){path='';break}
      path+='M'+points.join('L')+'Z';
    }
    outline.setAttribute('d',path);
  }
  if(!shown)return;
  const occupied:{x:number;y:number}[]=[];
  for(const el of pins.querySelectorAll<HTMLElement>('.pin')){
    const [lon,lat,z]=JSON.parse(el.dataset.geo!);
    const p=renderer.project([lon,lat],z);
    if(!p||(p[0]>host.clientWidth-175&&p[1]>host.clientHeight-64)||occupied.some(({x,y})=>Math.abs(x-p[0])<95&&Math.abs(y-p[1])<36)){
      el.hidden=true;continue;
    }
    const [x,y]=p;
    occupied.push({x,y});
    el.hidden=false;
    el.style.left=x+'px';el.style.top=y+'px';
  }
}
function pick(id:string,overlap:string[]=[]){
  const b=id?data?.blocks.find(b=>b.id===id):undefined;
  if(!b){
    if(!selected)return;
    selected='';
    renderer?.highlight('');
    $('.lab-picked').hidden=true;
    $('.overlap').hidden=true;
    markers();
    return;
  }
  selected=id;
  renderer?.highlight(id);
  $('.lab-picked').hidden=false;
  const basis=b.source==='height'?'OSM 标注':b.source==='levels'?b.levels+' 层推算':b.source?'类型估算':'示意';
  $('.lab-picked').textContent=b.id+' · 楼高 '+b.height+' 米（'+basis+'）'+(engine==='cesium'&&roofMesh(b)?(b.roof?' · 已标注屋型':' · 推定双坡顶'):'');
  const nearby=$<HTMLSelectElement>('.nearby');
  nearby.replaceChildren();
  const exact=overlap.length>1;
  $('.overlap span').textContent=exact?'此处重叠 '+overlap.length+' 栋，可切换编号':'附近建筑，可按编号核对遮挡或重叠对象';
  for(const other of data!.blocks){
    const meters=111320*Math.hypot((b.center[0]-other.center[0])*Math.cos(b.center[1]*Math.PI/180),b.center[1]-other.center[1]);
    if(exact?overlap.includes(other.id):meters<=100)nearby.add(new Option(other.id+' · '+other.height+' 米',other.id));
  }
  nearby.value=id;
  nearby.onchange=()=>pick(nearby.value,overlap);
  $('.overlap').hidden=nearby.options.length<2;
  markers();
}
function go(id:string){
  if(current&&id!==current.id)trail.push(position());
  const scan=id==='scan';
  void show({id,engine:scan?'cesium':engine,view:scan?scanView:viewOf(site(id)),selected:'',focus:true});
}
function reset(){
  if(current.id==='scan')return;
  selected='';
  renderer?.highlight('');
  $('.lab-picked').hidden=true;
  $('.overlap').hidden=true;
  current.view=data?.overlay?.focus?aerialView(data.overlay.focus):viewOf(site(current.id));
  tilted=current.view.pitch>0;
  button('.tilt').textContent=tilted?'俯视':'倾斜';
  renderer?.set(current.view);
  markers();
}
function measure(){
  const sorted=[...times].sort((a,b)=>a-b);
  const canvas=host.querySelector('canvas');
  return {first,frames,intervalP95:sorted[Math.floor(sorted.length*.95)]??0,
    canvas:canvas?[canvas.width,canvas.height]:null,buildings:data?.blocks.length??0,
    camera:renderer?.view(),source:data?.source,selected,grid:data?.site.grid,
    streets:!!data?.street,overlay:data?.overlay?.key,terrain:data?.planet?'etopo':data?.pixelSize===512?'glo30':'base'};
}
let roamTimer=0, gesture=false;
function roam(){
  if(!data||!renderer||!gesture||!option('roam').checked||main.dataset.status!=='ready')return;
  gesture=false;
  const view=renderer.view();
  const {lon,lat,zoom}=view;
  const covers=(s:Site)=>{
    if(!s.grid)return true;
    const [z,x,y,n]=s.grid;
    const u=(lon+180)/360*2**z, v=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z;
    return u>=x&&u<x+n&&v>=y&&v<y+n;
  };
  const target=(zoom>=10.5&&route.find(s=>s.city&&covers(s)))||
    (zoom>=8.5&&covers(site('mountain'))&&site('mountain'))||
    (zoom>=5.4&&covers(site('east'))&&site('east'))||site('world');
  if(target.id===current.id || (data.site.city&&covers(data.site)&&zoom>9.9))return;
  trail.push(position());
  void show({id:target.id,view,engine,selected:''});
}
for(const event of ['wheel','pointermove','touchmove'])host.addEventListener(event,e=>{
  if(e instanceof PointerEvent&&!e.buttons)return;
  gesture=true;clearTimeout(roamTimer);roamTimer=window.setTimeout(roam,360);
},{passive:true});
function frame(){
  const now=performance.now();
  if(previousTime&&now-previousTime<500)times.push(now-previousTime);
  previousTime=now;
  frames++;
  arrange();
}
async function show(next:Stop,warning=''){
  gesture=false;
  controller?.abort();
  renderer?.destroy();renderer=undefined;
  data?.dispose();data=undefined;
  host.replaceChildren();pins.replaceChildren();
  outlined=undefined;
  outline.removeAttribute('d');
  controller=new AbortController();
  const {signal}=controller;
  current=next;engine=next.engine;selected=next.selected;
  const {id,view}=next, scan=id==='scan', info=site(id);
  const start=performance.now();
  frames=first=previousTime=0;times=[];
  Object.assign(main.dataset,{scene:id,engine,status:'loading'});
  $('small').textContent=scan?'3D TILES':String(route.indexOf(info)+1).padStart(2,'0')+' / 08';
  $('h2').textContent=scan?'岩壁扫描':info.label;
  state.textContent='载入中…';
  $('.lab-picked').hidden=true;
  $('.overlap').hidden=true;
  $('.stats').textContent='';
  $('.detail').textContent=scan?'独立扫描模型 · 无实地定位':'';
  $('.origin').textContent=scan?'Poly Haven · Rock Face 02 · CC0':info.source+' · '+info.rights;
  $('.region-size').textContent=scan?'':info.label+' · 基础分片 '+(info.size/1048576).toFixed(2)+' MiB · '+info.sha256.slice(0,12)+' · '+info.source;
  surface.disabled=scan;
  surface.options[0].textContent=info?.city?'历史地图 · 示意建筑':'地形晕渲';
  surface.options[1].textContent=id==='world'?'卫星参考 · 全球七月':id==='east'?'卫星参考 · 2004':'卫星参考 · 2023';
  surface.options[2].hidden=id!=='world';
  surface.options[3].hidden=!info?.city;
  for(const item of Array.from(surface.options).slice(4))item.hidden=id!==flightCity(item.value);
  if(id!==flightCity(opts.layer)&&aerial.includes(opts.layer))opts.layer='photo';
  button('.periphery').hidden=button('.fringe').hidden=true;
  surface.value=opts.layer==='winter'&&id!=='world'?'photo':opts.layer==='buildings'&&!info?.city?'history':opts.layer;
  button('.city-layer').hidden=!info?.city||surface.value==='buildings';
  button('.lab-back').disabled=!trail.length;
  tilted=view.pitch>0;
  button('.tilt').disabled=scan||!info.grid;
  button('.tilt').textContent=tilted?'俯视':'倾斜';
  button('.reset').disabled=scan;
  for(const el of document.querySelectorAll<HTMLButtonElement>('[data-renderer]')){
    el.setAttribute('aria-pressed',String(el.dataset.renderer===engine));
    el.disabled=scan&&el.dataset.renderer==='maplibre';
  }
  for(const el of document.querySelectorAll('.lab-route button'))el.setAttribute('aria-current',String((el as HTMLElement).dataset.id===id));
  let error='';
  const hooks:Hooks={frame,pick,warn:()=>{
    if(signal.aborted)return;
    warning='部分高清分片不可用，缺口显示基础图层';
    state.textContent=warning;
  },fail:message=>{if(!signal.aborted){error=message;state.textContent=message}}};
  try{
    if(!scan){
      const loaded=await sceneData(info,signal,{...opts});
      if(signal.aborted){loaded.dispose();return}
      data=loaded;
      const source=id==='world'&&engine==='maplibre'?'全球晕渲概览':data.planet?'NOAA ETOPO 2022':data.pixelSize===512?'Copernicus GLO-30 · 约 30 m':info.grid?'高程 z'+info.grid[0]+' · 约 '+Math.round(resolution({...view,zoom:info.grid[0]-1}))+' 米/像素':'现代地理概览';
      if(data.planet||data.pixelSize===512)$('.region-size').textContent+=' · '+source;
      const detail=data.overlay;
      if(detail?.focus){
        if(next.focus)Object.assign(view,aerialView(detail.focus));
        next.focus=false;
        $('.origin').textContent=detail.credit+' · 范围外 '+data.photo!.credit+' '+data.photo!.date;
        const flight=flights.find(f=>f.id===detail.key);
        if(flight)$('h2').textContent=flight.label;
        $('.detail').textContent='局部航拍 · '+detail.date+' · 源 '+Math.round(detail.gsd*100)+' cm · 显示约 '+Math.round(detail.displayMetres*100)+' cm/像素';
      }else if(data.photo){
        $('.origin').textContent=data.photo.credit;
        const image=detail??data.photo;
        const scale=data.photo.layer==='proxy'?'源分辨率待核':'源 '+image.gsd+' m · 显示约 '+Math.round(image.displayMetres??10)+' m/像素';
        $('.detail').textContent=('fused' in data.photo&&data.photo.fused?'多日期融合 · 主景 ':'现代参考 · ')+data.photo.date+(id==='world'?(engine==='cesium'?' · '+(opts.quality==='low'?'概览':'最高 500 m')+' · '+source:' · 全球概览'):' · '+scale+(info.city?' · 隐藏历史楼体':data.pixelSize===512?' · GLO-30':''));
      }else if(data.detailed){
        button('.periphery').hidden=!data.periphery;
        button('.fringe').hidden=!data.fringe;
        $('.detail').textContent='2022-01-01 · '+data.blocks.length.toLocaleString('zh-CN')+' 个轮廓 · 楼高含估算';
        $('.origin').textContent='© OpenStreetMap contributors · ODbL · Mapzen';
      }else{
        $('.detail').textContent=source+(info.city?' · '+info.blocks+' 栋示意建筑':'')+' · '+data.source;
      }
      warning=[warning,data.notice].filter(Boolean).join(' · ');
    }
    const api=engine==='cesium'?await globe(host,data,view,hooks,signal):libre(host,data!,view,hooks);
    if(signal.aborted){api.destroy();return}
    renderer=api;
    let stable=0;
    while(stable<4){
      await new Promise(requestAnimationFrame);
      signal.throwIfAborted();
      if(error)throw Error(error);
      if(performance.now()-start>20000)throw Error('地图载入超时');
      stable=api.loaded()&&frames>0?stable+1:0;
    }
    main.dataset.layer=data?.overlay?.focus?data.overlay.key:data?.photo?.layer??(scan?'scan':data?.detailed?'buildings':'history');
    first=Math.round(performance.now()-start);
    if(selected)pick(selected);else markers();
    main.dataset.status='ready';
    state.textContent=warning;
    $('.stats').textContent=(engine==='cesium'?'CesiumJS':'MapLibre')+' · '+first+' ms';
  }catch(e){
    if(signal.aborted)return;
    const reason=e instanceof Error?e.message:'资源不可用';
    if(!scan&&!data&&id!=='world'){
      const parent=site(id==='east'?'world':'east');
      void show({id:parent.id,engine,view:viewOf(parent),selected:''},info.label+'分片不可用，已退回'+parent.label+'。重选可重试。');
    }else if(engine==='cesium'&&!scan&&data){
      void show({...next,engine:'maplibre'},'已切换轻量地图 · '+reason);
    }else{
      state.textContent='无法打开 · '+reason+'。可返回或重新选择样区。';
      main.dataset.status='failed';
    }
  }
}

async function start(){
  const catalog=await (await fetch('../m3/manifest.json')).json();
  route=catalog.scenes;
  if(book&&book!=='eastern'){
    const pack=book==='waterloo'?hundredDays:(await shelf<Book|undefined>(s=>s.get(book)).catch(()=>undefined))?.pack;
    const stage=pack?.snapshots.filter(s=>s.date.slice(0,10)<=day).at(-1);
    records=stage?.strongpoints.map(p=>({point:[p.lon,p.lat],name:p.name}))??[];
  }
  for(const s of route){
    const el=document.createElement('button');
    el.textContent=s.label;el.dataset.id=s.id;el.onclick=()=>go(s.id);
    $('.lab-route').append(el);
  }
  $('.lab-notice').textContent='基础样区 '+catalog.version+' · '+(route.reduce((a,s)=>a+s.size,0)/1048576).toFixed(2)+' MiB';
  installControl(button('.lab-download'),$('.lab-notice'),button('#manage-cache'));
  for(const el of document.querySelectorAll<HTMLButtonElement>('[data-renderer]')){
    el.onclick=()=>{if(el.dataset.renderer!==engine)void show({...position(),engine:el.dataset.renderer!})};
  }
  button('.lab-scan').onclick=()=>go('scan');
  button('.reset').onclick=reset;
  button('.lab-back').onclick=()=>{const back=trail.pop();if(back){opts.layer=back.layer;void show(back)}};
  button('.tilt').onclick=()=>{
    tilted=!tilted;
    if(renderer)renderer.set({...renderer.view(),pitch:tilted?45:0});
    button('.tilt').textContent=tilted?'俯视':'倾斜';
  };
  button('.labels').onclick=()=>{
    shown=!shown;pins.hidden=!shown;
    button('.labels').setAttribute('aria-pressed',String(shown));arrange();
  };
  Object.assign(window,{labMeasure:measure});
  if(params.get('measure')==='1') Object.assign(window,{
    labProbe(action:string,options:Partial<View>&{z?:number;point?:Point}){
      if(action==='frames')return frames;
      if(!data||!renderer)return;
      const {site,blocks,height}=data;
      if(action==='loaded')return renderer.loaded();
      if(action==='pick')return renderer.pick(options.point!);
      if(action==='project')return renderer.project([options.lon!,options.lat!],options.z!);
      if(action==='height')return height(options.lon!,options.lat!);
      if(action==='fine')return data.planet?.detail(options.lon!,options.lat!);
      if(action==='set')return renderer.set({...viewOf(site),...options});
      const screen:Point[]=[], misses:string[]=[], nativeMisses:string[]=[];
      const observations:{target:string;id:string;native?:string;overlap:string[]}[]=[];
      for(let i=-5;i<=5;i++)for(let j=-5;j<=5;j++){
        const p:Point=[site.lon+.001*i,site.lat+.0007*j];
        const pt=renderer.project(p,height(...p)!);
        if(pt)screen.push(pt);
      }
      let hits=0;
      for(const block of blocks){
        const pt=renderer.project(block.center,block.base+block.height);
        if(!pt||pt[0]<10||pt[1]<10||pt[0]>host.clientWidth-10||pt[1]>host.clientHeight-10)continue;
        const {id,native,overlap}=renderer.pick(pt);
        if(data.detailed)observations.push({target:block.id,id,native,overlap});
        if(native!==block.id)nativeMisses.push(block.id+' → '+(native??'未命中'));
        if(id===block.id)hits++;
        else misses.push(block.id+' → '+(id||'未命中'));
        if(misses.length+hits===40)break;
      }
      const count=hits+misses.length;
      return {screen,hits,count,misses,nativeHits:count-nativeMisses.length,nativeMisses,observations};
    },
  });
  const redraw=()=>{
    if(!current||current.id==='scan')return;
    const changed=opts.layer!==surface.value;
    opts.layer=surface.value;
    opts.quality=option('quality').value;
    opts.provider=option('provider').value;
    opts.hour=Number(option('hour').value);
    for(const key of ['lighting','shadows','sky'] as const)opts[key]=option(key).checked;
    const next=position();
    if(changed){
      next.selected='';
      next.focus=aerial.includes(opts.layer);
      if(site(next.id).city&&(opts.layer==='buildings'||opts.layer==='photo'||aerial.includes(opts.layer)))next.view=viewOf(site(next.id));
    }
    void show(next);
  };
  for(const key of ['surface','quality','provider','hour','lighting','shadows','sky']) option(key).onchange=redraw;
  for(const key of ['periphery','fringe'] as const)button('.'+key).onclick=()=>{
    if(!data?.[key]||!renderer)return;
    trail.push(position());
    pick('');
    const [lon,lat]=data[key];
    renderer.set({...renderer.view(),lon,lat,zoom:16,pitch:46});
    tilted=true;
    button('.tilt').textContent='俯视';
    button('.lab-back').disabled=false;
  };
  button('.city-layer').onclick=()=>{
    surface.value='buildings';
    option('shadows').checked=true;
    redraw();
  };
  const startId=params.get('site');
  go(startId&&site(startId)?startId:'world');
}
void start().catch(e=>{state.textContent='无法载入试验清单 · '+e.message});
