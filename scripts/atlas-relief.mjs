// Render a shaded relief plate from local, numeric Terrarium elevation samples.
// XYZ zoom 6, x 29..41, y 18..24. Each plate edge follows a Mercator tile edge.
import sharp from 'sharp';
import fs from 'node:fs/promises';
const width = 3328,
  height = 1792;
async function dem(x, y) {
  if (x >= 33) return 'public/geo/dem/6/' + x + '/' + y + '.png';
  const target = 'artifacts/west/' + x + '/' + y + '.png';
  try {
    return await fs.readFile(target);
  } catch {
    const r = await fetch(
      'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/6/' + x + '/' + y + '.png',
    );
    if (!r.ok) throw Error('DEM ' + r.status);
    const bytes = Buffer.from(await r.arrayBuffer());
    await fs.mkdir('artifacts/west/' + x, { recursive: true });
    await fs.writeFile(target, bytes);
    return bytes;
  }
}
const z = new Float32Array(width * height);
for (let ty = 0; ty < 7; ty++)
  for (let tx = 0; tx < 13; tx++) {
    const bytes = await sharp(await dem(29 + tx, 18 + ty))
      .ensureAlpha()
      .raw()
      .toBuffer();
    for (let i = 0; i < 65536; i++) {
      z[(ty * 256 + (i >> 8)) * width + tx * 256 + (i & 255)] =
        (bytes[i * 4] - 128) * 256 + bytes[i * 4 + 1] + bytes[i * 4 + 2] / 256;
    }
  }
const pixels = Buffer.alloc(width * height * 4);
for (let y = 5; y < height - 5; y++)
  for (let x = 5; x < width - 5; x++) {
    const i = y * width + x,
      h = z[i];
    if (h <= 0) continue;
    const slope = (s) => z[i + s * width] - z[i - s * width] + z[i + s] - z[i - s];
    // Adapt contrast to elevation so mountain ranges keep detail instead of clipping.
    const light = Math.tanh((slope(1) + 0.32 * slope(4)) / (90 + Math.max(0, h - 170) * 0.78));
    const level = Math.min(1, Math.sqrt(h / 1600));
    const ridge = Math.cos((h * Math.PI) / 60) > 0.97 ? -6 : 0;
    const ink = light * 35 + level * 28 + ridge;
    pixels[i * 4] = Math.max(9, 34 + ink * 1.2);
    pixels[i * 4 + 1] = Math.max(19, 51 + ink);
    pixels[i * 4 + 2] = Math.max(26, 55 + ink * 0.81);
    pixels[i * 4 + 3] = Math.round(255 * Math.min(1, Math.min(x, y, width - x, height - y) / 65));
  }
await sharp(pixels, { raw: { width, height, channels: 4 } })
  .webp({ quality: 82 })
  .toFile('public/art/relief.webp');

const world = JSON.parse(await fs.readFile('public/geo/ne_50m_admin_0_countries.geojson', 'utf8'));
const labels = world.features
  .map(({ properties: p }) => ({
    text: p.NAME_ZH,
    x: p.LABEL_X,
    y: p.LABEL_Y,
    min: p.MIN_LABEL,
  }))
  .filter((p) => p.text && p.x >= -180 && p.x <= 180 && Math.abs(p.y) < 85)
  .sort((a, b) => a.min - b.min);
await fs.writeFile('src/campaign/countries.json', JSON.stringify(labels));
