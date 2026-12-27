import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright-core';
const root='test-results/layers/';
fs.mkdirSync(root,{recursive:true});
const base=process.env.BASE_URL||'http://127.0.0.1:4173';
const b=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
const p=await b.newPage({viewport:{width:1440,height:900}});
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
const $=s=>p.locator(s);
const ready=layer=>$('main[data-layer="'+layer+'"][data-scene=kyiv][data-status=ready]').waitFor();
try{
 await p.goto(base+'/lab/?atlas=1&measure=1');
 await $('main[data-status=ready][data-scene=world]').waitFor();
 const [east,west,polar,peak,bed]=await p.evaluate(()=>[[180,12],[-180,12],[0,89],[86.9,28],[0,0]].map(([lon,lat])=>window.labProbe('height',{lon,lat})));
 assert.equal(east,west);
 const seam=await p.evaluate(async()=>Promise.all([180,-180].map(lon=>window.labProbe('fine',{lon,lat:12}))));
 assert.equal(seam[0],seam[1]);
 assert.ok(seam[0]<0&&east<0);
 assert.ok(Number.isFinite(east)&&Number.isFinite(polar)&&polar<0&&peak>1000&&bed<0,JSON.stringify({east,west,polar,peak,bed}));
 await p.goto(base+'/lab/?atlas=1&site=kyiv&date=1815-06-18');
 await ready('kyiv');
 await $('#surface').selectOption('history');
 await ready('history');
 await $('.map-options summary').click();
 for(const name of ['lighting','shadows']){
  await $('#'+name).check();
  await ready('history');
 }
 await $('#hour').fill('8');
 await ready('history');
 await $('#quality').selectOption('high');
 await ready('history');
 await p.screenshot({path:root+'light.png'});
 await $('#quality').selectOption('auto');
 await ready('history');
 await $('#surface').selectOption('photo');
 await ready('kyiv');
 let authorized=true,requests=0;
 await p.route('**/provider/kyiv.webp',async r=>{
  requests++;
  assert.ok(!r.request().headers().authorization&&!r.request().headers().cookie);
  await r.fulfill({path:'public/atlas/kyiv.webp',contentType:'image/webp',
   headers:authorized?{'X-Capture-Date':'2023-09-24','X-Attribution':'Local proxy test'}:{}});
 });
 await $('#provider').selectOption('proxy');
 await ready('proxy');
 assert.match(await $('.origin').innerText(),/Local proxy test/);
 assert.doesNotMatch(await $('.detail').innerText(),/10 m/,'服务未提供分辨率');
 authorized=false;
 await $('#provider').selectOption('off');
 await ready('kyiv');
 await $('#provider').selectOption('proxy');
 await ready('kyiv');
 assert.equal(requests,2);
 assert.match(await $('.lab-state').innerText(),/缺少日期或署名/);
 assert.equal(await $('time').innerText(),'1815-06-18');
 await p.screenshot({path:root+'missing-credit.png'});
 await p.goto(base+'/');
 await $('.welcome-enter').click();
 await p.waitForFunction(()=>window.__sandboxMap?.isStyleLoaded());
 await $('.city-link').click();
 const logs=[];
 for(const id of ['kyiv','bakhmut','avdiivka','azovstal']){
  await $('.scene-switch').selectOption(id);
  await $('.history-map[data-scene="'+id+'"][data-ready=true]').waitFor();
  const rail=$('.history-footer nav button');
  for(let i=0;i<await rail.count();i++){
    const button=rail.nth(i);
    await button.click();
    assert.equal(await button.getAttribute('aria-current'),'step');
    const title=await $('.history-article h3').innerText();
    const date=await button.locator('time').innerText();
    assert.ok(title.trim()&&date.length===5);
    logs.push({id,i,title,date});
  }
 }
 fs.writeFileSync(root+'chapters.json',JSON.stringify(logs,null,2));
 assert.equal(logs.length,31);
 assert.equal(new Set(logs.map(x=>x.id+x.date+x.title)).size,31);
 assert.deepEqual(errors,[]);
 console.log('PASS 31 individual chapters, lighting, shadows, quality, proxy metadata, date retention');
}finally{await b.close()}
