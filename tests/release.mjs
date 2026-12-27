import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import fs from 'node:fs';
import path from 'node:path';
const base=process.env.BASE_URL;
const root=process.env.RELEASE_DIR;
const fixture=file=>path.join(root,'history',file);
const prefix=new URL(base+'/').pathname;
const out='test-results/release/'+(prefix==='/'?'root':'pages')+'/';
fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
const page=await b.newPage();
const errors=[],bad=[],urls=new Set();
const $=s=>page.locator(s);
page.on('pageerror',e=>errors.push(e.message));
page.on('response',r=>{
 const url=new URL(r.url());
 if(!url.protocol.startsWith('http'))return;
 if((!r.ok()&&r.status()!==304)||!url.pathname.startsWith(prefix)||url.origin!==new URL(base).origin)bad.push([url.href,r.status()]);
 urls.add(url.pathname);
});
page.setDefaultTimeout(18000);
try {
 await page.goto(base+'/');
 await $('.welcome-enter').click();
 await page.waitForFunction(()=>window.__sandboxMap?.isStyleLoaded()&&document.querySelectorAll('.sp-marker').length===17);
 await page.evaluate(()=>document.fonts.ready);
 assert.ok([...urls].some(u=>u.endsWith('.woff2')));
 await $('.header-campaign-btn').click();
 const upload=$('.campaign-modal input[type=file]');
 await upload.setInputFiles({name:'damaged.campaign',mimeType:'application/zip',buffer:Buffer.from('PK00')});
 await $('.campaign-errors').waitFor();
 await upload.setInputFiles(fixture('docs/m1-m2/fog-river-step11.campaign'));
 await $('.reader-brief h2').waitFor();
 await $('[aria-label="下一阶段"]').click();
 await $('.atlas-top .atlas-gold').click();
 assert.match(await $('.shelf-row').first().innerText(),/第 11 步/);
 await page.screenshot({path:out+'import.png'});
 await page.goto(base+'/lab/?atlas=1&site=kyiv&date=2023-10-14');
 await $('main[data-status=ready][data-engine=cesium][data-scene=kyiv]').waitFor();
 assert.equal(await $('time').innerText(),'2023-10-14');
 assert.ok(urls.has(prefix+'m3/manifest.json'));
 assert.ok(urls.has(prefix+'atlas/kyiv.webp'));
 await page.screenshot({path:out+'deep-link.png'});
 await page.goto(base+'/sim/');
 await $('#import-run').setInputFiles(fixture('docs/m4/fog-step11.campaign'));
 await $('[data-step="11"]').waitFor();
 await $('[data-tab=edit]').click();
 await $('#rain').fill('12');
 await $('#apply-rain').click();
 await $('#next').click();
 await $('[data-step="12"]').waitFor();
 await $('.headline').filter({hasText:'已存本机'}).waitFor();
 const saved=page.url();
 await page.reload();
 await $('[data-step="12"]').waitFor();
 assert.equal(JSON.parse(await $('#metrics').getAttribute('data-state')).wet,60);
 await page.screenshot({path:out+'step12.png'});
 assert.deepEqual(bad,[]);
 if(prefix==='/'){
  const old=await preview({configFile:false,base:'./',build:{outDir:path.join(root,'previous')},preview:{host:'127.0.0.1',port:4197,strictPort:true}});
  const back=await b.newPage();
  try{
   await back.goto('http://127.0.0.1:4197/');
   await back.locator('.welcome-enter').click();
   await back.waitForFunction(()=>document.querySelectorAll('.sp-marker').length===17);
   await back.locator('.header-campaign-btn').click();
   await back.locator('.campaign-modal input[type=file]').setInputFiles(fixture('public/city-template.json'));
   await back.locator('.reader-brief h2').waitFor();
   await back.screenshot({path:out+'previous.png'});
  }finally{await back.close();await old.close()}
  await page.goto(saved);
  await $('[data-step="12"]').waitFor();
 }
 assert.deepEqual(errors,[]);
 console.log('PASS',prefix,urls.size,'local resources, font, damaged import, v1, deep links, fork and reload');
} catch(e){console.log(errors,bad.slice(0,8),(await $('body').innerText()).slice(0,200));throw e}
finally{await b.close()}
