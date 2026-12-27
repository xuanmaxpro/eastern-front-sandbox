import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import sharp from 'sharp';

const read=path=>JSON.parse(fs.readFileSync(path));
const atlas='public/atlas/';
const districts=read(atlas+'buildings/districts.json');
const streets=read(atlas+'streets/manifest.json');
const expansion=read('data/expansion/manifest.json');
const suburbs=read('data/suburbs/manifest.json').cities;
const areas=read(atlas+'suburbs/manifest.json');
const flights=read('data/flights/manifest.json');
const inventory=read('dist/lab/install.json');
const parts=new Map(inventory.parts.map(p=>[p.path,p]));
assert.equal(parts.size,inventory.parts.length);
assert.ok(parts.size<=10000);
assert.ok(inventory.parts.every(p=>p.size<=16*1024*1024));
assert.equal(Object.keys(districts).length,4);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
let total=0;
for(const [id,part] of Object.entries(districts)){
  const meta=expansion.cities[id];
  const bytes=fs.readFileSync(atlas+'buildings/'+part.path);
  assert.equal(digest(bytes),part.sha256);
  const data=JSON.parse(gunzipSync(bytes));
  assert.equal(data.blocks.length,meta.count);
  assert.equal(Object.keys(data.style).length,meta.style.count);
  assert.ok(data.blocks.find(b=>b.id===part.focus));
  const s=streets[id],bbox=suburbs[id].bbox;
  assert.equal(areas[id].count,suburbs[id].count);
  assert.deepEqual(areas[id].grid,suburbs[id].grid);
  assert.equal(digest(fs.readFileSync(atlas+'streets/'+s.path)),s.sha256);
  assert.deepEqual(read('data/districts/manifest.json').cities[id].bbox,meta.bbox);
  assert.ok([s.west,s.south,s.east,s.north].every((v,i)=>Math.abs(v-bbox[i])<1e-8));
  total+=meta.count+meta.original;
}
assert.equal(total,81889);
for(const [id,area] of Object.entries(areas)){
  const path='atlas/suburbs/'+area.path;
  assert.equal(digest(fs.readFileSync('dist/'+path)),area.sha256);
  assert.equal(parts.get(path).sha256,area.sha256);
  if(districts[id])total+=area.count;
  else assert.ok(area.photo.sites.includes(id));
}
assert.equal(total,81889+read('data/suburbs/manifest.json').count);
let leaves=0,parents=0;
for(const id of [...Object.keys(districts),'mountain','cathedral','park','riverfront',...flights.map(f=>f.id)]){
  const base='atlas/sharp/'+id+'/';
  const {tiles,n,tileSize,grid,width}=read('dist/'+base+'metadata.json');
  if(districts[id])assert.deepEqual(grid,suburbs[id].grid);
  assert.equal(tiles.length,n*n);
  assert.equal(n*tileSize,width);
  const depth=Math.ceil(Math.log2(n));
  for(let z=0;z<=depth;z++){
    const count=Math.ceil(n/2**(depth-z));
    for(let y=0;y<count;y++)for(let x=0;x<count;x++){
      const file=x+'-'+y+'.webp',path=base+(z===depth?'':z+'/')+file;
      const part=parts.get(path);
      assert.ok(part,path);
      const bytes=fs.readFileSync('dist/'+path);
      assert.equal(digest(bytes),part.sha256);
      const image=await sharp(bytes).metadata();
      assert.deepEqual([image.width,image.height],[tileSize,tileSize]);
      if(z===depth){
        const tile=tiles.find(t=>t.file===file);
        assert.equal(part.sha256,tile.sha256);
        assert.equal(part.size,tile.size);
        leaves++;
      }else parents++;
    }
  }
}
console.log('PASS',total,'footprints',leaves,'native grid tiles',parents,'overview tiles',parts.size,'offline assets');
