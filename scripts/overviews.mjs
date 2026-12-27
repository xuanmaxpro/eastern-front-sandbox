// Pad only the outer edge to a power of two. Cesium can then request one
// root image per area and refine the visible quadrants instead of loading all leaves.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

sharp.cache(false);
if(fileURLToPath(import.meta.url)===process.argv[1])
  for(const key of process.argv.slice(2).length?process.argv.slice(2):fs.readdirSync('data/sharp'))await overviews(key);

export async function overviews(key){
  const root='data/sharp/'+key+'/';
  const {n,tileSize}=JSON.parse(fs.readFileSync(root+'metadata.json'));
  const side=tileSize/2;
  assert.equal(side,1024);
  const last=Math.ceil(Math.log2(n));
  const count=z=>Math.ceil(n/2**(last-z));
  const tile=(z,x,y)=>root+(z===last?'':z+'/')+x+'-'+y+'.webp';
  for(let z=last-1;z>=0;z--){
    fs.mkdirSync(root+z,{recursive:true});
    for(let y=0;y<count(z);y++)for(let x=0;x<count(z);x++){
      const children=[];
      for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
        const i=x*2+dx,j=y*2+dy;
        if(i>=count(z+1)||j>=count(z+1))continue;
        const input=await sharp(tile(z+1,i,j)).resize(side,side).ensureAlpha().raw().toBuffer();
        children.push({input,raw:{width:side,height:side,channels:4},left:dx*side,top:dy*side});
      }
      const result=await sharp({create:{width:tileSize,height:tileSize,channels:4,background:'#00000000'}})
        .composite(children).webp({quality:94,effort:1}).toFile(tile(z,x,y));
      assert.ok(result.width===tileSize&&result.height===tileSize&&result.size<16*1024*1024);
    }
  }
  console.log(key,last,count(last),fs.statSync(tile(0,0,0)).size);
}
