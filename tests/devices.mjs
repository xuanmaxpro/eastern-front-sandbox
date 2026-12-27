import { preview } from 'vite';
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const profile=process.argv[2]||'auto', quick=process.argv.includes('--quick');
const dir='artifacts/m6/';
const old=profile==='original', root=old?'artifacts/m0/pages':dir+'profile-'+profile;
const port=old?4192:profile==='auto'?4193:4194;
if(!old)fs.cpSync('dist',root,{recursive:true,force:true});
const file=dir+profile+(quick?'-quick':'')+'.json';
const web=await preview({configFile:false,base:'./',build:{outDir:root},preview:{host:'127.0.0.1',port,strictPort:true}});
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
const report={profile,version:browser.version(),date:new Date(),html:fs.readFileSync(root+'/index.html','utf8'),devices:[]};
const save=()=>fs.writeFileSync(file,JSON.stringify(report,null,2));
const percentile=(a,q)=>a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*q)-1];
try {
 for(const phone of [false,true]){
  const viewport=phone?{width:390,height:844}:{width:1366,height:768};
  const row={viewport,cold:[],motion:[],errors:[]};
  report.devices.push(row);
  let p;
  for(let i=0;i<(quick?1:5);i++){
    if(p)await p.context().close();
    p=await browser.newPage({viewport,isMobile:phone,hasTouch:phone,deviceScaleFactor:1});
    p.on('pageerror',e=>row.errors.push(e.message));
    await p.goto('http://127.0.0.1:'+port+'/');
    await p.locator('.welcome-enter').click();
    await p.waitForFunction(()=>window.__sandboxMap?.isStyleLoaded()&&document.querySelectorAll('.sp-marker').length===17&&document.querySelector('.timeline__date')?.textContent?.length);
    row.cold.push(await p.evaluate(()=>Math.round(performance.now())));
    if(!old){
      await p.locator('.terrain-tools>button').click();
      assert.equal(await p.locator('#render-quality').count(),1,'缺少手动画质和自动档');
      await p.locator('#render-quality').selectOption(profile);
      await p.locator('[aria-label="收起地形设置"]').click();
    }
  }
  row.coldMedian=percentile(row.cold,.5);
  await p.evaluate(()=>window.__sandboxMap.jumpTo({center:[25,48.2],zoom:7.3,pitch:38,bearing:0})&&true);
  await p.waitForFunction(()=>window.__sandboxMap.areTilesLoaded());
  await p.waitForTimeout(650);
  console.log(profile,viewport,'cold',row.cold);
  for(let i=0;i<(quick?1:3);i++){
    const result=await p.evaluate(async duration=>{
      const map=window.__sandboxMap,delays=[],ratios=new Set();
      let previous=performance.now(),start=previous;
      const tick=()=>{
        const now=performance.now();
        delays.push(now-previous);previous=now;
        ratios.add(map.getPixelRatio());
      };
      map.on('render',tick);
      while(performance.now()-start<duration){
        const t=(performance.now()-start)*Math.PI/5000;
        map.jumpTo({center:[25+.7*Math.sin(t),48.2+.42*Math.cos(t)],zoom:7.3+.6*Math.sin(t),pitch:38+16*Math.sin(t),bearing:18*Math.cos(t)});
        await new Promise(requestAnimationFrame);
      }
      map.off('render',tick);
      return {elapsed:Math.round(performance.now()-start),delays,ratios:[...ratios]};
    },quick?1200:60000);
    assert.ok(result.delays.length>=5);
    const metric={ms:result.elapsed,frames:result.delays.length,ratios:result.ratios,p95:percentile(result.delays,.95),max:Math.max(...result.delays)};
    row.motion.push(metric);
    save();console.log(profile,i,metric);
  }
  const input=await p.evaluate(async()=>{
    const slider=document.querySelector('.timeline__range');
    const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
    const times=[];
    for(let i=0;i<100;i++){
      const before=document.querySelector('.timeline__date').textContent,t=performance.now();
      set.call(slider,String((i%2?2500:7500)+i));
      slider.dispatchEvent(new Event('input',{bubbles:true}));
      await new Promise(requestAnimationFrame);
      if(before===document.querySelector('.timeline__date').textContent)throw Error('日期未响应');
      times.push(performance.now()-t);
    }
    return times;
  });
  row.sliderP95=percentile(input,.95);
  row.inputSamples=input;
  assert.deepEqual(row.errors,[]);
  save();
  await p.close();
 }
}finally{await browser.close();await web.close()}
