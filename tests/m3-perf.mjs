import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
const base=process.env.BASE_URL||'http://127.0.0.1:4173';
const quick=process.argv.includes('--quick');
const folder='test-results/m3/';
const out=folder+(quick?'quick':'performance')+'.json';
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
const viewport={width:1366,height:768};
const report={browser:browser.version(),viewport,version:JSON.parse(fs.readFileSync('dist/lab/install.json')).version,tests:{}};
const save=()=>fs.writeFileSync(out,JSON.stringify(report,null,2));
const quant=(a,p=.95)=>[...a].sort((a,b)=>a-b)[Math.ceil(a.length*p)-1];
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const scene=(p,id,engine)=>p.locator('[data-status="ready"][data-engine="'+engine+'"][data-scene="'+id+'"]').waitFor({timeout:26000});
try {
  for(const engine of ['cesium','maplibre']){
    const run=report.tests[engine]={cold:[],scenes:[],checks:{},motion:[],errors:[]};
    let p;
    for(let i=0;i<(quick?1:5);i++){
      if(p)await p.close();
      p=await browser.newPage({viewport,deviceScaleFactor:1});
      p.on('pageerror',e=>run.errors.push(e.message));
      await p.goto(base+'/lab/?measure=1&engine='+engine);
      await scene(p,'world',engine);
      const cold=await p.evaluate(()=>Math.round(performance.now()));
      assert.equal(await p.evaluate(()=>typeof window.labProbe),'function');
      run.cold.push(cold);
    }
    console.log(engine,'cold ms',run.cold);
    const cdp=await p.context().newCDPSession(p);
    const memory=async()=>Math.round((await cdp.send('Runtime.getHeapUsage')).usedSize/10485.76)/100;
    let peak=0;
    const startDom=await cdp.send('Memory.getDOMCounters');
    for(const id of ['world','east','mountain','river','kyiv','bakhmut','avdiivka','mariupol',...(engine==='cesium'?['scan']:[])]){
      if(id!=='world'){
        await p.evaluate(()=>performance.clearResourceTimings());
        await p.locator(id==='scan'?'.lab-scan':'[data-id="'+id+'"]').click();
        await scene(p,id,engine);
      }
      await wait(450);
      const row=await p.evaluate(()=>{
        const entries=performance.getEntriesByType('resource').filter(r=>r.name.startsWith('http'));
        return {...window.labMeasure(), requests:entries.length,bytes:entries.reduce((s,r)=>s+r.encodedBodySize,0)};
      });
      row.heap=await memory();
      peak=Math.max(peak,row.heap);
      run.scenes.push({id,...row});
      if(!row.buildings)continue;
      for(const pitch of [0,45]){
        await p.evaluate(pitch=>window.labProbe('set',{zoom:14.1,pitch}),pitch);
        await wait(500);
        const sample=await p.evaluate(()=>window.labProbe('sample'));
        run.checks[id+'-'+pitch]=sample;
        assert.ok(sample.screen.length>=100);
        console.log(engine,id,pitch,'screen',sample.screen.length,'picks',sample.hits,'/',sample.count);
      }
    }
    run.peakSampledHeap=peak;
    save();
    await p.locator('[data-id="kyiv"]').click();
    await scene(p,'kyiv',engine);
    await wait(1000);
    for(let pass=0;pass<(quick?1:3);pass++){
      const sampler=setInterval(()=>memory().then(value=>{peak=Math.max(peak,value)}).catch(()=>{}),1000);
      const result=await p.evaluate(async duration=>{
        const start=performance.now();
        let previous=window.labProbe('frames');
        const frames=[];
        let last=start;
        while(performance.now()-start<duration){
          await new Promise(requestAnimationFrame);
          const now=performance.now(),t=(now-start)*Math.PI/5000;
          const count=window.labProbe('frames');
          if(count>previous){frames.push(now-last);last=now;previous=count}
          window.labProbe('set',{lon:30.52+.004*Math.sin(t),lat:50.445+.003*Math.cos(t),pitch:30+22*Math.cos(t),zoom:14.9+.4*Math.sin(t),bearing:15*Math.sin(t)});
        }
        return {elapsed:performance.now()-start,frames};
      },quick?1600:60000);
      clearInterval(sampler);
      run.peakSampledHeap=peak;
      const intervals=result.frames;
      assert.ok(intervals.length>1);
      const row={ms:Math.round(result.elapsed),frames:intervals.length,p50:quant(intervals,.5),p95:quant(intervals),heap:await memory()};
      run.motion.push(row);
      console.log(engine,'pass',pass,row);
      save();
    }
    await p.locator('[data-id="world"]').click();
    await scene(p,'world',engine);
    await cdp.send('HeapProfiler.collectGarbage');
    run.afterRelease={canvases:await p.locator('.lab-map canvas').count(),heap:await memory(),startDom,endDom:await cdp.send('Memory.getDOMCounters')};
    save();
    await p.close();
    assert.deepEqual(run.errors,[]);
  }
  for(const [id,a] of Object.entries(report.tests.cesium.checks)){
    const b=report.tests.maplibre.checks[id];
    const delta=a.screen.map(([x,y],i)=>Math.hypot(x-b.screen[i][0],y-b.screen[i][1]));
    console.log(id,'cross-engine pixel p95',quant(delta).toFixed(2));
    a.crossP95=quant(delta);
  }
  save();
}finally{await browser.close()}
