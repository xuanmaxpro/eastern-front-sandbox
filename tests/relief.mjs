import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import sharp from 'sharp';

const root='test-results/m9/';
fs.mkdirSync(root,{recursive:true});
const base=process.env.BASE_URL||'http://127.0.0.1:4173';
const sources=JSON.parse(fs.readFileSync('data/regions/sources.json'));
const references=JSON.parse(fs.readFileSync('docs/m8/reference.json'));
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
const p=await browser.newPage({viewport:{width:1366,height:768}});
const errors=[],paths=[];
p.on('pageerror',e=>errors.push(e.message));
p.on('request',r=>{
  const url=new URL(r.url());
  if(url.protocol.startsWith('http')&&url.origin!==new URL(base).origin)errors.push(url.href);
  paths.push(url.pathname);
});
const $=s=>p.locator(s);
const ready=(id,engine='cesium')=>$('main[data-scene='+id+'][data-engine='+engine+'][data-status=ready]').waitFor({timeout:20000});
const shot=async name=>{
  const bytes=await p.screenshot({path:root+name+'.png'});
  const crop=await sharp(bytes).extract({left:530,top:270,width:300,height:200}).toBuffer();
  assert.ok((await sharp(crop).stats()).channels[0].stdev>5,name+' 空白中心');
};
const stats={};
try{
  await p.goto(base+'/lab/?atlas=1&measure=1&site=mountain');
  for(const engine of ['cesium','maplibre']){
    if(engine==='maplibre')await $('[data-renderer=maplibre]').click();
    for(const id of ['mountain','river','east']){
      if(engine!=='cesium'||id!=='mountain')await $('[data-id='+id+']').click();
      await ready(id,engine);
      const m=await p.evaluate(()=>window.labMeasure());
      const label=await $('.detail').innerText();
      assert.ok(label.includes(sources[id].date),label);
      if(id==='mountain'){
        assert.equal(m.terrain,'glo30');
        const errors=await p.evaluate(refs=>refs.map(([lon,lat,z])=>Math.abs(window.labProbe('height',{lon,lat})-z)),references.mountain);
        assert.equal(errors.length,300);
        assert.ok(Math.max(...errors)<.001,JSON.stringify(errors.filter(x=>!(x<.001)).slice(0,15)));
      }
      stats[engine+'-'+id]={first:m.first,label};
      await shot(engine+'-'+id);
      console.log(engine,id,m.first,label);
    }
  }
  await p.route('**/relief/mountain.pack',r=>r.fulfill({body:'bad'}));
  await $('[data-id=mountain]').click();
  await ready('mountain','maplibre');
  assert.match(await $('.lab-state').innerText(),/恢复基础高程/);
  assert.equal(await p.evaluate(()=>window.labMeasure().terrain),'base');
  if(!process.argv.includes('--regional')){
    await p.goto(base+'/lab/?atlas=1&measure=1');
    await ready('world');
    assert.equal(await p.evaluate(()=>window.labMeasure().terrain),'etopo');
    assert.ok(!paths.some(x=>x.includes('/earth/january/')));
    await p.evaluate(()=>performance.setResourceTimingBufferSize(2500));
    const initial=paths.filter(x=>x.includes('/earth/july/')).length;
    assert.ok(initial>0&&initial<170);
    await p.evaluate(()=>window.labProbe('set',{lon:86.93,lat:27.97,zoom:8.1,pitch:52}));
    await p.waitForFunction(()=>['/earth/july/5/','/relief/7-'].every(path=>performance.getEntriesByType('resource').some(r=>r.name.includes(path))));
    await p.waitForTimeout(1500);
    await shot('himalayas');
    const errors=await p.evaluate(async refs=>{
      const deltas=[];
      for(const [lon,lat,z] of refs)deltas.push(Math.abs(await window.labProbe('fine',{lon,lat})-z));
      return deltas;
    },references.world);
    assert.equal(errors.length,128);
    assert.ok(Math.max(...errors)<.001,JSON.stringify(errors.filter(x=>!(x<.001)).slice(0,15)));
    stats.earth={initial,points:errors.length,max:Math.max(...errors)};
    await p.route('**/relief/4-0-0.bin',r=>r.fulfill({body:'bad'}));
    await p.reload();
    await ready('world');
    assert.match(await $('.lab-state').innerText(),/恢复基础高程/);
  }
  assert.deepEqual(errors,[]);
  fs.writeFileSync(root+'relief.json',JSON.stringify(stats,null,2));
  console.log('PASS imagery, terrain samples, fallback',stats.earth);
}catch(e){
  console.log(errors,await $('main').innerText());
  await p.screenshot({path:root+'relief-error.png'});
  throw e;
}finally{await browser.close()}
