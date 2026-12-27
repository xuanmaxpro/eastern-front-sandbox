import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import sharp from 'sharp';

const root='test-results/m10/districts/';
fs.mkdirSync(root,{recursive:true});
const base=process.env.BASE_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
const p=await browser.newPage({viewport:{width:1366,height:768}});
const read=file=>JSON.parse(fs.readFileSync(file));
const core=read('data/buildings/manifest.json').cities;
const suburbs=read('data/suburbs/manifest.json').cities;
const expansion=read('data/expansion/manifest.json').cities;
const errors=[],paths=[],checks=[];
p.on('pageerror',e=>errors.push(e.message));
p.on('request',r=>paths.push(new URL(r.url()).pathname));
p.on('console',msg=>{if(msg.type()==='error')console.error(msg.text().slice(0,180))});
const wait=async(engine,layer)=>{
  await p.locator('main[data-engine='+engine+'][data-status=ready][data-layer='+layer+']').waitFor({timeout:30000});
  await p.waitForTimeout(350);
};
const photo=async name=>{
  const bytes=await p.screenshot({path:root+name+'.png'});
  const center=await sharp(bytes).extract({left:560,top:300,width:240,height:190}).toBuffer();
  assert.ok((await sharp(center).stats()).channels[0].stdev>8,'空白视图 '+name);
};
try{
  for(const engine of ['cesium','maplibre']){
    for(const key of ['cathedral','park','riverfront']){
      paths.length=0;
      await p.goto(base+'/lab/?site=kyiv&measure=1&layer='+key+'&engine='+engine);
      await wait(engine,key);
      const info=await p.evaluate(()=>window.labMeasure());
      assert.equal(info.buildings,0);
      const {focus,n}=read('data/sharp/'+key+'/metadata.json');
      assert.ok(Math.hypot(info.camera.lon-focus[0],info.camera.lat-focus[1])<.0002);
      const requests=paths.filter(path=>path.includes('/sharp/'+key+'/')&&path.endsWith('.webp'));
      assert.ok(requests.length&&requests.length<=n*n);
      assert.match(await p.innerText('.origin'),/Valerii Myronov.*CC BY 4\.0/);
      assert.match(await p.innerText('.detail'),/2021-05/);
      console.log(key,engine,info.first,requests.length,'tiles');
      await photo(engine+'-'+key);
    }
    await p.click('[data-id=river]');
    await wait(engine,'river');
    await p.click('.lab-back');
    await wait(engine,'riverfront');
    assert.equal(await p.inputValue('#surface'),'riverfront');
    for(const [id,extra] of Object.entries(expansion)){
      await p.goto(base+'/lab/?site='+id+'&engine='+engine+'&measure=1&layer=buildings');
      await wait(engine,'buildings');
      assert.equal((await p.evaluate(()=>window.labMeasure())).buildings,core[id].count+extra.count+suburbs[id].count);
      await p.click('.periphery');
      await p.waitForTimeout(850);
      await p.waitForFunction(()=>window.labProbe('loaded')===true);
      const {camera}=await p.evaluate(()=>window.labMeasure());
      const [x,y]=core[id].center;
      const distance=Math.round(111320*Math.hypot((camera.lon-x)*Math.cos(y*Math.PI/180),camera.lat-y));
      assert.ok(distance>3400,id+' '+distance);
      await photo(engine+'-'+id);
      const target=read('public/atlas/buildings/districts.json')[id].focus;
      const block=read('data/expansion/'+id+'.json').find(b=>b.id===target);
      const hit=await p.evaluate(b=>{
        const [lon,lat]=b.center;
        const point=window.labProbe('project',{lon,lat,z:window.labProbe('height',{lon,lat})+b.height});
        return {point,...window.labProbe('pick',{point})};
      },block);
      assert.ok(hit.overlap.includes(block.id),JSON.stringify({id,engine,block:block.id,hit}));
      await p.locator('.lab-map canvas').click({position:{x:hit.point[0],y:hit.point[1]}});
      assert.equal(await p.evaluate(()=>window.labMeasure().selected),hit.id);
      await p.click('.reset');
      assert.equal(await p.evaluate(()=>window.labMeasure().selected),'');
      checks.push({engine,id,distance,target:block.id,hit});
      console.log(engine,id,distance,hit.id,hit.native);
      await p.click('.fringe');
      await p.waitForTimeout(950);
      await p.waitForFunction(()=>window.labProbe('loaded')===true);
      const outer=await p.evaluate(()=>window.labMeasure());
      const q=outer.camera;
      const [w,s,e,n]=extra.bbox;
      assert.ok(q.lon<w||q.lon>e||q.lat<s||q.lat>n);
      assert.deepEqual(outer.grid,suburbs[id].grid);
      const focus=read('public/atlas/suburbs/manifest.json')[id].focus;
      const house=suburbs[id].tiles.flatMap(t=>read('data/suburbs/'+t.file)).find(b=>b.id===focus);
      assert.ok(Math.hypot(house.center[0]-q.lon,house.center[1]-q.lat)<.0002);
      const point=await p.evaluate(b=>{
        const [lon,lat]=b.center;
        const z=window.labProbe('height',{lon,lat})+b.height*.7;
        return window.labProbe('project',{lon,lat,z});
      },house);
      const result=await p.evaluate(point=>window.labProbe('pick',{point}),point);
      assert.ok(result.overlap.includes(house.id),JSON.stringify({id,engine,focus,result}));
      await p.locator('.lab-map canvas').click({position:{x:point[0],y:point[1]}});
      assert.equal((await p.evaluate(()=>window.labMeasure())).selected,result.id);
      await photo(engine+'-fringe-'+id);
      checks.push({engine,id,focus,result,point,outer:q});
      console.log(engine,id,'fringe',focus,result.id);
      await p.click('.reset');
    }
  }
  await p.route('**/sharp/cathedral/**/*.webp',r=>r.fulfill({status:404}));
  await p.goto(base+'/lab/?site=kyiv&layer=cathedral&engine=maplibre');
  await wait('maplibre','cathedral');
  assert.match(await p.innerText('.lab-state'),/基础图层/);
  await p.route('**/suburbs/kyiv.pack',r=>r.fulfill({body:'bad'}));
  await p.goto(base+'/lab/?site=kyiv&layer=buildings&measure=1');
  await wait('cesium','buildings');
  assert.match(await p.innerText('.lab-state'),/郊区数据校验失败/);
  assert.equal(await p.evaluate(()=>window.labMeasure().buildings),core.kyiv.count+expansion.kyiv.count);
  await p.unroute('**/suburbs/kyiv.pack');
  await p.route('**/buildings/kyiv.pack',r=>r.fulfill({body:'bad'}));
  await p.goto(base+'/lab/?site=kyiv&layer=buildings&measure=1');
  await wait('cesium','buildings');
  assert.match(await p.innerText('.lab-state'),/保留中心区楼体/);
  assert.equal(await p.evaluate(()=>window.labMeasure().buildings),core.kyiv.count);
  assert.deepEqual(errors,[]);
  fs.writeFileSync(root+'checks.json',JSON.stringify(checks,null,2));
}catch(err){
  await p.screenshot({path:root+'error.png'});
  console.log(await p.innerText('main'),errors);
  throw err;
}finally{await browser.close()}
