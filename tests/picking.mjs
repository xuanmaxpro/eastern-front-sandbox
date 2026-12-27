import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {buildingPicker} from '../src/lab/picking.ts';

// The engine can report the enclosing block even when clicking its courtyard.
const courtyard={id:'court',center:[1,1],base:0,height:2,
  ring:[[0,0],[10,0],[10,10],[0,10],[0,0]],holes:[[[3,3],[7,3],[7,7],[3,7],[3,3]]]};
const flat=buildingPicker([courtyard],p=>p,()=>courtyard.id);
assert.equal(flat([5,5]).id,'');
assert.equal(flat([1,6]).id,courtyard.id);
assert.equal(flat([10.001,5]).id,'');
const tilted=buildingPicker([courtyard],([x,y],z)=>[x,y-z],()=>undefined);
assert.equal(tilted([5,4]).id,'');
assert.equal(tilted([5,2]).id,courtyard.id);
assert.equal(tilted([5,9]).id,courtyard.id);
// The foreground wall hides part of the second roof in an oblique view.
const rear={id:'rear',base:0,height:1,center:[1,6],ring:[[0,5],[2,5],[2,8],[0,8],[0,5]]};
const front={id:'front',base:0,height:5,center:[1,10],ring:[[0,9],[2,9],[2,11],[0,11],[0,9]]};
const stack=buildingPicker([rear,front],([x,y],z)=>[x,y-z],()=>front.id);
assert.deepEqual(stack([1,6.5]).overlap,['front','rear']);

const dev=process.argv.includes('--dev');
const base=dev?'http://127.0.0.1:4201':(process.env.BASE_URL||'http://127.0.0.1:4173');
const out='test-results/m10/picking/';
fs.mkdirSync(out,{recursive:true});
const choices={
  kyiv:[30.5445,50.4463,199,'kyiv-6c4c3e4d467d2f3e'],
  bakhmut:[38.0039,48.60216,100,'bakhmut-4b25ee97ea87fc20'],
  mariupol:[37.5441,47.10098,66,'mariupol-9958e1c200f02e42'],
};
const cities=['kyiv','bakhmut','avdiivka','mariupol'];
const errors=[],samples={},clicks=[],taps=[],detailed=[],detailedSamples={};
let server,browser;
try{
  if(dev){
    server=await (await import('vite')).createServer({
      configFile:false,server:{host:'127.0.0.1',port:4201,strictPort:true,hmr:false,watch:null},
      optimizeDeps:{entries:['lab/index.html']},cacheDir:'artifacts/m10/picking-vite',
    });
    await server.listen();
  }
  browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
  const p=await browser.newPage({viewport:{width:1366,height:768}});
  const $=sel=>p.locator(sel);
  p.on('pageerror',e=>errors.push(e.message));
  const ready=(city,engine)=>$('main[data-status=ready][data-scene='+city+'][data-engine='+engine+']').waitFor({timeout:22000});
  const camera=async v=>{
    await p.evaluate(v=>window.labProbe('set',v),v);
    await p.waitForTimeout(500);
  };
  const canvas=$('.lab-map canvas');
  const clickAt=async(lon,lat,z,pitch,bearing=0)=>{
    await $('.reset').click();
    await camera({lon,lat,zoom:16,pitch,bearing});
    // Derive the pixel independently from the camera's vertical field of view.
    // The centre ray points at the ground, not the roof, when the view is tilted.
    const {width,height}=await canvas.boundingBox();
    const ground=await p.evaluate(options=>window.labProbe('height',options),{lon,lat});
    const mpp=40075016.686*Math.cos(lat*Math.PI/180)/(512*2**16), angle=pitch*Math.PI/180;
    const x=width/2, y=height/2-(z-ground)*Math.sin(angle)/(mpp-(z-ground)*Math.cos(angle)/(1.5*height));
    const projected=await p.evaluate(options=>window.labProbe('project',options),{lon,lat,z});
    assert.ok(Math.hypot(projected[0]-x,projected[1]-y)<2,'屋顶标注偏差超过 2px');
    await canvas.click({position:{x,y}});
    const selected=await p.evaluate(()=>window.labMeasure().selected);
    return {x,y,selected};
  };
  for(const engine of ['cesium','maplibre']){
    await p.goto(base+'/lab/?measure=1&site=kyiv&engine='+engine,{timeout:90000});
    await ready('kyiv',engine);
    await $('.labels').click();
    for(const city of cities){
      if(city!=='kyiv')await $('[data-id='+city+']').click();
      await ready(city,engine);
      for(const pitch of [0,45]){
        await camera({zoom:14.1,pitch});
        const {hits,count,misses,nativeHits,nativeMisses}=await p.evaluate(()=>window.labProbe('sample'));
        console.log(engine,city,pitch,hits,count,misses);
        samples[engine+'-'+city+'-'+pitch]={hits,count,misses,nativeHits,nativeMisses};
      }
    }
  }
  for(const r of Object.values(samples)){
    assert.equal(r.count,40);
    assert.deepEqual(r.misses,[]);
    assert.equal(r.hits,r.count);
    assert.equal(r.nativeHits+r.nativeMisses.length,r.count);
  }

  for(const engine of ['cesium','maplibre']){
    await p.goto(base+'/lab/?measure=1&site=kyiv&engine='+engine);
    await ready('kyiv',engine);
    await $('.labels').click();
    const wall=await clickAt(30.51094,50.45341,202,58);
    assert.equal(wall.selected,'kyiv-38c9d0b9a9ec54f0','应能点选楼体侧墙');
    const outline=$('.selection-outline path');
    const before=await outline.getAttribute('d');
    assert.ok(before);
    await camera({lon:30.51094,lat:50.45341,zoom:16,pitch:30,bearing:37});
    assert.notEqual(await outline.getAttribute('d'),before);
    await camera({lon:30.51094,lat:50.45335,zoom:16,pitch:0});
    await canvas.click();
    assert.equal(await p.evaluate(()=>window.labMeasure().selected),'','空白位置不得吸附到附近楼体');
    assert.equal(await outline.getAttribute('d'),null);
    for(const [city,[lon,lat,z,id]] of Object.entries(choices)){
      if(city!=='kyiv')await $('[data-id='+city+']').click();
      await ready(city,engine);
      for(const pitch of [0,45,58]){
        const {x,y,selected}=await clickAt(lon,lat,z,pitch,pitch===58?37:0);
        clicks.push({engine,city,pitch,x,y,id,selected});
        assert.equal(selected,id,engine+' '+city+' '+pitch);
        if(city==='kyiv'&&!pitch){
          const other='kyiv-6df073c9336e54c9';
          assert.match(await $('.overlap').innerText(),/重叠.*2/);
          const inner=await outline.getAttribute('d');
          assert.ok(inner);
          await $('.nearby').selectOption(other);
          assert.equal(await p.evaluate(()=>window.labMeasure().selected),other);
          assert.notEqual(await outline.getAttribute('d'),inner);
          await $('.nearby').selectOption(id);
          await p.screenshot({path:out+engine+'-overlap.png'});
        }
      }
    }
    await p.goto(base+'/lab/?layer=buildings&measure=1&site=kyiv&engine='+engine);
    await ready('kyiv',engine);
    assert.equal(await $('main').getAttribute('data-layer'),'buildings');
    await $('.labels').click();
    const court=await clickAt(30.52042,50.44431,180,0);
    assert.equal(court.selected,'kyiv-r12772181');
    assert.equal((await outline.getAttribute('d')).split('M').length,3,'轮廓应包含内院');
    await camera({lon:30.52006,lat:50.44426,zoom:16,pitch:0});
    await canvas.click();
    const empty=await p.evaluate(()=>window.labMeasure().selected);
    assert.equal(empty,'','内院必须留空');
    // The 85 m façade is in front of a different building's roof along this ray.
    const front=await clickAt(30.52272,50.4441652,249,58);
    assert.equal(front.selected,'kyiv-w114572211');
    const overlap=await $('.nearby option').evaluateAll(options=>options.map(o=>o.value));
    assert.ok(overlap.includes('kyiv-w47172513'));
    await p.waitForTimeout(300);
    await p.screenshot({path:out+engine+'-front.png'});
    await $('.nearby').selectOption('kyiv-w47172513');
    const rear=await p.evaluate(()=>window.labMeasure().selected);
    assert.equal(rear,'kyiv-w47172513');
    detailed.push({engine,court,empty,front,overlap,rear});
    for(const city of cities){
      if(city!=='kyiv')await $('[data-id='+city+']').click();
      await ready(city,engine);
      assert.equal(await $('main').getAttribute('data-layer'),'buildings');
      for(const pitch of [0,45]){
        await camera({zoom:14.1,pitch});
        const {hits,count,nativeHits,observations}=await p.evaluate(()=>window.labProbe('sample'));
        const single=observations.filter(r=>r.overlap.length===1);
        const multiple=observations.filter(r=>r.overlap.length>1);
        const missed=observations.filter(r=>!r.overlap.includes(r.target));
        const summary={hits,count,nativeHits,single:single.length,overlap:multiple.length,
          firstOfMultiple:multiple.filter(r=>r.target===r.id).length,missed,observations};
        detailedSamples[engine+'-'+city+'-'+pitch]=summary;
        console.log('detailed',engine,city,pitch,hits,count,'single',single.length,'multiple',multiple.length,'missing',missed.length);
      }
    }
  }
  for(const row of Object.values(detailedSamples)){
    assert.equal(row.count,40);
    assert.equal(row.single+row.overlap,row.count);
    assert.deepEqual(row.missed,[]);
  }
  await p.close();
  const phone=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  phone.on('pageerror',e=>errors.push(e.message));
  for(const engine of ['cesium','maplibre']){
    await phone.goto(base+'/lab/?measure=1&site=kyiv&engine='+engine);
    await phone.locator('main[data-status=ready][data-engine='+engine+']').waitFor();
    await phone.locator('.labels').tap();
    await phone.evaluate(()=>window.labProbe('set',{lon:30.5445,lat:50.4463,zoom:16,pitch:0}));
    await phone.waitForTimeout(500);
    await phone.locator('.lab-map canvas').tap();
    await phone.locator('.overlap').waitFor({timeout:3000});
    const selected=await phone.evaluate(()=>window.labMeasure().selected);
    taps.push({engine,selected});
    assert.equal(selected,choices.kyiv[3]);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',clicks.length,'roof clicks,',taps.length,'emulated taps, walls, courtyard, empty space, overlap and 640 historical + 640 detailed samples');
}finally{
  fs.writeFileSync(out+'picking.json',JSON.stringify({samples,clicks,taps,detailed,detailedSamples,errors},null,2));
  await browser?.close();
  await server?.close();
}
