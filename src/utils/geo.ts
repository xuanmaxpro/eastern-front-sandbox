import type { Feature, FeatureCollection, Geometry, LineString, Polygon } from 'geojson';
import type { ArrowSpec, Side } from '../types';

export const ARROW_COLORS: Record<Side, string> = {
  UA: '#73bfd8',
  RU: '#d58a73',
  CONTESTED: '#d7ad70',
};

/**
 * 将箭头规格转换为两类几何：
 *  - 24 段二次贝塞尔曲线采样成的 LineString（弯曲的进攻/反击轴线）
 *  - 末端的三角形 Polygon（箭头）
 * 经度方向按 cos(纬度) 缩放，避免高纬箭头视觉变形。
 */
export function buildArrowFeatures(arrows: ArrowSpec[]): FeatureCollection<Geometry> {
  const features: Array<Feature<Geometry>> = [];
  for (const arrow of arrows) {
    const [fromLon, fromLat] = arrow.from;
    const [toLon, toLat] = arrow.to;
    const latMid = ((fromLat + toLat) / 2) * (Math.PI / 180);
    const k = Math.max(0.2, Math.cos(latMid));
    const x0 = fromLon * k;
    const y0 = fromLat;
    const x1 = toLon * k;
    const y1 = toLat;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 1e-5) continue;
    const nx = -dy / len;
    const ny = dx / len;
    const bend = (arrow.bend ?? 0.05) * len;
    const cx = (x0 + x1) / 2 + nx * bend;
    const cy = (y0 + y1) / 2 + ny * bend;

    const samples = 24;
    const coords: [number, number][] = [];
    for (let i = 0; i <= samples; i += 1) {
      const t = i / samples;
      const omt = 1 - t;
      const px = omt * omt * x0 + 2 * omt * t * cx + t * t * x1;
      const py = omt * omt * y0 + 2 * omt * t * cy + t * t * y1;
      coords.push([px / k, py]);
    }

    // 末端切线（由控制点指向终点）
    const tx0 = x1 - cx;
    const ty0 = y1 - cy;
    const tlen = Math.hypot(tx0, ty0) || 1;
    const ux = tx0 / tlen;
    const uy = ty0 / tlen;
    const px = -uy;
    const py = ux;
    const headLen = Math.min(0.26, Math.max(0.15, len * 0.22));
    const headHalf = headLen * 0.47;
    const baseX = x1 - ux * headLen;
    const baseY = y1 - uy * headLen;
    const head: [number, number][] = [
      [x1 / k, y1],
      [(baseX + px * headHalf) / k, baseY + py * headHalf],
      [(baseX - px * headHalf) / k, baseY - py * headHalf],
      [x1 / k, y1],
    ];

    features.push({
      type: 'Feature',
      properties: { id: arrow.id, side: arrow.side, label: arrow.label, kind: 'shaft' },
      geometry: { type: 'LineString', coordinates: coords } satisfies LineString,
    });
    features.push({
      type: 'Feature',
      properties: { id: arrow.id, side: arrow.side, label: arrow.label, kind: 'head' },
      geometry: { type: 'Polygon', coordinates: [head] } satisfies Polygon,
    });
  }
  return { type: 'FeatureCollection', features };
}
