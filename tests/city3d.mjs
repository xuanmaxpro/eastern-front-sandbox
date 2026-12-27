import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import sharp from 'sharp';
const root='test-results/m10/';
fs.mkdirSync(root,{recursive:true});
const base=process.env.BASE_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
const p=await browser.newPage({viewport:{width:1366,height:768}});
const errors=[],requested=[],results=[];
p.on('pageerror',e=>errors.push(e.message));
p.on('console',m=>{if(m.type()==='error')console.log('ERROR',m.text().slice(-1200))});
p.on('request',r=>requested.push(new URL(r.url()).pathname));
const $=s=>p.locator(s);
const catalog=JSON.parse(fs.readFileSync('data/buildings/manifest.json'));
const extra=JSON.parse(fs.readFileSync('data/expansion/manifest.json'));
const suburbs=JSON.parse(fs.readFileSync('data/suburbs/manifest.json')).cities;
const ready=(id,engine,layer='buildings')=>$('main[data-status=ready][data-layer='+layer+'][data-scene='+id+'][data-engine='+engine+']').waitFor({timeout:22000});
try{
  await p.goto(base+'/lab/?layer=buildings&site=kyiv&date=2023-10-14&measure=1');
  for (const engine of ['cesium','maplibre']){
    if(engine==='maplibre')await $('[data-renderer=maplibre]').click();
    for(const [id,city] of Object.entries(catalog.cities)){
      if(engine==='cesium'&&id==='kyiv')assert.ok(!requested.some(u=>u.endsWith('/mariupol.json')));
      else await $('[data-id='+id+']').click();
      await ready(id,engine);
      const metrics=await p.evaluate(()=>window.labMeasure());
      assert.equal(metrics.buildings,city.count+extra.cities[id].count+suburbs[id].count);
      assert.equal(metrics.overlay,id);
      assert.ok(metrics.streets,'缺少详细道路 '+id);
      const bytes=await p.screenshot({path:root+engine+'-'+id+'.png'});
      const sample=await sharp(bytes).extract({left:500,top:300,width:440,height:300}).toBuffer();
      assert.ok((await sharp(sample).stats()).channels[0].stdev>9,'楼群未绘制');
      const pin=$('.pin[data-pick]');
      await pin.click();
      const label=await $('.lab-picked').innerText();
      assert.match(label,/OSM 标注|层推算|估算/);
      await $('.reset').click();
      assert.equal((await p.evaluate(()=>window.labMeasure())).selected,'');
      const summary={engine,id,count:metrics.buildings,first:metrics.first,label};
      results.push(summary);
      console.log(summary);
    }
  }
  await p.setViewportSize({width:390,height:844});
  await $('#surface').selectOption('photo');
  await ready('mariupol','maplibre','mariupol');
  assert.equal((await p.evaluate(()=>window.labMeasure())).buildings,0);
  await $('.city-layer').click();
  await ready('mariupol','maplibre');
  assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
  await p.screenshot({path:root+'city-mobile.png'});
  await p.route('**/buildings/kyiv.json',r=>r.fulfill({body:'[]',contentType:'application/json'}));
  await $('[data-id=kyiv]').click();
  await ready('kyiv','maplibre','history');
  assert.match(await $('.lab-state').innerText(),/已恢复/);
  assert.equal((await p.evaluate(()=>window.labMeasure())).buildings,catalog.cities.kyiv.original);
  assert.deepEqual(errors,[]);
  fs.writeFileSync(root+'city.json',JSON.stringify(results,null,2));
} catch(e){
  console.log(errors,await $('main').innerText());
  await p.screenshot({path:root+'city-error.png'});
  throw e;
} finally {await browser.close()}
