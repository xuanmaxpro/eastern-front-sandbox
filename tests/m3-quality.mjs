import fs from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { unzipSync, strFromU8 } from 'fflate';
import { createHash } from 'node:crypto';

const path='public/m3/', out='test-results/m3/';
fs.mkdirSync(out,{recursive:true});
const catalog=JSON.parse(fs.readFileSync(path+'manifest.json'));
const cache=new Map();
const extra=JSON.parse(fs.readFileSync('docs/m5/terrain.json')).sha256;
const sha=buf=>createHash('sha256').update(buf).digest('hex');
const report={version:catalog.version,samples:{},inputs:{}};
async function field(z,x,y){
  const file=[z,x,y].join('/')+'.png';
  const key=(extra[file]?'data/terrain/':'public/geo/dem/')+file;
  if(!cache.has(key)){
    const png=fs.readFileSync(key);
    report.inputs[key]=sha(png);
    const rgb=await sharp(png).removeAlpha().raw().toBuffer();
    assert.equal(rgb.length,196608);
    const values=Float64Array.from({length:65536},(_,i)=>rgb.readUIntBE(i*3,3)/256-32768);
    cache.set(key,values);
  }
  return cache.get(key);
}
async function sample(z,x,y){
  const pixel=async(i,j)=>(await field(z,Math.floor(i/256),Math.floor(j/256)))[j%256*256+i%256];
  const ix=Math.floor(x-.5),iy=Math.floor(y-.5);
  const a=x-.5-ix,b=y-.5-iy;
  // An exact pixel centre needs no neighbour outside the sampled grid.
  const line=async j=>(1-a)*await pixel(ix,j)+(a?a*await pixel(ix+1,j):0);
  return (1-b)*await line(iy)+(b?b*await line(iy+1):0);
}
function stats(numbers){
  const absolute=numbers.map(Math.abs).sort((a,b)=>a-b);
  const n=absolute.length;
  assert.ok(n>0&&absolute.every(Number.isFinite));
  return {n,mean:numbers.reduce((s,x)=>s+x,0)/n,median:(absolute[Math.floor((n-1)/2)]+absolute[Math.floor(n/2)])/2,
    p95:absolute[Math.ceil(n*.95)-1],max:absolute.at(-1)};
}
const points=['scene,zoom,x_px,y_px,detail_m,parent_m,delta_m'];
for(const s of catalog.scenes.filter(s=>s.grid)){
  const [z,x,y,n]=s.grid;
  const diffs=[], edges=[], quantization=[], relief=[];
  for(let i=0;i<6;i++)for(let j=0;j<5;j++){
    const u=(x+n*(i+.5)/6)*256,v=(y+n*(j+.5)/5)*256;
    const a=await sample(z,u,v), b=await sample(z-1,u/2,v/2);
    diffs.push(a-b);
    points.push([s.id,z,u,v,a,b,a-b].join(','));
  }
  // Terrarium samples refer to cell centres. Compare adjacent pixels and both linear edge reconstructions separately.
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const tile=await field(z,x+i,y+j);
    for(let k=0;k<256;k++){
      const edge=async(a,b,u,v)=>{
        edges.push(b-a);
        quantization.push((a+b)/2-await sample(z,u,v));
      };
      if(i<n-1)await edge(tile[k*256+255],(await field(z,x+i+1,y+j))[k*256],(x+i+1)*256,(y+j)*256+k+.5);
      if(j<n-1)await edge(tile[255*256+k],(await field(z,x+i,y+j+1))[k],(x+i)*256+k+.5,(y+j+1)*256);
    }
  }
  const zip=unzipSync(fs.readFileSync(path+s.path));
  const blocks=JSON.parse(strFromU8(zip['blocks.json']));
  for(const block of blocks){
    const heights=[];
    for(const [lon,lat] of block.ring){
      const u=(lon/360+.5)*2**z*256,v=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z*256;
      if(u>x*256+1 && v>y*256+1 && u<(x+n)*256-1 && v<(y+n)*256-1)
        heights.push(await sample(z,u,v));
    }
    if(heights.length)relief.push(Math.max(...heights)-Math.min(...heights));
  }
  const metres=40075016.686*Math.cos(s.lat*Math.PI/180);
  const row={z,gridMetres:metres/(256*2**z),textureMetres:metres*n/(s.width*2**z),
    displayMetres:metres/(512*2**s.zoom),levels:stats(diffs),adjacent:stats(edges),seam:stats(quantization),
    relief:relief.length?stats(relief):null};
  assert.equal(row.levels.n,30);
  assert.ok(row.seam.max<=1/256);
  report.samples[s.id]=row;
  console.log(s.id,'DEM metre spacing',row.gridMetres.toFixed(1),'parent p95',row.levels.p95.toFixed(2),'edge n',row.seam.n,'edge residual',row.seam.max);
}
for(const name of fs.readdirSync('public/geo').filter(n=>n.endsWith('2022.geojson')||['ne_50m_admin_0_countries.geojson','ne_50m_rivers_lake_centerlines.geojson'].includes(n))){
  const file='public/geo/'+name;
  report.inputs[file]=sha(fs.readFileSync(file));
}
fs.writeFileSync(out+'quality.json',JSON.stringify(report,null,2));
fs.writeFileSync(out+'points.csv',points.join('\n')+'\n');
