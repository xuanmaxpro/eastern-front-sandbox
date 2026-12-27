import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const base=new URL(process.env.BASE_URL||'http://127.0.0.1:4173/');
assert.equal(base.hostname,'127.0.0.1');
const manifest=JSON.parse(fs.readFileSync('artifacts/m10/release.json'));
const paths=Object.keys(manifest.files).filter(p=>p!=='.nojekyll');
const files=paths[Symbol.iterator]();
let total=0;
async function worker(){
 for(const file of files){
  const url=new URL(file.replace(/index\.html$/,''),base);
  assert.equal(url.origin,base.origin);
  const r=await fetch(url,{redirect:'error'});
  assert.ok(r.ok,file+' '+r.status);
  const bytes=Buffer.from(await r.arrayBuffer());
  assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.files[file],file);
  total+=bytes.length;
 }
}
await Promise.all(Array.from({length:5},worker));
console.log('PASS',base.href,manifest.app,paths.length,'files',total,'bytes match release',manifest.reader,manifest.lab,manifest.maps);
