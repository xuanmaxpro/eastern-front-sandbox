// Extra XYZ/Terrarium tiles. The regional and city maps have separate zoom limits.
// Rounding to metres keeps the coarser regional set small. City tiles keep fractional heights.
import sharp from 'sharp';
import fs from 'node:fs/promises';

const ranges = {
  7: [68, 82, 37, 48],
  8: [136, 165, 75, 97],
  10: [617, 620, 358, 361],
  11: [1235, 1240, 717, 721],
  12: [2472, 2478, 1435, 1441],
};
const jobs = [];
const cities = JSON.parse(await fs.readFile('src/map/cityRanges.json', 'utf8'));
const seen = new Set();
for (const grid of [ranges, ...Object.values(cities)])
  for (const [level, [left, right, top, bottom]] of Object.entries(grid)) {
    for (let i = left; i <= right; i++) {
      await fs.mkdir('public/geo/dem/' + level + '/' + i, { recursive: true });
      for (let j = top; j <= bottom; j++) {
        const tile = [+level, i, j];
        if (!seen.has(tile.join('/'))) jobs.push(tile);
        seen.add(tile.join('/'));
      }
    }
  }
async function prepare([z, x, y]) {
  const key = [z, x, y].join('/') + '.png';
  const target = 'public/geo/dem/' + key;
  const cache = 'artifacts/raw-dem/' + key;
  if (process.argv.includes('--missing') && (await fs.stat(target).catch(() => null))) return;
  let bytes;
  try {
    bytes = await fs.readFile(cache);
  } catch {
    const response = await fetch('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/' + key);
    if (!response.ok) throw Error(key + ' ' + response.status);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  if (z >= 10) {
    const meta = await sharp(bytes).metadata();
    if (meta.width !== 256 || meta.height !== 256) throw Error(key);
    await fs.writeFile(target, bytes);
    return;
  }
  const data = await sharp(bytes).removeAlpha().raw().toBuffer();
  if (data.length !== 256 * 256 * 3) throw Error(key);
  for (let i = 0; i < data.length; i += 3) {
    const h = (data[i] << 8) + data[i + 1] + (data[i + 2] >= 128 ? 1 : 0);
    data[i] = h >> 8;
    data[i + 1] = h & 255;
    data[i + 2] = 0;
  }
  await sharp(data, { raw: { width: 256, height: 256, channels: 3 } })
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile(target);
}
let next = 0;
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (next < jobs.length) await prepare(jobs[next++]);
  }),
);
console.log(jobs.length + ' tiles');
await fs.writeFile('src/map/detailRanges.json', JSON.stringify(ranges) + '\n');
