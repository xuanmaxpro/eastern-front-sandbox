import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium} from 'playwright-core';
const base=process.env.BASE_URL||'http://127.0.0.1:4173';
const b=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
const report=[];
try{
 for(const phone of [false,true]){
  const viewport=phone?{width:390,height:844}:{width:1366,height:768};
  const p=await b.newPage({viewport,hasTouch:phone,isMobile:phone,reducedMotion:'reduce'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const $=s=>p.locator(s);
  const click=el=>phone?el.tap():el.click();
  await p.goto(base+'/');
  await click($('.welcome-enter'));
  await p.waitForFunction(()=>window.__sandboxMap?.isStyleLoaded()&&document.querySelector('.timeline__range'));
  const input=await p.evaluate(async()=>{
    const times=[];
    const buttons=sel=>[...document.querySelectorAll(sel)];
    const slider=document.querySelector('.timeline__range');
    const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
    const date=()=>document.querySelector('.timeline__date').innerText;
    async function measure(name,act,check){
      const before=performance.now();
      act();
      await new Promise(requestAnimationFrame);
      if(!check())throw Error(name+' 无反馈');
      times.push({name,ms:performance.now()-before});
    }
    for(let i=0;i<20;i++){
      const tick=buttons('.timeline__ticks button')[i%2+1];
      await measure('chapter',()=>tick.click(),()=>tick.getAttribute('aria-current')==='date');
      const speed=buttons('.speed-btn').find(el=>el.getAttribute('aria-pressed')==='false');
      await measure('speed',()=>speed.click(),()=>speed.getAttribute('aria-pressed')==='true');
      const previous=date();
      await measure('slider',()=>{set.call(slider,6000+10*i);slider.dispatchEvent(new Event('input',{bubbles:true}))},()=>date()!==previous);
      for(const [name,label,next] of [['play','播放推演','暂停播放'],['pause','暂停播放','播放推演']])
        await measure(name,()=>document.querySelector('[aria-label="'+label+'"]').click(),()=>document.querySelector('[aria-label="'+next+'"]'));
    }
    return times;
  });
  assert.equal(input.length,100);
  const p95=input.map(x=>x.ms).sort((a,b)=>a-b)[94];
  report.push({viewport,version:b.version(),p95,input});
  fs.writeFileSync('artifacts/m7/input.json',JSON.stringify(report,null,2));
  console.log('Input',viewport.width,p95);
  await p.goto(base+'/sim/');
  await $('[data-step="0"]').waitFor();
  const source=p.url();
  await click($('[data-tab=edit]'));
  await $('[aria-label="定位建筑"]').selectOption('B02');
  await click($('summary').filter({hasText:'初态与规则'}));
  const stock=$('input[name=stock]');
  assert.equal(await stock.inputValue(),'7');
  await stock.fill('40');
  await click($('button[type=submit]'));
  await $('[role=alert]').filter({hasText:'库存'}).waitFor();
  assert.equal(p.url(),source);
  await stock.fill('13');
  await click($('button[type=submit]'));
  await p.waitForFunction(()=>JSON.parse(document.querySelector('#metrics').dataset.state).stock[1]===13);
  await $('.headline').filter({hasText:'已存本机'}).waitFor();
  assert.notEqual(p.url(),source);
  await p.reload();
  await $('[data-step="0"]').waitFor();
  assert.equal(await $('[aria-label="定位建筑"]').inputValue(),'B02');
  assert.equal(JSON.parse(await $('#metrics').getAttribute('data-state')).stock[1],13);
  await p.goto(source);
  await $('[data-step="0"]').waitFor();
  assert.equal(JSON.parse(await $('#metrics').getAttribute('data-state')).stock[1],7);
  assert.deepEqual(errors,[]);
  await p.close();
  console.log('PASS',viewport.width,'100 feedback events, invalid stock blocked, B02 branch isolated');
 }
}finally{await b.close()}
