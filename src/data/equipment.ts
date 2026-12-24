import type {
  EquipmentCategoryCount,
  EquipmentDelta,
  EquipmentModelCount,
  EquipmentProfile,
} from '../types';
import { snapshots } from './index';

/**
 * 装甲与主战装备的演示估算体系。
 *
 * 这不是一份“真实装备清单”。公开资料能较可靠地给出：双方坦克家族的大致存量范围、
 * 型号构成、援助交付和 Oryx 等开源项目的视觉确认损失；但无法给出各战区、各旅的
 * 实时在编数量。因此这里采用透明、可替换的推演方法：
 *
 *   在编可用坦克总数 = 当前“展示光标”剩余兵力（万人）× 每万人装甲密度
 *   型号数量 = 总数 × 该阶段型号构成比例，再按集群权重分配到 4 个示意集群
 *
 * 基线参考：IISS Military Balance 2025 / 日本防卫白皮书 2025（俄军现役坦克约 2,730 辆）、
 * Oryx 公开视觉确认损失、各援助国公开交付与乌方/俄方公开报道（详见 SOURCES）。
 * 所有系数是演示估计，不应被当作情报或真实战损引用。用户可用实时流对估算做人工增量校正。
 */

type SideKey = 'UA' | 'RU';
type Era = 0 | 1 | 2 | 3 | 4;

interface ModelDefinition {
  id: string;
  name: string;
  family: string;
  origin: string;
  caliber: string;
}

interface SideEquipmentConfig {
  unitIds: [string, string, string, string];
  models: ModelDefinition[];
  /** 每个阶段各型号占“在编可用坦克”的份额（按 models 顺序）；每行合计 = 1。 */
  shares: Record<Era, number[]>;
  /** 每万名剩余兵力对应的主战坦克数量（演示系数）。 */
  density: Record<Era, number>;
  /** 型号 → 4 个示意集群之间的分配权重（按 unitIds 顺序）。 */
  unitWeights: Record<string, number[]>;
  /** 其他装备每万名剩余兵力的数量（演示系数）。 */
  categoryDensity: Record<EquipmentCategoryCount['id'], number>;
  categoryLabels: Record<EquipmentCategoryCount['id'], string>;
  categoryUnitWeights: number[];
}

const CATEGORY_IDS: EquipmentCategoryCount['id'][] = ['ifv', 'apc', 'artillery', 'mlrs', 'airDefense'];

const SIDE_CONFIG: Record<SideKey, SideEquipmentConfig> = {
  UA: {
    unitIds: ['ua-north', 'ua-east', 'ua-south', 'ua-reserve'],
    models: [
      { id: 't64', name: 'T-64BV / BVK / BM', family: 'T-64 家族', origin: '乌克兰 / 原苏联', caliber: '125mm 滑膛炮' },
      { id: 't72', name: 'T-72AMT / AV / B', family: 'T-72 家族', origin: '乌克兰 / 原苏联及东欧', caliber: '125mm 滑膛炮' },
      { id: 't80', name: 'T-80BV / UD', family: 'T-80 家族', origin: '原苏联', caliber: '125mm 滑膛炮' },
      { id: 'leopard1', name: 'Leopard 1A5', family: '豹 1', origin: '德国 / 欧洲援助', caliber: '105mm 线膛炮' },
      { id: 'leopard2', name: 'Leopard 2A4 / A6 / Strv 122', family: '豹 2', origin: '德国 / 瑞典等援助', caliber: '120mm 滑膛炮' },
      { id: 'm1', name: 'M1A1 SA / AIM', family: 'M1 艾布拉姆斯', origin: '美国 / 澳大利亚援助', caliber: '120mm 滑膛炮' },
      { id: 'otherNato', name: 'Challenger 2 / PT-91 / M-84 / M-55S', family: '其他北约型号', origin: '英国 / 波兰 / 斯洛文尼亚等', caliber: '120 / 125 / 105mm' },
      { id: 'other', name: '未分类 / 其他', family: '其他 / 未分类', origin: '—', caliber: '—' },
    ],
    shares: {
      0: [0.56, 0.24, 0.12, 0, 0, 0, 0.01, 0.07],
      1: [0.54, 0.22, 0.1, 0.01, 0.02, 0, 0.02, 0.09],
      2: [0.46, 0.22, 0.08, 0.05, 0.04, 0, 0.03, 0.12],
      3: [0.38, 0.24, 0.06, 0.09, 0.06, 0.04, 0.03, 0.1],
      4: [0.34, 0.25, 0.05, 0.11, 0.07, 0.06, 0.03, 0.09],
    },
    density: { 0: 10.6, 1: 11.0, 2: 11.5, 3: 12.0, 4: 12.2 },
    unitWeights: {
      t64: [0.29, 0.35, 0.22, 0.14],
      t72: [0.16, 0.38, 0.26, 0.2],
      t80: [0.1, 0.22, 0.34, 0.34],
      leopard1: [0.04, 0.18, 0.44, 0.34],
      leopard2: [0, 0.58, 0.16, 0.26],
      m1: [0, 0.78, 0.02, 0.2],
      otherNato: [0.04, 0.3, 0.38, 0.28],
      other: [0.24, 0.3, 0.22, 0.24],
    },
    categoryDensity: { ifv: 28, apc: 25, artillery: 21, mlrs: 7.5, airDefense: 6 },
    categoryLabels: { ifv: '步兵战车', apc: '装甲输送车', artillery: '身管火炮', mlrs: '多管火箭炮', airDefense: '防空系统' },
    categoryUnitWeights: [0.28, 0.38, 0.2, 0.14],
  },
  RU: {
    unitIds: ['ru-north', 'ru-east', 'ru-south', 'ru-reserve'],
    models: [
      { id: 't72', name: 'T-72B3 / B3M / B / BA', family: 'T-72 家族', origin: '俄罗斯 / 原苏联', caliber: '125mm 滑膛炮' },
      { id: 't80', name: 'T-80BV / U / BVM', family: 'T-80 家族', origin: '俄罗斯 / 原苏联', caliber: '125mm 滑膛炮' },
      { id: 't90', name: 'T-90A / M / S', family: 'T-90 家族', origin: '俄罗斯', caliber: '125mm 滑膛炮' },
      { id: 't62', name: 'T-62M / MV 及 T-54/55 翻新', family: 'T-62 及更早', origin: '原苏联库存翻新', caliber: '115 / 100mm 线膛炮' },
      { id: 't64', name: 'T-64A / BV（缴获 / 库存）', family: 'T-64', origin: '原苏联 / 缴获', caliber: '125mm 滑膛炮' },
      { id: 'other', name: '未分类 / 其他', family: '其他 / 未分类', origin: '—', caliber: '—' },
    ],
    shares: {
      0: [0.46, 0.32, 0.06, 0.07, 0.02, 0.07],
      1: [0.45, 0.31, 0.08, 0.08, 0.02, 0.06],
      2: [0.44, 0.3, 0.09, 0.09, 0.02, 0.06],
      3: [0.42, 0.3, 0.11, 0.09, 0.02, 0.06],
      4: [0.4, 0.29, 0.13, 0.1, 0.02, 0.06],
    },
    density: { 0: 17.8, 1: 18.2, 2: 18.6, 3: 18.9, 4: 19.0 },
    unitWeights: {
      t72: [0.18, 0.4, 0.24, 0.18],
      t80: [0.3, 0.28, 0.22, 0.2],
      t90: [0.14, 0.34, 0.18, 0.34],
      t62: [0.16, 0.34, 0.28, 0.22],
      t64: [0.1, 0.4, 0.25, 0.25],
      other: [0.2, 0.32, 0.22, 0.26],
    },
    categoryDensity: { ifv: 52, apc: 40, artillery: 41, mlrs: 15, airDefense: 11.5 },
    categoryLabels: { ifv: '步兵战车', apc: '装甲输送车', artillery: '身管火炮', mlrs: '多管火箭炮', airDefense: '防空系统' },
    categoryUnitWeights: [0.2, 0.4, 0.24, 0.16],
  },
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** 阶段分段：按公开交付与型号更替的大致时间点划分，2022 Q1 → 2026。 */
export function equipmentEraForSnapshot(index: number): Era {
  if (index <= 5) return 0;
  if (index <= 7) return 1;
  if (index <= 9) return 2;
  if (index <= 13) return 3;
  return 4;
}

/** 用最大余数法把整数 total 按权重精确分配（避免四舍五入导致总数漂移）。 */
function allocateWhole(total: number, weights: number[]): number[] {
  if (total <= 0) return weights.map(() => 0);
  const weightSum = weights.reduce((sum, value) => sum + value, 0);
  if (weightSum <= 0) return weights.map((_, index) => (index === 0 ? total : 0));
  const raw = weights.map((weight) => (total * weight) / weightSum);
  const result = raw.map((value) => Math.floor(value));
  let remainder = total - result.reduce((sum, value) => sum + value, 0);
  const order = raw
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || b.index - a.index);
  let cursor = 0;
  while (remainder > 0) {
    result[order[cursor % order.length].index] += 1;
    cursor += 1;
    remainder -= 1;
  }
  return result;
}

function interpolatedUnitsAtCursor(cursor: number) {
  const lastIndex = snapshots.length - 1;
  const c = clamp(Number.isFinite(cursor) ? cursor : 0, 0, lastIndex);
  const lower = Math.floor(c);
  const upper = Math.min(lastIndex, Math.ceil(c));
  const t = c - lower;
  const a = snapshots[lower];
  const b = snapshots[upper];
  const upperById = new Map(b.units.map((unit) => [unit.id, unit]));
  return a.units.map((unit) => {
    const other = upperById.get(unit.id) ?? unit;
    const remaining = Math.round(unit.remaining + (other.remaining - unit.remaining) * t);
    return { id: unit.id, side: unit.side as SideKey, remaining };
  });
}

function emptyProfile(side: SideKey): EquipmentProfile {
  const config = SIDE_CONFIG[side];
  return {
    tankTotal: 0,
    tankModels: config.models.map((model) => ({ id: model.id, name: model.name, family: model.family, count: 0 })),
    categories: CATEGORY_IDS.map((id) => ({ id, label: config.categoryLabels[id], count: 0 })),
  };
}

/** 构造“展示光标”处的装备估算，并叠加实时增量。 */
export function equipmentAtCursor(cursor: number, deltas: EquipmentDelta[] = []) {
  const lastIndex = snapshots.length - 1;
  const c = clamp(Number.isFinite(cursor) ? cursor : 0, 0, lastIndex);
  const lower = Math.floor(c);
  const upper = Math.min(lastIndex, Math.ceil(c));
  const t = c - lower;
  const eraLower = equipmentEraForSnapshot(lower);
  const eraUpper = equipmentEraForSnapshot(upper);
  const units = interpolatedUnitsAtCursor(c);
  const byUnit: Record<string, EquipmentProfile> = {};
  for (const side of ['UA', 'RU'] as const) {
    const config = SIDE_CONFIG[side];
    const sideUnits = units.filter((unit) => unit.side === side);
    for (const unitId of config.unitIds) byUnit[unitId] = emptyProfile(side);

    for (const unit of sideUnits) {
      if (!byUnit[unit.id]) byUnit[unit.id] = emptyProfile(side);
    }

    const mix = (from: number[], to: number[]) => from.map((value, index) => value + (to[index] - value) * t);
    const shares = mix(config.shares[eraLower], config.shares[eraUpper]);
    const tanksPerWan = mix([config.density[eraLower]], [config.density[eraUpper]])[0];
    const sideRemainingWan = sideUnits.reduce((sum, unit) => sum + unit.remaining, 0) / 10000;
    const sideTanks = Math.max(0, Math.round(sideRemainingWan * tanksPerWan));
    const totalByModel = allocateWhole(sideTanks, shares);

    config.models.forEach((model, modelIndex) => {
      const weights = config.unitWeights[model.id] ?? [0.25, 0.25, 0.25, 0.25];
      const unitCounts = allocateWhole(totalByModel[modelIndex] ?? 0, weights);
      config.unitIds.forEach((unitId, unitIndex) => {
        const line = byUnit[unitId].tankModels.find((item) => item.id === model.id);
        if (line) line.count += unitCounts[unitIndex] ?? 0;
      });
    });

    for (const categoryId of CATEGORY_IDS) {
      const density = config.categoryDensity[categoryId];
      const total = Math.max(0, Math.round(sideRemainingWan * density));
      const unitCounts = allocateWhole(total, config.categoryUnitWeights);
      config.unitIds.forEach((unitId, unitIndex) => {
        const line = byUnit[unitId].categories.find((item) => item.id === categoryId);
        if (line) line.count += unitCounts[unitIndex] ?? 0;
      });
    }

    for (const unitId of config.unitIds) {
      const profile = byUnit[unitId];
      profile.tankTotal = profile.tankModels.reduce((sum, item) => sum + item.count, 0);
    }
  }

  for (const delta of deltas) {
    const profile = byUnit[delta.unitId];
    if (!profile) continue;
    if (delta.modelId) {
      const line = profile.tankModels.find((item) => item.id === delta.modelId);
      if (line) line.count = Math.max(0, line.count + delta.delta);
      profile.tankTotal = profile.tankModels.reduce((sum, item) => sum + item.count, 0);
    } else if (delta.categoryId) {
      const line = profile.categories.find((item) => item.id === delta.categoryId);
      if (line) line.count = Math.max(0, line.count + delta.delta);
    }
  }

  const sides: Record<SideKey, { tankTotal: number; tankModels: EquipmentModelCount[]; categories: EquipmentCategoryCount[] }> = {
    UA: { tankTotal: 0, tankModels: [], categories: [] },
    RU: { tankTotal: 0, tankModels: [], categories: [] },
  };

  for (const side of ['UA', 'RU'] as const) {
    const summary = sides[side];
    for (const unitId of SIDE_CONFIG[side].unitIds) {
      const profile = byUnit[unitId];
      for (const model of profile.tankModels) {
        const existing = summary.tankModels.find((item) => item.id === model.id);
        if (existing) existing.count += model.count;
        else summary.tankModels.push({ ...model });
      }
      for (const category of profile.categories) {
        const existing = summary.categories.find((item) => item.id === category.id);
        if (existing) existing.count += category.count;
        else summary.categories.push({ ...category });
      }
    }
    summary.tankTotal = summary.tankModels.reduce((sum, item) => sum + item.count, 0);
  }

  return { byUnit, sides };
}

/** 公开参考损失（Oryx，视觉确认，页面读取于 2026-12-24；不等于真实损失）。 */
export const REFERENCE_LOSSES = {
  accessedAt: '2026-12-24',
  label: 'Oryx 公开视觉确认损失 · 页面累计',
  note: '只统计有照片/视频证据的摧毁、损坏、遗弃或被缴获装备；实际损失显著更高，且不区分为作战损失还是后方事故。页面型号条目与总数可能因归类方式存在轻微差异。',
  russian: {
    tanksTotal: 4466,
    fromRuList: [
      { label: 'T-72 家族', count: 1481 },
      { label: 'T-80 家族', count: 1314 },
      { label: 'T-90 家族', count: 218 },
      { label: 'T-62 家族', count: 348 },
      { label: 'T-64', count: 104 },
      { label: 'T-54 / T-55', count: 30 },
      { label: '未分类 / 其他', count: 971 },
    ],
  },
  ukrainian: {
    tanksTotal: 1480,
    fromUaList: [
      { label: 'T-64 家族', count: 711 },
      { label: 'T-72 家族', count: 436 },
      { label: 'T-80 家族', count: 100 },
      { label: 'Leopard 1A5', count: 39 },
      { label: 'Leopard 2 / Strv 122', count: 50 },
      { label: 'M1A1 Abrams', count: 25 },
      { label: 'Challenger 2 / PT-91 / M-84 / M-55S', count: 24 },
      { label: '未分类 / 其他', count: 110 },
    ],
  },
};

/** 数据面板与 README 引用的公开来源。 */
export const EQUIPMENT_SOURCES = [
  {
    label: 'IISS · The Military Balance 2025',
    url: 'https://www.iiss.org/publications/the-military-balance/2025/the-military-balance-2025',
    note: '全球军力与装备存量基线；数据库为付费出版物，本项目只使用公开摘要与范围。',
  },
  {
    label: '日本防卫省 · 令和7年版防卫白皮书（引用 Military Balance 2025）',
    url: 'https://www.mod.go.jp/j/press/wp/wp2025/pdf/R07010305.pdf',
    note: '俄罗斯现役坦克约 2,730 辆（含库存约 5,630 辆）的公开汇总。',
  },
  {
    label: 'Oryx · Attack On Europe（俄方装备损失）',
    url: 'https://www.oryxspioenkop.com/2022/02/attack-on-europe-documenting-equipment.html',
    note: '视觉确认的俄罗斯装备损失，页面读取 2026-12-24；坦克合计 4,466。',
  },
  {
    label: 'Oryx · Documenting Ukrainian Equipment Losses',
    url: 'https://www.oryxspioenkop.com/2022/02/attack-on-europe-documenting-ukrainian.html',
    note: '视觉确认的乌克兰装备损失，页面读取 2026-12-24；坦克合计 1,480。',
  },
  {
    label: 'Janes · Analysis: Russia regenerates its tank force（2025-10-16）',
    url: 'https://www.janes.com/defence-intelligence-insights/defence-and-national-security-analysis/russia-regenerates-tank-force',
    note: 'T-90M、T-80BVM、T-72B3 系列成为俄军主力；2025-09 约 20 个俄军单位使用 T-90M。',
  },
  {
    label: 'IFRI · Le char de combat dans la guerre en Ukraine（2025-11）',
    url: 'https://www.ifri.org/sites/default/files/2025-11/ifri_peria-peigne_char_combat_2025.pdf',
    note: '引用 Oryx：至 2025-08 中旬俄/乌坦克视觉确认损失约 4,084 / 1,246 辆；用于趋势交叉参考。',
  },
  {
    label: 'The Military Balance 2025 · Ukraine / Russia 摘要页',
    url: 'https://www.iiss.org/publications/the-military-balance/2025/russia-and-eurasia/',
    note: '部分公开摘要可核对双方持续消耗、装备援助与人员补充趋势。',
  },
];

/** 供 UI 展示的方法说明。 */
export const EQUIPMENT_METHOD_NOTE =
  '方法：以当前节点“展示光标”的示意剩余兵力为基数，乘以分阶段装甲密度与型号构成（演示系数），再按集群权重分配；各型号数量四舍五入到整数。系数参考 IISS Military Balance 2025、日本防卫白皮书、Oryx 与公开交付记录，属于估算而非真实编制表。';

export function equipmentModelName(modelId: string): string {
  for (const side of ['UA', 'RU'] as const) {
    const model = SIDE_CONFIG[side].models.find((item) => item.id === modelId);
    if (model) return model.name;
  }
  return modelId;
}

export function equipmentCategoryLabel(categoryId: EquipmentCategoryCount['id']): string {
  return SIDE_CONFIG.UA.categoryLabels[categoryId];
}
