import { snapshots, SNAPSHOT_COUNT, strongpointById } from '../data';
import type { ForceTotals, SideTotals, Snapshot } from '../types';
import { toIsoDate } from './format';
import { portals } from '../history/portals';
import { scenes } from '../history/scenes';

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
export const clampCursor = (value: number): number => clamp(Number.isFinite(value) ? value : 0, 0, SNAPSHOT_COUNT - 1);

/** The current day is the rounded UTC distance from the first dated record. */
export function cursorToDate(cursor: number): string {
  return toIsoDate(new Date((days[0] + Math.round(elapsedDays(cursor))) * 86400000));
}

const days = snapshots.map(s => Date.parse(s.date) / 86400000);
const last = SNAPSHOT_COUNT - 1;
export const calendarSpan = days[last] - days[0];

export function elapsedDays(cursor: number) {
  const c = clampCursor(cursor);
  const i = Math.floor(c);
  return days[i] - days[0] + (c - i) * (days[Math.ceil(c)] - days[i]);
}

export function cursorAtDay(offset: number) {
  const day = days[0] + clamp(offset, 0, calendarSpan);
  const i = days.findIndex(d => d >= day);
  return i === 0 ? 0 : i - (days[i] - day) / (days[i] - days[i - 1]);
}

export function dateCursor(date: string) {
  return cursorAtDay(Date.parse(date) / 86400000 - days[0]);
}

// Text and queries use the last documented state on the displayed day, never a later node.
export function asOfIndex(cursor: number) {
  return Math.floor(cursorAtDay(Math.round(elapsedDays(cursor))));
}

export function eventsAt(cursor: number) {
  const date = cursorToDate(cursor);
  return snapshots.slice(asOfIndex(cursor)).flatMap(s => s.events.filter(e => (e.date || s.date) <= date));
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
export function relatedEventForStrongpoint(events: Snapshot['events'], strongpointName: string) {
  return (
    events.find(
      (event) => event.title.includes(strongpointName) || event.summary.includes(strongpointName),
    ) ?? events[0]
  );
}

export function activeStrongpointState(date: string, id: string) {
  const info = strongpointById.get(id);
  if (!info) return null;
  const state = snapshots[asOfIndex(dateCursor(date))].strongpoints.find(sp => sp.id === id);
  if (state) return { ...info, ...state };
  // A city archive is available before some cities have a documented map status.
  const city = portals.find(p => p.point === id);
  const frames = city && scenes.find(s => s.id === city.id)?.frames;
  return frames && date >= frames[0].date && date <= frames[frames.length - 1].date
    ? { ...info, side: null, status: null } : null;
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
