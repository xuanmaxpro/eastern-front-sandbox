// Road widths are cartographic. Full districts align with the original elevation grid.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const root='public/atlas/streets/';
fs.mkdirSync(root,{recursive:true});
const read=name=>JSON.parse(fs.readFileSync('data/'+name+'.json'));
const bounds={};
const full=process.argv.includes('--full');
const tileSize=2048,n=8,size=full?n*tileSize:4096,radius=2560,rad=Math.PI/180;
const merc=lat=>Math.asinh(Math.tan(lat*rad))/rad;
const latitude=v=>Math.atan(Math.sinh(v*rad))/rad;
for(const [id,{center:[lon,lat]}] of Object.entries(read('buildings/manifest').cities)){
  const box=full?read('expansion/manifest').cities[id].bbox:null;
  const span=box?(box[2]-box[0])/2:radius/(111320*Math.cos(lat*rad));
  const x0=box?box[0]:lon-span, y0=box?merc(box[3]):merc(lat)+span;
  const k=size/(2*span);
  const xy=([x,y])=>((x-x0)*k).toFixed(1)+','+((y0-merc(y))*k).toFixed(1);
  const line=points=>'M'+points.map(xy).join('L');
  const layers={};
  for(const {kind,points} of read((full?'districts/':'streets/')+id)){
    const water=kind==='water'&&points[0].join()!==points.at(-1).join();
    (layers[water?'stream':kind]??=[]).push(line(points));
  }
  const buildings=read('buildings/'+id);
  if(full)for(const b of read('expansion/'+id))buildings.push(b);
  layers.base=buildings.map(b=>[b.ring,...b.holes??[]].map(line).join(''));
  assert.ok(layers.street?.length&&layers.base.length);
  const svg=['<svg xmlns="http://www.w3.org/2000/svg" width="'+size+'" height="'+size+'" stroke-linecap="round" stroke-linejoin="round">',
    '<rect width="100%" height="100%" fill="#738372"/>'];
  function draw(kind,fill,stroke='none',width=0,style=''){
    const paths=layers[kind];
    if(!paths)return;
    const batch=full?10000:paths.length;
    for(let i=0;i<paths.length;i+=batch)
      svg.push(`<path fill="${fill}" stroke="${stroke}" stroke-width="${full?width*1.25*k/(111320*Math.cos(lat*rad)):width}" ${style} d="${paths.slice(i,i+batch).join('')}"/>`);
  }
  draw('green','#476b50');
  draw('paved','#a39e8e');
  draw('water','#365f70');
  draw('stream','none','#365f70',2);
  draw('path','none','#b1ad97',1.45,'opacity=".74"');
  const roads=[['service',3.2],['street',6],['main',11]];
  for(const [kind,w] of roads)draw(kind,'none','#b6b4a6',w+2.2);
  for(const [kind,w] of roads)draw(kind,'none','#555d5e',w);
  if(full){
    draw('main','none','#939796',10);
    draw('main','none','#545b5c',9.4);
    draw('street','none','#c4bca6',.22,'stroke-dasharray="4 7" opacity=".60"');
  }
  draw('main','none','#d6caaa',full?.34:.8,'stroke-dasharray="4 5"');
  draw('rail','none','#4b4945',2);
  draw('rail','none','#beb6a5',1,'stroke-dasharray="3 3"');
  draw('base','#354539','#24312b',5,'opacity=".19" fill-rule="evenodd"');
  draw('base','#47544c','#313d39',2,'opacity=".34" fill-rule="evenodd"');
  svg.push('</svg>');
  const {data,info}=await sharp(Buffer.from(svg.join('')),{limitInputPixels:size**2}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  let seed=11;
  // Vary mapped park and garden cover without placing invented tree objects.
  const patches=new Uint8Array(512*512);
  for(let i=0;i<patches.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    patches[i]=seed>>>24;
  }
  seed=11;
  for(let y=0,i=0;y<size;y++)for(let x=0;x<size;x++,i+=4){
    // Dither the ground and blend the survey boundary into the existing regional layer.
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const green=data[i+1]-data[i]>25;
    let noise=((seed>>>24)/255-.5)*(green?29:11);
    if(green&&full){
      const u=x/9,v=y/9,l=Math.floor(u),t=Math.floor(v),a=u-l,b=v-t;
      const i=(l%511)+(t%511)*512;
      const patch=(1-b)*((1-a)*patches[i]+a*patches[i+1])+b*((1-a)*patches[i+512]+a*patches[i+513]);
      noise+=(patch-128)*.30;
    }
    for(let c=0;c<3;c++)data[i+c]+=noise;
    if(!full)data[i+3]=Math.min(255,Math.min(x,y,size-1-x,size-1-y)*2);
  }
  const file=id+'.webp';
  const bytes=await sharp(data,{raw:info,limitInputPixels:size**2}).resize(4096).webp({quality:90,effort:3}).toBuffer();
  if(full){
    const base='data/sharp/'+id+'/',tiles=[];
    fs.mkdirSync(base,{recursive:true});
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const file=x+'-'+y+'.webp';
      const tile=await sharp(data,{raw:info,limitInputPixels:size**2}).extract({left:x*tileSize,top:y*tileSize,width:tileSize,height:tileSize})
        .webp({quality:94,effort:2}).toBuffer();
      fs.writeFileSync(base+file,tile);
      tiles.push({x,y,file,size:tile.length,sha256:createHash('sha256').update(tile).digest('hex')});
    }
    const meta={n,tileSize,width:size,grid:read('expansion/manifest').cities[id].grid,tiles,
      displayMetres:2*span*111320*Math.cos(lat*rad)/size,date:'2022-01-01',credit:'© OpenStreetMap contributors · ODbL'};
    fs.writeFileSync(base+'metadata.json',JSON.stringify(meta,null,2)+'\n');
  }
  fs.writeFileSync(root+file,bytes);
  bounds[id]={path:file,width:4096,west:x0,east:x0+2*span,north:latitude(y0),south:latitude(y0-2*span),
    size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
  console.log(id,bytes.length);
}
fs.writeFileSync(root+'manifest.json',JSON.stringify(bounds,null,2)+'\n');
