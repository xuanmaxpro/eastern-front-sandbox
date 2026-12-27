import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import sharp from 'sharp';

const sources=JSON.parse(fs.readFileSync('docs/m9/earth.json'));
assert.equal(sources.length,16);
assert.equal(new Set(sources.map(s=>s.month+s.part)).size,16);
const side=1350;
const summary=[];
for(const {month,part,source,sha256} of sources){
  const path=month==='july'&&part==='C1'?'artifacts/regions/east-C1.jpg':'artifacts/m9/earth/'+month+'-'+part+'.jpg';
  assert.ok(source.includes('/'+month+'/')&&source.endsWith('.'+part+'.jpg'));
  assert.equal(createHash('sha256').update(fs.readFileSync(path)).digest('hex'),sha256);
  const root='public/atlas/earth/'+month+'/';
  for(const z of [4,5]){
    const n=2**(z-1),col='ABCD'.indexOf(part[0])*n,row=(Number(part[1])-1)*n;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const file=root+z+'/'+(col+x)+'-'+(row+y)+'.webp';
      const {width,height}=await sharp(file).metadata();
      assert.deepEqual([width,height],[side,side],file);
    }
    // Sample an off-centre tile to catch swapped axes and quadrant flips.
    const i=3,j=5,sourceSide=21600/n;
    const tile=root+z+'/'+(col+i)+'-'+(row+j)+'.webp';
    const expected=await sharp(path,{limitInputPixels:21600**2})
      .extract({left:i*sourceSide,top:j*sourceSide,width:sourceSide,height:sourceSide}).resize(224,224).raw().toBuffer();
    const rendered=await sharp(tile).resize(224,224).raw().toBuffer();
    assert.equal(expected.length,rendered.length);
    const delta=expected.reduce((a,q,k)=>a+Math.abs(q-rendered[k]),0)/expected.length;
    assert.ok(delta<3,JSON.stringify({month,part,z,delta}));
    summary.push({month,part,z,delta});
  }
}
console.log('PASS 5120 detail tiles, 16 sources, 32 orientation checks, maximum mean error',Math.max(...summary.map(s=>s.delta)));
