import fs from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';
const path='public/atlas/';
assert.ok(fs.existsSync(path+'sources.json'),'尚无离线影像与来源清单');
const catalog=JSON.parse(fs.readFileSync(path+'sources.json'));
for(const key of ['january','july','kyiv','bakhmut','avdiivka','mariupol']){
 const row=catalog[key];
 assert.ok(row?.credit&&row?.source?.startsWith('https:')&&row?.date);
 const bytes=fs.readFileSync(path+row.file);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256);
 assert.equal(bytes.length,row.size);
 const image=sharp(bytes);
 const {width,height}=await image.metadata();
 assert.equal(width,height);
 assert.ok(width>=1024);
 assert.ok((await image.stats()).channels[0].stdev>8);
 if(row.grid) {
   assert.equal(row.gsd,10);
   assert.equal(row.width,2560);
   assert.ok(row.displayMetres<5.4&&row.displayMetres>4.7);
   assert.ok(row.invalid<.03);
   assert.deepEqual(row.grid,JSON.parse(fs.readFileSync('public/m3/manifest.json')).scenes.find(s=>s.id===key).grid);
 }
 console.log(key,row.date,width,row.size,row.invalid);
}
