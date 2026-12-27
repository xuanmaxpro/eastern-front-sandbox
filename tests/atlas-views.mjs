// Fixed views for a visual comparison with the previous local package.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const before=process.argv.includes('--before');
const out='test-results/m9/'+(before?'before':'after')+'/';
fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
const p=await browser.newPage({viewport:{width:1366,height:768}});
const paths=[],errors=[];
p.on('request',r=>paths.push(new URL(r.url()).pathname));
p.on('pageerror',e=>errors.push(e.message));
const views=[
  ['pitched','mariupol','buildings',37.55012825,47.10046645,18.1,56,32],
  ['outer','avdiivka','buildings',37.8444,48.129,16.45,50,25],
  ['park','kyiv',before?'photo':'park',30.5132,50.4422,17.4,0,0],
  ['satellite','kyiv','photo',30.534,50.451,14.7,0,0],
  ['mountain','mountain','photo',24.5,48.2,13.2,29,-19],
  ['planet','world','photo',86.93,27.97,8.6,12,0],
  ['winter','world','winter',11.2,46.4,8.5,0,0]
];
try{
  for(const [name,site,layer,lon,lat,zoom,pitch,bearing] of views){
    paths.length=0;
    const base=process.env.BASE_URL||'http://127.0.0.1:4173';
    await p.goto(base+'/lab/?atlas=1&measure=1&site='+site+'&layer='+layer);
    const ready=p.locator('main[data-engine=cesium][data-status=ready]');
    await ready.waitFor({timeout:30000});
    if(layer==='winter'){
      await p.selectOption('#surface','winter');
      await ready.waitFor();
    }
    await p.click('.labels');
    await p.evaluate(v=>window.labProbe('set',v),{lon,lat,zoom,pitch,bearing});
    await p.waitForTimeout(2200);
    if(!before){
      await p.waitForFunction(()=>window.labProbe('loaded')===true,null,{timeout:30000});
      const info=await p.evaluate(()=>window.labMeasure());
      if(site==='world')assert.ok(paths.some(path=>path.includes('/earth/'+(layer==='winter'?'january':'july')+'/5/')),name);
      if(site==='mountain'||layer==='park'||layer==='buildings'){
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
