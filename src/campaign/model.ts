type ZoneSide = string;
export interface Faction {
  id: string;
  name: string;
  color: string;
}

interface CampaignZone {
  side: ZoneSide;
  ring: Array<[number, number]>;
}

interface CampaignStrongpoint {
  id?: string;
  name: string;
  side: ZoneSide;
  lon: number;
  lat: number;
  status?: string;
}

interface CampaignUnit {
  id?: string;
  name: string;
  side: ZoneSide;
  anchor?: [number, number];
  strength?: string;
}

interface CampaignEvent {
  id?: string;
  date?: string;
  source?: string;
  title: string;
  summary?: string;
}

export interface CampaignSnapshot {
  date: string;
  phase: string;
  zones: CampaignZone[];
  frontLine: Array<[number, number]>;
  strongpoints: CampaignStrongpoint[];
  units: CampaignUnit[];
  events: CampaignEvent[];
}

export type LocalGeometry = {
  id?: string;
  height?: number;
  blockId?: string;
  source?: string;
  kind: 'street' | 'building' | 'park' | 'water';
  points: Array<[number, number]>;
};
export interface CampaignCity {
  id?: string;
  geography?: LocalGeometry[];
  name: string;
  center: [number, number];
  snapshots: CampaignSnapshot[];
}
export interface CampaignPackage {
  id?: string;
  dataVersion?: string;
  source?: string;
  cities?: CampaignCity[];
  schema: 'campaign-sandbox-v1' | 'campaign-sandbox-v2';
  factions?: Faction[];
  title: string;
  subtitle?: string;
  note?: string;
  snapshots: CampaignSnapshot[];
}

export const SAMPLE_CAMPAIGN: CampaignPackage = {
  schema: 'campaign-sandbox-v1',
  title: '第聂伯河下游 · 桥头堡争夺演练',
  subtitle: '虚构演练示例 · 非真实战例',
  note: '本示例只用于演示战役工坊的数据格式与预览生成，不对应任何真实日期、部队或地理坐标。',
  snapshots: [
    {
      date: '2027-04-10',
      phase: 'D+0 · 渡河侦察',
      zones: [
        {
          side: 'UA',
          ring: [
            [32.25, 46.95],
            [32.72, 46.98],
            [32.78, 46.66],
            [32.3, 46.62],
            [32.25, 46.95],
          ],
        },
        {
          side: 'CONTESTED',
          ring: [
            [32.72, 46.98],
            [32.96, 46.96],
            [32.94, 46.64],
            [32.78, 46.66],
            [32.72, 46.98],
          ],
        },
        {
          side: 'RU',
          ring: [
            [32.96, 46.96],
            [33.55, 47.02],
            [33.48, 46.56],
            [32.94, 46.64],
            [32.96, 46.96],
          ],
        },
      ],
      frontLine: [
        [32.85, 47.03],
        [32.88, 46.86],
        [32.83, 46.7],
        [32.88, 46.55],
      ],
      strongpoints: [
        { name: '渡口 A', side: 'CONTESTED', lon: 32.82, lat: 46.82, status: '争夺中' },
        { name: '高地 B', side: 'RU', lon: 33.15, lat: 46.88, status: '设防' },
      ],
      units: [
        { name: '乌方第 1 突击群', side: 'UA', anchor: [32.46, 46.82], strength: '约 800 人 · 演示' },
        { name: '乌方第 2 支援群', side: 'UA', anchor: [32.4, 46.66], strength: '约 500 人 · 演示' },
        { name: '俄方第 1 守备群', side: 'RU', anchor: [33.22, 46.82], strength: '约 900 人 · 演示' },
      ],
      events: [
        { title: '侦察分队建立观察点', summary: '示意：小规模分队在渡口附近建立观察点，双方均未展开主力。' },
        { title: '火力封锁渡口', summary: '示意：防守方对渡口实施火力控制，进攻方等待工兵与夜视器材。' },
      ],
    },
    {
      date: '2027-04-12',
      phase: 'D+2 · 桥头堡建立',
      zones: [
        {
          side: 'UA',
          ring: [
            [32.25, 46.95],
            [32.84, 46.99],
            [32.93, 46.69],
            [32.3, 46.62],
            [32.25, 46.95],
          ],
        },
        {
          side: 'CONTESTED',
          ring: [
            [32.84, 46.99],
            [33.06, 46.96],
            [33.02, 46.64],
            [32.93, 46.69],
            [32.84, 46.99],
          ],
        },
        {
          side: 'RU',
          ring: [
            [33.06, 46.96],
            [33.55, 47.02],
            [33.48, 46.56],
            [33.02, 46.64],
            [33.06, 46.96],
          ],
        },
      ],
      frontLine: [
        [32.98, 47.03],
        [33.01, 46.84],
        [32.97, 46.69],
        [33.02, 46.55],
      ],
      strongpoints: [
        { name: '渡口 A', side: 'UA', lon: 32.82, lat: 46.82, status: '已控制' },
        { name: '高地 B', side: 'CONTESTED', lon: 33.15, lat: 46.88, status: '争夺中' },
      ],
      units: [
        { name: '乌方第 1 突击群', side: 'UA', anchor: [32.62, 46.84], strength: '约 1,100 人 · 演示' },
        { name: '乌方第 2 支援群', side: 'UA', anchor: [32.52, 46.66], strength: '约 650 人 · 演示' },
        { name: '俄方第 1 守备群', side: 'RU', anchor: [33.22, 46.8], strength: '约 800 人 · 演示' },
        { name: '俄方机动预备队', side: 'RU', anchor: [33.36, 46.94], strength: '约 400 人 · 演示' },
      ],
      events: [
        { title: '浮桥架设完成', summary: '示意：进攻方在渡口架设浮桥并建立桥头堡，补给线开始运作。' },
        { title: '预备队前推', summary: '示意：防守方机动预备队向高地 B 方向前推，准备反击。' },
      ],
    },
    {
      date: '2027-04-15',
      phase: 'D+5 · 反击与巩固',
      zones: [
        {
          side: 'UA',
          ring: [
            [32.25, 46.95],
            [32.7, 46.98],
            [32.8, 46.64],
            [32.3, 46.62],
            [32.25, 46.95],
          ],
        },
        {
          side: 'CONTESTED',
          ring: [
            [32.7, 46.98],
            [33.15, 46.97],
            [33.1, 46.63],
            [32.8, 46.64],
            [32.7, 46.98],
          ],
        },
        {
          side: 'RU',
          ring: [
            [33.15, 46.97],
            [33.55, 47.02],
            [33.48, 46.56],
            [33.1, 46.63],
            [33.15, 46.97],
          ],
        },
      ],
      frontLine: [
        [33.06, 46.98],
        [33.12, 46.82],
        [33.04, 46.68],
        [33.1, 46.58],
      ],
      strongpoints: [
        { name: '渡口 A', side: 'UA', lon: 32.82, lat: 46.82, status: '已控制' },
        { name: '高地 B', side: 'RU', lon: 33.15, lat: 46.88, status: '控制' },
      ],
      units: [
        { name: '乌方第 1 突击群', side: 'UA', anchor: [32.52, 46.86], strength: '约 900 人 · 演示' },
        { name: '乌方第 2 支援群', side: 'UA', anchor: [32.45, 46.66], strength: '约 600 人 · 演示' },
        { name: '俄方第 1 守备群', side: 'RU', anchor: [33.23, 46.83], strength: '约 850 人 · 演示' },
        { name: '俄方机动预备队', side: 'RU', anchor: [33.38, 46.74], strength: '约 350 人 · 演示' },
      ],
      events: [
        { title: '反击受阻', summary: '示意：守方反击在接触线附近受阻，双方转入炮火与无人机消耗。' },
        { title: '巩固桥头堡', summary: '示意：攻方增派工兵与防空分队，桥头堡宽度缩小但补给稳定。' },
      ],
    },
  ],
};

export function chapterEvents(stages: CampaignSnapshot[], index: number) {
  const date = stages[index].date.slice(0, 10);
  const previous = stages[index - 1]?.date.slice(0, 10) ?? '';
  return stages.flatMap((s, i) =>
    s.events.filter((e) => e.date ? e.date <= date && (i >= index || e.date > previous) : i === index),
  );
}

export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isPoint(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    typeof value[0] === 'number' &&
    typeof value[1] === 'number' &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1]) &&
    value[0] >= -180 &&
    value[0] <= 180 &&
    value[1] >= -85 &&
    value[1] <= 85
  );
}

export function factionsOf(pack: CampaignPackage): Faction[] {
  return (
    pack.factions ?? [
      { id: 'UA', name: '乌方', color: '#7bbcef' },
      { id: 'RU', name: '俄方', color: '#f9907c' },
    ]
  );
}
export function sideOf(pack: CampaignPackage, id: string): Faction {
  return factionsOf(pack).find((f) => f.id === id) ?? { id: 'CONTESTED', name: '争夺区', color: '#ebc080' };
}

export function validateCampaign(raw: unknown): { campaign?: CampaignPackage; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(raw)) return { errors: ['顶层必须是一个 JSON 对象。'] };
  const v2 = raw.schema === 'campaign-sandbox-v2';
  if (!v2 && raw.schema !== 'campaign-sandbox-v1')
    errors.push('schema 必须为 campaign-sandbox-v1 或 campaign-sandbox-v2。');
  const factions: Faction[] = [];
  if (v2) {
    if (!Array.isArray(raw.factions) || !raw.factions.length || raw.factions.length > 12) {
      errors.push('factions 需要 1–12 个阵营。');
    } else
      raw.factions.forEach((item, i) => {
        if (
          !isRecord(item) ||
          typeof item.id !== 'string' ||
          !/^[a-zA-Z][a-zA-Z0-9_-]{0,23}$/.test(item.id) ||
          item.id === 'CONTESTED' ||
          factions.some((f) => f.id === item.id) ||
          typeof item.name !== 'string' ||
          !item.name.trim() ||
          item.name.length > 40 ||
          typeof item.color !== 'string' ||
          !/^#[0-9a-fA-F]{6}$/.test(item.color)
        ) {
          errors.push('factions[' + i + '] 需要唯一字母开头的 id、阵营名 name 和 #RRGGBB 色值 color。');
        } else factions.push({ ...item, id: item.id, name: item.name.trim(), color: item.color });
      });
  }
  const isSide = (value: unknown): value is string =>
    value === 'CONTESTED' || (v2 ? factions.some((f) => f.id === value) : value === 'UA' || value === 'RU');
  if (typeof raw.title !== 'string' || !raw.title.trim()) errors.push('title 必须是非空字符串。');
  if (raw.title && typeof raw.title === 'string' && raw.title.length > 120)
    errors.push('title 超过 120 个字符。');
  if (!Array.isArray(raw.snapshots) || raw.snapshots.length < 1) {
    errors.push('snapshots 至少需要 1 个阶段对象。');
    return { errors };
  }
  if (raw.snapshots.length > 60) return { errors: [...errors, 'snapshots 最多 60 个阶段。'] };
  const snapshots: CampaignSnapshot[] = [];
  raw.snapshots.forEach((entry, snapshotIndex) => {
    const path = `snapshots[${snapshotIndex}]`;
    if (!isRecord(entry)) {
      errors.push(`${path} 必须是对象。`);
      return;
    }
    if (typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(entry.date)) {
      errors.push(`${path}.date 必须是以 YYYY-MM-DD 开头的日期字符串。`);
    } else {
      const day = entry.date.slice(0, 10);
      if (!isDay(day))
        errors.push(path + '.date 日期不存在。');
      if (day < (snapshots.at(-1)?.date.slice(0, 10) ?? '')) errors.push(path + '.date 请按日期升序排列。');
    }
    if (typeof entry.phase !== 'string' || !entry.phase.trim())
      errors.push(`${path}.phase 必须是非空字符串。`);

    const zones: CampaignZone[] = [];
    if (entry.zones !== undefined) {
      if (!Array.isArray(entry.zones)) errors.push(`${path}.zones 必须是数组。`);
      else {
        if (entry.zones.length > 24) errors.push(`${path}.zones 最多 24 个多边形。`);
        entry.zones.forEach((zone, zoneIndex) => {
          const zp = `${path}.zones[${zoneIndex}]`;
          if (!isRecord(zone) || !isSide(zone.side)) {
            errors.push(`${zp}.side 必须为已定义阵营或 CONTESTED。`);
            return;
          }
          const ring = zone.ring;
          if (!Array.isArray(ring) || ring.length < 4 || ring.length > 5000) {
            errors.push(`${zp}.ring 必须是 4–5000 个 [经度, 纬度] 点的数组。`);
            return;
          }
          const bad = ring.findIndex((point) => !isPoint(point));
          if (bad >= 0) {
            errors.push(`${zp}.ring[${bad}] 必须是合法经纬度 [lon, lat]。`);
            return;
          }
          zones.push({
            ...zone,
            side: zone.side,
            ring: ring.map((point) => [point[0], point[1]] as [number, number]),
          });
        });
      }
    }

    let frontLine: Array<[number, number]> = [];
    if (entry.frontLine !== undefined && !(Array.isArray(entry.frontLine) && entry.frontLine.length === 0)) {
      if (!Array.isArray(entry.frontLine) || entry.frontLine.length < 2 || entry.frontLine.length > 5000) {
        errors.push(`${path}.frontLine 必须是至少 2 个 [lon, lat] 点的数组。`);
      } else {
        const bad = entry.frontLine.findIndex((point) => !isPoint(point));
        if (bad >= 0) errors.push(`${path}.frontLine[${bad}] 不是合法经纬度。`);
        else frontLine = entry.frontLine.map((point) => [point[0], point[1]] as [number, number]);
      }
    }

    const strongpoints: CampaignStrongpoint[] = [];
    if (entry.strongpoints !== undefined) {
      if (!Array.isArray(entry.strongpoints)) errors.push(`${path}.strongpoints 必须是数组。`);
      else {
        if (entry.strongpoints.length > 100) errors.push(`${path}.strongpoints 最多 100 个。`);
        entry.strongpoints.forEach((point, pointIndex) => {
          const pp = `${path}.strongpoints[${pointIndex}]`;
          if (
            !isRecord(point) ||
            typeof point.name !== 'string' ||
            !point.name.trim() ||
            !isSide(point.side) ||
            !isPoint([point.lon, point.lat])
          ) {
            errors.push(`${pp} 需要 name（非空）、side（阵营或 CONTESTED）、lon、lat。`);
            return;
          }
          strongpoints.push({
            ...point,
            name: point.name.trim().slice(0, 80),
            side: point.side,
            lon: point.lon as number,
            lat: point.lat as number,
            status: typeof point.status === 'string' ? point.status.slice(0, 40) : undefined,
          });
        });
      }
    }

    const units: CampaignUnit[] = [];
    if (entry.units !== undefined) {
      if (!Array.isArray(entry.units)) errors.push(`${path}.units 必须是数组。`);
      else {
        if (entry.units.length > 80) errors.push(`${path}.units 最多 80 个。`);
        entry.units.forEach((unit, unitIndex) => {
          const up = `${path}.units[${unitIndex}]`;
          if (
            !isRecord(unit) ||
            typeof unit.name !== 'string' ||
            !unit.name.trim() ||
            !isSide(unit.side) ||
            unit.side === 'CONTESTED'
          ) {
            errors.push(`${up} 需要 name（非空）和 side（已定义阵营）。`);
            return;
          }
          let anchor: [number, number] | undefined;
          if (unit.anchor !== undefined) {
            if (!isPoint(unit.anchor)) errors.push(`${up}.anchor 必须是 [lon, lat]。`);
            else anchor = [unit.anchor[0], unit.anchor[1]];
          }
          units.push({
            ...unit,
            name: unit.name.trim().slice(0, 80),
            side: unit.side,
            anchor,
            strength:
              typeof unit.strength === 'string' || typeof unit.strength === 'number'
                ? String(unit.strength).slice(0, 80)
                : undefined,
          });
        });
      }
    }

    const events: CampaignEvent[] = [];
    if (entry.events !== undefined) {
      if (!Array.isArray(entry.events)) errors.push(`${path}.events 必须是数组。`);
      else {
        if (entry.events.length > 30) errors.push(`${path}.events 最多 30 条。`);
        entry.events.forEach((event, eventIndex) => {
          if (!isRecord(event) || typeof event.title !== 'string' || !event.title.trim()) {
            errors.push(`${path}.events[${eventIndex}].title 必须是非空字符串。`);
            return;
          }
          if (event.date !== undefined && !isDay(event.date))
            errors.push(`${path}.events[${eventIndex}].date 必须为有效的 YYYY-MM-DD 日期。`);
          events.push({
            ...event,
            title: event.title.trim().slice(0, 120),
            summary: typeof event.summary === 'string' ? event.summary.slice(0, 500) : undefined,
          });
        });
      }
    }

    snapshots.push({
      ...entry,
      date: typeof entry.date === 'string' ? entry.date.slice(0, 40) : '',
      phase: typeof entry.phase === 'string' ? entry.phase.slice(0, 120) : '',
      zones,
      frontLine,
      strongpoints,
      units,
      events,
    });
  });
  const cities: CampaignCity[] = [];
  if (raw.cities !== undefined) {
    if (!v2 || !Array.isArray(raw.cities) || raw.cities.length > 24)
      errors.push('cities 需要 v2 格式，最多支持 24 座城市。');
    else
      raw.cities.forEach((city, i) => {
        const path = 'cities[' + i + ']';
        if (
          !isRecord(city) ||
          typeof city.name !== 'string' ||
          !city.name.trim() ||
          city.name.length > 48 ||
          !isPoint(city.center) ||
          city.cities !== undefined
        ) {
          errors.push(path + ' 需要城市名 name、中心点 center，且不能再嵌套城市。');
          return;
        }
        // Only forward the known flat snapshot fields. Recursion is limited to one level.
        const geography: LocalGeometry[] = [];
        if (city.geography !== undefined) {
          if (!Array.isArray(city.geography) || city.geography.length > 5000)
            errors.push(path + '.geography 需要最多 5000 个地物。');
          else
            city.geography.forEach((g, j) => {
              if (
                !isRecord(g) ||
                typeof g.kind !== 'string' ||
                !['street', 'building', 'water', 'park'].includes(g.kind) ||
                (g.height !== undefined && (typeof g.height !== 'number' || !Number.isFinite(g.height) || g.height < 0 || g.height > 2000)) ||
                !Array.isArray(g.points) ||
                g.points.length < (g.kind === 'street' ? 2 : 3) ||
                g.points.length > 5000 ||
                !g.points.every(isPoint)
              ) {
                errors.push(path + '.geography[' + j + '] 需要地物类型、有效的经纬度数组，楼高 height 可选，范围 0–2000 米。');
                return;
              }
              geography.push({
                ...g,
                kind: g.kind as LocalGeometry['kind'],
                points: g.points.map(([x, y]) => [x, y]),
              });
            });
        }
        const result = validateCampaign({
          schema: raw.schema,
          title: city.name,
          factions: raw.factions,
          snapshots: city.snapshots,
        });
        if (!result.campaign) errors.push(...result.errors.map((e) => path + '.' + e));
        else
          cities.push({
            ...city,
            geography: geography.length ? geography : undefined,
            name: city.name.trim(),
            center: [city.center[0], city.center[1]],
            snapshots: result.campaign.snapshots,
          });
      });
  }
  if (errors.length) return { errors };
  return {
    errors,
    campaign: {
      ...raw,
      cities: cities.length ? cities : undefined,
      schema: v2 ? 'campaign-sandbox-v2' : 'campaign-sandbox-v1',
      factions: v2 ? factions : undefined,
      title: String(raw.title).trim().slice(0, 120),
      subtitle: typeof raw.subtitle === 'string' ? raw.subtitle.slice(0, 160) : undefined,
      note: typeof raw.note === 'string' ? raw.note.slice(0, 400) : undefined,
      snapshots,
    },
  };
}
