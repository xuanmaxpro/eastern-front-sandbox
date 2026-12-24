import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const base = process.env.BASE_URL || 'http://127.0.0.1:4173';
const output = 'test-results/terrain';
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
  await shot('regional');
  await click('.terrain-tools>button');
  await p.getByText('喀尔巴阡山', { exact: true }).click();
  await p.waitForFunction(
    () =>
      window.__sandboxMap.getPitch() > 45 &&
      window.__sandboxMap.getZoom() > 8.45 &&
      !window.__sandboxMap.isMoving() &&
      window.__sandboxMap.areTilesLoaded(),
  );
  await one('.detailed-town').waitFor({ state: 'attached' });
  await click('.terrain-tools>button');
  const range = one('input[aria-label="高程放大"]');
  await range.press('End');
  await p.waitForFunction(() => window.__sandboxMap.getTerrain().exaggeration === 4);
  await one('input[aria-label="俯仰角"]').press('ArrowLeft');
  await p.waitForFunction(() => Math.abs(window.__sandboxMap.getPitch() - 56) < 0.01);
  await shot('mountains');
  await click('.terrain-menu .text-btn');
  assert.ok(zooms.has(8));
  console.log('Terrain and towns loaded', zooms);
  if (!process.env.TERRAIN_ONLY) {
    await click('.city-link');
    await one('.history-pin.selected').waitFor();
    await p.waitForTimeout(1400);
    await shot('city');
    assert.equal(await p.locator('.history-footer nav button').count(), 10);
    await p.locator('.history-footer nav button').nth(3).click();
    await p.waitForTimeout(1600);
    await shot('plant');
    await p.locator('.history-footer nav button').nth(6).click();
    assert.match(await one('.history-meta').innerText(), /双方说法不一/);
    assert.equal(await p.locator('.history-sources a').count(), 2);
    await p.keyboard.press('ArrowRight');
    assert.match(await one('.history-article').innerText(), /51 名/);
    await p.locator('.history-views button').nth(2).click();
    await p.locator('.history-views button').nth(3).click();
    await p.keyboard.press('Escape');
    await one('.city-history').waitFor({ state: 'detached' });
    await p.setViewportSize({ width: 375, height: 812 });
    await click('.city-shortcut');
    await one('.history-pin.selected').waitFor();
    await p.locator('.history-footer nav button').nth(5).click();
    await p.waitForTimeout(1350);
    await shot('mobile');
    assert.ok(await p.evaluate(() => document.querySelector('.city-history').scrollWidth <= innerWidth));
    await click('[aria-label="关闭城市战史"]');
    await click('.search-trigger');
    await one('.explore-input input').fill('亚速营');
    await one('.search-list button').filter({ hasText: '亚速钢铁厂围困' }).waitFor({ timeout: 5000 });
    await one('.explore-input input').press('Enter');
    await one('.city-history').waitFor({ timeout: 5000 });
    await p.goto(base.split('#')[0] + '#azovstal');
    await p.reload();
    await one('.history-pin.selected').waitFor();
    await p.keyboard.press('Escape');
    await one('.city-history').waitFor({ state: 'detached' });
    assert.equal(new URL(p.url()).hash, '');
    assert.ok(zooms.has(12));
  }
  console.log('DEM levels tested', zooms);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
