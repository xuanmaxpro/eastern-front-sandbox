/**
 * 端到端验收脚本（Playwright Core + 系统 Edge / Chrome）
 * 运行前先启动生产预览：npm run build && npm run preview -- --port 4173
 * 再运行：npm run test:e2e
 *
 * 可用环境变量：
 *   BASE_URL=http://127.0.0.1:4173
 *   BROWSER_PATH=C:/path/to/msedge.exe
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE_URL = process.env.BASE_URL || 'http://127.0.0.1:4173';
const snapshots = JSON.parse(fs.readFileSync(path.join(root, 'src', 'data', 'snapshots.json'), 'utf8'));
const OUT_DIR = path.join(root, 'test-results', 'acceptance');
fs.mkdirSync(OUT_DIR, { recursive: true });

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

const results = [];
const step = async (name, fn) => {
  const started = Date.now();
  await fn();
  const elapsed = Date.now() - started;
  results.push({ name, elapsed });
  console.log(`  ✓ ${name} (${elapsed}ms)`);
};

const browser = await chromium.launch({
  headless: true,
  executablePath,
  // 允许无头浏览器使用系统 GPU（D3D11 / ANGLE）；没有 GPU 的环境会自动回退到软件 WebGL。
  args: ['--enable-gpu', '--ignore-gpu-blocklist'],
});

const fmtWan = (raw) => (raw / 10000).toFixed(1);
const dateDot = (iso) => iso.replaceAll('-', '.');

function expectedTotals(snapshot) {
  const sums = {
    UA: { committed: 0, remaining: 0, losses: 0, rate: 0 },
    RU: { committed: 0, remaining: 0, losses: 0, rate: 0 },
  };
  for (const unit of snapshot.units) {
    sums[unit.side].committed += unit.committed;
    sums[unit.side].remaining += unit.remaining;
    sums[unit.side].losses += unit.losses;
  }
  for (const side of ['UA', 'RU']) {
    sums[side].rate = sums[side].losses / sums[side].committed;
  }
  return sums;
}

function expectedLabels(snapshot) {
  const totals = expectedTotals(snapshot);
  return [
    `乌克兰总投入 ${fmtWan(totals.UA.committed)} 万`,
    `俄罗斯总投入 ${fmtWan(totals.RU.committed)} 万`,
    `乌克兰当前剩余 ${fmtWan(totals.UA.remaining)} 万`,
    `俄罗斯当前剩余 ${fmtWan(totals.RU.remaining)} 万`,
    `乌克兰累计损耗 ${fmtWan(totals.UA.losses)} 万`,
    `俄罗斯累计损耗 ${fmtWan(totals.RU.losses)} 万`,
    `乌克兰损耗率 ${(totals.UA.rate * 100).toFixed(1)}%`,
    `俄罗斯损耗率 ${(totals.RU.rate * 100).toFixed(1)}%`,
  ];
}

function checkStaticData() {
  assert.ok(snapshots.length >= 15 && snapshots.length <= 25, '需要 15–25 个关键节点');
  assert.ok(snapshots[0].date.startsWith('2022-02'), '起始应为 2022-02');
  assert.ok(snapshots.at(-1).date.startsWith('2026-12'), '末尾应覆盖至今的演示时间');
  const side = new Set(['UA', 'RU', 'CONTESTED']);
  for (const [index, snap] of snapshots.entries()) {
    assert.match(snap.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(snap.phase.length > 0);
    assert.equal(snap.frontLine.type, 'LineString');
    assert.ok(snap.frontLine.coordinates.length >= 20);
    assert.equal(snap.controlZones.length, 5, '控制区应保留 5 个可补间槽位');
    for (const zone of snap.controlZones) {
      assert.ok(side.has(zone.side));
      assert.equal(zone.geometry.type, 'Polygon');
      assert.equal(zone.geometry.coordinates[0].length, 85, '槽位顶点数应一致以支持线性补间');
    }
    assert.ok(snap.events.length >= 2);
    assert.equal(snap.units.length, 8);
    const totals = expectedTotals(snap);
    for (const s of ['UA', 'RU']) {
      assert.equal(snap.units.filter((u) => u.side === s).length, 4);
      assert.ok(totals[s].committed > totals[s].remaining);
      assert.equal(totals[s].losses, totals[s].committed - totals[s].remaining);
    }
    for (const unit of snap.units) {
      assert.equal(unit.remaining + unit.losses, unit.committed);
      assert.ok(unit.remaining > 0);
      assert.ok(unit.losses >= 0);
      if (index > 0) {
        const previous = snapshots[index - 1].units.find((item) => item.id === unit.id);
        assert.ok(unit.committed >= previous.committed, `投入不应倒退：${unit.id}`);
        assert.ok(unit.losses >= previous.losses, `损耗不应倒退：${unit.id}`);
      }
    }
  }
  // 排序必须真的会改变顺序：2026-06-30 乌方按“投入”与按“损耗”排序不同
  const june2026 = snapshots[16];
  const ua = june2026.units.filter((unit) => unit.side === 'UA');
  const byCommitted = [...ua].sort((a, b) => b.committed - a.committed).map((unit) => unit.name);
  const byLosses = [...ua].sort((a, b) => b.losses - a.losses).map((unit) => unit.name);
  assert.notDeepEqual(byCommitted, byLosses, '排序指标应产生可区分的顺序');
}

async function waitForMapReady(page) {
  await page.waitForFunction(
    () =>
      Boolean(window.__sandboxMap) &&
      window.__sandboxMap.isStyleLoaded() &&
      document.querySelectorAll('.sp-marker-wrap').length === 17 &&
      document.querySelectorAll('.unit-deploy-wrap').length === 8,
    undefined,
    { timeout: 20000 },
  );
  await page.waitForTimeout(250);
}

async function openContext({ width, height, seen = true, isMobile = false, hasTouch = false }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile, hasTouch });
  if (seen) {
    await context.addInitScript(() => {
      try {
        localStorage.setItem('eastern-front-guide-seen-v1', '1');
      } catch {
        /* ignore */
      }
    });
  }
  const page = await context.newPage();
  const errors = [];
  const externalRequests = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('request', (request) => {
    const url = request.url();
    if (/^https?:/i.test(url) && !url.startsWith(BASE_URL)) externalRequests.push(url);
  });
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await waitForMapReady(page);
  return { context, page, errors, externalRequests };
}

async function rollingLabels(page, scope = 'body') {
  return page.locator(`${scope} .force-row .rolling`).evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
}

async function waitForLabels(page, snapshot, scope = 'body') {
  const expected = expectedLabels(snapshot);
  await page.waitForFunction(
    ({ want, rootSelector }) => {
      const root = rootSelector === 'body' ? document : document.querySelector(rootSelector);
      if (!root) return false;
      const current = [...root.querySelectorAll('.force-row .rolling')].map((el) => el.getAttribute('aria-label'));
      return current.length === want.length && current.every((label, index) => label === want[index]);
    },
    { want: expected, rootSelector: scope },
    { timeout: 6000 },
  );
  return expected;
}

async function blurActive(page) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
}

async function jumpToTick(page, index) {
  await page.locator('.timeline__tick').nth(index).click();
  await waitForLabels(page, snapshots[index]);
  assert.equal((await page.locator('.timeline__date').innerText()).trim(), dateDot(snapshots[index].date));
  assert.equal((await page.locator('.timeline__phase').innerText()).trim(), snapshots[index].phase);
}

async function setRangeValue(page, value) {
  await page.locator('.timeline__range').evaluate((el, next) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(next));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

async function mapCenter(page) {
  return page.evaluate(() => {
    const center = window.__sandboxMap.getCenter();
    return { lng: center.lng, lat: center.lat };
  });
}

async function layerVisible(page, layerId) {
  return page.evaluate((id) => window.__sandboxMap.getLayoutProperty(id, 'visibility') ?? 'visible', layerId);
}

async function readEquipment(page) {
  return page.evaluate(() => {
    const readSide = (side) => {
      const col = document.querySelector(`.equipment-col--${side}`);
      if (!col) return null;
      const rows = [...col.querySelectorAll('.equipment-model')].map((item) => ({
        name: item.querySelector('.equipment-model__name')?.textContent ?? '',
        count: Number((item.querySelector('.equipment-model__count')?.textContent ?? '0').replace(/,/g, '')),
      }));
      const total = Number((col.querySelector('.equipment-col__count b')?.textContent ?? '0').replace(/,/g, ''));
      const cats = [...col.querySelectorAll('.equipment-cats div')].map((item) => ({
        label: item.querySelector('dt')?.textContent ?? '',
        count: Number((item.querySelector('dd')?.textContent ?? '0').replace(/,/g, '')),
      }));
      return { rows, total, cats };
    };
    return { ua: readSide('ua'), ru: readSide('ru') };
  });
}

console.log('数据与公式不变量');
await step('20 个节点 / 结构完整 / 单位不变量 / 曲线单调 / 排序有区分度', async () => checkStaticData());

console.log('\n桌面端 1440×900');
{
  const { context, page, errors, externalRequests } = await openContext({ width: 1440, height: 900, seen: false });
  await step('首次进入显示操作引导，进入后记住状态，可再次打开并用 Esc 关闭', async () => {
    const welcome = page.locator('.welcome-note');
    await welcome.waitFor({ state: 'visible' });
    const guideText = await welcome.innerText();
    assert.ok(guideText.includes('操作引导') && guideText.includes('示意数据') && guideText.includes('进入沙盘'));
    await welcome.locator('.welcome-enter').click();
    await welcome.waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => localStorage.getItem('eastern-front-guide-seen-v1')), '1');
    await page.reload({ waitUntil: 'networkidle' });
    await waitForMapReady(page);
    assert.equal(await page.locator('.guide-modal').count(), 0);
    assert.equal(await welcome.count(), 0);
    await page.locator('.header-guide-btn').click();
    await page.locator('.guide-modal').waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.locator('.guide-modal').waitFor({ state: 'detached' });
  });

  await step('≥1440 三栏布局、无横向溢出、地图初始化就绪', async () => {
    const layout = await page.evaluate(() => {
      const rect = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON();
      return {
        left: rect('.left-panel'),
        map: rect('.map-stage'),
        right: rect('.right-panel'),
        timeline: rect('.timeline'),
        widths: { iw: innerWidth, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight },
        togglesDisplay: getComputedStyle(document.querySelector('.map-drawer-toggles')).display,
        markerCount: document.querySelectorAll('.sp-marker-wrap').length,
        unitCount: document.querySelectorAll('.unit-deploy-wrap').length,
      };
    });
    assert.equal(layout.widths.sw, 1440);
    assert.equal(layout.widths.sh, 900);
    assert.ok(layout.left.width >= 260 && layout.right.width >= 360 && layout.map.width > 650);
    assert.ok(layout.left.right <= layout.map.x + 1 && layout.map.right <= layout.right.x + 1);
    assert.ok(Math.abs(layout.timeline.bottom - 900) < 1);
    assert.equal(layout.togglesDisplay, 'none');
    assert.equal(layout.markerCount, 17);
    assert.equal(layout.unitCount, 8);
    assert.equal(await page.locator('.guide-modal').count(), 0);
  });

  await step('关键节点点击跳转：日期、阶段与 8 项兵力指标逐项一致', async () => {
    assert.equal(await page.locator('.timeline__tick').count(), 20);
    for (const index of [0, 4, 8, 13, 19, 8]) {
      await jumpToTick(page, index);
      assert.deepEqual(await rollingLabels(page), expectedLabels(snapshots[index]));
    }
    const markerIds = await page.locator('.sp-marker-wrap').evaluateAll((els) =>
      els.filter((el) => el.style.display !== 'none').map((el) => el.querySelector('.sp-marker').dataset.id),
    );
    assert.deepEqual(markerIds.sort(), snapshots[8].strongpoints.map((point) => point.id).sort());
    assert.equal(await page.locator('.sp-marker[data-id="avdiivka"]').getAttribute('data-status'), 'captured');
  });

  await step('键盘 ← / → 步进节点（即时更新目标，数字平滑到位）', async () => {
    await blurActive(page);
    await page.keyboard.press('ArrowRight');
    await waitForLabels(page, snapshots[9]);
    assert.equal((await page.locator('.timeline__date').innerText()).trim(), dateDot(snapshots[9].date));
    await page.keyboard.press('ArrowLeft');
    await waitForLabels(page, snapshots[8]);
    assert.equal((await page.locator('.timeline__date').innerText()).trim(), dateDot(snapshots[8].date));
  });

  await step('真实鼠标拖动滑块 / 点击轨道；图表活光标在节点之间连续插值而非跳变', async () => {
    const range = page.locator('.timeline__range');
    const date = page.locator('.timeline__date');
    await jumpToTick(page, 0);
    const box = await range.boundingBox();
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + 8, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.3, y, { steps: 8 });
    await page.mouse.move(box.x + box.width * 0.52, y, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    const dragged = Number(await range.inputValue());
    assert.ok(dragged > 9500 && dragged < 10400, `拖动到 52% 应落在约第 10 个节点：${dragged}`);
    assert.equal(await page.locator('.play-btn').getAttribute('aria-label'), '播放推演');
    assert.notEqual((await date.innerText()).trim(), dateDot(snapshots[0].date));
    await page.mouse.click(box.x + box.width * 0.2, y);
    await page.waitForTimeout(250);
    const clicked = Number(await range.inputValue());
    assert.ok(clicked > 3370 && clicked < 4020, `点击 20% 轨道应得到约节点 3.7：${clicked}`);
    assert.equal((await date.innerText()).trim().slice(0, 4), '2022');

    // 先记下 0 与 16 的活光标 x 坐标，再从 0→16 跳转，确认期间存在“不在两端”的连续中间位置。
    const markerX = async () => Number(await page.locator('.trend-live__line').getAttribute('x1'));
    await jumpToTick(page, 16);
    const endX = await markerX();
    await jumpToTick(page, 0);
    const startX = await markerX();
    assert.ok(endX > startX + 100);
    await page.locator('.timeline__tick').nth(16).click();
    await page.waitForFunction(
      ({ from, to }) => {
        const x = Number(document.querySelector('.trend-live__line')?.getAttribute('x1'));
        return Number.isFinite(x) && x > from + 4 && x < to - 4;
      },
      { from: startX, to: endX },
      { timeout: 2500, polling: 'raf' },
    );
    await waitForLabels(page, snapshots[16]);
    assert.ok(Math.abs((await markerX()) - endX) < 0.2, '活光标应连续推进并准确停在节点 16');
    assert.equal(await page.locator('.trend-chart').getAttribute('role'), 'img');
    assert.deepEqual(await page.locator('.trend-live circle').count(), 4);
    await jumpToTick(page, 8);
    await blurActive(page);
  });

  await step('单位列表：排序按钮改变顺序，方面分组可折叠/展开', async () => {
    await jumpToTick(page, 16);
    const uaNames = () =>
      page.locator('.unit-group--ua .unit-card h4').evaluateAll((els) => els.map((el) => el.textContent.trim()));
    const expectedUaCommitted = snapshots[16].units
      .filter((unit) => unit.side === 'UA')
      .sort((a, b) => b.committed - a.committed)
      .map((unit) => unit.name);
    const expectedUaLosses = snapshots[16].units
      .filter((unit) => unit.side === 'UA')
      .sort((a, b) => b.losses - a.losses)
      .map((unit) => unit.name);
    assert.deepEqual(await uaNames(), expectedUaCommitted);
    await page.locator('.sort-btn', { hasText: '损耗' }).click();
    assert.deepEqual(await uaNames(), expectedUaLosses);
    assert.notDeepEqual(expectedUaCommitted, expectedUaLosses);
    await page.locator('.sort-btn', { hasText: /^投入$/ }).click();
    assert.deepEqual(await uaNames(), expectedUaCommitted);
    const toggle = page.locator('.unit-group--ua .unit-group__toggle');
    await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('.unit-group--ua .unit-card').count(), 0);
    await toggle.click();
    assert.equal(await page.locator('.unit-group--ua .unit-card').count(), 4);
    assert.equal(await page.locator('.unit-group--ru .unit-card').count(), 4);
    await jumpToTick(page, 8);
    await blurActive(page);
  });

  await step('速度档位、空格播放/暂停、4× 播放到末尾自动停止、末尾再播从头开始', async () => {
    await jumpToTick(page, 0);
    await page.locator('.speed-btn', { hasText: '2×' }).click();
    assert.equal(await page.locator('.speed-btn', { hasText: '2×' }).getAttribute('aria-pressed'), 'true');
    await page.locator('.speed-btn', { hasText: /^1×$/ }).click();
    await blurActive(page);

    const range = page.locator('.timeline__range');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('.play-btn')?.getAttribute('aria-label') === '暂停播放');
    await page.waitForFunction(() => Number(document.querySelector('.timeline__range')?.value) > 550, undefined, { timeout: 5000 });
    await page.keyboard.press('Space');
    await page.waitForTimeout(250);
    const pausedAt = Number(await range.inputValue());
    await page.waitForTimeout(500);
    assert.ok(Math.abs(Number(await range.inputValue()) - pausedAt) <= 2, '暂停后时间轴不应继续前进');
    assert.equal(await page.locator('.play-btn').getAttribute('aria-label'), '播放推演');

    await page.locator('.speed-btn', { hasText: '4×' }).click();
    await setRangeValue(page, 17800);
    await page.waitForTimeout(150);
    await blurActive(page);
    await page.keyboard.press('Space');
    await page.waitForFunction(
      () =>
        Number(document.querySelector('.timeline__range')?.value) === 19000 &&
        document.querySelector('.play-btn')?.getAttribute('aria-label') === '播放推演',
      undefined,
      { timeout: 7000 },
    );
    await waitForLabels(page, snapshots[19]);
    assert.equal((await page.locator('.timeline__date').innerText()).trim(), dateDot(snapshots[19].date));
    assert.equal(await page.locator('.play-btn').getAttribute('aria-pressed'), 'false');

    await page.keyboard.press('Space');
    await page.waitForFunction(() => Number(document.querySelector('.timeline__range')?.value) > 250, undefined, { timeout: 4000 });
    await page.keyboard.press('Space');
    const restartedAt = Number(await range.inputValue());
    assert.ok(restartedAt < 5000, '末尾再次播放应从起点重新开始');
    await page.locator('.speed-btn', { hasText: /^1×$/ }).click();
    await jumpToTick(page, 8);
    await blurActive(page);
  });

  await step('地图缩放、平移与复位视角', async () => {
    const zoomBefore = await page.evaluate(() => window.__sandboxMap.getZoom());
    await page.getByRole('button', { name: '放大地图' }).click();
    await page.waitForTimeout(500);
    const zoomIn = await page.evaluate(() => window.__sandboxMap.getZoom());
    assert.ok(zoomIn > zoomBefore + 0.1, '放大按钮应提高缩放级别');
    await page.getByRole('button', { name: '缩小地图' }).click();
    await page.waitForTimeout(450);
    await page.getByRole('button', { name: '复位到初始视角' }).click();
    await page.waitForTimeout(850);
    const baseline = await mapCenter(page);
    const stage = await page.locator('.map-stage').boundingBox();
    const from = { x: stage.x + stage.width * 0.6, y: stage.y + stage.height * 0.16 };
    const to = { x: from.x - 50, y: from.y + 28 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    const afterPan = await mapCenter(page);
    assert.ok(Math.abs(afterPan.lng - baseline.lng) + Math.abs(afterPan.lat - baseline.lat) > 0.08, '拖拽应平移地图');
    await page.getByRole('button', { name: '复位到初始视角' }).click();
    await page.waitForTimeout(850);
    const reset = await mapCenter(page);
    assert.ok(Math.abs(reset.lng - baseline.lng) < 0.03 && Math.abs(reset.lat - baseline.lat) < 0.03, '复位应回到初始视角');
  });

  await step('基础五层开关分别控制控制区 / 战线 / 据点 / 部署 / 箭头，并不重建图层', async () => {
    const rows = page.locator('.left-panel .layer-row');
    assert.equal(await rows.count(), 5);
    // 新版默认先隐藏“部队部署”集群标签，为公开番号牌让出地图空间；测试前先全部打开。
    for (const row of await rows.all()) {
      if ((await row.getAttribute('aria-checked')) === 'false') await row.click();
      assert.equal(await row.getAttribute('aria-checked'), 'true');
    }
    const checks = [
      { index: 0, layers: ['zone-0-fill', 'zone-3-pattern'], dom: null },
      { index: 1, layers: ['frontline-dash', 'frontline-base'], dom: null },
      { index: 2, layers: [], dom: '.sp-marker-wrap:has(.sp-marker[data-id="avdiivka"])' },
      { index: 3, layers: [], dom: '.unit-deploy-wrap[data-unit="ua-east"]' },
      { index: 4, layers: ['arrows-line', 'arrows-head'], dom: null },
    ];
    for (const check of checks) {
      const row = rows.nth(check.index);
      await row.click();
      assert.equal(await row.getAttribute('aria-checked'), 'false');
      for (const layerId of check.layers) {
        assert.equal(await layerVisible(page, layerId), 'none', `${layerId} 应隐藏`);
      }
      if (check.dom) {
        assert.equal(await page.locator(check.dom).evaluate((el) => el.style.display), 'none');
      }
      await row.click();
      assert.equal(await row.getAttribute('aria-checked'), 'true');
      for (const layerId of check.layers) {
        assert.equal(await layerVisible(page, layerId), 'visible', `${layerId} 应恢复`);
      }
      if (check.dom) {
        assert.equal(await page.locator(check.dom).evaluate((el) => el.style.display), '');
      }
    }
    // 恢复升级后的默认组合：集群兵力标签默认让位给公开番号层。
    await rows.nth(3).click();
    assert.equal(await rows.nth(3).getAttribute('aria-checked'), 'false');
    const layerCount = await page.evaluate(() => window.__sandboxMap.getStyle().layers.length);
    assert.ok(layerCount >= 25);
  });

  await step('点击据点菱形：弹出背景说明 + 阶段关联 + 兵力变动原因，自动让据点从卡片左侧露出，Esc 可关', async () => {
    const before = await mapCenter(page);
    await page.locator('.sp-marker[data-id="avdiivka"] .sp-pin').click();
    const card = page.locator('.sp-card');
    await card.waitFor({ state: 'visible' });
    await page.waitForTimeout(750);
    const text = await card.innerText();
    assert.ok(text.includes('阿夫迪夫卡') && text.includes('背景说明') && text.includes('兵力变动原因（示意）'));
    assert.ok(text.includes('被围') === false);
    assert.ok(text.includes('易手') && text.includes('俄方'));
    const after = await mapCenter(page);
    assert.ok(Math.abs(after.lng - before.lng) > 0.05, '据点被卡片遮挡时应自动平移地图');
    await page.keyboard.press('Escape');
    await card.waitFor({ state: 'detached' });

    await page.locator('.sp-marker[data-id="kharkiv"] .sp-pin').click();
    await card.waitFor({ state: 'visible' });
    assert.ok((await card.innerText()).includes('哈尔科夫'));
    assert.ok((await card.innerText()).includes('控制'));
    await page.locator('.sp-card__close').click();
    await card.waitFor({ state: 'detached' });
  });

  await step('事件卡片弹窗含背景说明与兵力变动原因；Esc 与主按钮均可关闭', async () => {
    const first = snapshots[8].events[0];
    await page.locator('.left-panel .event-card').first().click();
    const modal = page.locator('.event-modal');
    await modal.waitFor({ state: 'visible' });
    assert.equal((await modal.locator('.event-modal__title').innerText()).trim(), first.title);
    const text = await modal.innerText();
    assert.ok(text.includes('背景说明') && text.includes('兵力变动原因') && text.includes(first.summary) && text.includes(first.cause));
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'detached' });
    assert.equal(await page.locator('.left-panel .event-card').count(), 1);
    // The second event belongs to Feb 24, a week after the Feb 17 node.
    await setRangeValue(page, 8040);
    assert.equal(await page.locator('.left-panel .event-card').count(), 2);
    await page.locator('.left-panel .event-card').nth(1).click();
    await modal.waitFor({ state: 'visible' });
    await modal.locator('.modal__footer .btn--primary').click();
    await modal.waitFor({ state: 'detached' });
  });

  await step('阶段档案：事件 + 示意兵力摘要 + 上一/下一阶段浏览', async () => {
    await page.locator('.phase-hud__btn').click();
    const modal = page.locator('.phase-modal');
    await modal.waitFor({ state: 'visible' });
    assert.equal((await modal.locator('#phase-modal-title').innerText()).trim(), snapshots[8].phase);
    assert.equal(await modal.locator('.dossier-event').count(), 2);
    assert.equal(await modal.locator('.phase-modal__hero time').innerText(), '2024.02.24');
    const tableText = await modal.locator('.phase-force-table').innerText();
    const totals = expectedTotals(snapshots[8]);
    assert.ok(tableText.includes(fmtWan(totals.UA.committed)) && tableText.includes(fmtWan(totals.RU.losses)));
    const footerButtons = modal.locator('.modal__footer-actions .btn');
    await footerButtons.nth(0).click();
    await page.waitForFunction((title) => document.querySelector('#phase-modal-title')?.textContent.trim() === title, snapshots[7].phase);
    await footerButtons.nth(1).click();
    await page.waitForFunction((title) => document.querySelector('#phase-modal-title')?.textContent.trim() === title, snapshots[8].phase);
    await modal.locator('.modal__close').click();
    await modal.waitFor({ state: 'detached' });
    assert.equal((await page.locator('.timeline__date').innerText()).trim(), dateDot(snapshots[8].date));
  });

  await step('装备结构升级：双方按坦克型号计数、五个装备类别与 8 个集群的坦克行一致；资料口径可展开核对', async () => {
    await page.waitForTimeout(800);
    const before = await readEquipment(page);
    assert.ok(before.ua && before.ru);
    assert.ok(before.ua.total > 200 && before.ru.total > 350);
    for (const side of ['ua', 'ru']) {
      const data = before[side];
      assert.ok(data.rows.length >= 4, `${side} 型号数应≥4`);
      assert.equal(data.rows.reduce((sum, row) => sum + row.count, 0), data.total, `${side} 型号合计应等于主战坦克总数`);
      assert.ok(data.rows.every((row) => row.count > 0 && row.name.length > 2));
      assert.equal(data.cats.length, 5);
      assert.ok(data.cats.every((cat) => cat.count > 0));
    }
    assert.ok(before.ua.rows.some((row) => row.name.includes('T-64')));
    assert.ok(before.ru.rows.some((row) => row.name.includes('T-72')));
    const shownTotal = Number((await page.locator('.equipment-card__total').innerText()).replace(/[^\d]/g, ''));
    assert.equal(shownTotal, before.ua.total + before.ru.total, '装备卡总数应等于双方主战坦克合计');

    await jumpToTick(page, 16);
    const later = await readEquipment(page);
    assert.ok(later.ua.rows.some((row) => /M1A1/.test(row.name) && row.count > 0), '2026 年乌方应出现 M1A1 型号');
    assert.ok(later.ru.rows.some((row) => /T-90/.test(row.name) && row.count > 0), '2026 年俄方应出现 T-90 型号');
    assert.notEqual(later.ua.total, before.ua.total);
    for (const side of ['ua', 'ru']) {
      assert.equal(later[side].rows.reduce((sum, row) => sum + row.count, 0), later[side].total);
    }
    await jumpToTick(page, 8);
    assert.equal(await page.locator('.unit-card__equipment').count(), 8, '8 个集群卡都应有坦克装备行');
    assert.ok((await page.locator('.unit-card__equipment').first().innerText()).includes('主战坦克'));

    await page.locator('.equipment-card__method-btn').click();
    const method = await page.locator('.equipment-method').innerText();
    assert.ok(method.includes('Oryx') && method.includes('4,466') && method.includes('1,480') && method.includes('Military Balance 2025'));
    assert.ok(method.includes('估算') && method.includes('公开资料'));
    await page.locator('.equipment-card__method-btn').click();
    assert.equal(await page.locator('.equipment-method').count(), 0);
  });

  await step('增强图层：3D DEM 地形 + 山体阴影可开/关并倾斜视角；路网、铁路枢纽与番号层各自可切换', async () => {
    const extras = page.locator('.extra-layer');
    assert.equal(await extras.count(), 4);
    const initialExtraStates = await extras.evaluateAll((els) => els.map((el) => el.getAttribute('aria-checked')));
    assert.deepEqual(initialExtraStates, ['false', 'true', 'true', 'true']);
    assert.equal(await layerVisible(page, 'roads-major'), 'visible');
    assert.equal(await layerVisible(page, 'railways-line'), 'visible');
    assert.equal(await layerVisible(page, 'infra-airports'), 'visible');
    assert.equal(await layerVisible(page, 'terrain-hillshade'), 'none');
    assert.equal(await page.evaluate(() => window.__sandboxMap.getTerrain()), null);

    const roadsToggle = extras.filter({ hasText: '城镇与路网' });
    await roadsToggle.click();
    assert.equal(await roadsToggle.getAttribute('aria-checked'), 'false');
    assert.equal(await layerVisible(page, 'roads-major'), 'none');
    assert.equal(await layerVisible(page, 'roads-secondary'), 'none');
    assert.equal(await layerVisible(page, 'railways-line'), 'visible', '关闭路网不应影响铁路枢纽层');
    await roadsToggle.click();
    assert.equal(await layerVisible(page, 'roads-major'), 'visible');

    const infraToggle = extras.filter({ hasText: '铁路与枢纽' });
    await infraToggle.click();
    assert.equal(await infraToggle.getAttribute('aria-checked'), 'false');
    for (const id of ['railways-line', 'infra-airports', 'infra-ports', 'infra-airports-halo']) {
      assert.equal(await layerVisible(page, id), 'none', `${id} 应随枢纽层隐藏`);
    }
    assert.equal(await layerVisible(page, 'roads-major'), 'visible');
    await infraToggle.click();
    assert.equal(await layerVisible(page, 'infra-airports'), 'visible');

    const formationToggle = extras.filter({ hasText: '军队番号' });
    await formationToggle.click();
    assert.equal(await formationToggle.getAttribute('aria-checked'), 'false');
    assert.equal(await page.locator('.formation-wrap').evaluateAll((els) => els.every((el) => el.style.display === 'none')), true);
    await formationToggle.click();
    assert.equal(await formationToggle.getAttribute('aria-checked'), 'true');
    assert.equal(await page.locator('.formation-wrap').evaluateAll((els) => els.every((el) => el.style.display !== 'none')), true);

    const terrainToggle = extras.filter({ hasText: '3D 地形' });
    await terrainToggle.click();
    await page.waitForFunction(() => window.__sandboxMap.getTerrain()?.source === 'terrain-dem', undefined, { timeout: 12000 });
    await page.waitForFunction(() => window.__sandboxMap.getPitch() > 30, undefined, { timeout: 6000 });
    assert.equal(await terrainToggle.getAttribute('aria-checked'), 'true');
    assert.equal(await layerVisible(page, 'terrain-hillshade'), 'visible');
    assert.ok(await page.evaluate(() => window.__sandboxMap.getTerrain().exaggeration > 1));
    await page.waitForTimeout(700);
    assert.ok(await page.evaluate(() => window.__sandboxMap.getPitch() > 30), '开启 3D 后应倾斜视角');

    await terrainToggle.click();
    await page.waitForFunction(() => window.__sandboxMap.getTerrain() === null, undefined, { timeout: 5000 });
    await page.waitForFunction(() => window.__sandboxMap.getPitch() < 1, undefined, { timeout: 5000 });
    assert.equal(await terrainToggle.getAttribute('aria-checked'), 'false');
    assert.equal(await layerVisible(page, 'terrain-hillshade'), 'none');
    await page.getByRole('button', { name: '复位到初始视角' }).click();
    await page.waitForTimeout(850);
    assert.equal(errors.length, 0, `3D 地形加载不应产生页面错误：${errors.join(' | ')}`);
  });

  await step('军队番号层：10 枚番号牌可点击，弹出人员 / 坦克型号数量 / 其他装备 / 公开来源完整档案，Esc 可关', async () => {
    assert.equal(await page.locator('.formation-badge').count(), 10);
    const visibleBadges = await page.locator('.formation-wrap').evaluateAll((els) => els.filter((el) => el.style.display !== 'none').length);
    assert.equal(visibleBadges, 10);
    await page.locator('.formation-badge[data-id="ua-1-tank"]').click();
    const card = page.locator('.formation-card');
    await card.waitFor({ state: 'visible' });
    await page.waitForTimeout(700);
    const text = await card.innerText();
    for (const needle of ['第1独立坦克旅', '公开番号档案', '人员规模估计', '主战坦克型号估算', 'T-64BV / BVK', '其他主要装备', '公开来源', '非真实在编数']) {
      assert.ok(text.includes(needle), `番号档案缺少「${needle}」`);
    }
    assert.ok(text.includes('示意锚点') && text.includes('不给出实时阵地'));
    assert.equal(await card.locator('.formation-tanks li').count(), 2);
    const hrefs = await card.locator('.formation-card__sources a').evaluateAll((as) => as.map((a) => a.href));
    assert.ok(hrefs.length >= 2 && hrefs.every((href) => href.startsWith('https://')));
    assert.equal(await page.locator('.formation-badge[data-id="ua-1-tank"]').getAttribute('aria-pressed'), 'true');
    await page.keyboard.press('Escape');
    await card.waitFor({ state: 'detached' });
    assert.equal(await page.locator('.formation-badge[data-id="ua-1-tank"]').getAttribute('aria-pressed'), 'false');

    await page.locator('.formation-badge[data-id="ua-47-mech"]').click();
    await card.waitFor({ state: 'visible' });
    const mechText = await card.innerText();
    assert.ok(mechText.includes('第47独立机械化旅') && mechText.includes('M1A1 SA') && mechText.includes('Leopard 2A6'));
    await card.locator('.sp-card__close').click();
    await card.waitFor({ state: 'detached' });
    await page.getByRole('button', { name: '复位到初始视角' }).click();
    await page.waitForTimeout(850);
  });

  await step('实时同步（本地演练流）：自动注入一条并暂停，手动应用至完成；装备卡、集群行、番号战备与地图标记联动，可重置', async () => {
    await jumpToTick(page, 13);
    await page.waitForTimeout(800);
    const baseline = await readEquipment(page);
    const countOf = (data, fragment) => data.ua.rows.find((row) => row.name.includes(fragment))?.count ?? -1;
    await page.getByRole('button', { name: '打开实时同步中心' }).click();
    const modal = page.locator('.live-sync-modal');
    await modal.waitFor({ state: 'visible' });
    assert.ok((await modal.locator('#live-sync-title').innerText()).includes('实时同步中心'));
    assert.ok((await modal.locator('.live-mode-tab.is-active').innerText()).includes('本地演练流'));
    assert.equal(await modal.locator('.live-log-entry').count(), 0);
    await modal.locator('.live-primary-btn').click();
    await page.waitForFunction(() => document.querySelectorAll('.live-log-entry').length >= 1, undefined, { timeout: 6000 });
    await modal.locator('.live-primary-btn').click();
    assert.ok((await modal.locator('.live-primary-btn').innerText()).includes('开始实时演练'));
    const afterFirst = await readEquipment(page);
    assert.equal(countOf(afterFirst, 'T-64BV'), countOf(baseline, 'T-64BV') + 6, '演练第 1 条应使乌方 T-64 合计 +6');
    assert.equal(countOf(afterFirst, 'T-72AMT'), countOf(baseline, 'T-72AMT') + 2, '演练第 1 条应使乌方 T-72 合计 +2');
    assert.equal(afterFirst.ua.total, baseline.ua.total + 8);
    assert.equal(afterFirst.ru.total, baseline.ru.total);
    assert.ok((await page.locator('.equipment-card__live').innerText()).includes('已叠加实时增量 1 项'));
    assert.ok((await page.locator('.live-log-entry').first().innerText()).includes('乌方装甲补充入列'));
    const logCountAfterPause = await modal.locator('.live-log-entry').count();
    await page.waitForTimeout(1200);
    assert.equal(await modal.locator('.live-log-entry').count(), logCountAfterPause, '暂停后不应继续自动应用');
    assert.equal(await page.locator('.header-live-btn').getAttribute('class').then((value) => value.includes('is-live')), false);

    await modal.locator('.modal__close').click();
    await modal.waitFor({ state: 'detached' });
    await page.locator('.formation-badge[data-id="ua-1-tank"]').click();
    const formationCard = page.locator('.formation-card');
    await formationCard.waitFor({ state: 'visible' });
    assert.ok((await formationCard.locator('.formation-chip--readiness').innerText()).includes('前沿警戒'));
    assert.ok((await formationCard.locator('.formation-card__live').innerText()).includes('补充装备后转前沿警戒'));
    await formationCard.locator('.sp-card__close').click();
    await formationCard.waitFor({ state: 'detached' });

    await page.getByRole('button', { name: '打开实时同步中心' }).click();
    await modal.waitFor({ state: 'visible' });
    const nextButton = modal.locator('.live-actions .btn').filter({ hasText: '应用下一条' });
    await nextButton.click();
    await nextButton.click();
    await nextButton.click();
    await page.waitForFunction(() => document.querySelectorAll('.live-log-entry').length === 4);
    assert.ok((await modal.locator('.live-status__state').innerText()).includes('演练完成'));
    assert.ok((await modal.locator('.live-primary-btn').innerText()).includes('重新开始演练'));
    assert.equal(await nextButton.isDisabled(), true);
    const afterAll = await readEquipment(page);
    assert.equal(afterAll.ru.total, baseline.ru.total + 6, '俄方三条演练增量应合计 +6 辆主战坦克');
    await modal.locator('.modal__close').click();
    await modal.waitFor({ state: 'detached' });
    await page.locator('.formation-badge[data-id="ua-47-mech"]').click();
    await formationCard.waitFor({ state: 'visible' });
    assert.ok((await formationCard.locator('.formation-card__live').innerText()).includes('转入整补轮换'));
    await formationCard.locator('.sp-card__close').click();
    await formationCard.waitFor({ state: 'detached' });

    await page.getByRole('button', { name: '打开实时同步中心' }).click();
    await modal.waitFor({ state: 'visible' });
    await modal.getByRole('button', { name: '重置演练' }).click();
    await page.waitForTimeout(700);
    assert.equal(await modal.locator('.live-log-entry').count(), 0);
    assert.equal(await page.locator('.equipment-card__live').count(), 0);
    const resetState = await readEquipment(page);
    assert.deepEqual(resetState, baseline, '重置演练后装备估算应回到基线');
    await modal.locator('.modal__close').click();
    await modal.waitFor({ state: 'detached' });
    assert.equal(await page.locator('.header-live-btn').getAttribute('class').then((value) => value.includes('is-live')), false);
  });

  await step('实时同步（可配置远程 feed）：轮询、If-None-Match / 304、去重、断开与重置；相对地址不产生外部请求', async () => {
    let hits = 0;
    let sawConditional = false;
    await page.route('**/api/live-feed.json', async (route) => {
      hits += 1;
      if (route.request().headers()['if-none-match'] === '"v1"') sawConditional = true;
      if (hits === 1) {
        await route.fulfill({
          status: 200,
          headers: { 'content-type': 'application/json', etag: '"v1"' },
          body: JSON.stringify({
            schemaVersion: 1,
            id: 'acceptance-feed',
            title: '验收用远程 feed',
            sourceLabel: '单元测试 · 非真实数据',
            mode: 'remote',
            generatedAt: '2026-12-24T08:00:00Z',
            intervalMs: 2000,
            updates: [
              {
                id: 'acceptance-remote-1',
                title: '远程增量：T-64 ×2',
                summary: '仅用于验证远程增量同步。',
                at: '2026-12-24T08:00:00Z',
                equipmentDeltas: [{ unitId: 'ua-east', modelId: 't64', delta: 2 }],
              },
            ],
          }),
        });
      } else {
        await route.fulfill({ status: 304, headers: { etag: '"v1"' } });
      }
    });

    const base = await readEquipment(page);
    await page.getByRole('button', { name: '打开实时同步中心' }).click();
    const modal = page.locator('.live-sync-modal');
    await modal.waitFor({ state: 'visible' });
    await modal.locator('.live-mode-tab').filter({ hasText: '远程 JSON 源' }).click();
    await modal.locator('#live-remote-url').fill('/api/live-feed.json');
    await modal.locator('.live-remote-row .btn--primary').click();
    await page.waitForFunction(() => document.querySelectorAll('.live-log-entry').length === 1, undefined, { timeout: 6000 });
    const afterRemote = await readEquipment(page);
    const baseT64 = base.ua.rows.find((row) => row.name.includes('T-64BV'))?.count;
    const afterT64 = afterRemote.ua.rows.find((row) => row.name.includes('T-64BV'))?.count;
    assert.equal(afterT64, baseT64 + 2);
    assert.ok((await modal.locator('.live-log-entry').first().innerText()).includes('验收用远程 feed') === false);
    assert.ok((await modal.locator('.live-log-entry').first().innerText()).includes('远程增量'));
    await page.waitForFunction(() => document.querySelector('.live-stats')?.innerText.includes('304'), undefined, { timeout: 6000 });
    assert.ok(hits >= 2, '应进行至少两次轮询');
    assert.equal(sawConditional, true, '第二次轮询应发送 If-None-Match');
    assert.equal(await modal.locator('.live-log-entry').count(), 1, '304 不应重复应用增量');
    await modal.locator('.btn').filter({ hasText: '断开远程源' }).click();
    await modal.getByRole('button', { name: '重置远程增量' }).click();
    await page.waitForTimeout(300);
    assert.equal(await modal.locator('.live-log-entry').count(), 0);
    assert.deepEqual(await readEquipment(page), base);
    await modal.locator('.modal__close').click();
    await modal.waitFor({ state: 'detached' });
    await page.unroute('**/api/live-feed.json');
  });

  await step('战役工坊 MVP：校验错误可定位；虚构示例载入 → 一键生成 SVG 沙盘 → 阶段切换与返回工坊', async () => {
    await page.getByRole('button', { name: '打开战役工坊' }).click();
    const modal = page.locator('.campaign-modal');
    await modal.waitFor({ state: 'visible' });
    assert.ok((await modal.innerText()).includes('campaign-sandbox-v1'));
    await modal.locator('input[type="file"]').setInputFiles({
      name: 'invalid.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{"schema":"wrong","snapshots":[]}'),
    });
    await modal.locator('.campaign-errors').waitFor({ state: 'visible' });
    const errorText = await modal.locator('.campaign-errors').innerText();
    assert.ok(errorText.includes('schema') && errorText.includes('snapshots'), '校验应指出 schema / snapshots 错误');
    assert.equal(await modal.locator('.campaign-inventory').count(), 0);

    await modal.getByRole('button', { name: '载入虚构示例' }).click();
    await modal.locator('.campaign-inventory').waitFor({ state: 'visible' });
    assert.ok((await modal.locator('.campaign-success').innerText()).includes('3 个阶段'));
    assert.equal(await modal.locator('.campaign-errors').count(), 0);
    const inventory = await modal.locator('.campaign-inventory').innerText();
    for (const label of ['阶段', '控制区多边形', '据点', '部队条目', '事件']) assert.ok(inventory.includes(label));
    await modal.getByRole('button', { name: '一键生成战役沙盘' }).click();
    await modal.locator('.campaign-map svg').waitFor({ state: 'visible' });
    assert.equal((await modal.locator('.campaign-preview__top h3').innerText()).trim(), '第聂伯河下游 · 桥头堡争夺演练');
    assert.equal(await modal.locator('.campaign-step').count(), 3);
    assert.equal(await modal.locator('.campaign-map svg polygon').count(), 3, '示例第 1 阶段应绘制 3 个控制区多边形');
    await modal.locator('.campaign-step').nth(1).click();
    await page.waitForFunction(() => document.querySelector('.campaign-brief')?.innerText.includes('桥头堡建立'));
    assert.ok((await modal.locator('.campaign-brief').innerText()).includes('浮桥架设完成'));
    await modal.getByRole('button', { name: '返回工坊' }).click();
    await modal.locator('.campaign-inventory').waitFor({ state: 'visible' });
    await modal.locator('.modal__close').click();
    await modal.waitFor({ state: 'detached' });
  });

  await step('桌面端流程无 console.error / pageerror，运行期零外部网络请求', async () => {
    assert.deepEqual(errors, []);
    assert.deepEqual(externalRequests, []);
  });
  await page.screenshot({ path: path.join(OUT_DIR, 'desktop-1440.png') });
  await context.close();
}

console.log('\n平板端 1024×768（可折叠侧栏）');
{
  const { context, page, errors } = await openContext({ width: 1024, height: 768 });
  await step('1024 宽度单栏地图、无横向溢出、垂直布局完整', async () => {
    const metrics = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      map: document.querySelector('.map-stage').getBoundingClientRect().toJSON(),
      timeline: document.querySelector('.timeline').getBoundingClientRect().toJSON(),
      overlayClosed: !document.querySelector('.left-panel').classList.contains('is-open'),
      togglesVisible: [...document.querySelectorAll('.map-chip-btn')].map((el) => getComputedStyle(el).display),
    }));
    assert.equal(metrics.sw, 1024);
    assert.ok(Math.abs(metrics.map.width - 1024) < 1);
    assert.ok(Math.abs(metrics.timeline.bottom - 768) < 1);
    assert.equal(metrics.overlayClosed, true);
    assert.ok(metrics.togglesVisible.every((display) => display !== 'none'));
  });

  await step('图层面板 / 数据面板可从地图右上角打开，遮罩点击可关闭，图层开关有效', async () => {
    await page.getByRole('button', { name: '打开图层面板' }).click();
    await page.locator('.left-panel.is-open').waitFor({ state: 'visible' });
    await page.locator('.sidebar-scrim').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.left-panel').evaluate((el) => Math.round(el.getBoundingClientRect().right) <= innerWidth), true);
    const zones = page.locator('.left-panel .layer-row').first();
    await zones.click();
    assert.equal(await zones.getAttribute('aria-checked'), 'false');
    assert.equal(await layerVisible(page, 'zone-0-fill'), 'none');
    await zones.click();
    assert.equal(await layerVisible(page, 'zone-0-fill'), 'visible');
    await page.locator('.sidebar-scrim').click({ position: { x: 950, y: 300 } });
    await page.locator('.left-panel.is-open').waitFor({ state: 'detached' });
    await page.getByRole('button', { name: '打开兵力数据面板' }).click();
    await page.locator('.right-panel.is-open').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.right-panel.is-open .force-card').count(), 1);
    await page.locator('.right-panel .drawer-close').click();
    await page.locator('.right-panel.is-open').waitFor({ state: 'detached' });
  });

  await step('平板端图例固定可见、时间轴无截断、无错误', async () => {
    assert.equal(await page.locator('.map-legend').isVisible(), true);
    await jumpToTick(page, 10);
    assert.deepEqual(errors, []);
  });
  await page.screenshot({ path: path.join(OUT_DIR, 'tablet-1024.png') });
  await context.close();
}

console.log('\n手机端 375×812（地图全屏 + 底部抽屉 + 固定时间轴）');
{
  const { context, page, errors } = await openContext({ width: 375, height: 812, isMobile: true, hasTouch: true });
  await step('地图全屏、底部抽屉与时间轴位于视口内，无横向溢出、图层与手势启用', async () => {
    const metrics = await page.evaluate(() => {
      const rect = (selector) => document.querySelector(selector).getBoundingClientRect().toJSON();
      const map = window.__sandboxMap;
      return {
        sw: document.documentElement.scrollWidth,
        sh: document.documentElement.scrollHeight,
        map: rect('.map-stage'),
        timeline: rect('.timeline'),
        dock: rect('.mobile-dock'),
        desktopRightDisplay: getComputedStyle(document.querySelector('.workspace > .right-panel')).display,
        touchZoom: map.touchZoomRotate.isEnabled(),
        dragPan: map.dragPan.isEnabled(),
        scrollZoom: map.scrollZoom.isEnabled(),
      };
    });
    assert.equal(metrics.sw, 375);
    assert.equal(metrics.sh, 812);
    assert.ok(Math.abs(metrics.map.width - 375) < 1);
    assert.ok(Math.abs(metrics.map.y - 54) < 2);
    assert.ok(Math.abs(metrics.timeline.bottom - 812) < 1);
    assert.ok(metrics.dock.bottom <= metrics.timeline.top + 1);
    assert.equal(metrics.desktopRightDisplay, 'none');
    assert.equal(metrics.touchZoom && metrics.dragPan && metrics.scrollZoom, true);
    assert.equal(await page.locator('.map-legend').isVisible(), true);
    assert.equal(await page.locator('.sp-marker[data-priority="3"] .sp-label').first().evaluate((el) => getComputedStyle(el).display), 'none');
  });

  await step('拖出底部抽屉查看兵力与阶段事件，点击事件打开弹窗，再收起', async () => {
    const peek = page.locator('.mobile-dock__peek-btn');
    await peek.click();
    await page.locator('.mobile-dock.is-open').waitFor({ state: 'visible' });
    await page.waitForTimeout(420);
    assert.equal(await page.locator('#dock-tab-forces').getAttribute('aria-selected'), 'true');
    assert.deepEqual(await rollingLabels(page, '.mobile-dock'), expectedLabels(snapshots[0]));
    await page.locator('#dock-tab-events').click();
    assert.equal(await page.locator('#dock-tab-events').getAttribute('aria-selected'), 'true');
    assert.equal(await page.locator('.dock-events .event-card').count(), 1);
    assert.equal(await page.locator('.dock-events .event-card time').innerText(), '2022.02.24');
    await page.screenshot({ path: path.join(OUT_DIR, 'mobile-375-dock.png') });
    await page.locator('.dock-events .event-card').first().click();
    const modal = page.locator('.event-modal');
    await modal.waitFor({ state: 'visible' });
    assert.ok((await modal.innerText()).includes(snapshots[0].events[0].title));
    await modal.locator('.modal__footer .btn--primary').click();
    await modal.waitFor({ state: 'detached' });
    await peek.click();
    await page.waitForTimeout(400);
    assert.equal(await page.locator('.mobile-dock').evaluate((el) => el.classList.contains('is-open')), false);
  });

  await step('手机端图层面板可从地图打开、开关图层、关闭面板', async () => {
    await page.getByRole('button', { name: '打开图层面板' }).click();
    await page.locator('.left-panel.is-open').waitFor({ state: 'visible' });
    const panelZ = await page.locator('.left-panel').evaluate((el) => Number(getComputedStyle(el).zIndex));
    const dockZ = await page.locator('.mobile-dock').evaluate((el) => Number(getComputedStyle(el).zIndex));
    assert.ok(panelZ > dockZ, '移动端图层面板应覆盖底部抽屉');
    const arrowRow = page.locator('.left-panel .layer-row').nth(4);
    await arrowRow.click();
    assert.equal(await arrowRow.getAttribute('aria-checked'), 'false');
    assert.equal(await layerVisible(page, 'arrows-line'), 'none');
    await arrowRow.click();
    assert.equal(await layerVisible(page, 'arrows-line'), 'visible');
    await page.locator('.left-panel .drawer-close').click();
    await page.locator('.left-panel.is-open').waitFor({ state: 'detached' });
  });

  await step('手机端时间轴点击节点 / 播放 / 暂停正常，数字与日期同步', async () => {
    await page.locator('.timeline__tick').nth(13).click();
    await waitForLabels(page, snapshots[13]);
    assert.equal((await page.locator('.timeline__date').innerText()).trim(), dateDot(snapshots[13].date));
    await page.locator('.play-btn').click();
    assert.equal(await page.locator('.play-btn').getAttribute('aria-label'), '暂停播放');
    await page.waitForTimeout(450);
    await page.locator('.play-btn').click();
    assert.equal(await page.locator('.play-btn').getAttribute('aria-label'), '播放推演');
    assert.deepEqual(errors, []);
  });

  await step('手机端番号牌可点按打开完整详情面板（含坦克型号与公开来源），关闭后仍无横向溢出', async () => {
    const badge = page.locator('.formation-badge[data-id="ua-425-assault"]');
    await badge.tap();
    const card = page.locator('.formation-card');
    await card.waitFor({ state: 'visible' });
    const text = await card.innerText();
    assert.ok(text.includes('第425独立突击营') && text.includes('M1A1 AIM SA') && text.includes('公开来源'));
    assert.equal(await card.locator('.formation-tanks li').count(), 1);
    const box = await card.boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= 375.5, '手机端番号详情面板不应超出视口');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), true);
    await page.screenshot({ path: path.join(OUT_DIR, 'mobile-formation.png') });
    await card.locator('.sp-card__close').tap();
    await card.waitFor({ state: 'detached' });
    assert.deepEqual(errors, []);
  });
  await page.screenshot({ path: path.join(OUT_DIR, 'mobile-375.png') });
  await context.close();
}

console.log('\n节点检索与对照');
{
  const { context, page, errors, externalRequests } = await openContext({ width: 1366, height: 768 });
  page.setDefaultTimeout(6000);
  await step('日期格式、年份筛选、键盘跳转与空结果', async () => {
    await page.keyboard.press('Control+k');
    const input = page.locator('.explore-input input');
    await input.fill('2024年2月17日');
    assert.equal(await page.locator('.search-list time').first().innerText(), '2024.02.17');
    await page.keyboard.press('Enter');
    await waitForLabels(page, snapshots[8]);
    await page.locator('.search-trigger').click();
    await page.locator('.year-filter button').filter({ hasText: '2022' }).click();
    assert.equal(await page.locator('.search-list button').count(), snapshots.filter(s => s.date.startsWith('2022')).length);
    await input.fill('这个关键词没有匹配结果');
    await page.locator('.search-list [role=status]').waitFor();
    await input.fill(snapshots[0].events[0].title);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.locator('.event-modal').waitFor();
    assert.equal(await page.locator('.event-modal__title').innerText(), snapshots[0].events[0].title);
    await page.keyboard.press('Escape');
    await waitForLabels(page, snapshots[0]);
  });
  await step('跨节点对比、交换方向、变化量与跳转', async () => {
    await page.locator('.phase-compare').click();
    const selects = page.locator('.compare-pickers select');
    await selects.nth(1).selectOption('13');
    const delta = (expectedTotals(snapshots[13]).UA.committed - expectedTotals(snapshots[0]).UA.committed) / 10000;
    const cell = page.locator('.compare-table tbody tr').first().locator('td').last();
    assert.equal(await cell.innerText(), '+' + delta.toFixed(1) + ' 万');
    assert.ok(await page.locator('.point-diff').count() > 0);
    await page.screenshot({ path: path.join(OUT_DIR, 'compare.png') });
    await page.getByRole('button', {name:'交换节点'}).click();
    assert.equal(await cell.innerText(), '−' + delta.toFixed(1) + ' 万');
    await page.locator('.compare-actions .btn--ghost').click();
    await waitForLabels(page, snapshots[13]);
  });
  await step('趋势图相邻节点分别可达，点击即暂停', async () => {
    const svg = page.locator('.trend-chart svg');
    const box = await svg.boundingBox();
    for (const index of [1, 0]) {
      await page.locator('.play-btn').click();
      await svg.click({position: { x: box.width * (24 + 270 * index / (snapshots.length - 1)) / 312, y: 40 }});
      assert.equal(await page.locator('.play-btn').getAttribute('aria-pressed'), 'false');
      await waitForLabels(page, snapshots[index]);
    }
  });
  await step('专注视图保留地图实例，关闭图层清除详情及对应图例', async () => {
    const original = await page.evaluateHandle(() => window.__sandboxMap);
    assert.equal(await page.locator('.left-panel').isVisible(), true);
    await page.keyboard.press('f');
    await page.waitForFunction(() => window.__sandboxMap.getCanvas().clientWidth === innerWidth);
    assert.equal(await page.locator('.left-panel').isVisible(), false);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__sandboxMap.getCanvas().clientWidth < innerWidth);
    assert.equal(await page.evaluate(map => map === window.__sandboxMap, original), true);
    await page.locator('.sp-marker[data-id="kyiv"] .sp-pin').click();
    await page.locator('.sp-card').waitFor();
    const toggle = page.locator('.layer-row').nth(2);
    await toggle.focus();
    await page.keyboard.press('Space');
    await page.locator('.sp-card').waitFor({state:'detached'});
    assert.equal(await page.locator('.legend-diamond').count(), 0);
    assert.equal(await page.locator('.play-btn').getAttribute('aria-pressed'), 'false');
    await page.locator('.panel-heading .text-btn').click();
    await page.locator('.legend-diamond').first().waitFor();
    await original.dispose();
  });
  await step('窗口跨断点调整、手机弹窗与小屏横向溢出检查', async () => {
    for (const [width,height] of [[1200,720],[1024,768],[768,1024],[375,812],[320,568],[844,390]]) {
      await page.setViewportSize({width,height});
      await page.waitForFunction(() => window.__sandboxMap.getCanvas().clientWidth === document.querySelector('.map-stage').clientWidth);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth && document.querySelector('.app-header').scrollWidth <= innerWidth), true, 'header ' + width);
      if (width < 768) {
        await page.waitForFunction(() => window.__sandboxMap.getMinZoom() < 4);
        await page.locator('.phase-compare').click();
        assert.equal(await page.locator('.explore').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
        if (width === 375) await page.waitForTimeout(350);
        if (width === 375) await page.screenshot({path: path.join(OUT_DIR, 'compare-mobile.png')});
        await page.keyboard.press('Escape');
        await page.locator('.search-trigger').click();
        assert.equal(await page.locator('.explore').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
        if (width === 375) await page.waitForTimeout(350);
        if (width === 375) await page.screenshot({path: path.join(OUT_DIR, 'search-mobile.png')});
        await page.keyboard.press('Escape');
      }
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(externalRequests, []);
  });
  await context.close();
}
await step('WebGL 不可用时保留事件、时间轴和重试入口', async () => {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    window.restoreWebGL = () => { HTMLCanvasElement.prototype.getContext = get; };
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type.includes('webgl') ? null : get.call(this, type, ...args);
    };
  });
  await page.goto(BASE_URL);
  const retry = page.getByRole('button', { name:'重试加载' });
  await retry.waitFor({timeout:5000});
  await jumpToTick(page, 1);
  await page.locator('.left-panel .event-card').first().click();
  await page.locator('.event-modal').waitFor({timeout:5000});
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.restoreWebGL());
  await retry.click({timeout:5000});
  await waitForMapReady(page);
  assert.equal(await retry.count(), 0);
  assert.equal(await page.locator('.timeline__date').innerText(), dateDot(snapshots[1].date));
  await waitForLabels(page, snapshots[1]);
  await page.close();
});


await browser.close();

const totalMs = results.reduce((sum, item) => sum + item.elapsed, 0);
console.log(`\n全部通过：${results.length} 组验收，用时约 ${(totalMs / 1000).toFixed(1)}s。`);
console.log(`截图输出：${OUT_DIR}`);
