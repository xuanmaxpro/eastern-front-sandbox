import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { SAMPLE_CAMPAIGN } from '../../src/campaign/model.ts';

const base = process.env.BASE_URL || 'http://127.0.0.1:4173';
const out = 'test-results/m0/cases';
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_PATH,
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
});
const shot = (p, name) => p.screenshot({ path: out + '/' + name + '.png' });
const results = {};
async function run(name, test, width = 1440, height = 900, touch = false) {
  const p = await browser.newPage({ viewport: { width, height }, hasTouch: touch });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  try {
    await p.goto(base);
    await p.waitForFunction(() => window.__sandboxMap?.isStyleLoaded() && document.querySelectorAll('.sp-marker').length === 17);
    await p.locator('.welcome-enter').click();
    results[name] = await test(p, errors);
    if (!results[name].blocked) assert.deepEqual(errors, []);
  } catch (e) {
    await shot(p, name + '-failure');
    results[name] = { observed: results[name], error: String(e), errors };
    console.error(name, e);
    process.exitCode = 1;
  } finally {
    await p.close();
    console.log(name, results[name]);
    fs.writeFileSync(out + '/results.json', JSON.stringify(results, null, 2));
  }
}
const mainState = p => p.evaluate(() => ({
  date: document.querySelector('.timeline__date').innerText,
  selected: document.querySelector('.sp-marker.is-selected')?.dataset.id ?? null,
  zoom: window.__sandboxMap.getZoom(), center: window.__sandboxMap.getCenter().toArray(),
}));

for (const [id, center, value, date, expected] of [
  ['kyiv', [30.523, 50.45], 250, '2022.03.04', '2022.03.04'],
  ['avdiivka', [37.75, 48.14], 7500, '2023.10.14', '2023.10.13'],
]) {
  await run(id, async p => {
    await p.locator('.timeline__range').fill(String(value));
    await p.evaluate(center => { window.__sandboxMap.jumpTo({ center, zoom: 8.6 }); }, center);
    await p.locator('.city-gate').waitFor();
    await p.waitForTimeout(650);
    await p.locator('.sp-marker[data-id="' + id + '"] .sp-pin').click();
    await p.waitForTimeout(600);
    const before = await mainState(p);
    assert.equal(before.date, date);
    assert.equal(before.selected, id);
    await shot(p, id + '-before');
    // The point dialog suppresses wheel crossing. Test its own button before the wheel.
    const city = p.locator('.history-map[data-scene="' + id + '"][data-ready=true]');
    const gate = await p.locator('.city-gate').evaluate(el => {
      const r = el.getBoundingClientRect();
      return { pointerEvents: getComputedStyle(el).pointerEvents,
        target: document.elementFromPoint(r.x + r.width/2, r.y + r.height/2).className };
    });
    await p.locator('.sp-card .atlas-gold').click();
    await city.waitFor();
    await p.waitForTimeout(900);
    const actual = await p.locator('.history-meta time').innerText();
    await shot(p, id + '-inside');
    await p.locator('[aria-label="关闭城市战史"]').click();
    await p.locator('.city-history').waitFor({ state: 'detached' });
    await p.waitForTimeout(400);
    await shot(p, id + '-after');
    const after = await mainState(p);
    if (after.selected) await p.keyboard.press('Escape');
    const box = await p.locator('.map-stage .map-canvas').boundingBox();
    await p.mouse.move(box.x + box.width * .33, box.y + box.height * .65);
    await p.mouse.wheel(0, -120);
    await city.waitFor();
    await p.waitForTimeout(900);
    await shot(p, id + '-wheel');
    const wheelDate = await p.locator('.history-meta time').innerText();
    return { value, before, expected, gate, cardDate: actual, after, wheelDate };
  });
}

for (const [width,height] of [[844,390],[667,375],[568,320]]) {
  await run('landscape-' + width, async p => {
    const speed = p.locator('.speed-btn[aria-label="2 倍速"]');
    const visible = await speed.isVisible();
    if (visible) await speed.tap();
    await shot(p, 'landscape-' + width);
    const peek = p.locator('.mobile-dock__peek-btn');
    const states = [];
    if (await peek.isVisible()) {
      for (let i = 0; i < 3; i++) {
        await peek.tap();
        await p.waitForTimeout(350);
        states.push(await p.locator('.mobile-dock__body').isVisible());
      }
      await shot(p, 'reopen-' + width);
    }
    return { height, visible, changed: await speed.getAttribute('aria-pressed'), states };
  }, width, height, true);
}

for (const [name, start, end] of [['pinch-in',9.5,9],['pinch-out',8.6,9.1]]) {
  await run(name, async p => {
    await p.evaluate(zoom => {
      const map = window.__sandboxMap;
      map.jumpTo({ center: [30.523,50.45], zoom });
      window.events = [];
      map.on('zoomend', e => window.events.push([e.originalEvent?.type, map.getZoom()]));
    }, start);
    await p.locator('.city-gate').waitFor();
    const box = await p.locator('.map-stage .map-canvas').boundingBox();
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, radius) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: radius ? [-1,1].map((s,id) => ({
        id, x: box.x + box.width/2 + s*radius, y: box.y + box.height/2,
      })) : [],
    });
    await shot(p, name + '-before');
    await touch('touchStart', 100);
    for (let i = 1; i <= 15; i++) {
      await touch('touchMove', 100 * 2 ** ((end-start) * i/15));
      await p.waitForTimeout(35);
    }
    await p.waitForTimeout(250);
    await touch('touchEnd');
    await p.waitForTimeout(2000);
    await shot(p, name + '-after');
    const events = await p.evaluate(() => window.events);
    assert.ok(events.some(([type, zoom]) => type === 'touchend' && Math.abs(zoom-end) < .12));
    return { start, end, events, expected: end > start ? 1 : 0, opened: await p.locator('.history-map[data-scene=kyiv]').count() };
  }, 1024,768,true);
}

// The 8.65 camera samples z7 for elevation in MapLibre 5.6.2, even though it requests z8.
const tile = '/geo/dem/7/72/44.png';
for (const mode of ['normal','missing','abort','zero','negative']) {
  await run('dem-' + mode, async p => {
    let hits = 0;
    const substitute = await sharp({ create: { width: 256, height: 256, channels: 3,
      background: mode === 'negative' ? {r:127,g:236,b:0} : {r:128,g:0,b:0} } }).png().toBuffer();
    await p.route('**' + tile, route => {
      hits++;
      if (mode === 'normal') return route.continue();
      if (mode === 'abort') return route.abort('aborted');
      if (mode === 'missing') return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ contentType: 'image/png', body: substitute });
    });
    await p.locator('.terrain-tools>button').click();
    await p.getByText('喀尔巴阡山', {exact:true}).click();
    await p.waitForFunction(() => {
      const map = window.__sandboxMap;
      return map.getZoom() > 8.45 && !map.isMoving() && map.areTilesLoaded();
    });
    await p.waitForTimeout(650);
    await shot(p, 'dem-' + mode);
    assert.ok(hits > 0);
    const read = () => p.evaluate(() => {
      const map = window.__sandboxMap;
      return map.queryTerrainElevation([24.4,48.18]) / map.getTerrain().exaggeration;
    });
    const metres = await read();
    await p.locator('.terrain-tools>button').click();
    const pitch = p.locator('[aria-label="俯仰角"]');
    const before = await pitch.inputValue();
    await pitch.press('ArrowLeft');
    const after = await pitch.inputValue();
    const timeline = await p.locator('.timeline__range').inputValue();
    await p.locator('[aria-label="收起地形设置"]').click();
    let retry;
    if (mode === 'abort') {
      await p.unroute('**' + tile);
      await p.evaluate(() => {
        const map = window.__sandboxMap;
        map.getSource('terrain-dem').setTiles(['sandbox-dem://dem/{z}/{x}/{y}.png']);
      });
      await p.waitForTimeout(1500);
      retry = await read();
    }
    return { tile, hits, metres, before, after, timeline, retry };
  });
}

await run('offline', async p => {
  await p.context().setOffline(true);
  await p.locator('.timeline__range').fill('7500');
  await p.waitForTimeout(700);
  const state = await mainState(p);
  await shot(p,'offline-warm');
  let reload;
  try { await p.reload({waitUntil:'domcontentloaded'}); reload = 'loaded'; }
  catch (e) { reload = e.message.split('\n')[0]; }
  return { state, reload };
});

const legacy = out + '/v1.json';
fs.writeFileSync(legacy, JSON.stringify(SAMPLE_CAMPAIGN, null, 2));
fs.writeFileSync(out + '/bad.campaign','bad archive');
const bad = JSON.parse(fs.readFileSync('public/city-template.json','utf8'));
bad.cities[0].geography[0].points[0] = [5,99];
fs.writeFileSync(out + '/bad-city.json', JSON.stringify(bad));
for (const mode of ['ok','readonly','quota']) {
  await run('storage-' + mode, async (p, errors) => {
    await p.locator('.header-campaign-btn').click();
    const input = p.locator('.campaign-modal input[type=file]');
    await input.waitFor({state:'attached'});
    if (mode === 'readonly') {
      await p.evaluate(() => {
        const transaction = IDBDatabase.prototype.transaction;
        IDBDatabase.prototype.transaction = function(stores, mode, options) {
          return transaction.call(this, stores, this.name === 'atlas-library' ? 'readonly' : mode, options);
        };
      });
    } else if (mode === 'quota') {
      const cdp = await p.context().newCDPSession(p);
      await cdp.send('Storage.overrideQuotaForOrigin', { origin: new URL(base).origin, quotaSize: 1 });
    }
    await input.setInputFiles(legacy);
    if (mode === 'readonly') {
      await p.waitForTimeout(2500);
      if (errors.length) {
        assert.match(errors.join(' '), /read.only|readonly/i);
        await shot(p, 'storage-readonly');
        return { blocked: await p.locator('.campaign-modal').isVisible(), errors };
      }
    }
    await p.locator('.world-label').first().waitFor();
    await p.locator('[aria-label="下一阶段"]').click();
    await p.waitForTimeout(500);
    await shot(p, 'storage-' + mode);
    const warning = await p.getByText(/临时浏览/).isVisible();
    const title = await p.locator('.reader-brief h2').innerText();
    await p.reload();
    await p.locator('.header-campaign-btn').click();
    await p.locator('.atlas-shelf').waitFor();
    if (mode === 'ok') await p.locator('.shelf-row').waitFor();
    const rejected = [];
    if (mode === 'ok') {
      for (const file of ['bad.campaign','bad-city.json']) {
        await input.setInputFiles(out + '/' + file);
        await p.locator('.campaign-errors').waitFor();
        await p.waitForTimeout(300);
        rejected.push(await p.locator('.campaign-errors').innerText());
        await shot(p, file + '-rejected');
      }
      await p.locator('.shelf-row button').first().click();
      await p.locator('.world-label').first().waitFor();
      assert.equal(await p.locator('.reader-brief h2').innerText(), title);
    }
    const saved = await p.evaluate(() => new Promise((resolve,reject) => {
      const req = indexedDB.open('atlas-library');
      req.onsuccess = () => {
        const count = req.result.transaction('books').objectStore('books').count();
        count.onsuccess = () => resolve(count.result);
        count.onerror = () => reject(count.error);
      };
    }));
    return { warning, title, saved, rejected };
  });
}
await browser.close();

// These are observations pinned to 2.2. A fix should change the corresponding baseline.
for (const id of ['kyiv','avdiivka']) {
  const item = results[id];
  assert.notEqual(item.wheelDate, item.expected);
  assert.equal(item.before.date, item.after.date);
}
for (const width of [667,568]) {
  assert.equal(results['landscape-' + width].visible, false);
  assert.deepEqual(results['landscape-' + width].states, [true,false,true]);
}
assert.equal(results['landscape-844'].changed, 'true');
assert.equal(results['pinch-in'].opened, 1);
assert.equal(results['pinch-out'].opened, 1);
assert.ok(results['dem-normal'].metres > 1500);
for (const mode of ['missing','abort','zero']) assert.equal(results['dem-' + mode].metres, 0);
assert.equal(results['dem-negative'].metres, -20);
assert.ok(Math.abs(results['dem-abort'].retry - results['dem-normal'].metres) < 0.01);
assert.equal(results['storage-ok'].saved, 1);
assert.equal(results['storage-readonly'].blocked, true);
assert.equal(results['storage-quota'].warning, true);
assert.equal(results['storage-quota'].saved, 0);
