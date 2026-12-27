import { chromium } from 'playwright-core';
import { preview } from 'vite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const out=process.env.SOAK_MS?'artifacts/m7/':'artifacts/m6/';
const root=out+'soak-build';
fs.cpSync('dist',root,{recursive:true,force:true});
const port=4188;
const site=await preview({configFile:false,base:'./',build:{outDir:root},preview:{host:'127.0.0.1',port,strictPort:true}});
const base='http://127.0.0.1:'+port;
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
const duration=Number(process.env.SOAK_MS||1800000);
const wait=ms=>new Promise(r=>setTimeout(r,Math.max(0,ms)));
async function check(phone){
 const viewport=phone?{width:390,height:844}:{width:1366,height:768};
 const ctx=await browser.newContext({viewport,isMobile:phone,hasTouch:phone});
 const p=await ctx.newPage(), s=await ctx.newPage();
 const label=phone?'phone':'desktop';
 const errors=[],rounds=[];
 const report={viewport,duration,reader:JSON.parse(fs.readFileSync(root+'/reader.json')).version,browser:browser.version(),errors,rounds,started:new Date(),hash: createHash('sha256').update(fs.readFileSync(root+'/index.html')).digest('hex')};
 const save=()=>fs.writeFileSync(out+'soak-'+label+'.json',JSON.stringify(report,null,2));
 for(const page of [p,s]){
  page.on('pageerror',e=>errors.push(e.message));
  page.on('crash',()=>errors.push('crash '+page.url()));
  page.setDefaultTimeout(28000);
 }
 await p.goto(base);
 await p.locator('.welcome-enter').click();
 await p.waitForFunction(()=>window.__sandboxMap?.isStyleLoaded());
 const perf=await ctx.newCDPSession(p), studio=await ctx.newCDPSession(s);
 const measure=async c=>({heap:(await c.send('Runtime.getHeapUsage')).usedSize,...await c.send('Memory.getDOMCounters')});
 await s.goto(base+'/sim/');
 await s.locator('#mode').selectOption('batch');
 const start=Date.now();
 for(let i=0;i<20;i++){
   const id=['azovstal','kyiv','bakhmut','avdiivka'][i%4];
   try{
     await p.bringToFront();
     await p.evaluate(id=>{location.hash=id},id);
     await p.locator('.history-map[data-ready=true][data-scene="'+id+'"]').waitFor();
     const rail=p.locator('.history-footer nav button');
     assert.equal(await rail.count(),id==='azovstal'?10:7);
     await rail.nth(2).click();
     await p.waitForTimeout(800);
     await p.locator('[aria-label="关闭城市战史"]').click();
     await p.locator('.city-history').waitFor({state:'detached'});
     await s.bringToFront();
     await s.locator('#config-seed').fill(String(100+i));
     await s.locator('#batch-start').click();
     await s.locator('[data-finished=true]').waitFor({state:'attached'});
     await s.locator('#takeover').waitFor();
     assert.equal(await s.locator('#metrics').getAttribute('data-step'),'0');
     assert.ok(await s.evaluate(()=>document.body.scrollWidth<=innerWidth));
     rounds.push({i,id,at:Date.now()-start,main:await measure(perf),sim:await measure(studio)});
     console.log(label,i+1,id,rounds.at(-1).at);
   }catch(e){errors.push(String(e).slice(0,360));console.log(label,i,errors.at(-1))}
   save();
   await wait(start+duration*(i+1)/20-Date.now());
 }
 report.elapsed=Date.now()-start;
 report.end={main:await measure(perf),sim:await measure(studio)};
 save();await ctx.close();
 assert.equal(rounds.length,20);
 assert.deepEqual(errors,[]);
}
try {
 const results=await Promise.allSettled([check(false),check(true)]);
 for(const r of results)if(r.status==='rejected')throw r.reason;
}finally{await browser.close();await site.close()}
