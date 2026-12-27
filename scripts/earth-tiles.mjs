// NASA Blue Marble is geographic. Keep native pixels at L3, including both polar caps.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import sharp from 'sharp';

const side=1350;
sharp.cache(false);
for(const month of ['january','july']){
  const image=sharp('artifacts/m5/'+month+'.jpg',{limitInputPixels:21600*10800});
  const {width,height}=await image.metadata();
  assert.equal(width,21600);
  assert.equal(height,10800);
  for(let z=0;z<=3;z++){
    const dir='public/atlas/earth/'+month+'/'+z+'/';
    fs.mkdirSync(dir,{recursive:true});
    const rows=2**z;
    const {data,info}=await image.clone().resize(side*rows*2).raw().toBuffer({resolveWithObject:true});
    const raw={width:info.width,height:info.height,channels:3};
    for(let y=0;y<rows;y++)for(let x=0;x<rows*2;x++){
      const out=await sharp(data,{raw}).extract({left:x*side,top:y*side,width:side,height:side})
        .webp({quality:91,effort:3}).toFile(dir+x+'-'+y+'.webp');
      assert.equal(out.width,side);
      assert.equal(out.height,side);
    }
    console.log(month,z,2*rows**2);
  }
}
