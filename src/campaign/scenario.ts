import { isDay, isRecord, validateCampaign, type CampaignPackage } from './model';
import { check, fields, identifier, inspectDocument, integer } from './validation';
import { identities, type Kind } from './identity';
import { limit } from './archive';

const base = { id: 'atlas-base', version: '2.2' };
export const assumptions = '缺失的库存、在途、等待及未分配量均假设为零。每步 60 分钟。无编号的地点按同域同名、部队按同域同名同阵营关联。';
type Operation = { id: string; step: number; objectId: string; delta: number; reason: string };
export interface Scenario {
  schema: 'atlas-scenario-v1';
  id: string;
  title: string;
  parent?: { id: string; step: number };
  history: CampaignPackage;
  source: string;
  assumptions: string;
  startDate: string;
  dataVersion: string;
  maps: { id: string; version: string }[];
  rules: { version: 'ledger-v1'; unit: '份'; stepMinutes: number };
  seed: number;
  objects: { id: string; kind: Kind; initial: number }[];
  checkpoint: {
    step: number;
    randomState: number;
    balances: { id: string; amount: number; inTransit: number; waiting: number }[];
    unallocated: number;
    log: Operation[];
    queue: Operation[];
    completedTrials: string[];
  };
  extensions?: Record<string, unknown>;
}

export function migrate(original: CampaignPackage, index: number): Scenario {
  const history = structuredClone(original);
  history.id ??= crypto.randomUUID();
  history.dataVersion ??= '1';
  const objects = Array.from(identities(history, true), ([id, kind]) => ({ id, kind, initial: 0 }));
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  return {
    schema: 'atlas-scenario-v1', id: crypto.randomUUID(), title: history.title.slice(0, 110) + ' · 假设情景',
    history, source: history.source ?? '本地战役包《' + history.title + '》', assumptions,
    startDate: history.snapshots[index].date.slice(0, 10), dataVersion: history.dataVersion,
    maps: [{ ...base }], rules: { version: 'ledger-v1', unit: '份', stepMinutes: 60 }, seed, objects,
    checkpoint: {
      step: 0, randomState: seed, log: [], queue: [], completedTrials: [], unallocated: 0,
      balances: objects.map(({ id }) => ({ id, amount: 0, inTransit: 0, waiting: 0 })),
    },
  };
}

export function fork(original: Scenario, objectId: string, delta: number) {
  const copy = structuredClone(original);
  const { step, queue } = copy.checkpoint;
  copy.parent = { id: original.id, step };
  copy.id = crypto.randomUUID();
  copy.title = original.history.title.slice(0, 100) + ' · 分支 ' + copy.id.slice(0, 6);
  queue.push({ id: crypto.randomUUID(), step: step + 1, objectId, delta, reason: '分支调整' });
  queue.sort((a, b) => a.step - b.step);
  return copy;
}

function validateScenario(raw: Record<string, unknown>, history: CampaignPackage): asserts raw is Record<string, unknown> & Scenario {
  fields(raw, 'schema id title history source assumptions startDate dataVersion maps rules seed objects checkpoint', 'parent extensions');
  identifier(raw.id);
  for (const key of ['title', 'source', 'assumptions']) {
    const text = raw[key];
    check(typeof text === 'string' && text.trim() && text.length <= (key === 'title' ? 120 : 500), key + ' 必须是有效的非空文本。');
  }
  check(isDay(raw.startDate) && history.snapshots.some(s => s.date.slice(0,10) === raw.startDate), '起始日期必须对应原始节点。');
  identifier(history.id);
  identifier(raw.dataVersion);
  check(raw.dataVersion === history.dataVersion, '数据版本与原始战役不符。');
  check(Array.isArray(raw.maps) && raw.maps.length > 0 && raw.maps.length <= 32, '地图包引用须为 1–32 项。');
  const missing: string[] = [];
  const maps = new Set<string>();
  for (const map of raw.maps) {
    fields(map, 'id version');
    identifier(map.id);
    identifier(map.version);
    const key = map.id + '@' + map.version;
    check(!maps.has(key), '地图包引用重复 ' + key);
    maps.add(key);
    if (map.id !== base.id || map.version !== base.version) missing.push(key);
  }
  check(!missing.length, '缺少所需地图包，请先准备 ' + missing.join('、'));
  fields(raw.rules, 'version unit stepMinutes');
  check(raw.rules.version === 'ledger-v1', '不支持的规则版本。');
  check(raw.rules.unit === '份', '库存单位必须是份。');
  integer(raw.rules.stepMinutes, '步长（分钟）', 1, 1440);
  integer(raw.seed, '随机种子', 0, 0xffffffff);
  const cp = raw.checkpoint;
  fields(cp, 'step randomState balances unallocated log queue completedTrials');
  integer(cp.step, '当前步');
  integer(cp.randomState, '随机状态', 0, 0xffffffff);
  integer(cp.unallocated, '未分配量');
  if (raw.parent !== undefined) {
    fields(raw.parent, 'id step');
    identifier(raw.parent.id);
    check(raw.parent.id !== raw.id, '父分支不能引用自身。');
    integer(raw.parent.step, '分叉步', 0, cp.step);
  }
  const kinds = identities(history);
  check(Array.isArray(raw.objects) && raw.objects.length <= 10000, '情景对象须为数组，上限 10000 个。');
  const totals = new Map<string, number>();
  for (const item of raw.objects) {
    fields(item, 'id kind initial');
    identifier(item.id);
    check(!totals.has(item.id), '重复的对象编号 ' + item.id);
    check(kinds.get(item.id) === item.kind, '无效的对象类型或引用 ' + item.id);
    integer(item.initial, '初始库存');
    totals.set(item.id, item.initial);
  }
  check(totals.size === kinds.size, '历史对象引用与情景编号不完整。');
  check(Array.isArray(cp.log) && Array.isArray(cp.queue) && cp.log.length + cp.queue.length <= 10000, '日志与队列须为数组，操作上限 10000 条。');
  const ids = new Set<string>();
  for (const list of [cp.log, cp.queue]) {
    let previous = list === cp.log ? 1 : cp.step + 1;
    for (const op of list) {
      fields(op, 'id step objectId delta reason');
      identifier(op.id);
      identifier(op.objectId);
      check(!ids.has(op.id), '操作编号重复 ' + op.id);
      ids.add(op.id);
      integer(op.step, '操作步号', previous, list === cp.log ? cp.step : 1e9);
      previous = op.step;
      integer(op.delta, '变动量', -1e9);
      check(op.delta && typeof op.reason === 'string' && op.reason.trim() && op.reason.length <= 200, '操作须有非零变动量及原因。');
      const amount = totals.get(op.objectId);
      check(amount !== undefined, '操作引用了不存在的对象 ' + op.objectId);
      if (list === cp.log) {
        integer(amount + op.delta, '日志结算库存');
        totals.set(op.objectId, amount + op.delta);
      }
    }
  }
  check(Array.isArray(cp.balances) && cp.balances.length === totals.size, '库存明细不完整。');
  for (const row of cp.balances) {
    fields(row, 'id amount inTransit waiting');
    identifier(row.id);
    integer(row.amount, '库存');
    integer(row.inTransit, '在途量');
    integer(row.waiting, '等待量');
    check(totals.get(row.id) === row.amount, '库存与操作日志不符或编号重复 ' + row.id);
    totals.delete(row.id);
  }
  check(Array.isArray(cp.completedTrials) && cp.completedTrials.length <= 10000, '已完成试验须为数组，上限 10000 项。');
  for (const id of cp.completedTrials) identifier(id);
  check(new Set(cp.completedTrials).size === cp.completedTrials.length, '试验编号重复。');
}

export function parseDocument(raw: unknown) {
  const notices = inspectDocument(raw);
  const scenario = isRecord(raw) && raw.schema === 'atlas-scenario-v1';
  const input = scenario ? raw.history : raw;
  const { campaign, errors } = validateCampaign(input);
  check(campaign, errors.slice(0, 12).join(' '));
  check(new TextEncoder().encode(JSON.stringify(raw)).length <= limit, '清单超过 3 MiB，未写入战役库。');
  const history = input as CampaignPackage;
  if (!scenario) return { pack: campaign, document: history, notices };
  validateScenario(raw, history);
  return { pack: { ...campaign, title: raw.title }, document: raw, notices };
}
