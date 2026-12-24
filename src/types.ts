import type { LineString, Polygon } from 'geojson';

export type Side = 'UA' | 'RU' | 'CONTESTED';
export type PointStatus = 'held' | 'besieged' | 'captured';

/** 题设数据模型：替换为真实公开数据时保持这些字段不变。 */
export interface Snapshot {
  date: string;
  phase: string;
  frontLine: LineString;
  controlZones: {
    side: Side;
    geometry: Polygon;
  }[];
  strongpoints: {
    id: string;
    name: string;
    side: Side;
    status: PointStatus;
  }[];
  units: {
    id: string;
    side: Side;
    name: string;
    branch: string;
    committed: number;
    remaining: number;
    losses: number;
  }[];
  events: {
    id: string;
    title: string;
    summary: string;
    cause: string;
    date: string;
  }[];
}

/** 与快照通过 id 关联的据点地理与背景档案（不重复写入每个快照）。 */
export interface StrongpointInfo {
  id: string;
  name: string;
  nameEn: string;
  lon: number;
  lat: number;
  labelDx: number;
  labelDy: number;
  labelAlign: 'left' | 'right';
  priority: number;
  region: string;
  role: string;
  background: string;
  strategic: string;
}

export interface ArrowSpec {
  id: string;
  side: Side;
  label: string;
  from: [number, number];
  to: [number, number];
  bend: number;
}

export interface ManeuverGroup {
  snapshotIndex: number;
  label: string;
  arrows: ArrowSpec[];
}

/** 细分装备口径：当前节点的在编可用估算，不代表真实编制表。 */
export interface EquipmentModelCount {
  id: string;
  name: string;
  family: string;
  count: number;
}

export interface EquipmentCategoryCount {
  id: 'ifv' | 'apc' | 'artillery' | 'mlrs' | 'airDefense';
  label: string;
  count: number;
}

export interface EquipmentProfile {
  tankTotal: number;
  tankModels: EquipmentModelCount[];
  categories: EquipmentCategoryCount[];
}

export interface EquipmentDelta {
  unitId: string;
  modelId?: string;
  categoryId?: EquipmentCategoryCount['id'];
  delta: number;
  note?: string;
}

export interface FormationSource {
  title: string;
  url: string;
  publisher: string;
  date?: string;
  note?: string;
}

export interface FormationEquipmentLine {
  model: string;
  count: number;
  note?: string;
}

export interface Formation {
  id: string;
  side: 'UA' | 'RU';
  name: string;
  shortName: string;
  badge: string;
  echelon: string;
  echelonSymbol: 'X' | 'XX' | 'III' | 'II';
  branch: string;
  parent: string;
  anchor: [number, number];
  anchorLabel: string;
  activity: string;
  summary: string;
  personnel: { label: string; value: number; basis: string };
  readiness: string;
  confidence: '低' | '中低' | '中';
  tanks: FormationEquipmentLine[];
  tankTotal: number;
  otherEquipment: Array<{ category: string; models: string; count: number; basis: string }>;
  equipmentNote: string;
  sources: FormationSource[];
  updatedAt: string;
  liveNote?: string;
}

export interface ForceTotals {
  committed: number;
  remaining: number;
  losses: number;
  rate: number;
}

export type SideTotals = Record<'UA' | 'RU', ForceTotals>;

export type WarEvent = Snapshot['events'][number];
export type UnitState = Snapshot['units'][number];
