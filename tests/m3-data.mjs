import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { unzipSync } from 'fflate';
import sharp from 'sharp';
import { booleanPointInPolygon,polygon } from '@turf/turf';

const root = 'public/m3/';
const manifest = JSON.parse(fs.readFileSync(root+'manifest.json','utf8'));
assert.equal(manifest.id,'atlas-lab');
assert.equal(manifest.scenes.length,8);
assert.deepEqual(manifest.scenes.find(s=>s.id==='world').grid,[3,0,0,8],'全球缺少概览高程');
assert.equal(manifest.scenes.find(s=>s.id==='mountain').grid[0],11,'山地未使用 z11');
const terrain=JSON.parse(fs.readFileSync('docs/m5/terrain.json')).sha256;
for(const [key,digest] of Object.entries(terrain))
  assert.equal(createHash('sha256').update(fs.readFileSync('data/terrain/'+key)).digest('hex'),digest,key);
const ids = new Set();
for(const item of manifest.scenes){
  const bytes = fs.readFileSync(root+item.path);
  assert.equal(bytes.length,item.size);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),item.sha256);
  assert.ok(item.source && item.rights && manifest.version);
  const zip=unzipSync(bytes);
  const blocks=JSON.parse(new TextDecoder().decode(zip['blocks.json']));
  assert.equal(blocks.length,item.blocks);
  if(item.city) assert.ok(blocks.length>=1);
  for (const b of blocks) {
    assert.ok(!ids.has(b.id));
    ids.add(b.id);
    assert.ok(booleanPointInPolygon(b.center,polygon([b.ring]),{ignoreBoundary:true}),b.id+' anchor is on edge');
    assert.ok([14,22].includes(b.height));
    assert.deepEqual(b.ring[0],b.ring.at(-1));
  }
  const image=await sharp(zip['map.webp']).metadata();
  assert.equal(image.width,item.width);
  if(item.grid){
    const [z,x,y,n]=item.grid;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const path=z+'/'+(x+i)+'/'+(y+j)+'.png';
      assert.deepEqual(Buffer.from(zip[path]),fs.readFileSync((terrain[path]?'data/terrain/':'public/geo/dem/')+path));
    }
  }
  console.log(item.id,item.size,item.blocks,item.grid);
}
assert.ok(fs.existsSync('public/cesium/Cesium.js'));
assert.ok(ids.size>=100);
console.log('PASS',manifest.version,ids.size,'unique buildings, exact source DEM, texture width and checksums');
