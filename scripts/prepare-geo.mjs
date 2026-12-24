/**
 * 将 Natural Earth 的 50m 公共领域底图裁剪为项目所需的区域切片。
 * 运行：npm run geo:prepare
 *
 * 原始数据（public/geo/ne_*.geojson）来自：
 * https://github.com/nvkelso/natural-earth-vector/tree/master/geojson
 * 处理结果全部为本地静态文件，页面运行时不请求任何外部瓦片或地理服务。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as turf from '@turf/turf';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const geoDir = path.join(root, 'public', 'geo');

// 覆盖乌克兰全境及周边国家；比 maxBounds 略大，避免边缘露底。
const REGION = [0, 30, 66, 70];
const NEIGHBORS = ['UKR', 'RUS', 'BLR', 'POL', 'SVK', 'HUN', 'ROU', 'MDA'];

const read = (name) => JSON.parse(fs.readFileSync(path.join(geoDir, name), 'utf8'));
const write = (name, data) => {
  const target = path.join(geoDir, name);
  fs.writeFileSync(target, JSON.stringify(data));
  const kb = (fs.statSync(target).size / 1024).toFixed(0);
  const count = data.features?.length ?? 0;
  console.log(`✓ ${name.padEnd(34)} ${String(kb).padStart(5)} KB  (${count} features)`);
};

const clipFeature = (feature) => {
  try {
    return turf.bboxClip(feature, REGION);
  } catch {
    return null;
  }
};

/** bboxClip 在边界上偶尔会产生空 polygon / 空 ring；MapLibre 的 geojson-vt 无法消费它们。 */
const cleanGeometry = (geometry) => {
  if (!geometry) return null;
  const validRing = (ring) => Array.isArray(ring) && ring.length >= 4;
  switch (geometry.type) {
    case 'Polygon': {
      const rings = geometry.coordinates.filter(validRing);
      return rings.length ? { ...geometry, coordinates: rings } : null;
    }
    case 'MultiPolygon': {
      const polygons = geometry.coordinates
        .map((polygon) => polygon.filter(validRing))
        .filter((polygon) => polygon.length > 0);
      return polygons.length ? { ...geometry, coordinates: polygons } : null;
    }
    case 'LineString':
      return geometry.coordinates.length >= 2 ? geometry : null;
    case 'MultiLineString': {
      const lines = geometry.coordinates.filter((line) => line.length >= 2);
      return lines.length ? { ...geometry, coordinates: lines } : null;
    }
    case 'GeometryCollection': {
      const geometries = geometry.geometries.map(cleanGeometry).filter(Boolean);
      return geometries.length ? { ...geometry, geometries } : null;
    }
    default:
      return geometry;
  }
};

const keep = (feature, properties) => {
  if (!feature?.geometry) return null;
  const clean = { type: 'Feature', properties, geometry: feature.geometry };
  const simplified = turf.simplify(clean, { tolerance: 0.018, highQuality: true });
  const geometry = cleanGeometry((simplified.geometry ? simplified : clean).geometry);
  return geometry ? { type: 'Feature', properties, geometry } : null;
};

console.log('Preparing offline base map…');

// 1) 国家轮廓
const countriesRaw = read('ne_50m_admin_0_countries.geojson');

/*
 * Natural Earth 的原始数据把克里米亚半岛画在俄罗斯联邦名下。
 * 为了让“乌克兰境内控制区”的裁剪范围与 1991 年国际承认边界一致，
 * 底图处理阶段把克里米亚半岛的多边形并回乌克兰；这仅是地理制图处理，
 * 不构成对主权争议或战争立场的判断。页面同时以文字注明“示意数据”。
 */
const ukraineRaw = countriesRaw.features.find((f) => f.properties.ADM0_A3 === 'UKR');
const russiaRaw = countriesRaw.features.find((f) => f.properties.ADM0_A3 === 'RUS');
if (!ukraineRaw || !russiaRaw) throw new Error('Natural Earth country records changed');
const isCrimeanPolygon = (polygon) => {
  const [lon, lat] = turf.centroid(turf.polygon(polygon)).geometry.coordinates;
  return lon > 32 && lon < 37 && lat > 44 && lat < 46.6;
};
const crimeaPolys = russiaRaw.geometry.coordinates.filter(isCrimeanPolygon);
if (crimeaPolys.length === 0) throw new Error('Crimean polygons not found in Natural Earth geometry');
const ukraineGeometry = {
  type: 'MultiPolygon',
  coordinates: [...ukraineRaw.geometry.coordinates, ...crimeaPolys],
};
const russiaGeometry = {
  type: 'MultiPolygon',
  coordinates: russiaRaw.geometry.coordinates.filter((p) => !isCrimeanPolygon(p)),
};
const ukraineRawWithCrimea = { ...ukraineRaw, geometry: ukraineGeometry };
const russiaRawWithoutCrimea = { ...russiaRaw, geometry: russiaGeometry };

const countries = { type: 'FeatureCollection', features: [] };
let ukraine = null;
for (const f of countriesRaw.features) {
  let source = f;
  if (f.properties.ADM0_A3 === 'UKR') source = ukraineRawWithCrimea;
  if (f.properties.ADM0_A3 === 'RUS') source = russiaRawWithoutCrimea;
  const clipped = clipFeature(source);
  if (!clipped) continue;
  const iso = f.properties.ADM0_A3;
  const keepIt = NEIGHBORS.includes(iso) || ['TUR', 'BGR', 'SRB', 'CZE', 'AUT', 'LTU', 'LVA', 'EST', 'FIN', 'GEO', 'ARM', 'AZE', 'KAZ', 'SWE', 'DEU', 'DNK'].includes(iso);
  if (!keepIt) continue;
  const item = keep(clipped, { name: f.properties.ADMIN, iso });
  if (item) countries.features.push(item);
  if (iso === 'UKR') ukraine = item;
}
write('countries-region.geojson', countries);

// 乌克兰轮廓单独保留，便于生成控制区及高亮国界。
if (!ukraine) throw new Error('Ukraine feature not found in Natural Earth data');
{
  const clean = keep(ukraineRawWithCrimea, { name: 'Ukraine', iso: 'UKR' });
  write('ukraine.geojson', { type: 'FeatureCollection', features: [clean] });
}

// 2) 一级行政区界线（作为低对比的纹理线）
const adminRaw = read('ne_50m_admin_1_states_provinces_lines.geojson');
const admin = { type: 'FeatureCollection', features: [] };
for (const f of adminRaw.features) {
  if (!NEIGHBORS.includes(f.properties.ADM0_A3)) continue;
  const clipped = clipFeature(f);
  if (!clipped) continue;
  const item = keep(clipped, { country: f.properties.ADM0_A3 });
  if (item) admin.features.push(item);
}
write('admin1-region.geojson', admin);

// 3) 河流与湖泊
const riversRaw = read('ne_50m_rivers_lake_centerlines.geojson');
const rivers = { type: 'FeatureCollection', features: [] };
for (const f of riversRaw.features) {
  const clipped = clipFeature(f);
  if (!clipped) continue;
  const item = keep(clipped, { name: f.properties.name || '', rank: f.properties.scalerank ?? 5 });
  if (item) rivers.features.push(item);
}
write('rivers-region.geojson', rivers);

const lakesRaw = read('ne_50m_lakes.geojson');
const lakes = { type: 'FeatureCollection', features: [] };
for (const f of lakesRaw.features) {
  const clipped = clipFeature(f);
  if (!clipped) continue;
  const item = keep(clipped, { name: f.properties.name || '' });
  if (item) lakes.features.push(item);
}
write('lakes-region.geojson', lakes);

// 4) 经纬网（2° 间隔，5° 主线稍亮）
const grat = [];
for (let lon = 10; lon <= 54; lon += 2) {
  grat.push({
    type: 'Feature',
    properties: { major: lon % 10 === 0, lon },
    geometry: {
      type: 'LineString',
      coordinates: Array.from({ length: 41 }, (_, i) => [lon, 38 + i * 0.55]),
    },
  });
}
for (let lat = 38; lat <= 60; lat += 2) {
  grat.push({
    type: 'Feature',
    properties: { major: lat % 10 === 0, lat },
    geometry: {
      type: 'LineString',
      coordinates: Array.from({ length: 57 }, (_, i) => [10 + i * 0.8, lat]),
    },
  });
}
write('graticule.geojson', { type: 'FeatureCollection', features: grat });

// 删除中间文件会破坏 source 数据集的可追溯性，因此保留原始 ne_*.geojson。
console.log('Done.');
