/**
 * 将 Natural Earth 1:10m 的公开领域数据裁剪为项目内的基础设施图层。
 *
 * 原始数据（下载缓存目录 .research/natural-earth/unzipped/，不随项目发布）：
 *   ne_10m_roads.zip / ne_10m_railroads.zip / ne_10m_airports.zip / ne_10m_ports.zip
 *   来自 https://naciscdn.org/naturalearth/10m/cultural/
 *
 * 输出到 public/geo/：
 *   roads-region.geojson          主干 / 次干公路（LineString）
 *   railways-region.geojson       铁路（LineString）
 *   infrastructure-region.geojson 机场、港口（Point，带 kind / 中英文名 / IATA）
 *
 * 运行：npm run geo:infrastructure
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as turf from '@turf/turf';
import shapefile from 'shapefile';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const geoDir = path.join(root, 'public', 'geo');
const rawDir = process.env.NE_RAW_DIR
  ? path.resolve(process.env.NE_RAW_DIR)
  : path.join(root, '.research', 'natural-earth', 'unzipped');
const CLIP = [21.4, 43.6, 42.4, 53.4];

if (!fs.existsSync(rawDir)) {
  console.error(`未找到 Natural Earth 原始数据目录：${rawDir}`);
  console.error('请按 README 的「离线地理与地形数据」说明下载并解压 1:10m 原始 zip，或设置 NE_RAW_DIR。');
  process.exit(1);
}

const write = (name, data) => {
  const target = path.join(geoDir, name);
  fs.writeFileSync(target, JSON.stringify(data));
  const kb = (fs.statSync(target).size / 1024).toFixed(0);
  console.log(`✓ ${name.padEnd(30)} ${String(kb).padStart(6)} KB  (${data.features.length} features)`);
};

const round = (n) => Math.round(n * 10000) / 10000;
const roundCoords = (coords) => coords.map(([lon, lat]) => [round(lon), round(lat)]);
const inside = ([lon, lat]) => lon >= CLIP[0] && lon <= CLIP[2] && lat >= CLIP[1] && lat <= CLIP[3];
const lineTouchesClip = (feature) => {
  if (!feature.geometry) return false;
  const lines = feature.geometry.type === 'LineString' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  return lines.some((line) => line.some(inside));
};

async function readShapefile(folder) {
  const dir = path.join(rawDir, folder);
  const files = fs.readdirSync(dir);
  const shp = files.find((file) => file.endsWith('.shp'));
  const dbf = files.find((file) => file.endsWith('.dbf'));
  if (!shp || !dbf) throw new Error(`${folder} 缺少 .shp/.dbf`);
  const started = Date.now();
  const fc = await shapefile.read(path.join(dir, shp), path.join(dir, dbf), { encoding: 'utf-8' });
  console.log(`读取 ${folder.padEnd(16)} ${fc.features.length} 条 (${Date.now() - started}ms)`);
  return fc;
}

function cleanLines(features, tolerance) {
  const out = [];
  for (const feature of features) {
    try {
      const clipped = turf.bboxClip(feature, CLIP);
      if (!clipped.geometry) continue;
      const simplified = turf.simplify(clipped, { tolerance, highQuality: false });
      const geometry = simplified.geometry;
      if (geometry.type === 'LineString') {
        if (geometry.coordinates.length >= 2) out.push({ ...simplified, geometry: { ...geometry, coordinates: roundCoords(geometry.coordinates) } });
      } else if (geometry.type === 'MultiLineString') {
        const lines = geometry.coordinates.filter((line) => line.length >= 2).map(roundCoords);
        if (lines.length) out.push({ ...simplified, geometry: { ...geometry, coordinates: lines } });
      }
    } catch {
      // 个别来自原始数据的坏折线跳过即可。
    }
  }
  return out;
}

console.log('Preparing Natural Earth 1:10m infrastructure layers…');

// --- 公路：只保留主干 / 次干，去掉轮渡和不具各级道路属性的线
const roadsRaw = await readShapefile('ne_10m_roads');
const roads = cleanLines(
  roadsRaw.features
    .filter((feature) => ['Major Highway', 'Secondary Highway', 'Road'].includes(feature.properties.type))
    .filter(lineTouchesClip)
    .map((feature) => ({
      type: 'Feature',
      properties: {
        class: feature.properties.type === 'Major Highway' ? 'major' : feature.properties.type === 'Secondary Highway' ? 'secondary' : 'local',
        name: feature.properties.name || feature.properties.routeraw || '',
      },
      geometry: feature.geometry,
    })),
  0.006,
);
// 面向前端简化：局部道路只保留一部分线，避免 1:10m 级别的支路铺满画面。
const majorRoads = roads.filter((feature) => feature.properties.class === 'major');
const secondaryRoads = roads.filter((feature) => feature.properties.class === 'secondary');
const localRoads = roads.filter((feature) => feature.properties.class === 'local');
const roadSelection = [...majorRoads, ...secondaryRoads, ...localRoads.filter((_, index) => index % 4 === 0)];
write('roads-region.geojson', { type: 'FeatureCollection', name: 'ne_10m_roads_region', features: roadSelection });

// --- 铁路
const railRaw = await readShapefile('ne_10m_railroads');
const rails = cleanLines(
  railRaw.features.filter(lineTouchesClip).map((feature) => ({
    type: 'Feature',
    properties: {
      class: feature.properties.category === 1 ? 'main' : 'other',
      electric: feature.properties.electric ? 1 : 0,
      multiTrack: feature.properties.mult_track ? 1 : 0,
    },
    geometry: feature.geometry,
  })),
  0.01,
);
write('railways-region.geojson', { type: 'FeatureCollection', name: 'ne_10m_railroads_region', features: rails });

// --- 机场 / 港口（点）
const AIRPORT_ZH = {
  'Boryspil Int\'l': '基辅·鲍里斯波尔',
  "Kiev Zhuliany Int'l": '基辅·茹良尼',
  "Lviv Danylo Halytskyi Int'l": '利沃夫',
  "Odessa Int'l": '敖德萨',
  "Kharkov Int'l": '哈尔科夫',
  Voloskoye: '第聂伯罗',
  'Zaporozhye Int\'l': '扎波罗热',
  Donetsk: '顿涅茨克',
  "Simferopol Int'l": '辛菲罗波尔',
  'Rostov-on-Don': '顿河畔罗斯托夫',
  'Voronezh-Chertovitskoye': '沃罗涅日',
  "Minsk Int'l": '明斯克',
  'Kishinev S.E.': '基希讷乌',
  Someseni: '克卢日',
  'Aeroportul National Bucuresti-Baneasa': '布加勒斯特',
  'Rostov N.': '巴泰斯克（军用）',
  'Rostov S.W.': '顿河畔罗斯托夫（西南）',
};
const PORT_ZH = {
  Odessa: '敖德萨港',
  Kherson: '赫尔松港',
  Berdyansk: '别尔江斯克港',
  Kerch: '刻赤港',
  Sevastopol: '塞瓦斯托波尔港',
  'Rostov-Na-Donu': '顿河畔罗斯托夫港',
  Novorossiysk: '新罗西斯克港',
  Tuapse: '图阿普谢港',
  Galati: '加拉茨港',
  Tulcea: '图尔恰港',
  Varna: '瓦尔纳港',
};
const airportsRaw = await readShapefile('ne_10m_airports');
const portsRaw = await readShapefile('ne_10m_ports');
const pointFeatures = [];
for (const feature of airportsRaw.features) {
  const [lon, lat] = feature.geometry.coordinates;
  if (!inside([lon, lat])) continue;
  const name = feature.properties.name;
  pointFeatures.push({
    type: 'Feature',
    properties: {
      kind: 'airport',
      id: `airport-${feature.properties.iata_code || feature.properties.gps_code || name}`.replace(/\s+/g, '-'),
      name: name || '',
      nameZh: AIRPORT_ZH[name] || feature.properties.name_en || name || '',
      code: feature.properties.iata_code || feature.properties.abbrev || '',
      type: feature.properties.type || '',
      major: feature.properties.type === 'major' ? 1 : 0,
    },
    geometry: { type: 'Point', coordinates: [round(lon), round(lat)] },
  });
}
for (const feature of portsRaw.features) {
  const [lon, lat] = feature.geometry.coordinates;
  if (!inside([lon, lat])) continue;
  const name = feature.properties.name;
  pointFeatures.push({
    type: 'Feature',
    properties: {
      kind: 'port',
      id: `port-${name}`.replace(/\s+/g, '-'),
      name: name || '',
      nameZh: PORT_ZH[name] || name || '',
      code: '',
      type: '',
      major: 0,
    },
    geometry: { type: 'Point', coordinates: [round(lon), round(lat)] },
  });
}
write('infrastructure-region.geojson', { type: 'FeatureCollection', name: 'ne_10m_infrastructure_region', features: pointFeatures });
console.log('完成。数据来源：Natural Earth 1:10m（公共领域），仅作地理参照。');
