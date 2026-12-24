/**
 * 下载离线 DEM 瓦片（Terrarium PNG，Mapzen / AWS Open Data Terrain Tiles）。
 *
 * 数据来源：https://registry.opendata.aws/terrain-tiles/
 *           https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png
 * 地形来源包括 SRTM、GMTED2010、ETOPO1 等公开数据；由 Mapzen / AWS 提供瓦片化服务。
 *
 * 为了让 3D 视角下地平线方向也有连续地形，z4–z6 覆盖比地图可操作范围更宽的矩形；
 * 应用通过自定义协议对范围外或缺失瓦片返回 0 海拔占位，不产生 404 控制台错误。
 * 运行：npm run terrain:prepare
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'geo', 'dem');
const BBOX = [8, 36, 64, 64]; // 西、南、东、北（含 3D 视角的地平线缓冲）
const ZOOMS = [4, 5, 6];
const BASE = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const CONCURRENCY = 6;

const lon2x = (lon, z) => Math.floor(((lon + 180) / 360) * 2 ** z);
const lat2y = (lat, z) => {
  const rad = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * 2 ** z);
};

const tiles = [];
for (const z of ZOOMS) {
  const x0 = lon2x(BBOX[0], z);
  const x1 = lon2x(BBOX[2], z);
  const y0 = lat2y(BBOX[3], z);
  const y1 = lat2y(BBOX[1], z);
  for (let x = x0; x <= x1; x += 1) {
    for (let y = y0; y <= y1; y += 1) tiles.push({ z, x, y });
  }
}

console.log(`Terrarium DEM tiles: ${tiles.length} 个（z${ZOOMS.join('/z')}，覆盖 ${BBOX.join(', ')}）`);

let done = 0;
let downloaded = 0;
let skipped = 0;

async function fetchTile(tile, attempt = 0) {
  const target = path.join(outDir, String(tile.z), String(tile.x), `${tile.y}.png`);
  if (fs.existsSync(target) && fs.statSync(target).size > 200) {
    // 已下载的瓦片不重复下载；--force 可重下。
    if (!process.argv.includes('--force')) {
      skipped += 1;
      return;
    }
  }
  const url = `${BASE}/${tile.z}/${tile.x}/${tile.y}.png`;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 200 || buffer[0] !== 0x89 || buffer[1] !== 0x50) throw new Error('不是有效 PNG');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, buffer);
    downloaded += 1;
  } catch (error) {
    if (attempt < 3) {
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
      return fetchTile(tile, attempt + 1);
    }
    throw new Error(`下载失败 z${tile.z}/${tile.x}/${tile.y}: ${error.message}`);
  }
}

let cursor = 0;
async function worker() {
  while (cursor < tiles.length) {
    const tile = tiles[cursor];
    cursor += 1;
    await fetchTile(tile);
    done += 1;
    if (done % 25 === 0 || done === tiles.length) console.log(`  ${done}/${tiles.length}（新下载 ${downloaded}，已有 ${skipped}）`);
  }
}

fs.mkdirSync(outDir, { recursive: true });
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

let totalBytes = 0;
for (const tile of tiles) {
  const file = path.join(outDir, String(tile.z), String(tile.x), `${tile.y}.png`);
  totalBytes += fs.statSync(file).size;
}
fs.writeFileSync(
  path.join(outDir, 'manifest.json'),
  `${JSON.stringify(
    {
      format: 'terrarium',
      tileSize: 256,
      zooms: ZOOMS,
      bbox: BBOX,
      tiles: tiles.length,
      bytes: totalBytes,
      attribution: 'Terrain Tiles by Mapzen / AWS Open Data (SRTM, GMTED2010, ETOPO1 等)',
      source: 'https://registry.opendata.aws/terrain-tiles/',
      downloadedAt: new Date().toISOString(),
    },
    null,
    2,
  )}\n`,
);
console.log(`完成：${tiles.length} 个瓦片，共 ${(totalBytes / 1024 / 1024).toFixed(1)} MB → public/geo/dem/`);
