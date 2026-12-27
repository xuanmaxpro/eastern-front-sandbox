import type { CampaignPackage, CampaignCity } from './model';
import { chapterEvents, sideOf } from './model';
import type { Frame, Scene, Mark } from '../history/scenes';
import type { Pt } from '../history/portals';
import { areas } from './WorldMap';

export function makeCities(pack: CampaignPackage): (Scene & { center: Pt })[] {
  const custom = Boolean(pack.cities?.length);
  const legacy = new Map<string, CampaignCity>();
  if (!custom)
    for (const s of pack.snapshots) {
      for (const p of s.strongpoints) {
        if (!legacy.has(p.name) && legacy.size < 60)
          legacy.set(p.name, { name: p.name, center: [p.lon, p.lat], snapshots: [] });
        const stages = legacy.get(p.name)?.snapshots;
        if (stages && stages.at(-1) !== s) stages.push(s);
      }
    }
  const cities = pack.cities ?? Array.from(legacy.values());
  // Every imported stage keeps its own diagram. Do not infer street geography or positions.
  return cities.map(({ id, name, center, snapshots, geography }, i) => {
    const frames: Frame[] = snapshots.map((s, index) => {
      const marks: Record<string, Mark> = {};
      for (const [n, p] of s.strongpoints.entries()) {
        if (!custom && p.name !== name) continue;
        const side = sideOf(pack, p.side);
        marks['point' + (p.id ?? n)] = {
          name: p.name,
          coord: [p.lon, p.lat],
          color: side.color,
          status: p.status || side.name,
        };
      }
      if (custom)
        s.units.forEach((u, n) => {
          if (u.anchor)
            marks['unit' + (u.id ?? n)] = {
              name: u.name,
              coord: u.anchor,
              color: sideOf(pack, u.side).color,
              status: u.strength || sideOf(pack, u.side).name,
            };
        });
      if (!Object.keys(marks).length)
        marks.center = { name, coord: center, color: '#efc281', status: s.phase };
      const where = Object.keys(marks)[0];
      return {
        where,
        marks,
        areas: areas(pack, s),
        camera: [...marks[where].coord, custom ? 12 : 10.6, 0],
        date: s.date.slice(0, 10),
        label: s.phase.slice(0, 10),
        title: s.phase,
        kind: custom ? '战役包 · 城市阶段' : '主战役阶段',
        body: chapterEvents(snapshots, index).map((e) => [e.title, e.summary].filter(Boolean).join(' · ')).join('\n') || s.phase,
        context: custom
          ? '本阶段按战役包的地点、区域和界线绘制。' + (geography?.some(g => g.kind === 'building') ? '楼高以米为单位，未注明的建筑按 16 米示意。' : '')
          : name + ' 的状态来自主地图。事件说明适用于整个战役阶段，未提供独立城市史料。',
        refs: [],
      };
    });
    const base: Scene['geography'] = geography && {
      type: 'FeatureCollection',
      features: geography.map(({ id, kind, points, height, blockId, source }) => ({
        type: 'Feature',
        id,
        properties: { kind, height, blockId, source },
        geometry:
          kind === 'street'
            ? { type: 'LineString', coordinates: points }
            : { type: 'Polygon', coordinates: [[...points, points[0]]] },
      })),
    };
    return {
      geography: base,
      id: 'local' + (id ?? i),
      name,
      center,
      title: name + ' · ' + pack.title,
      overview: [...center, 10.5, 0],
      auto: !custom,
      frames,
    };
  });
}
