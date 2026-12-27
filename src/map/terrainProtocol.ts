import maplibregl from 'maplibre-gl';
import cityRanges from './cityRanges.json';
import detailRanges from './detailRanges.json';
import { assetUrl } from '../utils/url';
import { readTile } from './elevation';

/**
 * MapLibre 的 raster-dem source 需要瓦片；地图倾斜后视锥可能看到下载范围之外。
 * 优先用同版父层回退。覆盖外的平面占位只供绘制，不能作为计算输入。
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
    const signal = abortController.signal;
    for (let level=z;level>=4;level--) {
      const scale=2**(z-level);
      const u=Math.floor(x/scale),v=Math.floor(y/scale);
      if(!inCoverage(level,u,v))continue;
      const bytes=await readTile(assetUrl(`geo/dem/${level}/${u}/${v}.png`),signal);
      if(!bytes)continue;
      if(level===z)return {data:bytes};
      const source=await createImageBitmap(new Blob([bytes]),{colorSpaceConversion:'none'});
      const tile=document.createElement('canvas');
      tile.width=tile.height=256;
      const ctx=tile.getContext('2d')!;
      ctx.imageSmoothingEnabled=false;
      const side=256/scale;
      ctx.drawImage(source,x%scale*side,y%scale*side,side,side,0,0,256,256);
      source.close();
      const blob=await new Promise<Blob|null>(resolve=>tile.toBlob(resolve));
      signal.throwIfAborted();
      if(!blob)continue;
      window.dispatchEvent(new CustomEvent('atlas-terrain-gap',{detail:'高程 z'+z+' 缺片，局部显示 z'+level}));
      return {data:await blob.arrayBuffer()};
    }
    signal.throwIfAborted();
    window.dispatchEvent(new CustomEvent('atlas-terrain-gap',{detail:'局部无高程，显示平面占位'}));
    return {data:await getFlatTile()};
  });
}
