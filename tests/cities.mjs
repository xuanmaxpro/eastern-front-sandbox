import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const base = process.env.BASE_URL || 'http://127.0.0.1:4173';
const output = 'test-results/cities';
fs.mkdirSync(output, { recursive: true });
const browserCandidates = [
  process.env.BROWSER_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = browserCandidates.find((candidate) => fs.existsSync(candidate));
if (!executablePath) {
  throw new Error('未找到 Edge / Chrome。请设置 BROWSER_PATH 指向本机 Chromium 内核浏览器。');
}

const browser = await chromium.launch({
  executablePath,
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
  ...(process.env.ATLAS_PROXY ? { proxy: { server: process.env.ATLAS_PROXY } } : {}),
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  p.setDefaultTimeout(50000);
  const one = (sel) => p.locator(sel).first();
  const click = (sel) => one(sel).click();
  const shot = async (name) => {
    await p.waitForTimeout(620);
    await p.screenshot({ path: output + '/' + name + '.png' });
  };
  const load = async () => {
    await p.goto(base);
    await p.waitForFunction(
      () => window.__sandboxMap?.isStyleLoaded() && document.querySelectorAll('.sp-marker').length === 17,
    );
  };
  const zooms = new Set();
  p.on('response', (r) => {
    const match = r.url().match(/geo\/dem\/(\d+)\//);
    if (match && r.ok()) zooms.add(+match[1]);
  });
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });

  await load();
  await click('.welcome-enter');
  await p.evaluate(() => window.__sandboxMap.jumpTo({ center: [37.6, 47.098], zoom: 8.6 }));
  const canvas = one('.map-stage .map-canvas');
  await canvas.hover();
  await p.mouse.wheel(0, -120);
  const ready = async (id) => {
    await one('.history-map[data-scene="' + id + '"][data-ready=true]').waitFor();
    await p.waitForTimeout(1030);
  };
  await ready('azovstal');
  await shot('wheel');
  for (const id of ['kyiv', 'bakhmut', 'avdiivka', 'azovstal']) {
    await one('.scene-switch').selectOption(id);
    await ready(id);
    const rail = p.locator('.history-footer nav button');
    assert.equal(await rail.count(), id === 'azovstal' ? 10 : 7);
    await rail.nth(id === 'azovstal' ? 3 : 2).click();
    await p.waitForTimeout(1050);
    await one('.history-pin.selected').waitFor();
    await shot(id);
    await click('.history-pin.selected');
    await one('.scene-lens').waitFor();
    await one('.scene-track input').press('End');
    await p.waitForTimeout(950);
    assert.equal(await rail.last().getAttribute('aria-current'), 'step');
    await one('.scene-track input').press('Home');
    await one('.scene-track select').selectOption('4');
    await click('[aria-label="播放战史"]');
    await p.waitForFunction(() => document.querySelector('.scene-track input').value === '1');
    await click('[aria-label="暂停战史"]');
    console.log(id, 'OK');
  }
  await p.setViewportSize({ width: 375, height: 812 });
  await one('.scene-switch').selectOption('avdiivka');
  await ready('avdiivka');
  await shot('mobile-city');
  assert.ok(await p.evaluate(() => document.querySelector('.city-history').scrollWidth <= innerWidth));
  await one('.history-map .map-canvas').hover();
  for (let i = 0; i < 6 && (await p.locator('.city-history').count()); i++) {
    await p.mouse.wheel(0, 620);
    await p.waitForTimeout(550);
  }
  await one('.city-history').waitFor({ state: 'detached', timeout: 5000 });
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.evaluate(() => window.__sandboxMap.jumpTo({ center: [32.5, 49.5], zoom: 9 }));
  await canvas.hover();
  await p.mouse.wheel(0, -120);
  await p.waitForTimeout(700);
  assert.equal(await p.locator('.city-history').count(), 0);
  console.log('zoom out and unrelated city PASS');
  await click('.header-campaign-btn');
  const input = one('.campaign-modal input[type=file]');
  const template = JSON.parse(fs.readFileSync('public/city-template.json', 'utf8'));
  const bad = structuredClone(template);
  bad.cities[0].geography[0].points[0] = [5, 99];
  await input.setInputFiles({
    name: 'invalid-city.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(bad)),
  });
  await one('.campaign-errors').waitFor();
  await input.setInputFiles('public/city-template.json');
  await one('.reader-city select').selectOption('local0');
  await ready('local0');
  assert.equal(await p.locator('.history-footer nav button').count(), 3);
  await p.locator('.history-footer nav button').nth(1).click();
  await shot('imported');
  assert.match(await one('.history-article h3').innerText(), /城区争夺/);
  await click('[aria-label="关闭城市战史"]');
  const download = p.waitForEvent('download');
  await click('[aria-label="导出战役包"]');
  const bundle = output + '/cities.campaign';
  await (await download).saveAs(bundle);
  await click('.atlas-top .atlas-gold');
  await input.setInputFiles(bundle);
  await one('.campaign-modal').waitFor({ state: 'detached' });
  await one('.reader-city select').selectOption('local0');
  await ready('local0');
  assert.equal(await p.locator('.history-footer nav button').count(), 3);
  await p.keyboard.press('Escape');
  await click('.atlas-top .atlas-gold');
  await click('.atlas-shelf .waterloo');
  await one('.reader-city select').selectOption('local1');
  await ready('local1');
  assert.match(await one('.history-meta').innerText(), /主战役阶段/);
  console.log('custom city, geometry validation, roundtrip, legacy PASS');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
