import { snapshots, SNAPSHOT_COUNT, strongpointById } from '../data';
import type { ForceTotals, SideTotals, Snapshot } from '../types';
import { parseIsoDate, toIsoDate } from './format';

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
export const clampCursor = (value: number): number => clamp(Number.isFinite(value) ? value : 0, 0, SNAPSHOT_COUNT - 1);

/** 光标（浮点节点索引）换算为连续日期：节点之间按毫秒线性插值。 */
export function cursorToDate(cursor: number): string {
  const c = clampCursor(cursor);
  const lower = Math.floor(c);
  const upper = Math.min(SNAPSHOT_COUNT - 1, Math.ceil(c));
  if (lower === upper) return snapshots[lower].date;
  const t = c - lower;
  const a = parseIsoDate(snapshots[lower].date).getTime();
  const b = parseIsoDate(snapshots[upper].date).getTime();
  return toIsoDate(new Date(Math.round(a + (b - a) * t)));
}

/** 最近的离散节点（文本、事件、据点状态与图表高亮使用它）。 */
export function nearestIndexFor(cursor: number): number {
  return clamp(Math.round(clampCursor(cursor)), 0, SNAPSHOT_COUNT - 1);
}

export function interpolateCoords(
  a: number[][],
  b: number[][],
  t: number,
): number[][] {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const length = Math.min(a.length, b.length);
  const result: number[][] = new Array(length);
  for (let i = 0; i < length; i += 1) {
    const p = a[i];
    const q = b[i];
    result[i] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  }
  return result;
}

/** 按浮点光标对 unit 数值做线性补间，同时强制 remaining = committed - losses。 */
export function unitsAtCursor(cursor: number) {
  const c = clampCursor(cursor);
  const lower = Math.floor(c);
  const upper = Math.min(SNAPSHOT_COUNT - 1, Math.ceil(c));
  const t = c - lower;
  const a = snapshots[lower].units;
  const b = snapshots[upper].units;
  const bById = new Map(b.map((u) => [u.id, u]));
  return a.map((u) => {
    const v = bById.get(u.id) ?? u;
    const committed = Math.round(u.committed + (v.committed - u.committed) * t);
    const losses = Math.round(u.losses + (v.losses - u.losses) * t);
    return {
      ...u,
      committed,
      losses,
      remaining: committed - losses,
    };
  });
}

export function sumForces(units: Snapshot['units']): SideTotals {
  const totals = {
    UA: { committed: 0, remaining: 0, losses: 0, rate: 0 },
    RU: { committed: 0, remaining: 0, losses: 0, rate: 0 },
  } satisfies SideTotals;
  for (const unit of units) {
    if (unit.side !== 'UA' && unit.side !== 'RU') continue;
    totals[unit.side].committed += unit.committed;
    totals[unit.side].remaining += unit.remaining;
    totals[unit.side].losses += unit.losses;
  }
  for (const side of ['UA', 'RU'] as const) {
    const sideTotal = totals[side];
    sideTotal.rate = sideTotal.committed > 0 ? sideTotal.losses / sideTotal.committed : 0;
  }
  return totals;
}

export function forcesAtCursor(cursor: number): SideTotals {
  return sumForces(unitsAtCursor(cursor));
}

export function forceTotalsForSnapshot(index: number): SideTotals {
  return sumForces(snapshots[clamp(index, 0, SNAPSHOT_COUNT - 1)].units);
}

export interface TrendDatum {
  index: number;
  date: string;
  short: string;
  uaLoss: number;
  ruLoss: number;
  uaRate: number;
  ruRate: number;
}

/** 损耗趋势折线图的静态数据（单位：万人；比率：百分数）。 */
export const lossTrend: TrendDatum[] = snapshots.map((snap, index) => {
  const totals = sumForces(snap.units);
  return {
    index,
    date: snap.date,
    short: `${snap.date.slice(2, 4)}.${snap.date.slice(5, 7)}`,
    uaLoss: Number((totals.UA.losses / 10000).toFixed(1)),
    ruLoss: Number((totals.RU.losses / 10000).toFixed(1)),
    uaRate: Number((totals.UA.rate * 100).toFixed(1)),
    ruRate: Number((totals.RU.rate * 100).toFixed(1)),
  };
});

/** 当前阶段关联事件：优先匹配包含据点名的标题/摘要，否则取本节点第一条事件。 */
export function relatedEventForStrongpoint(snapshot: Snapshot, strongpointName: string) {
  return (
    snapshot.events.find(
      (event) => event.title.includes(strongpointName) || event.summary.includes(strongpointName),
    ) ?? snapshot.events[0]
  );
}

export function activeStrongpointState(index: number, id: string) {
  const state = snapshots[clamp(index, 0, SNAPSHOT_COUNT - 1)].strongpoints.find((sp) => sp.id === id);
  if (!state) return null;
  const info = strongpointById.get(id);
  return info ? { ...info, ...state } : null;
}

export function totalsDelta(index: number, side: 'UA' | 'RU'): { committed: number; remaining: number; losses: number; rate: number } {
  const current = forceTotalsForSnapshot(index)[side];
  if (index <= 0) {
    return { committed: 0, remaining: 0, losses: 0, rate: 0 };
  }
  const previous: ForceTotals = forceTotalsForSnapshot(index - 1)[side];
  return {
    committed: current.committed - previous.committed,
    remaining: current.remaining - previous.remaining,
    losses: current.losses - previous.losses,
    rate: current.rate - previous.rate,
  };
}
