import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
const b=await chromium.launch({executablePath:process.env.BROWSER_PATH});
const base=(process.env.BASE_URL||'http://127.0.0.1:4173').replace(/\/$/,'');
try{
 for(const reader of [true,false]){
  const p=await b.newPage({viewport:{width:375,height:812}});
  await p.goto(base+(reader?'/':'/lab/?engine=maplibre'));
  if(reader){
    await p.locator('.welcome-enter').click();
    await p.locator('.header-campaign-btn').click();
    await p.locator('#install-reader').waitFor();
  }else{
    await p.locator('main[data-status="ready"]').waitFor();
    await p.locator('.map-options summary').click();
  }
  const action=p.locator('#manage-cache');
  assert.equal(await action.count(),1,'缺少离线资源管理');
  const name=reader?'atlas-reader-parts':'atlas-lab-parts';
  const part=base+(reader?'/assets/test.js':'/atlas/test.webp')+'?sha='+'f'.repeat(64);
  const active=base+(reader?'/reader-active':'/lab/active');
  const other=base+'/other/assets/example.js?sha='+'f'.repeat(64);
  await p.evaluate(async ({name,part,active,other})=>{
    const cache=await caches.open(name);
    await cache.put(active,new Response(JSON.stringify({version:'old',parts:[{size:4096}]})));
    for(const key of [other,part])await cache.put(key,new Response('old'));
  },{name,part,other,active});
  const keys=()=>p.evaluate(async name=>(await (await caches.open(name)).keys()).map(r=>r.url),name);
  for(const yes of [false,true]){
    let msg='';
    p.once('dialog',d=>{msg=d.message();return yes?d.accept():d.dismiss()});
    await action.click();
    await p.waitForFunction(()=>!document.querySelector('#manage-cache').disabled);
    assert.match(msg,/old/);
    assert.match(msg,/可用/);
    assert.deepEqual((await keys()).sort(),(yes?[other]:[part,active,other]).sort());
  }
  assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
  console.log('PASS',name,'cache cancellation, active removal and namespace isolation');
  await p.close();
 }
}finally{await b.close()}
