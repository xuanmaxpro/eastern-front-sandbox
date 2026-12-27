import assert from 'node:assert/strict';
import fs from 'node:fs';
import sharp from 'sharp';
import { chromium } from 'playwright-core';

const base = process.env.BASE_URL || 'http://127.0.0.1:4173';
const folder = 'test-results/m3/';
fs.mkdirSync(folder,{recursive:true});
const manifest=JSON.parse(fs.readFileSync('public/m3/manifest.json','utf8'));
const browser = await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:1366,height:768},deviceScaleFactor:1});
const report={browser:browser.version(),version:manifest.version,errors:[],external:[],scenes:[],checks:[]};
const $=s=>page.locator(s).first();
page.setDefaultTimeout(22000);
page.on('pageerror',e=>{report.errors.push(e.message);console.error(e.message)});
page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,260))});
page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(base).origin)report.external.push(r.url())});
const ready=(engine,id)=>$('[data-status="ready"][data-engine="'+engine+'"][data-scene="'+id+'"]').waitFor();
const shot=name=>page.screenshot({path:folder+name+'.png'});
const lab = base+'/lab/?date=2023-10-14';
const selectScene=async (id,engine)=>{
  await $('.lab-route [data-id="'+id+'"]').click();
  await ready(engine,id);
};
const toggle=async (engine,id)=>{
  await $('[data-renderer="'+engine+'"]').click();
  await ready(engine,id);
};
try {
  await page.goto(lab);
  await ready('cesium','world');
  assert.ok((await $('body').innerText()).includes('2023-10-14'));
  for(const engine of ['cesium','maplibre']){
    if(engine==='maplibre')await toggle(engine,'world');
    for (const {id,city} of manifest.scenes){
      if(id!=='world')await selectScene(id,engine);
      await page.waitForTimeout(500);
      const measure=await page.evaluate(()=>window.labMeasure());
      assert.ok(measure.canvas && measure.frames>0);
      assert.equal(await page.locator('.lab-map canvas').count(),1);
      if(city){
        const pos=await $('[data-pick]').boundingBox();
        assert.ok(pos);
        await page.mouse.click(pos.x+pos.width/2,pos.y+pos.height/2);
        await $('.lab-picked').waitFor();
        const label=await $('.lab-picked').innerText();
        assert.ok(label.includes(id+'-') && label.includes('示意'));
        if(id==='kyiv'){
          const other=engine==='cesium'?'maplibre':'cesium';
          await toggle(other,id);
          assert.equal(await $('.lab-picked').innerText(),label);
          await toggle(engine,id);
          assert.equal(await $('.lab-picked').innerText(),label);
        }
      }
      await shot(engine+'-'+id);
      report.scenes.push({engine,id,...measure});
      console.log(engine,id,measure.first,measure.frames);
    }
    await $('.lab-back').click();
    await ready(engine,'avdiivka');
    await selectScene('world',engine);
  }
  await toggle('cesium','world');
  await $('.lab-scan').click();
  await ready('cesium','scan');
  await shot('scan');
  const center=await sharp(folder+'scan.png').extract({left:560,top:260,width:240,height:180}).toBuffer();
  assert.ok((await sharp(center).stats()).channels[0].stdev>4,'scan must draw a textured model');
  report.scenes.push({engine:'cesium',id:'scan',...await page.evaluate(()=>window.labMeasure())});
  await $('.lab-back').click();
  await ready('cesium','world');
  report.checks.push('two engines, four cities, same IDs, back, independent 3D Tiles');
  assert.deepEqual(report.external,[]);
  assert.deepEqual(report.errors,[]);
} catch(error) {
  console.log((await $('body').innerText()).slice(-520));
  await shot('error');
  throw error;
} finally {
  fs.writeFileSync(folder+'run.json',JSON.stringify(report,null,2));
  await browser.close();
}
