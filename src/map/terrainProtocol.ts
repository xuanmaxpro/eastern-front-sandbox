import maplibregl from 'maplibre-gl';
import cityRanges from './cityRanges.json';
import detailRanges from './detailRanges.json';
import { assetUrl } from '../utils/url';

/**
 * MapLibre 的 raster-dem source 需要瓦片；地图倾斜后视锥可能看到下载范围之外。
 * 这里注册 `sandbox-dem://` 协议：先读本地 Terrarium PNG；范围外/缺失瓦片返回
 * 一张 0 海拔的 Terrarium 平瓦片，避免 404 与地图错误，同时仍保持全局连续。
 *
 * 区域地图使用 z4–8，城市专题使用 z10–12。详见 scripts/detail-dem.mjs。
 */
const TILE_RANGE: Record<number, { xMin: number; xMax: number; yMin: number; yMax: number }> = {
  4: { xMin: 8, xMax: 10, yMin: 4, yMax: 6 },
  5: { xMin: 16, xMax: 21, yMin: 8, yMax: 12 },
  6: { xMin: 33, xMax: 43, yMin: 17, yMax: 25 },
};

for(const [z,[xMin,xMax,yMin,yMax]] of Object.entries(detailRanges)){
  TILE_RANGE[Number(z)]={xMin,xMax,yMin,yMax};
}

let registered = false;
let flatTilePromise: Promise<ArrayBuffer> | null = null;

function inCoverage(z: number, x: number, y: number): boolean {
  const range = TILE_RANGE[z];
  if (range && x >= range.xMin && x <= range.xMax && y >= range.yMin && y <= range.yMax) return true;
  return Object.values(cityRanges).some((grid: Record<number, number[]>) => {
    const box = grid[z];
    return box && x >= box[0] && x <= box[1] && y >= box[2] && y <= box[3];
  });
}

/** 256×256 的 Terrarium 0m 瓦片：R=128, G=0, B=0 → (128×256+0+0)−32768 = 0。 */
function getFlatTile(): Promise<ArrayBuffer> {
  if (!flatTilePromise) {
    flatTilePromise = new Promise((resolve, reject) => {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error('2D canvas 不可用，无法生成地形占位瓦片'));
        return;
      }
      const image = context.createImageData(256, 256);
      for (let i = 0; i < image.data.length; i += 4) {
        image.data[i] = 128;
        image.data[i + 1] = 0;
        image.data[i + 2] = 0;
        image.data[i + 3] = 255;
      }
      context.putImageData(image, 0, 0);
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('无法编码地形占位瓦片'));
          return;
        }
        void blob.arrayBuffer().then(resolve, reject);
      }, 'image/png');
    });
  }
  return flatTilePromise;
}

export function registerDemProtocol(): void {
  if (registered) return;
  registered = true;
  maplibregl.addProtocol('sandbox-dem', async (params, abortController) => {
    const match = params.url.match(/sandbox-dem:\/\/dem\/(\d+)\/(\d+)\/(\d+)\.png/);
    if (!match) return { data: await getFlatTile() };
    const z = Number(match[1]);
    const x = Number(match[2]);
    const y = Number(match[3]);
    if (!inCoverage(z, x, y)) return { data: await getFlatTile() };
    try {
      const response = await fetch(assetUrl(`geo/dem/${z}/${x}/${y}.png`), {
        signal: abortController.signal,
      });
      if (!response.ok) return { data: await getFlatTile() };
      return { data: await response.arrayBuffer() };
    } catch {
      return { data: await getFlatTile() };
    }
  });
}
