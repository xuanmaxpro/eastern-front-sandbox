import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { readPackage } from '../src/campaign/archive.ts';
import { SAMPLE_CAMPAIGN } from '../src/campaign/model.ts';

const base = process.env.BASE_URL || 'http://127.0.0.1:4173';
const dir = 'test-results/packages/';
const data = name => fs.readFileSync(dir + name);
const unpack = async name => JSON.parse(await readPackage(new File([data(name)], name)));
const fog = await unpack('reordered.campaign');
const raw = JSON.parse(data('extended.json'));
const browser = await chromium.launch({executablePath:process.env.BROWSER_PATH, args:['--enable-gpu','--ignore-gpu-blocklist']});
const errors = [];
try {
  for (const mode of ['normal','readonly','quota']) {
    const p = await browser.newPage({ viewport:{width:1366,height:768} });
    p.setDefaultTimeout(12000);
    p.on('pageerror',e=>errors.push(e.message));
    const $ = s=>p.locator(s).first();
    const snap = async name=>p.screenshot({path:dir+name+'.png'});
    const input = $('.campaign-modal input[type=file]');
    const upload = async file=>{
      await input.setInputFiles(typeof file==='string'?dir+file:{name:'test.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
    };
    const ready = async () => {
      await $('.campaign-modal').waitFor({state:'detached'});
      await $('.reader-brief h2').waitFor();
    };
    const select = async sel=>{await $(sel).click();await ready()};
    async function library() {
      await $(await $('.reader').count()?'.atlas-top .atlas-gold':'.header-campaign-btn').click();
      await $('.atlas-shelf').waitFor();
    }
    async function download(name) {
      const file=p.waitForEvent('download');
      await $('button[aria-label="导出战役包"]').click();
      await (await file).saveAs(dir+name);
      return unpack(name);
    }
    await p.goto(base);
    await $('.welcome-enter').click();
    await library();
    if(mode!=='normal') {
      if(mode==='readonly') await p.evaluate(()=>{
        const transaction=IDBDatabase.prototype.transaction;
        IDBDatabase.prototype.transaction=function(stores,mode,options){
          return transaction.call(this,stores,this.name==='atlas-library'?'readonly':mode,options);
        };
      });
      else {
        const cdp = await p.context().newCDPSession(p);
        await cdp.send('Storage.overrideQuotaForOrigin',{origin:new URL(base).origin,quotaSize:1});
      }
      await upload(SAMPLE_CAMPAIGN);
      await ready();
      await p.getByText(/临时浏览/).waitFor();
      assert.deepEqual(await download(mode+'.campaign'),SAMPLE_CAMPAIGN);
      await snap(mode);
      await p.reload();
      await library();
      await p.waitForTimeout(350);
      assert.equal(await p.locator('.shelf-row').count(),0);
      console.log(mode,'temporary warning, backup and unchanged shelf PASS');
      await p.close();
      continue;
    }
    await upload('extended.json');
    await ready();
    await $('.scenario summary').click();
    assert.match(await $('.scenario').innerText(),/geography.custom/);
    assert.ok(!(await $('.reader-brief article').innerText()).includes(raw.snapshots[0].events[0].summary));
    await $('[aria-label="下一阶段"]').click();
    assert.ok((await $('.reader-brief article').innerText()).includes(raw.snapshots[0].events[0].summary));
    assert.deepEqual(await download('extended.campaign'),raw);
    await $('.reader-city select').selectOption('local0');
    await $('.history-map[data-ready="true"]').waitFor();
    await p.goBack();
    await $('.city-history').waitFor({state:'detached'});
    assert.equal(await $('.reader-brief h2').innerText(),raw.snapshots[1].phase);
    await p.getByText('创建假设情景',{exact:true}).click();
    await $('.scenario button').click();
    await p.getByText(/假设情景 · 第 0 步/).waitFor();
    const migrated=await download('copy.campaign');
    assert.equal(migrated.startDate,'1900-03-03');
    assert.equal(await $('.reader-brief h2').innerText(),raw.snapshots[1].phase);
    await library();
    await p.locator('.shelf-row').nth(1).waitFor();
    const missing=structuredClone(fog);
    missing.maps=[{id:'atlas-base',version:'3'},{id:'west',version:'1'}];
    for (const [file,match] of [['duplicate.campaign',/重复/],[missing,/atlas-base@3.*west@1/],[{...raw,source:'file:///archive'},/链接/]]) {
      await upload(file);
      await p.locator('.campaign-errors').filter({hasText:match}).waitFor();
      assert.equal(await p.locator('.shelf-row').count(),2);
    }
    await snap('blocked');
    await upload('reordered.campaign');
    await ready();
    assert.deepEqual(await download('restored.campaign'),fog);
    await p.getByText(/假设情景 · 第 11 步/).click();
    await $('.scenario select').selectOption('b2');
    assert.match(await $('.scenario').innerText(),/库存 7 份/);
    await $('.scenario select').selectOption('b1');
    assert.match(await $('.scenario').innerText(),/库存 3 份/);
    await $('.scenario input').fill('3');
    await $('.scenario input').press('ArrowLeft');
    assert.equal(await $('.reader-brief h2').innerText(),raw.snapshots[0].phase);
    await $('.scenario button').scrollIntoViewIfNeeded();
    await snap('queue');
    await $('.scenario button').click();
    await p.getByText(/待执行 2 项/).first().waitFor();
    const branch=await download('branch.campaign');
    assert.equal(branch.parent.id,fog.id);
    assert.equal(branch.checkpoint.queue.at(-1).objectId,'b1');
    assert.equal(branch.checkpoint.queue.at(-1).delta,3);
    await p.reload();
    await library();
    await p.locator('.shelf-row').nth(3).waitFor();
    await p.locator('.shelf-row').filter({hasText:fog.title}).filter({hasText:'第 11 步'}).locator('b').click();
    await ready();
    assert.deepEqual(await download('reopened.campaign'),fog);
    await p.setViewportSize({width:375,height:812});
    await p.getByText(/假设情景 · 第 11 步/).click();
    await $('.scenario select').selectOption('b2');
    await $('.scenario button').scrollIntoViewIfNeeded();
    await snap('mobile');
    assert.ok(await p.evaluate(()=>document.body.scrollWidth <= innerWidth));
    await $('.scenario button').click();
    await p.getByText(/待执行 2 项/).first().waitFor();
    await library();
    await p.getByText(raw.title,{exact:true}).click();
    await ready();
    assert.deepEqual(await download('original.campaign'),raw);
    await library();
    await select('.shelf-export button:last-child');
    await p.getByText('创建假设情景',{exact:true}).click();
    await $('.scenario button').click();
    await p.getByText(/假设情景 · 第 0 步/).waitFor();
    console.log('PASS extended v2, date and back, retained original, copy, duplicate, missing versions, link, reordered v1 scenario, queue, branch, reload, mobile and eastern copy');
    await p.close();
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close()}
