import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const out = 'test-results/m0/performance';
fs.mkdirSync(out, { recursive: true });
const save = (name, value) => fs.writeFileSync(out + '/' + name + '.json', JSON.stringify(value, null, 2));
const base = process.env.BASE_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_PATH,
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
});

async function cold(url, viewport, name) {
  const p = await browser.newPage({ viewport, hasTouch: viewport.width < 768 });
  const requests = [];
  p.on('request', r => requests.push(r));
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.__sandboxMap?.isStyleLoaded() &&
    document.querySelectorAll('.sp-marker').length === 17 && document.querySelector('.timeline__date')?.offsetWidth);
  const point = await p.evaluate(() => {
    const map = window.__sandboxMap;
    const rect = map.getCanvas().getBoundingClientRect();
    for (let y = rect.top + rect.height * .6; y < rect.bottom - 16; y += 16) {
      for (let x = rect.left + 44; x < rect.right - 80; x += 24) {
        if ([0, 12, 24].every(dx => document.elementFromPoint(x + dx, y) === map.getCanvas())) {
          map.once('dragstart', () => window.dragAt = performance.now());
          map.once('click', () => window.clickAt = performance.now());
          return { x, y, ready: performance.now() };
        }
      }
    }
  });
  assert.ok(point, 'No draggable map area');
  const { x, y } = point;
  await p.mouse.click(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 24, y, { steps: 2 });
  await p.mouse.up();
  const result = await p.evaluate(() => {
    const gl = window.__sandboxMap.getCanvas().getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return { click: window.clickAt, drag: window.dragAt, date: document.querySelector('.timeline__date').innerText,
      renderer: info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL),
      requests: [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')]
        .map(({ name, startTime, responseEnd, transferSize }) => ({ name, startTime, responseEnd, transferSize })) };
  });
  // MapLibre worker requests do not all appear in the main window's Resource Timing.
  const urls = requests.map(r => r.url());
  const http = await Promise.all(requests.filter(r => /^https?:/.test(r.url())).map(async r => {
    const response = await r.response();
    assert.ok(response?.ok(), r.url());
    await response.finished();
    const { responseBodySize } = await r.sizes();
    return { url: r.url(), status: response.status(), responseBodySize };
  }));
  save(name, { url, viewport, browser: browser.version(), point, ...result, urls, http });
  assert.ok(result.click && result.drag && result.date.includes('2022.02.24'));
  assert.equal(urls.filter(s => /^https?:/.test(s) && new URL(s).origin !== new URL(url).origin).length, 0);
  return { p, ms: Math.max(result.click, result.drag) };
}

async function motion(p, duration) {
  return p.evaluate(ms => new Promise(resolve => {
    const map = window.__sandboxMap;
    const frames = [];
    let start, prev;
    function frame(t) {
      start ??= t;
      if (prev !== undefined) frames.push(+(t - prev).toFixed(2));
      prev = t;
      const a = (t - start) * 2 * Math.PI / 10000;
      map.jumpTo({ center: [31 + 5 * Math.sin(a), 49 + 2 * Math.cos(a)],
        zoom: 6.3 - 1.1 * Math.cos(a), pitch: 20 - 20 * Math.cos(a), bearing: 16 * Math.sin(a) });
      if (t - start < ms) requestAnimationFrame(frame);
      else resolve(frames);
    }
    requestAnimationFrame(frame);
  }), duration);
}

try {
  const desktop = { width: 1440, height: 900 };
  const { p: published } = await cold('http://127.0.0.1:4174', desktop, 'pages');
  await published.screenshot({ path: out + '/pages.png' });
  await published.close();
  for (const [device, viewport] of [['desktop', desktop], ['mobile', { width: 390, height: 844 }]]) {
    const times = [];
    let page;
    for (let i = 1; i <= 5; i++) {
      const { p, ms } = await cold(base, viewport, device + '-cold-' + i);
      times.push(ms);
      if (i < 5) await p.close();
      else page = p;
    }
    console.log(device, 'cold ms', times, 'median', [...times].sort((a,b) => a-b)[2]);
    await page.screenshot({ path: out + '/' + device + '.png' });
    await page.locator('.welcome-enter').click();
    await motion(page, 10000);
    for (let i = 1; i <= 3; i++) {
      const frames = await motion(page, 60000);
      const p95 = [...frames].sort((a,b) => a-b)[Math.ceil(frames.length * .95) - 1];
      save(device + '-motion-' + i, { p95, frames });
      console.log(device, i, frames.length, 'frames, p95 ms', p95);
      assert.ok(frames.reduce((a,b) => a+b, 0) > 59950);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
