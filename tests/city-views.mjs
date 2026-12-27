// Fixed views for a visual comparison with the previous local package.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const before=process.argv.includes('--before');
const out='test-results/m10/'+(before?'before':'after')+'/';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
const p=await browser.newPage({viewport:{width:1366,height:768}});
const paths=[],errors=[];
p.on('request',r=>paths.push(new URL(r.url()).pathname));
p.on('pageerror',e=>errors.push(e.message));
const views=[
  ['pitched','mariupol','buildings',37.55012825,47.10046645,18.1,56,32],
  ['west','kyiv','buildings',30.4430933,50.42481176,18.75,24,0],
  ['street','kyiv','buildings',30.425406,50.44615868,18.55,22,-15],
  ['east','kyiv','buildings',30.56816945,50.4762434,18.45,18,15],
  ['kyiv','kyiv','photo',30.534,50.451,14.7,0,0],
  ['bakhmut','bakhmut','photo',38,48.6,14.7,0,0],
  ['avdiivka','avdiivka','photo',37.75,48.14,14.7,0,0],
  ['mariupol','mariupol','photo',37.55,47.1,14.7,0,0]
];
try{
  for(const [name,site,layer,lon,lat,zoom,pitch,bearing] of views){
    paths.length=0;
    const base=process.env.BASE_URL||'http://127.0.0.1:4173';
    await p.goto(base+'/lab/?atlas=1&measure=1&site='+site+'&layer='+layer);
    const ready=p.locator('main[data-engine=cesium][data-status=ready]');
    await ready.waitFor({timeout:30000});
    await p.click('.labels');
    await p.evaluate(v=>window.labProbe('set',v),{lon,lat,zoom,pitch,bearing});
    await p.waitForTimeout(2200);
    if(!before){
      await p.waitForFunction(()=>window.labProbe('loaded')===true,null,{timeout:30000});
      const info=await p.evaluate(()=>window.labMeasure());
      if(layer==='buildings'){
        const tiles=paths.filter(path=>path.includes('/atlas/sharp/'+info.overlay+'/')&&path.endsWith('.webp'));
        assert.ok(tiles.length>0&&tiles.every(t=>!t.includes('%2F')),name);
        if(layer==='buildings')assert.ok(tiles.length<64,name+' 应按需加载');
      }
      assert.equal(await p.innerText('.lab-state'),'');
    }
    await p.screenshot({path:out+name+'.png'});
    console.log(name,paths.filter(x=>x.includes('/sharp/')).length,await p.innerText('.detail'));
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
