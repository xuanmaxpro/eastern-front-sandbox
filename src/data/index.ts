import maneuversRaw from './maneuvers.json';
import snapshotsRaw from './snapshots.json';
import strongpointsRaw from './strongpoints.json';
import type { ManeuverGroup, Snapshot, StrongpointInfo } from '../types';

/**
 * 所有运行期数据都在打包时内联：没有 fetch、没有实时接口、没有外部瓦片。
 * 生成脚本见 scripts/generate-data.mjs。
 */
export const snapshots = snapshotsRaw as unknown as Snapshot[];
export const strongpointRegistry = strongpointsRaw as unknown as StrongpointInfo[];
export const maneuvers = maneuversRaw as unknown as ManeuverGroup[];

export const strongpointById: ReadonlyMap<string, StrongpointInfo> = new Map(
  strongpointRegistry.map((sp) => [sp.id, sp]),
);

export const SNAPSHOT_COUNT = snapshots.length;
export const FIRST_DATE = snapshots[0]?.date ?? '';
export const LAST_DATE = snapshots[snapshots.length - 1]?.date ?? '';

/** 每个槽位的固定语义：见 README「数据说明 / 控制区槽位」。 */
export const ZONE_SLOTS = [
  { id: 'ua-main', side: 'UA' as const, label: '乌方控制区 · 主体' },
  { id: 'ru-main', side: 'RU' as const, label: '俄方控制区 · 主体' },
  { id: 'ru-north', side: 'RU' as const, label: '俄方控制区 · 北部突出部' },
  { id: 'contested-main', side: 'CONTESTED' as const, label: '争夺区 · 主接触带' },
  { id: 'contested-north', side: 'CONTESTED' as const, label: '争夺区 · 北部接触带' },
];
