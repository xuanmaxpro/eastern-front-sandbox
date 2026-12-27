import assert from 'node:assert/strict';
import fs from 'node:fs';
import sharp from 'sharp';
import {chromium} from 'playwright-core';

const root='test-results/m10/flights/';
fs.mkdirSync(root,{recursive:true});
const dev=process.argv.includes('--dev');
const base=dev?'http://127.0.0.1:4201':(process.env.BASE_URL||'http://127.0.0.1:4173');
const read=file=>JSON.parse(fs.readFileSync(file));
const flights=read('data/flights/manifest.json');
const errors=[],checks=[];
let server,browser;
try{
  if(dev){
    server=await (await import('vite')).createServer({configFile:false,server:{host:'127.0.0.1',port:4201,strictPort:true,hmr:false,watch:null},
      optimizeDeps:{entries:['lab/index.html']},cacheDir:'artifacts/m10/dev-vite'});
    await server.listen();
  }
  browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
  const p=await browser.newPage({viewport:{width:1366,height:768}});
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
  const ready=(engine,id)=>p.locator('main[data-engine='+engine+'][data-status=ready][data-layer='+id+']').waitFor();
  for(const engine of ['cesium','maplibre']){
    let last='';
    for(const {id,city,label,distanceKm} of flights){
      if(last!==city)await p.goto(base+'/lab/?atlas=1&site='+city+'&measure=1&layer='+id+'&engine='+engine);
      else await p.selectOption('#surface',id);
      last=city;
      await ready(engine,id);
      const {camera,buildings,grid}=await p.evaluate(()=>window.labMeasure());
      const {date,focus,gsd}=read('data/flights/'+id+'/metadata.json');
      const expected=read('public/atlas/suburbs/manifest.json')[id];
      assert.deepEqual(grid,expected.grid);
      assert.equal(buildings,0);
      assert.ok(Math.hypot(camera.lon-focus[0],camera.lat-focus[1])<.0002,id);
      assert.equal(await p.innerText('h2'),label);
      assert.ok((await p.innerText('#surface option:checked')).includes(distanceKm+' km'));
      const text=await p.innerText('.detail');
      assert.ok(text.includes(date)&&text.includes(Math.round(gsd*100)+' cm'),text);
      assert.equal(await p.innerText('.lab-state'),'');
      assert.ok((await p.innerText('.origin')).includes('CC BY 4.0'));
      const image=await p.screenshot({path:root+engine+'-'+id+'.png'});
      const roi=await sharp(image).extract({left:563,top:284,width:240,height:200}).toBuffer();
      const contrast=(await sharp(roi).stats()).channels[1].stdev;
      assert.ok(contrast>6,id+' '+contrast);
      checks.push({id,engine,grid,contrast});
      console.log(id,engine,contrast.toFixed(1));
    }
    await p.click('[data-id=mariupol]');
    await ready(engine,'mariupol');
    assert.equal(await p.inputValue('#surface'),'photo');
    await p.click('.lab-back');
    await ready(engine,flights.at(-1).id);
  }
  assert.deepEqual(errors,[]);
  fs.writeFileSync(root+'results.json',JSON.stringify(checks,null,2));
}finally{
  await browser?.close();
  await server?.close();
}
