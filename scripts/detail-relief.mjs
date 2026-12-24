import fs from 'node:fs/promises';
// Shade a Mercator grid from numerical Terrarium height samples at native resolution.
import sharp from 'sharp';

async function render(name, z, left, top, cols, rows) {
  const width = cols * 256,
    height = rows * 256,
    field = new Float32Array(width * height);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const bytes = await sharp('public/geo/dem/' + z + '/' + (left + i) + '/' + (top + j) + '.png')
        .removeAlpha()
        .raw()
        .toBuffer();
      for (let k = 0; k < 65536; k++)
        field[(256 * j + (k >> 8)) * width + 256 * i + (k & 255)] =
          (bytes[3 * k] - 128) * 256 + bytes[3 * k + 1] + bytes[3 * k + 2] / 256;
    }
  const data = Buffer.alloc(width * height * 4);
  for (let y = 5; y < height - 5; y++)
    for (let x = 5; x < width - 5; x++) {
      const n = y * width + x,
        h = field[n];
      if (h <= 0 && z === 8) continue;
      const slope = (d) => field[n + d] - field[n - d] + field[n + d * width] - field[n - d * width];
      const light = Math.tanh(
        (slope(1) + slope(4) * 0.38) / (z === 8 ? 58 + Math.max(0, h - 170) * 0.45 : 11),
      );
      const altitude = Math.sqrt(Math.min(1, Math.max(0, h) / (z === 8 ? 1600 : 160)));
      const ink = light * 36 + altitude * 26;
      data[4 * n] = Math.max(8, 32 + ink * 1.1);
      data[4 * n + 1] = Math.max(16, 49 + ink);
      data[4 * n + 2] = Math.max(22, 52 + ink * 0.83);
      data[4 * n + 3] = Math.round(255 * Math.min(1, Math.min(x, y, width - x, height - y) / 50));
    }
  await sharp(data, { raw: { width, height, channels: 4 } })
    .webp({ quality: 78 })
    .toFile('public/art/' + name + '.webp');
}
const cities = JSON.parse(await fs.readFile('src/map/cityRanges.json','utf8'));
for (const [name,grid] of Object.entries(cities)) {
  const [x, u, y, v] = grid[12];
  await render(name, 12, x, y, u-x+1, v-y+1);
}
await render('regional', 8, 143, 83, 16, 12);
await render('coast', 12, 2472, 1435, 7, 7);
