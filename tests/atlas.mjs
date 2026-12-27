import {chromium} from 'playwright-core';
import fs from 'node:fs';
import sharp from 'sharp';
import assert from 'node:assert/strict';
const dir='test-results/atlas/';
fs.mkdirSync(dir,{recursive:true});
const base=process.env.BASE_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
const p=await browser.newPage({viewport:{width:1366,height:768}});
const external=[],errors=[],requested=[];
p.on('request',r=>{
 const url=new URL(r.url());
 if(url.protocol.startsWith('http')&&url.origin!==new URL(base).origin)external.push(url.href);
 requested.push(url.pathname);
});
p.on('pageerror',e=>errors.push(e.message));
const $=s=>p.locator(s);
const sources=JSON.parse(fs.readFileSync('public/atlas/sources.json'));
const ready=(site,layer,engine)=>$('main[data-scene="'+site+'"][data-layer="'+layer+'"][data-engine="'+engine+'"][data-status="ready"]').waitFor({timeout:20000});
const shot=async key=>{
 const {width,height}=p.viewportSize();
 const bytes=await p.screenshot({path:dir+key+'.png'});
 const sample=await sharp(bytes).extract({left:Math.floor(width/2)-75,top:Math.floor(height/2)-60,width:150,height:120}).png().toBuffer();
 assert.ok((await sharp(sample).stats()).channels[0].stdev>5,'底图中心为空 '+key);
};
try {
 await p.goto(base+'/lab/?atlas=1&date=1815-06-18&book=waterloo');
 assert.equal(await $('#surface').count(),1,'缺少地图年代切换');
 await ready('world','july','cesium');
 assert.ok((await $('.detail').innerText()).includes('2004-07'));
 await shot('world');
 assert.ok(!requested.some(u=>u.includes('/atlas/kyiv')||u.includes('/provider/')));
 await $('#surface').selectOption('winter');
 await ready('world','january','cesium');
 await shot('winter');
 await $('#surface').selectOption('photo');
 for(const engine of ['cesium','maplibre']){
  if(engine==='maplibre')await $('[data-renderer=maplibre]').click();
  for(const id of ['kyiv','bakhmut','avdiivka','mariupol']){
   await $('[data-id='+id+']').click();
   await ready(id,id,engine);
   assert.ok((await $('.detail').innerText()).includes(sources[id].date));
   const measure=await p.evaluate(()=>window.labMeasure());
   assert.equal(measure.buildings,0);
   assert.ok(measure.camera.zoom<14,'初始卫星视角过近');
   assert.equal(await $('time').innerText(),'1815-06-18');
   await shot(engine+'-'+id);
   await $('#surface').selectOption('history');
   await ready(id,'history',engine);
   assert.ok((await $('.origin').innerText()).includes('2022-01'));
   assert.ok(await p.evaluate(()=>window.labMeasure().buildings)>0);
   await $('#surface').selectOption('photo');
   await ready(id,id,engine);
  }
 }
 await $('.map-options summary').click();
 await $('#provider').selectOption('demo');
 await ready('mariupol','demo','maplibre');
 await $('#provider').selectOption('quota');
 await ready('mariupol','mariupol','maplibre');
 assert.match(await $('.lab-state').innerText(),/额度/);
 await $('#provider').selectOption('off');
 await $('.map-options summary').click();
 await ready('mariupol','mariupol','maplibre');
 await p.setViewportSize({width:375,height:812});
 await p.waitForTimeout(550);
 await shot('mobile');
 assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
 assert.deepEqual(external,[]);
 assert.deepEqual(errors,[]);
 console.log('PASS 四城双版本、季节、双引擎、图层分离、年份、无外联、可选服务回退');
} catch(e){await shot('failed');console.log(errors,(await $('body').innerText()).slice(-420));throw e}finally{await browser.close()}
