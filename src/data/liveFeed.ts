import type { EquipmentCategoryCount, EquipmentDelta } from '../types';

/**
 * 本地“演练流”：用于在没有真实公共数据接口时演示实时同步链路。
 * 这些增量完全是演练脚本，不是任何真实部队、伤亡或装备状态的变化。
 * 远程模式（Live Sync 面板中填写 JSON URL）会使用同一 schema。
 */
export interface LiveFormationUpdate {
  formationId: string;
  readiness?: string;
  liveNote?: string;
}

export interface LiveFeedUpdate {
  id: string;
  sequence: number;
  title: string;
  summary: string;
  at: string;
  equipmentDeltas?: EquipmentDelta[];
  formationUpdates?: LiveFormationUpdate[];
}

export interface LiveFeed {
  schemaVersion: 1;
  id: string;
  title: string;
  sourceLabel: string;
  mode: 'simulation' | 'remote';
  generatedAt: string;
  intervalMs: number;
  updates: LiveFeedUpdate[];
}

export const DEMO_LIVE_FEED: LiveFeed = {
  schemaVersion: 1,
  id: 'exercise-demofeed-2026-12-24',
  title: '联合演练 · 装甲与战备增量流',
  sourceLabel: '本机演练流 · 非真实情报',
  mode: 'simulation',
  generatedAt: '2026-12-24T07:45:00.000Z',
  intervalMs: 8000,
  updates: [
    {
      id: 'demo-feed-01',
      sequence: 1,
      title: '乌方装甲补充入列（演练注入）',
      summary: '演练脚本：假定一批 T-64BV 与 T-72AMT 完成检修并补充至乌方北部、东部集群。右侧装备结构、集群卡片与番号档案应同步变化。',
      at: '2026-12-24T15:46:00+08:00',
      equipmentDeltas: [
        { unitId: 'ua-east', modelId: 't64', delta: 4, note: '演练：补充入列' },
        { unitId: 'ua-east', modelId: 't72', delta: 2, note: '演练：补充入列' },
        { unitId: 'ua-north', modelId: 't64', delta: 2, note: '演练：补充入列' },
      ],
      formationUpdates: [{ formationId: 'ua-1-tank', readiness: '前沿警戒', liveNote: '演练注入：补充装备后转前沿警戒。' }],
    },
    {
      id: 'demo-feed-02',
      sequence: 2,
      title: '俄方装甲后备轮换（演练注入）',
      summary: '演练脚本：假定 T-72B3、T-80BV 与 T-90M 从后方储备转交东部、南部与战略预备集群。',
      at: '2026-12-24T15:46:16+08:00',
      equipmentDeltas: [
        { unitId: 'ru-east', modelId: 't72', delta: 3, note: '演练：后备轮换' },
        { unitId: 'ru-south', modelId: 't80', delta: 2, note: '演练：后备轮换' },
        { unitId: 'ru-reserve', modelId: 't90', delta: 1, note: '演练：后备轮换' },
      ],
      formationUpdates: [{ formationId: 'ru-4-tank', readiness: '前沿警戒', liveNote: '演练注入：装备轮换后转前沿警戒。' }],
    },
    {
      id: 'demo-feed-03',
      sequence: 3,
      title: '火力与反炮兵状态（演练注入）',
      summary: '演练脚本：假定身管火炮与弹药补充，乌方东部/南部集群与俄方东部集群的火炮可用数小幅变化；不改变主战坦克数量。',
      at: '2026-12-24T15:46:32+08:00',
      equipmentDeltas: [
        { unitId: 'ua-east', categoryId: 'artillery', delta: 3, note: '演练：火炮补充' },
        { unitId: 'ua-south', categoryId: 'artillery', delta: 2, note: '演练：火炮补充' },
        { unitId: 'ru-east', categoryId: 'artillery', delta: 4, note: '演练：火炮补充' },
      ],
    },
    {
      id: 'demo-feed-04',
      sequence: 4,
      title: '战备状态校准（演练注入）',
      summary: '演练脚本：假定乌第47机械化旅进入整补轮换、俄第90坦克师维持高强度交战；番号档案状态和更新日志同步刷新。',
      at: '2026-12-24T15:46:48+08:00',
      formationUpdates: [
        { formationId: 'ua-47-mech', readiness: '整补轮换', liveNote: '演练注入：转入整补轮换。' },
        { formationId: 'ru-90-tank', readiness: '高强度交战', liveNote: '演练注入：维持高强度交战。' },
      ],
      equipmentDeltas: [
        { unitId: 'ua-east', modelId: 'm1', delta: 1, note: '演练：装甲补充' },
      ],
    },
  ],
};

const CATEGORY_IDS: EquipmentCategoryCount['id'][] = ['ifv', 'apc', 'artillery', 'mlrs', 'airDefense'];
const UNIT_IDS = new Set([
  'ua-north',
  'ua-east',
  'ua-south',
  'ua-reserve',
  'ru-north',
  'ru-east',
  'ru-south',
  'ru-reserve',
]);

/** 校验远程 feed JSON（不信任外部输入），返回白名单字段构造的新对象。 */
export function parseLiveFeed(value: unknown): LiveFeed {
  if (!value || typeof value !== 'object') throw new Error('feed 不是 JSON 对象');
  const input = value as Record<string, unknown>;
  if (!Array.isArray(input.updates)) throw new Error('feed.updates 必须是数组');
  if (input.updates.length > 200) throw new Error('feed.updates 超过 200 条上限');

  const updates: LiveFeedUpdate[] = input.updates.map((raw, index) => {
    if (!raw || typeof raw !== 'object') throw new Error(`updates[${index}] 不是对象`);
    const item = raw as Record<string, unknown>;
    if (typeof item.id !== 'string' || !item.id.trim() || item.id.length > 80) {
      throw new Error(`updates[${index}].id 非法`);
    }
    if (typeof item.title !== 'string' || !item.title.trim()) throw new Error(`updates[${index}].title 缺失`);
    if (typeof item.summary !== 'string') throw new Error(`updates[${index}].summary 缺失`);
    const equipmentDeltas: EquipmentDelta[] = [];
    if (item.equipmentDeltas !== undefined) {
      if (!Array.isArray(item.equipmentDeltas)) throw new Error(`updates[${index}].equipmentDeltas 必须是数组`);
      for (const rawDelta of item.equipmentDeltas) {
        if (!rawDelta || typeof rawDelta !== 'object') continue;
        const d = rawDelta as Record<string, unknown>;
        const unitId = typeof d.unitId === 'string' ? d.unitId : '';
        const modelId = typeof d.modelId === 'string' ? d.modelId : undefined;
        const categoryId = typeof d.categoryId === 'string' && CATEGORY_IDS.includes(d.categoryId as EquipmentCategoryCount['id'])
          ? (d.categoryId as EquipmentCategoryCount['id'])
          : undefined;
        const delta = typeof d.delta === 'number' && Number.isFinite(d.delta) ? Math.max(-200, Math.min(200, Math.round(d.delta))) : 0;
        if (!UNIT_IDS.has(unitId) || delta === 0 || (!modelId && !categoryId)) continue;
        if (modelId && modelId.length > 60) continue;
        equipmentDeltas.push({ unitId, modelId, categoryId, delta, note: typeof d.note === 'string' ? d.note.slice(0, 120) : undefined });
      }
    }
    const formationUpdates: LiveFeedUpdate['formationUpdates'] = [];
    if (item.formationUpdates !== undefined) {
      if (!Array.isArray(item.formationUpdates)) throw new Error(`updates[${index}].formationUpdates 必须是数组`);
      for (const rawUpdate of item.formationUpdates) {
        if (!rawUpdate || typeof rawUpdate !== 'object') continue;
        const u = rawUpdate as Record<string, unknown>;
        if (typeof u.formationId !== 'string') continue;
        formationUpdates.push({
          formationId: u.formationId,
          readiness: typeof u.readiness === 'string' ? u.readiness.slice(0, 40) : undefined,
          liveNote: typeof u.liveNote === 'string' ? u.liveNote.slice(0, 240) : undefined,
        });
      }
    }
    return {
      id: item.id.trim(),
      sequence: typeof item.sequence === 'number' && Number.isFinite(item.sequence) ? item.sequence : index + 1,
      title: item.title.trim().slice(0, 120),
      summary: item.summary.slice(0, 800),
      at: typeof item.at === 'string' ? item.at.slice(0, 40) : new Date().toISOString(),
      ...(equipmentDeltas.length ? { equipmentDeltas } : {}),
      ...(formationUpdates.length ? { formationUpdates } : {}),
    };
  });

  return {
    schemaVersion: 1,
    id: typeof input.id === 'string' ? input.id.slice(0, 100) : `remote-${Date.now()}`,
    title: typeof input.title === 'string' ? input.title.slice(0, 120) : '远程数据源',
    sourceLabel: typeof input.sourceLabel === 'string' ? input.sourceLabel.slice(0, 80) : '外部 JSON · 非官方演示源',
    mode: input.mode === 'simulation' ? 'simulation' : 'remote',
    generatedAt: typeof input.generatedAt === 'string' ? input.generatedAt.slice(0, 40) : new Date().toISOString(),
    intervalMs:
      typeof input.intervalMs === 'number' && Number.isFinite(input.intervalMs)
        ? Math.max(2000, Math.min(300000, Math.round(input.intervalMs)))
        : 15000,
    updates,
  };
}
