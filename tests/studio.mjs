import fs from 'node:fs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {readPackage} from '../src/campaign/archive.ts';
const base=process.env.BASE_URL||'http://127.0.0.1:4173';
const dir='test-results/studio/';
fs.mkdirSync(dir,{recursive:true});
const b=await chromium.launch({executablePath:process.env.BROWSER_PATH});
const results=[];
const matrix=process.argv.includes('--matrix');
const modes=['live','turn','batch'];
const levels=['block','zone','city'];
try{
 for(const phone of [false,true]){
  for(const mode of modes)for(const level of levels){
   if(!matrix && level!=='zone')continue;
   const id=(phone?'P':'D')+'0'+(1+modes.indexOf(mode)*3+levels.indexOf(level));
   const ctx=await b.newContext({viewport:phone?{width:390,height:844}:{width:1366,height:768},hasTouch:phone,isMobile:phone});
   const p=await ctx.newPage();
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.setDefaultTimeout(6000);
   const loc=sel=>p.locator(sel);
   const click=async sel=>phone?loc(sel).tap():loc(sel).click();
   const tab=key=>click('[data-tab='+key+']');
   const data=async()=>JSON.parse(await loc('#metrics').getAttribute('data-state'));
   const reached=step=>loc('[data-step="'+step+'"]').waitFor({state:'attached',timeout:12000});
   const check=async()=>assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1),id+' width');
   const shot=async name=>p.screenshot({path:dir+id+'-'+name+'.png'});
   const output=async()=>{
     const download=p.waitForEvent('download');
     await click('#export-run');
     const path=dir+id+'.campaign';
     await (await download).saveAs(path);
     return JSON.parse(await readPackage(new File([fs.readFileSync(path)],'test.campaign')));
   };
   try{
    await p.goto(base+'/sim/');
    assert.equal(await p.title(),'推演工坊 · 寰宇沙盘','缺少推演入口');
    await reached(0);
    await click('#new-run');
    await check();
    await shot('start');
    await tab('edit');
    await loc('#rain').fill('120');
    await click('#apply-rain');
    await loc('[role=alert]').filter({hasText:'范围'}).waitFor();
    await loc('#rain').fill('12');
    await click('#apply-rain');
    await tab('scope');
    await loc('#level').selectOption(level);
    await click('#switch-level');
    await loc('[data-level='+level+']').waitFor({state:'attached'});
    await tab('play');
    await loc('#mode').selectOption(mode);
    if(mode==='live'){
      await loc('#speed').selectOption('4');
      await click('#play');
      await p.waitForFunction(()=>+document.querySelector('#metrics').dataset.step>=2);
      await click('#play');
      await p.waitForTimeout(300);
      const prior=await data();
      await p.waitForTimeout(300);
      assert.deepEqual(await data(),prior);
      await click('#play');
      await reached(24);
    }else if(mode==='turn'){
      for(let i=1;i<=6;i++){
        await click('#preview');
        await click('#confirm');
        await reached(i*4);
      }
    }else{
      await loc('#config-repeats').fill('80');
      await click('#batch-start');
      await click('#batch-pause');
      await click('#batch-cancel');
      await loc('#workers').selectOption('1');
      await click('#batch-resume');
      await loc('[data-finished=true]').waitFor({state:'attached',timeout:16000});
      await shot('results');
      const batch=await output();
      assert.equal(new Set(batch.batch.results.map(v=>v.id)).size,batch.batch.results.length);
      assert.equal(batch.checkpoint.step,0);
      assert.equal(batch.batch.results.length,320);
      assert.ok(batch.batch.results.every(r=>!r.error));
      await click('#takeover');
      await reached(24);
    }
    await check();
    const before=await data();
    const pack=await output();
    assert.equal(pack.checkpoint.step,24);
    assert.equal(pack.checkpoint.rain,12);
    assert.equal(pack.checkpoint.fine,{city:17,zone:5,block:0}[level]);
    await tab('review');
    await click('#compare-base');
    await loc('[data-first-diff]').waitFor();
    await shot('review');
    await p.reload();
    await reached(24);
    assert.deepEqual(await data(),before);
    await click('#new-run');
    await reached(0);
    await loc('#import-run').setInputFiles(dir+id+'.campaign');
    await reached(24);
    assert.deepEqual(await data(),before);
    await check();
    assert.deepEqual(errors,[]);
    const peer=results.find(row=>row.level===level);
    if(peer)assert.deepEqual(peer.before,before,'同精度复验 '+id);
    results.push({id,mode,level,before,errors});
    console.log('PASS',id,mode,level,JSON.stringify(before));
    fs.writeFileSync(dir+'results.json',JSON.stringify(results,null,2));
   }catch(e){
    await shot('error');
    console.log(id,errors,(await p.locator('body').innerText()).slice(-400));throw e;
   }finally{await ctx.close()}
  }
 }
}finally{await b.close()}
