import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const out = 'test-results/replay';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.BROWSER_PATH, args: ['--enable-gpu','--ignore-gpu-blocklist'] });
const p = await browser.newPage({ viewport: { width:1440,height:900 }, hasTouch:true, reducedMotion:'reduce' });
const errors = [];
p.on('pageerror',e => errors.push(e.message));
p.setDefaultTimeout(15000);
const one = s => p.locator(s).first();
const click = s => one(s).click();
const shot = name => p.screenshot({path: out + '/' + name + '.png'});
const range = one('.timeline__range');
const date = () => one('.timeline__date').innerText();
const check = (name, actual, expected) => {
  console.log(name, JSON.stringify(actual));
  try { assert.deepEqual(actual, expected); } catch { errors.push({name,actual,expected}); }
};
const cityDate = async id => {
  await one('.history-map[data-ready=true][data-scene=' + id + ']').waitFor();
  return one('.history-meta time').innerText();
};
const closeCity = async () => {
  await click('[aria-label="关闭城市战史"]');
  await one('.city-history').waitFor({state:'detached'});
};
const jump = (center, zoom) => p.evaluate(([center,zoom]) => {
  window.__sandboxMap.jumpTo({center,zoom});
},[center,zoom]);
const view = () => p.evaluate(() => {
  const m = window.__sandboxMap;
  return [m.getZoom(), ...m.getCenter().toArray(), m.getPitch(),m.getBearing()].map(v=>v.toFixed(4));
});
try {
  await p.goto(process.env.BASE_URL || 'http://127.0.0.1:4173');
  await p.waitForFunction(()=>window.__sandboxMap?.isStyleLoaded() && document.querySelectorAll('.sp-marker').length === 17);
  await click('.welcome-enter');
  check('first day events',await p.locator('.left-panel .event-card time').allInnerTexts(),['2022.02.24']);
  const zones = one('.left-panel .layer-row');
  await zones.click();
  check('zones hidden',await zones.getAttribute('aria-checked'),'false');
  for (const [id,center,value,day,chapter] of [
    ['kyiv',[30.523,50.45],250,'2022.03.04','2022.03.04'],
    ['avdiivka',[37.75,48.14],7500,'2023.10.14','2023.10.13'],
  ]) {
    await range.fill(String(value));
    await jump(center,8.6);
    await one('.city-gate').waitFor();
    await p.waitForTimeout(400);
    const marker = '.sp-marker[data-id="' + id + '"]';
    await click(marker + ' .sp-pin');
    await p.waitForTimeout(550);
    const before = await view();
    check(id+' main',await date(),day);
    await shot(id+'-main');
    await click('.sp-card .atlas-gold');
    check(id+' card',await cityDate(id),chapter);
    if (day !== chapter) {
      const note=await one('.chapter-day').innerText();
      check(id+' displayed day',note.includes(day.replaceAll('.','-')),true);
    }
    await shot(id+'-inside');
    await closeCity();
    check(id+' return',[await view(),await date(),await one(marker).getAttribute('aria-pressed')],[before,day,'true']);
    check(id+' layer',await zones.getAttribute('aria-checked'),'false');
    await shot(id+'-return');
    if (await one('.sp-card').isVisible()) await click('.sp-card__close');
    await one('.map-stage .map-canvas').hover({position:{x:290,y:450}});
    await p.mouse.wheel(0,-120);
    check(id+' wheel',await cityDate(id),chapter);
    await closeCity();
  }
  const gate = one('.city-gate');
  check('gate pointer',await gate.evaluate(el=>getComputedStyle(el).pointerEvents),'auto');
  if (await gate.evaluate(el=>getComputedStyle(el).pointerEvents==='auto')) {
    await gate.click();
    check('gate date',await cityDate('avdiivka'),'2023.10.13');
    await one('.scene-switch').selectOption('kyiv');
    await one('.scene-switch').selectOption('avdiivka');
    check('fast scene switch',await cityDate('avdiivka'),'2023.10.13');
    await p.goBack();
    await one('.city-history').waitFor({state:'detached'});
  }
  await zones.click();
  for (const [width,height] of [[667,375],[568,320]]) {
    await p.setViewportSize({width,height});
    const speed=one('[aria-label="2 倍速"]');
    if(await speed.isVisible()) await speed.tap();
    check('speed '+width,await speed.getAttribute('aria-pressed'),'true');
    if (await speed.isVisible()) await one('[aria-label="1 倍速"]').tap();
    await shot('landscape-'+width);
    for(const visible of [true,false,true,false]){
      await one('.mobile-dock__peek-btn').tap();
      check('drawer '+width,await one('.mobile-dock__body').isVisible(),visible);
    }
  }
  await p.setViewportSize({width:1024,height:768});
  await p.waitForTimeout(500);
  await range.fill('250');
  const cdp=await p.context().newCDPSession(p);
  for(const [start,end] of [[9.5,9],[8.6,9.1]]){
    await jump([30.523,50.45],start);
    await gate.waitFor();
    const box=await one('.map-stage .map-canvas').boundingBox();
    const touch=(type,r)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:r?[-1,1].map((s,id)=>({
      id,x:box.x+box.width/2+s*r,y:box.y+box.height/2
    })):[]});
    await touch('touchStart',100);
    for(let i=1;i<=15;i++){
      await touch('touchMove',100*2**((end-start)*i/15));
      await p.waitForTimeout(35);
    }
    await p.waitForTimeout(250);
    await touch('touchEnd');
    await p.waitForTimeout(1400);
    const zoom=Number((await view())[0]);
    check('gesture '+start,[Math.abs(zoom-end)<.12,await p.locator('.city-history').count()],[true,end>start?1:0]);
    await shot('pinch-'+start);
    if(await one('.city-history').isVisible()) await closeCity();
  }
  await p.setViewportSize({width:1440,height:900});
  check('scale available',await one('.time-scale').isVisible(),true);
  if (await one('.time-scale').isVisible()) {
    await click('.time-scale');
    check('calendar day',await date(),'2022.03.04');
    await range.press('ArrowRight');
    check('calendar arrow',await date(),'2022.03.05');
    await click('.time-scale');
    check('node day',await date(),'2022.03.05');
    await click('.play-btn');
    await click('.city-link');
    await cityDate('azovstal');
    await closeCity();
    check('resume',await one('.play-btn').getAttribute('aria-pressed'),'true');
    await click('.play-btn');
  }
  assert.deepEqual(errors,[]);
} catch(e) {
  await shot('failure');
  console.log(errors);
  throw e;
} finally { await browser.close(); }
