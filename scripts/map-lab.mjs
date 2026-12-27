// Fixed camera targets, XYZ Terrarium samples and a shared Web Mercator colour plate.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { zipSync, strToU8 } from 'fflate';
import { bbox, booleanPointInPolygon, pointOnFeature, polygon } from '@turf/turf';

fs.cpSync('data/buildings','public/atlas/buildings',{recursive:true});
fs.cpSync('data/regions','public/atlas/regions',{recursive:true});

const output = 'public/m3/';
fs.mkdirSync(output, { recursive: true });
for (const part of ['Assets','Workers','ThirdParty','Widgets','Cesium.js'])
  fs.cpSync('node_modules/cesium/Build/Cesium/'+part, 'public/cesium/'+part, {recursive:true, force:true});
for (const name of ['LICENSE.md','ThirdParty.json'])
  fs.copyFileSync('node_modules/cesium/'+name,'public/cesium/'+name);

const targets = [
  ['world','全球',22,40,1.4,0,3],
  ['east','东欧平原',30.4,49.8,5.8,0,6],
  ['mountain','喀尔巴阡山',24.5,48.2,10.7,52,11],
  ['river','第聂伯河岸',30.553,50.46,13,44,12],
  ['kyiv','基辅',30.52,50.445,15.3,45,12],
  ['bakhmut','巴赫穆特',38,48.6,15.3,45,12],
  ['avdiivka','阿夫杰耶夫卡',37.75,48.14,15.3,45,12],
  ['mariupol','马里乌波尔',37.55,47.10,15.3,45,12],
];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
fs.cpSync('data/sharp','public/atlas/sharp',{recursive:true});
const readJSON=file=>JSON.parse(fs.readFileSync(file));
const sources=readJSON('public/atlas/sources.json');
for(const [id,meta] of Object.entries(readJSON('data/satellite/sources.json'))){
  const bytes=fs.readFileSync('data/satellite/'+meta.file);
  assert.equal(sha(bytes),meta.sha256);
  assert.deepEqual(meta.grid,sources[id].grid);
  sources[id]=meta;
  fs.writeFileSync('public/atlas/'+meta.file,bytes);
}
fs.writeFileSync('public/atlas/sources.json',JSON.stringify(sources,null,2)+'\n');

const outer='public/atlas/suburbs/';
fs.mkdirSync(outer,{recursive:true});
const areas={};
function dem([z,x,y,n]){
  const files={};
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const key=[z,x+i,y+j].join('/')+'.png';
    files[key]=fs.readFileSync('public/geo/dem/'+key);
  }
  return files;
}
function store(name,files){
  const path=name+'.pack', bytes=zipSync(files,{level:0,mtime:new Date(2022,0,1)});
  assert.ok(bytes.length<=16*1024*1024);
  fs.writeFileSync(outer+path,bytes);
  return {path,size:bytes.length,sha256:sha(bytes)};
}
for(const [id,{tiles,grid,bbox,count}] of Object.entries(readJSON('data/suburbs/manifest.json').cities)){
  const [w,s,e,n]=bbox;
  const cells=new Map(),blocks=[];
  for(const part of tiles){
    const raw=fs.readFileSync('data/suburbs/'+part.file);
    assert.equal(sha(raw),part.sha256);
    for(const b of JSON.parse(raw)){
      blocks.push(b);
      const [lon,lat]=b.center;
      if(Math.min(lon-w,e-lon)<.016||Math.min(lat-s,n-lat)<.011)continue;
      const key=Math.round(lon*130)+'/'+Math.round(lat*200);
      if(!cells.has(key))cells.set(key,[]);
      cells.get(key).push(b);
    }
  }
  assert.equal(blocks.length,count);
  const busy=[...cells.values()].sort((a,b)=>b.length-a.length)[0];
  const focus=(busy.find(b=>b.height>=6&&b.height<20)??busy[0]).id;
  const audit=readJSON('data/cartography/'+id+'-audit.json');
  assert.deepEqual(audit.grid,grid);
  assert.deepEqual(readJSON('data/sharp/'+id+'/metadata.json').grid,grid);
  areas[id]={...store(id,{...dem(grid),'outer.gz':gzipSync(JSON.stringify(blocks))}),grid,count,focus};
}
const backdrops=readJSON('data/backdrop/sources.json');
for(const {id} of readJSON('data/flights/manifest.json')){
  fs.cpSync('data/flights/'+id,'public/atlas/sharp/'+id,{recursive:true});
  const {focus:[lon,lat]}=readJSON('data/flights/'+id+'/metadata.json');
  const x=Math.round((lon+180)*4096/360)-1,y=Math.round((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*2048)-1;
  const key=x+'-'+y,photo=backdrops[key];
  assert.deepEqual(photo.grid,[12,x,y,2]);
  const bytes=fs.readFileSync('data/backdrop/'+photo.file);
  assert.equal(sha(bytes),photo.sha256);
  areas[id]={...store(key,{...dem(photo.grid),'photo.webp':bytes}),grid:photo.grid,photo};
}
fs.writeFileSync(outer+'manifest.json',JSON.stringify(areas));
const extension=JSON.parse(fs.readFileSync('data/expansion/manifest.json'));
const districts={};
for(const [id,meta] of Object.entries(extension.cities)){
  const contents={};
  for(const key of ['blocks','style']){
    const bytes=fs.readFileSync('data/expansion/'+id+(key==='blocks'?'':'-style')+'.json');
    assert.equal(sha(bytes),key==='blocks'?meta.sha256:meta.style.sha256);
    contents[key]=JSON.parse(bytes);
  }
  // Choose a populated street away from the old core and the cut edge of the DEM.
  const [w,s,e,n]=meta.bbox,[lon,lat]=meta.center,cells=new Map();
  for(const b of contents.blocks){
    const [x,y]=b.center;
    if(Math.min(x-w,e-x)<.018||Math.min(y-s,n-y)<.012||
      111320*Math.hypot((x-lon)*Math.cos(lat*Math.PI/180),y-lat)<3500)continue;
    const key=Math.round(x*130)+'/'+Math.round(y*200);
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(b);
  }
  const busy=[...cells.values()].sort((a,b)=>b.length-a.length)[0];
  const focus=(busy.find(b=>b.height>=6)??busy[0]).id;
  const path=id+'.pack', data=gzipSync(JSON.stringify(contents));
  assert.ok(data.length<16*1024*1024);
  fs.writeFileSync('public/atlas/buildings/'+path,data);
  districts[id]={path,focus,size:data.length,sha256:sha(data),count:meta.count,grid:meta.grid,original:meta.originalSha256};
}
fs.writeFileSync('public/atlas/buildings/districts.json',JSON.stringify(districts));
const read = name => JSON.parse(fs.readFileSync('public/geo/'+name+'.geojson')).features;
const xy = ([x,y],z) => [(x+180)/360*2**z,(1-Math.asinh(Math.tan(Math.max(-85.05,Math.min(85.05,y))*Math.PI/180))/Math.PI)/2*2**z];
// A centroid can lie in a courtyard or on a neighbouring roof. Prefer clear interior points.
function anchors(blocks) {
  const roofs=blocks.map(b=>polygon([b.ring]));
  const boxes=roofs.map(r=>bbox(r));
  for(const [i,b] of blocks.entries()){
    const [l,s,r,n]=boxes[i];
    const neighbours=roofs.filter((_,j)=>i!==j && boxes[j][0]<r && boxes[j][1]<n && boxes[j][2]>l && boxes[j][3]>s);
    const scale=Math.cos(b.center[1]*Math.PI/180);
    const walls=[roofs[i],...neighbours].flatMap(f=>{
      const ring=f.geometry.coordinates[0];
      return ring.slice(1).map(([x,y],k)=>[x,y,(ring[k][0]-x)*scale,ring[k][1]-y]);
    });
    let best=-Infinity;
    for(let a=0;a<21;a++)for(let c=0;c<21;c++){
      const p=[l+(r-l)*(a+.5)/21,s+(n-s)*(c+.5)/21];
      if(!booleanPointInPolygon(p,roofs[i],{ignoreBoundary:true}))continue;
      let score=Infinity;
      for(const [x,y,u,v] of walls){
        const dx=(p[0]-x)*scale,dy=p[1]-y;
        const t=Math.min(1,Math.max(0,(dx*u+dy*v)/(u*u+v*v||1)));
        score=Math.min(score,(dx-u*t)**2+(dy-v*t)**2);
      }
      if(neighbours.some(other=>booleanPointInPolygon(p,other)))score-=1;
      if(score>best){b.center=p;best=score}
    }
    if(!Number.isFinite(best))throw Error('Missing interior anchor '+b.id);
  }
}
const scenes = [];
const stats = {};
for (const [id,label,lon,lat,zoom,pitch,z] of targets) {
  const city = z===12 && id!=='river';
  // The mountain grid also covers the 30 fixed comparison points north of the camera.
  const [cx,cy] = xy([lon,id==='mountain'?48.36:lat],z);
  const world = id==='world';
  const n = world ? 8 : id==='mountain' ? 10 : z===12 ? 2 : 4;
  const x = world ? 0 : Math.round(cx)-n/2, y = world ? 0 : Math.round(cy)-n/2;
  const width = city ? 4096 : Math.max(1024,n*256);
  const files = {};
  const dem = new Float32Array((n*256)**2);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const key = [z,x+i,y+j].join('/')+'.png';
    const bytes=fs.readFileSync((world||id==='mountain'?'data/terrain/':'public/geo/dem/')+key);
    files[key]=bytes;
    const raw=await sharp(bytes).removeAlpha().raw().toBuffer();
    for(let k=0;k<65536;k++) dem[(256*j+(k>>8))*256*n+256*i+(k&255)] =
      (raw[k*3]-128)*256+raw[k*3+1]+raw[k*3+2]/256;
  }
  const ground=Buffer.alloc(width*width*3);
  const row=n*256;
  for(let j=0;j<width;j++)for(let i=0;i<width;i++){
    const u=Math.min(row-2,Math.max(1,Math.floor(i*row/width))), v=Math.min(row-2,Math.max(1,Math.floor(j*row/width)));
    const k=v*row+u, p=(j*width+i)*3;
    const slope=(dem[k+1]-dem[k-1])+(dem[k+row]-dem[k-row]);
    const light=34*Math.tanh(slope/(z===12?12:64))+Math.min(44,Math.max(0,dem[k]/28));
    const rgb=world&&dem[k]<0 ? [13,35,51] : [50+light,78+light,76+light*.78];
    for(let c=0;c<3;c++)ground[p+c]=rgb[c];
  }
  const features=read(z===12 ? (city?id:'kyiv')+'-2022' : 'ne_50m_admin_0_countries');
  const layers = new Map();
  const blocks = [];
  const seen = new Set();
  const [ax,ay]=[x*256,y*256];
  const distance = ([a,b]) => Math.hypot((a-lon)*Math.cos(lat*Math.PI/180),b-lat)*111320;
  const pos = p => {const [u,v]=xy(p,z);return [(u-x)/n*width,(v-y)/n*width]};
  function tracePath(kind,coords) {
    const pixels=coords.map(pos);
    if ([0,1].some(c=>pixels.every(p=>p[c]<0)||pixels.every(p=>p[c]>width))) return;
    const d='M'+pixels.map(([a,b])=>a.toFixed(1)+','+b.toFixed(1)).join('L');
    if (!layers.has(kind)) layers.set(kind,[]);
    layers.get(kind).push(d);
  }
  const tally={buildings:0,roads:0,duplicates:0,heights:{},roadDuplicates:0};
  const roads=new Set();
  for(const {geometry:g,properties:p} of features) {
    const kind=p.k;
    if(!kind){
      for(const rings of g.type==='MultiPolygon'?g.coordinates:[g.coordinates])tracePath('land',rings[0]);
    } else if(kind==='block' && city){
      tally.buildings++;
      tally.heights[p.h]=(tally.heights[p.h]??0)+1;
      const ring=g.coordinates[0];
      const uid=id+'-'+sha(JSON.stringify(ring)).slice(0,16);
      if(seen.has(uid)){tally.duplicates++;continue}
      seen.add(uid);
      if(distance(ring[0])>2400)continue;
      const center=pointOnFeature(polygon([ring])).geometry.coordinates;
      const [u,v]=xy(center,z);
      const base=dem[Math.floor(v*256-ay)*row+Math.floor(u*256-ax)];
      if(!Number.isFinite(base))continue;
      blocks.push({id:uid,center,base,height:p.h,ring});
    } else if(['green','main','street','river','water','sea','urban','rail'].includes(kind)){
      if(kind==='main'||kind==='street'){
        tally.roads++;
        const key=JSON.stringify(g.coordinates);
        if(roads.has(key))tally.roadDuplicates++;
        roads.add(key);
      }
      tracePath(kind,g.type==='Polygon'?g.coordinates[0]:g.coordinates);
    }
  }
  if(city)stats[id]=tally;
  if(z!==12) for(const {geometry:g} of read('ne_50m_rivers_lake_centerlines'))
    for(const line of g.type==='MultiLineString'?g.coordinates:[g.coordinates])tracePath('river',line);
  const sea='#193b50';
  const styles={
    land:['none','#93ab9b',.9],
    urban:['#455855'], green:['#345849'], sea:[sea], water:[sea],
    river:['none','#3985a2',1.5], street:['none','#77847e',1.35], rail:['none','#283836',2],
    main:['none','#c7b896',2.5],
  };
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+width+'">';
  for(const [k,[fill,stroke='none',w=0]] of Object.entries(styles)){
    const lines=layers.get(k);
    if(lines) svg+='<path fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" d="'+lines.join('')+'"/>';
  }
  // Mask the illustrative map too, including the visible stroke on each side of the road.
  if(blocks.length){
    for(const b of blocks)tracePath('footprint',b.ring);
    svg+='<path fill="#455855" stroke="#455855" stroke-width="1.5" d="'+layers.get('footprint').join('')+'"/>';
  }
  anchors(blocks);
  for(const block of blocks){
    const [u,v]=xy(block.center,z);
    block.base=dem[Math.floor(v*256-ay)*row+Math.floor(u*256-ax)];
  }
  const raw={width,height:width,channels:3};
  const plate=sharp(ground,{raw});
  if(width>row)plate.blur(width/row*.5);
  files['map.webp']=await plate.composite([{input:Buffer.from(svg+'</svg>')}]).webp({quality:92}).toBuffer();
  blocks.sort((a,b)=>distance(a.center)-distance(b.center));
  files['blocks.json']=strToU8(JSON.stringify(blocks));
  const data=zipSync(files,{level:0,mtime:new Date(2022,0,1)});
  const sha256=sha(data), path=id+'-'+sha256.slice(0,12)+'.zip';
  fs.writeFileSync(output+path,data);
  const source=z===12?'OSM 2022-01 · Mapzen':'Natural Earth · Mapzen';
  const rights=z===12?'ODbL · DEM 各来源署名':'公有领域 · DEM 各来源署名';
  scenes.push({id,label,lon,lat,zoom,pitch,city,width,blocks:blocks.length,grid:[z,x,y,n],source,rights,path,sha256,size:data.length});
  console.log(label,blocks.length,path,data.length);
}
const version=sha(JSON.stringify(scenes)).slice(0,12);
fs.writeFileSync(output+'manifest.json',JSON.stringify({id:'atlas-lab',version,scenes,stats},null,2));
