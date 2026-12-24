import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const base = process.env.BASE_URL || 'http://127.0.0.1:4173';
const output = 'test-results/atlas';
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
  p.setDefaultTimeout(18000);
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
  await load();
  await click('.atlas-relief');
  assert.equal(
    await p.evaluate(() => window.__sandboxMap.getLayoutProperty('relief-plate', 'visibility')),
    'none',
  );
  await click('.atlas-relief');
  await click('.welcome-enter');
  await shot('board');
  await click('.header-campaign-btn');
  await one('.atlas-shelf').waitFor();
  await shot('library');
  await click('.atlas-shelf .waterloo');
  await one('.world-label').waitFor();
  await p.locator('.reader-timeline nav button').nth(2).click();
  assert.equal(await one('.reader-brief h2').textContent(), '滑铁卢会战');
  assert.equal(await p.locator('.world-label').count(), 3);
  assert.equal(await p.locator('.formation-badge').count(), 0);
  await shot('waterloo');
  const down = p.waitForEvent('download');
  await click('[aria-label="导出战役包"]');
  const bundle = output + '/test.campaign';
  await (await down).saveAs(bundle);
  await click('.atlas-top .atlas-gold');
  const upload = one('.campaign-modal input[type=file]');
  await upload.setInputFiles({
    name: 'bad.campaign',
    mimeType: 'application/zip',
    buffer: Buffer.from('bad archive'),
  });
  await one('.campaign-errors').waitFor();
  await upload.setInputFiles(bundle);
  await one('.campaign-modal').waitFor({ state: 'detached' });
  await one('.world-label').waitFor();
  await click('[aria-label="下一阶段"]');
  assert.equal(await one('.reader-brief h2').textContent(), '进入巴黎');
  await load();
  await click('.header-campaign-btn');
  await click('.shelf-row button');
  await one('.world-label').waitFor();
  assert.equal(await one('.reader-brief h2').textContent(), '进入巴黎');
  await click('[aria-label="切换速度"]');
  await click('[aria-label="播放"]');
  await p.waitForFunction(() => document.querySelector('.reader-brief h2')?.textContent === '滑铁卢会战');
  await click('[aria-label="暂停"]');
  await p.setViewportSize({ width: 375, height: 812 });
  await click('.atlas-top .atlas-gold');
  await click('.atlas-shelf .waterloo');
  await one('.world-label').waitFor();
  await shot('mobile-reader');
  await click('.atlas-top .atlas-gold');
  await shot('mobile-library');
  p.on('dialog', (d) => d.accept());
  await click('.shelf-row button:last-child');
  await one('.shelf-row').waitFor({ state: 'detached' });
  await click('.atlas-shelf .dnipro');
  await p.waitForFunction(
    () => window.__sandboxMap?.isStyleLoaded() && document.querySelectorAll('.sp-marker').length === 17,
  );
  await shot('mobile');
  await click('.header-campaign-btn');
  await p.getByRole('button', { name: '载入虚构示例' }).click();
  await p.getByRole('button', { name: '保存并进入主地图' }).click();
  await one('.world-label').waitFor();
  await shot('sample');
  assert.equal(await p.locator('.reader-timeline nav button').count(), 3);
  await click('.atlas-top .atlas-gold');
  const east = p.waitForEvent('download');
  await click('.shelf-export button');
  const eastPath = output + '/eastern.campaign';
  await (await east).saveAs(eastPath);
  await upload.setInputFiles(eastPath);
  await one('.world-label').waitFor();
  await one('.campaign-modal').waitFor({ state: 'detached' });
  assert.equal(await p.locator('.reader-timeline nav button').count(), 20);
  assert.deepEqual(errors, []);
  console.log(
    'PASS relief, library, history, export, invalid archive, import, progress, playback, mobile, deletion, switch, v1',
  );
} finally {
  await browser.close();
}
