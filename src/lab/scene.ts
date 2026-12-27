import { earth, mountain } from './relief';
import { decode } from '../map/elevation';
import { gunzipSync, unzipSync, strFromU8 } from 'fflate';
import { verified, region, type Part } from './cache';
import { aerial, flights, sheet, streets, surface, type Options, type Source } from './surface';

export type Point = [number, number];
export type View = {lon:number;lat:number;zoom:number;pitch:number;bearing:number};
export type Site = Part & Omit<View,'bearing'> & {
  id:string; label:string; grid:[number,number,number,number]|null; source:string; rights:string;
  city:boolean; width:number; blocks:number;
};
export type Block = { id:string; center:Point; height:number; base:number; ring:Point[]; holes?:Point[][];
  source?:'height'|'levels'|'estimate'; levels?:number|null; kind?:string; roof?:string; roofHeight?:number; wallColor?:string; roofColor?:string };
export type Hooks = { frame:()=>void; pick:(id:string,overlap?:string[])=>void; fail:(reason:string)=>void; warn:()=>void };
export type Renderer = {
  destroy:()=>void;
  project:(p:Point,h:number)=>Point|undefined;
  view:()=>View;
  set:(v:View)=>void;
  pick:(p:Point)=>{id:string;native:string|undefined;overlap:string[]};
  highlight:(id:string)=>void;
  loaded:()=>boolean;
};
const toY = (lat:number) => (1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2;
export const latitude = (y:number) => Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI;
export const resolution = (v:View) => 40075016.686*Math.cos(v.lat*Math.PI/180)/(512*2**v.zoom);
export type Data = Awaited<ReturnType<typeof sceneData>>;

export async function sceneData(site:Site,signal:AbortSignal,options:Options) {
  const {bytes,source}=await region(site,signal);
  const files=unzipSync(new Uint8Array(bytes));
  let blocks:Block[]=JSON.parse(strFromU8(files['blocks.json']));
  const coreGrid=site.grid;
  const flight=flights.find(f=>f.id===options.layer&&f.city===site.id);
  const outer=site.city&&options.layer==='buildings';
  let pixelSize=256,warning='';
  let suburbs:Block[]=[],fringe:Point|undefined,backdrop:Source|undefined;
  if(outer||flight){
    try{
      const root='../atlas/suburbs/';
      const areas=await (await fetch(root+'manifest.json',{signal})).json();
      const area:Part&{grid:NonNullable<Site['grid']>;photo:Source;count:number;focus:string}=areas[flight?.id??site.id];
      const [z,x,y,n]=area.grid;
      if(z!==12||![x,y].every(Number.isInteger)||n!==(outer?4:2)||
        area.path!==(outer?site.id:x+'-'+y)+'.pack'||
        outer&&(x!==coreGrid![1]-1||y!==coreGrid![2]-1))throw Error('地形分区不匹配');
      const extra=unzipSync(new Uint8Array(await verified(await fetch(root+area.path,{signal}),area)));
      if(outer){
        const rows:Block[]=JSON.parse(strFromU8(gunzipSync(extra['outer.gz'])));
        if(rows.length!==area.count)throw Error('郊区轮廓数量不符');
        suburbs=rows;
        fringe=rows.find(b=>b.id===area.focus)?.center;
      }else{
        if(!area.photo||!extra['photo.webp'])throw Error('缺少航拍区底图');
        backdrop=area.photo;
      }
      Object.assign(files,extra);
      site={...site,grid:area.grid};
    }catch{
      signal.throwIfAborted();
      warning=outer?'郊区数据校验失败，已保留原城区':'航拍区底图不可用，已恢复城区卫星图';
    }
  }
  const [z,x,y,n]=site.grid ?? [0,0,0,1];
  let planet:Awaited<ReturnType<typeof earth>>|undefined;
  if(options.quality!=='low'){
    try{
      if(site.id==='mountain'){
        const tiles=unzipSync(new Uint8Array(await mountain(signal)));
        Object.assign(files,tiles);
        pixelSize=512;
      }
      if(site.id==='world')planet=await earth(signal);
    }catch{
      signal.throwIfAborted();
      warning='高分辨率地形不可用，已恢复基础高程';
    }
  }
  const width=n*pixelSize;
  const field=new Float32Array(planet?0:width*width);
  if(z&&!planet){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=pixelSize;
    const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const key=[z,x+i,y+j].join('/')+'.png';
      const bitmap=await createImageBitmap(new Blob([new Uint8Array(files[key])]),{colorSpaceConversion:'none'});
      ctx.drawImage(bitmap,0,0);
      const pixels=ctx.getImageData(0,0,pixelSize,pixelSize).data;
      for(let v=0,k=0;v<pixelSize;v++)for(let u=0;u<pixelSize;u++,k+=4)
        field[(j*pixelSize+v)*width+i*pixelSize+u]=decode(pixels[k],pixels[k+1],pixels[k+2]);
      bitmap.close();
      signal.throwIfAborted();
    }
  }
  function height(lon:number,lat:number) {
    if(planet)return planet.height(lon,lat);
    if(!z||Math.abs(lat)>=90)return undefined;
    const px=((lon+180)/360*2**z-x)*pixelSize-.5, v=(toY(lat)*2**z-y)*pixelSize-.5;
    const world=site.id==='world';
    if(v<-.5||v>width-.5||(!world&&(px<-.5||px>width-.5)))return undefined;
    // The last sample is a valid pixel centre. Keep the outer half-pixel constant.
    const clamp=(p:number)=>Math.max(0,Math.min(width-1,p));
    const u=world?(px+width)%width:clamp(px),t=clamp(v);
    const row=Math.min(width-2,Math.floor(t)),col=Math.floor(u);
    const i=row*width+col,j=row*width+(world?(col+1)%width:Math.min(width-1,col+1));
    const a=u-col,b=t-row;
    return (1-b)*((1-a)*field[i]+a*field[j])+b*((1-a)*field[i+width]+a*field[j+width]);
  }
  const west=x/2**z*360-180, east=(x+n)/2**z*360-180;
  const north=latitude(y/2**z), south=latitude((y+n)/2**z);
  let detailed=false,periphery:Point|undefined;
  if(site.city&&options.layer==='buildings'){
    try{
      const base='../atlas/buildings/';
      const info=(await (await fetch(base+'manifest.json',{signal})).json()).cities[site.id];
      const path=site.id+'.json';
      const bytes=await verified(await fetch(base+path,{signal}),{path,sha256:info.sha256,size:info.bytes});
      const city:Block[]=JSON.parse(strFromU8(new Uint8Array(bytes)));
      if(!city.length||city.length!==info.count)throw Error('楼体数量不符');
      try{
        const part=(await (await fetch(base+'districts.json',{signal})).json())[site.id];
        if(part.path!==site.id+'.pack'||part.original!==info.sha256||JSON.stringify(part.grid)!==JSON.stringify(coreGrid))
          throw Error('扩展分片不匹配');
        const data=await verified(await fetch(base+part.path,{signal}),part);
        const extra:{blocks:Block[];style:Record<string,Partial<Block>>}=JSON.parse(strFromU8(gunzipSync(new Uint8Array(data))));
        if(extra.blocks.length!==part.count||extra.blocks.some(b=>height(...b.center)===undefined))throw Error('扩展区域无效');
        for(const b of city)Object.assign(b,extra.style[b.id]);
        periphery=extra.blocks.find(b=>b.id===part.focus)?.center;
        for(const b of extra.blocks)city.push(b);
        for(const b of suburbs)city.push(b);
      }catch{
        signal.throwIfAborted();
        warning='扩展建筑未能通过校验，保留中心区楼体';
      }
      for(const b of city){
        const ground=height(...b.center);
        if(ground===undefined)throw Error('轮廓超出地形边界');
        b.base=ground;
      }
      blocks=city;
      detailed=true;
    }catch{
      signal.throwIfAborted();
      warning='详细建筑未能通过校验，已恢复示意楼体';
    }
  }
  const ground=detailed?await streets(site.id,signal).catch(()=>{
    signal.throwIfAborted();
    warning=[warning,'街巷概览不可用，缺口显示基础道路'].filter(Boolean).join(' · ');
  }):undefined;
  const layer=backdrop?{...backdrop,blob:new Blob([new Uint8Array(files['photo.webp'])],{type:'image/webp'}),layer:options.layer,notice:''}
    :await surface(site,options,signal);
  const photo=layer?.blob?layer:undefined;
  const key=photo&&aerial.includes(options.layer)&&(!flight||backdrop)?options.layer:
    options.quality!=='low'&&(detailed||photo&&site.id==='mountain')?site.id:'';
  const detail=key?await sheet(site,key,signal).catch(()=>{
    signal.throwIfAborted();
    warning=[warning,'高清分片不可用，保留基础图层'].filter(Boolean).join(' · ');
  }):undefined;
  const overlay=detail&&{...detail,...detail.focus?{}:{west,east,north,south}};
  const street=ground&&{...ground,texture:URL.createObjectURL(ground.blob)};
  const texture=URL.createObjectURL(photo?.blob??new Blob([new Uint8Array(files['map.webp'])],{type:'image/webp'}));
  const dispose=()=>{
    URL.revokeObjectURL(texture);
    if(street)URL.revokeObjectURL(street.texture);
  };
  const [cz,cx,cy,cn]=outer&&coreGrid?coreGrid:[z,x,y,n];
  const base={texture,west:cx/2**cz*360-180,east:(cx+cn)/2**cz*360-180,north:latitude(cy/2**cz),south:latitude((cy+cn)/2**cz)};
  return {site,source,base,fringe:periphery&&fringe,blocks:photo?[]:blocks,files,west,east,north,south,height,dispose,
    photo,street,overlay,periphery,detailed,pixelSize,planet,notice:[warning,layer?.notice].filter(Boolean).join(' · '),options};
}
