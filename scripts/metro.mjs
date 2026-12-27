// Project once and render cropped SVG batches with a shared pixel origin.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import {overviews} from './overviews.mjs';

const read=file=>JSON.parse(fs.readFileSync(file+'.json'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const cities=read('data/suburbs/manifest').cities;
const folder='public/atlas/streets/';
const tileSize=2048,n=16,width=n*tileSize;
sharp.cache(false);
for(const id of process.argv.slice(2).length?process.argv.slice(2):Object.keys(cities)){
  const {grid,bbox:[west,south,east,north],tiles:parts}=cities[id];
  const k=width/(east-west),rad=Math.PI/180;
  const merc=lat=>Math.asinh(Math.tan(lat*rad))/rad;
  const mpp=111320*Math.cos((north+south)*rad/2)/k;
  const batch=Array.from({length:n*n},()=>({}));
  function add(kind,points,holes=[]){
    let l=n,r=-1,t=n,b=-1;
    const path=[points,...holes].map(ring=>'M'+ring.map(([lon,lat])=>{
      const x=(lon-west)*k,y=(merc(north)-merc(lat))*k;
      l=Math.min(l,Math.floor((x-16)/tileSize));r=Math.max(r,Math.floor((x+16)/tileSize));
      t=Math.min(t,Math.floor((y-16)/tileSize));b=Math.max(b,Math.floor((y+16)/tileSize));
      return x.toFixed(2)+','+y.toFixed(2);
    }).join('L')).join('');
    for(let y=Math.max(0,t);y<=Math.min(n-1,b);y++)for(let x=Math.max(0,l);x<=Math.min(n-1,r);x++)
      (batch[y*n+x][kind]??=[]).push(path);
  }
  const audit=read('data/cartography/'+id+'-audit');
  const roads=fs.readFileSync('data/cartography/'+id+'.json');
  assert.equal(audit.sha256,sha(roads));
  for(const {kind,points} of JSON.parse(roads))
    add(kind==='water'&&points[0].join()!==points.at(-1).join()?'stream':kind,points);
  let blocks=0;
  for(const file of ['data/buildings/'+id,'data/expansion/'+id,...parts.map(p=>'data/suburbs/'+p.file.slice(0,-5))])
    for(const b of read(file)){add('base',b.ring,b.holes);blocks++}
  assert.equal(blocks,audit.buildings);
  const root='data/sharp/'+id+'/';
  async function render(layers,index){
    const x=index%n,y=Math.floor(index/n),file=x+'-'+y+'.webp';
    const svg=['<svg xmlns="http://www.w3.org/2000/svg" width="2048" height="2048" stroke-linecap="round" stroke-linejoin="round">',
      '<rect width="100%" height="100%" fill="#78876e"/>','<g transform="translate(-'+x*tileSize+' -'+y*tileSize+')">'];
    function draw(kind,fill,stroke='none',diam=0,style=''){
      const shapes=layers[kind]??[];
      for(let i=0;i<shapes.length;i+=200)svg.push(`<path fill="${fill}" stroke="${stroke}" stroke-width="${diam/mpp}" ${style} d="${shapes.slice(i,i+200).join('')}"/>`);
    }
    draw('urban','#858878');
    draw('industry','#968f80');
    draw('green','#486d51');
    draw('paved','#a39e8e');
    draw('water','#365f70');
    draw('stream','none','#365f70',2.5);
    draw('path','none','#b6ae97',1.65,'opacity=".74"');
    const lanes=[['service',3.6],['street',6],['main',11]];
    for(const [kind,w] of lanes)draw(kind,'none','#b4b1a3',w+2);
    for(const [kind,w] of lanes)draw(kind,'none','#596061',w);
    draw('main','none','#a3a49f',10);
    draw('main','none','#53595b',9.55);
    draw('street','none','#cec8b0',.27,'stroke-dasharray="4 7" opacity=".67"');
    draw('main','none','#e3d4b0',.37,'stroke-dasharray="4 5"');
    draw('rail','none','#494747',2.2);
    draw('rail','none','#bfb7a5',1,'stroke-dasharray="3 3"');
    // Draw after all road casings. The opaque apron excludes paint even on a near miss.
    draw('base','none','#233329',5,'opacity=".27"');
    draw('base','#5c6359','#494f45',1.45,'fill-rule="evenodd"');
    const {data,info}=await sharp(Buffer.from(svg.join('')+'</g></svg>')).removeAlpha().raw().toBuffer({resolveWithObject:true});
    let seed=index+11;
    for(let i=0;i<data.length;i+=3){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const noise=((seed>>>24)/255-.5)*(data[i+1]-data[i]>25?24:8);
      for(let c=0;c<3;c++)data[i+c]+=noise;
    }
    const bytes=await sharp(data,{raw:info}).webp({quality:93,effort:1}).toBuffer();
    assert.ok(bytes.length<16*1024*1024);
    fs.writeFileSync(root+file,bytes);
    return {x,y,file,size:bytes.length,sha256:sha(bytes)};
  }
  const tiles=[];
  for(let i=0;i<batch.length;i+=4){
    tiles.push(...await Promise.all(batch.slice(i,i+4).map((item,j)=>render(item,i+j))));
    if(tiles.length%32===0)console.log(id,tiles.length,new Date().toISOString());
  }
  const meta={n,tileSize,width,grid,tiles,displayMetres:mpp,date:'2022-01-01',credit:'© OpenStreetMap contributors · ODbL'};
  fs.writeFileSync(root+'metadata.json',JSON.stringify(meta,null,2)+'\n');
  await overviews(id);
  const plate=await sharp({create:{width:4096,height:4096,channels:3,background:'#78876e'}})
    .composite([0,1,2,3].map(i=>({input:root+'1/'+(i%2)+'-'+(i>>1)+'.webp',left:(i%2)*tileSize,top:(i>>1)*tileSize})))
    .webp({quality:92}).toBuffer();
  fs.writeFileSync(folder+id+'.webp',plate);
  const index=read(folder+'manifest');
  index[id]={path:id+'.webp',width:4096,west,south,east,north,size:plate.length,sha256:sha(plate)};
  fs.writeFileSync(folder+'manifest.json',JSON.stringify(index,null,2)+'\n');
}
