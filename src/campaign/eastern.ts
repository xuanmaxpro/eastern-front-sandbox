import { snapshots, strongpointById } from '../data';
import { STATUS_META } from '../utils/labels';
import type { CampaignPackage } from './model';

// A portable record of the historical chapters, excluding all live/session overlays.
export function easternChapters(): CampaignPackage {
  return {
    id: 'eastern',
    dataVersion: '2.2',
    source: '寰宇沙盘 2.2 · 东欧示意节点',
    title: '俄乌战争 · 关键节点',
    subtitle: '东欧战区 · 示意回放',
    note: '地点、区域与兵力均为示意。仅导出节点基础信息，不含装备面板、动态推演、箭头和同步增量。',
    schema: 'campaign-sandbox-v2',
    factions: [
      { id: 'UA', name: '乌方', color: '#7bbcef' },
      { id: 'RU', name: '俄方', color: '#f9907c' },
    ],
    snapshots: snapshots.map((s) => ({
      date: s.date,
      phase: s.phase,
      frontLine: s.frontLine.coordinates.map(([x, y]) => [x, y]),
      zones: s.controlZones.map((z) => ({
        side: z.side,
        ring: z.geometry.coordinates[0].map(([x, y]) => [x, y]),
      })),
      strongpoints: s.strongpoints.map((p) => {
        const { lon, lat } = strongpointById.get(p.id)!;
        return { id: p.id, lon, lat, name: p.name, side: p.side, status: STATUS_META[p.status].label };
      }),
      units: s.units.map((u) => ({
        id: u.id,
        name: u.name,
        side: u.side,
        strength: '示意剩余 ' + u.remaining + ' 人',
      })),
      events: s.events.map((e) => ({ id: e.id, date: e.date, title: e.title, summary: e.summary })),
    })),
  };
}
