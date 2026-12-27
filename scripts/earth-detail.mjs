// NASA's eight georeferenced image parts align exactly with the 2:1 geographic pyramid.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';

sharp.cache(false);
const side=1350, source=21600, limitInputPixels=source**2;
const pending=new Map();
for(const month of ['july','january'])for(const part of ['C1','A1','B1','D1','A2','B2','C2','D2']){
  const path=month==='july'&&part==='C1'?'artifacts/regions/east-C1.jpg':'artifacts/m9/earth/'+month+'-'+part+'.jpg';
  pending.set(path,{month,part});
}
async function split(path,month,part){
  for(const level of [4,5]){
    const n=2**(level-1), base='public/atlas/earth/'+month+'/'+level+'/';
    fs.mkdirSync(base,{recursive:true});
    const column='ABCD'.indexOf(part[0]),row=Number(part[1])-1;
    const jobs=[];
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const file=base+(x+column*n)+'-'+(y+row*n)+'.webp';
      if(!fs.existsSync(file)||fs.statSync(file).mtimeMs<fs.statSync(path).mtimeMs)jobs.push({x,y,file});
    }
    if(!jobs.length)continue;
    const image=sharp(path,{limitInputPixels});
    const metadata=await image.metadata();
    assert.deepEqual([metadata.width,metadata.height],[source,source]);
    const {data,info:raw}=await image.resize(n*side).raw().toBuffer({resolveWithObject:true});
    async function encode(){
      while(jobs.length){
        const {x,y,file}=jobs.pop();
        const result=await sharp(data,{raw,limitInputPixels}).extract({left:x*side,top:y*side,width:side,height:side})
          .webp({quality:92,effort:2}).toFile(file+'.tmp.webp');
        assert.deepEqual([result.width,result.height],[side,side]);
        fs.renameSync(file+'.tmp.webp',file);
      }
    }
    await Promise.all(Array.from({length:4},encode));
    console.log(month,part,level,n*n);
  }
}
while(pending.size){
  for(const [path,{month,part}] of pending)if(fs.existsSync(path)){
    await split(path,month,part);
    pending.delete(path);
  }
  if(pending.size){
    assert.ok(process.argv.includes('--watch'),'Missing '+[...pending.keys()].join(', '));
    await new Promise(done=>setTimeout(done,5000));
  }
}
