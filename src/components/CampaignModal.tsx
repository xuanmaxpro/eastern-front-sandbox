import { CheckCircle2, Download, FileJson, FileUp, Play, RotateCcw, ShieldAlert, Sparkles, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useSandboxStore } from '../store/useSandboxStore';
import { Modal } from './Modal';

/**
 * 战役工坊（MVP）：上传战役 JSON → 校验 → 生成可翻阅的示意性战役沙盘预览。
 *
 * 这一版不会替换主沙盘内置的 20 节点时间轴，也不持久化上传数据；它提供：
 *  - 明确的 CampaignPackage v1 JSON schema、可下载模板与虚构演练示例；
 *  - 前端校验与错误定位；
 *  - 用上传的控制区 / 接触线 / 据点 / 部队 / 事件直接绘制的单页 SVG 沙盘预览。
 * 后续接入主时间轴时，这份规范就是数据契约。
 */

type ZoneSide = 'UA' | 'RU' | 'CONTESTED';

interface CampaignZone {
  side: ZoneSide;
  ring: Array<[number, number]>;
}

interface CampaignStrongpoint {
  name: string;
  side: ZoneSide;
  lon: number;
  lat: number;
  status?: string;
}

interface CampaignUnit {
  name: string;
  side: 'UA' | 'RU';
  anchor?: [number, number];
  strength?: string;
}

interface CampaignEvent {
  title: string;
  summary?: string;
}

interface CampaignSnapshot {
  date: string;
  phase: string;
  zones: CampaignZone[];
  frontLine: Array<[number, number]>;
  strongpoints: CampaignStrongpoint[];
  units: CampaignUnit[];
  events: CampaignEvent[];
}

interface CampaignPackage {
  schema: 'campaign-sandbox-v1';
  title: string;
  subtitle?: string;
  note?: string;
  snapshots: CampaignSnapshot[];
}

const SAMPLE_CAMPAIGN: CampaignPackage = {
  schema: 'campaign-sandbox-v1',
  title: '第聂伯河下游 · 桥头堡争夺演练',
  subtitle: '虚构演练示例 · 非真实战例',
  note: '本示例只用于演示战役工坊的数据格式与预览生成，不对应任何真实日期、部队或地理坐标。',
  snapshots: [
    {
      date: '2027-04-10',
      phase: 'D+0 · 渡河侦察',
      zones: [
        { side: 'UA', ring: [[32.25, 46.95], [32.72, 46.98], [32.78, 46.66], [32.3, 46.62], [32.25, 46.95]] },
        { side: 'CONTESTED', ring: [[32.72, 46.98], [32.96, 46.96], [32.94, 46.64], [32.78, 46.66], [32.72, 46.98]] },
        { side: 'RU', ring: [[32.96, 46.96], [33.55, 47.02], [33.48, 46.56], [32.94, 46.64], [32.96, 46.96]] },
      ],
      frontLine: [[32.85, 47.03], [32.88, 46.86], [32.83, 46.7], [32.88, 46.55]],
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
        { side: 'UA', ring: [[32.25, 46.95], [32.84, 46.99], [32.93, 46.69], [32.3, 46.62], [32.25, 46.95]] },
        { side: 'CONTESTED', ring: [[32.84, 46.99], [33.06, 46.96], [33.02, 46.64], [32.93, 46.69], [32.84, 46.99]] },
        { side: 'RU', ring: [[33.06, 46.96], [33.55, 47.02], [33.48, 46.56], [33.02, 46.64], [33.06, 46.96]] },
      ],
      frontLine: [[32.98, 47.03], [33.01, 46.84], [32.97, 46.69], [33.02, 46.55]],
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
        { side: 'UA', ring: [[32.25, 46.95], [32.7, 46.98], [32.8, 46.64], [32.3, 46.62], [32.25, 46.95]] },
        { side: 'CONTESTED', ring: [[32.7, 46.98], [33.15, 46.97], [33.1, 46.63], [32.8, 46.64], [32.7, 46.98]] },
        { side: 'RU', ring: [[33.15, 46.97], [33.55, 47.02], [33.48, 46.56], [33.1, 46.63], [33.15, 46.97]] },
      ],
      frontLine: [[33.06, 46.98], [33.12, 46.82], [33.04, 46.68], [33.1, 46.58]],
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

function isRecord(value: unknown): value is Record<string, unknown> {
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

function isSide(value: unknown): value is ZoneSide {
  return value === 'UA' || value === 'RU' || value === 'CONTESTED';
}

/** 严格但可读的校验：返回合法 CampaignPackage 或中文错误列表（带 JSON 路径）。 */
function validateCampaign(raw: unknown): { campaign?: CampaignPackage; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(raw)) return { errors: ['顶层必须是一个 JSON 对象。'] };
  if (raw.schema !== 'campaign-sandbox-v1') errors.push('schema 必须为字符串 "campaign-sandbox-v1"。');
  if (typeof raw.title !== 'string' || !raw.title.trim()) errors.push('title 必须是非空字符串。');
  if (raw.title && typeof raw.title === 'string' && raw.title.length > 120) errors.push('title 超过 120 个字符。');
  if (!Array.isArray(raw.snapshots) || raw.snapshots.length < 1) {
    errors.push('snapshots 至少需要 1 个阶段对象。');
    return { errors };
  }
  if (raw.snapshots.length > 60) errors.push('snapshots 最多 60 个阶段（建议 ≤ 20）。');
  const snapshots: CampaignSnapshot[] = [];
  raw.snapshots.forEach((entry, snapshotIndex) => {
    const path = `snapshots[${snapshotIndex}]`;
    if (!isRecord(entry)) {
      errors.push(`${path} 必须是对象。`);
      return;
    }
    if (typeof entry.date !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(entry.date)) {
      errors.push(`${path}.date 必须是以 YYYY-MM-DD 开头的日期字符串。`);
    }
    if (typeof entry.phase !== 'string' || !entry.phase.trim()) errors.push(`${path}.phase 必须是非空字符串。`);

    const zones: CampaignZone[] = [];
    if (entry.zones !== undefined) {
      if (!Array.isArray(entry.zones)) errors.push(`${path}.zones 必须是数组。`);
      else {
        if (entry.zones.length > 24) errors.push(`${path}.zones 最多 24 个多边形。`);
        entry.zones.forEach((zone, zoneIndex) => {
          const zp = `${path}.zones[${zoneIndex}]`;
          if (!isRecord(zone) || !isSide(zone.side)) {
            errors.push(`${zp}.side 必须为 UA / RU / CONTESTED。`);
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
          zones.push({ side: zone.side, ring: ring.map((point) => [point[0], point[1]] as [number, number]) });
        });
      }
    }

    let frontLine: Array<[number, number]> = [];
    if (entry.frontLine !== undefined) {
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
          if (!isRecord(point) || typeof point.name !== 'string' || !point.name.trim() || !isSide(point.side) || !isPoint([point.lon, point.lat])) {
            errors.push(`${pp} 需要 name（非空）、side（UA/RU/CONTESTED）、lon、lat。`);
            return;
          }
          strongpoints.push({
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
          if (!isRecord(unit) || typeof unit.name !== 'string' || !unit.name.trim() || (unit.side !== 'UA' && unit.side !== 'RU')) {
            errors.push(`${up} 需要 name（非空）和 side（UA/RU）。`);
            return;
          }
          let anchor: [number, number] | undefined;
          if (unit.anchor !== undefined) {
            if (!isPoint(unit.anchor)) errors.push(`${up}.anchor 必须是 [lon, lat]。`);
            else anchor = [unit.anchor[0], unit.anchor[1]];
          }
          units.push({
            name: unit.name.trim().slice(0, 80),
            side: unit.side,
            anchor,
            strength: typeof unit.strength === 'string' || typeof unit.strength === 'number' ? String(unit.strength).slice(0, 80) : undefined,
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
          events.push({
            title: event.title.trim().slice(0, 120),
            summary: typeof event.summary === 'string' ? event.summary.slice(0, 500) : undefined,
          });
        });
      }
    }

    snapshots.push({
      date: typeof entry.date === 'string' ? entry.date.slice(0, 40) : '',
      phase: typeof entry.phase === 'string' ? entry.phase.slice(0, 120) : '',
      zones,
      frontLine,
      strongpoints,
      units,
      events,
    });
  });
  if (errors.length) return { errors };
  return {
    errors,
    campaign: {
      schema: 'campaign-sandbox-v1',
      title: String(raw.title).trim().slice(0, 120),
      subtitle: typeof raw.subtitle === 'string' ? raw.subtitle.slice(0, 160) : undefined,
      note: typeof raw.note === 'string' ? raw.note.slice(0, 400) : undefined,
      snapshots,
    },
  };
}

function collectBounds(snapshot: CampaignSnapshot): [number, number, number, number] {
  const points: Array<[number, number]> = [];
  snapshot.zones.forEach((zone) => points.push(...zone.ring));
  points.push(...snapshot.frontLine);
  snapshot.strongpoints.forEach((point) => points.push([point.lon, point.lat]));
  snapshot.units.forEach((unit) => {
    if (unit.anchor) points.push(unit.anchor);
  });
  if (!points.length) return [22, 44, 41, 53];
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;
  for (const [lon, lat] of points) {
    minLon = Math.min(minLon, lon);
    maxLon = Math.max(maxLon, lon);
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
  }
  const lonSpan = Math.max(0.01, maxLon - minLon);
  const latSpan = Math.max(0.01, maxLat - minLat);
  return [minLon - lonSpan * 0.08, minLat - latSpan * 0.1, maxLon + lonSpan * 0.08, maxLat + latSpan * 0.1];
}

const ZONE_COLORS: Record<ZoneSide, string> = {
  UA: 'rgba(93, 165, 191, 0.32)',
  RU: 'rgba(190, 113, 91, 0.32)',
  CONTESTED: 'rgba(213, 165, 92, 0.26)',
};
const ZONE_STROKES: Record<ZoneSide, string> = { UA: '#72bdd3', RU: '#d5907b', CONTESTED: '#e0b373' };

function CampaignPreview({ campaign }: { campaign: CampaignPackage }) {
  const [index, setIndex] = useState(0);
  const snapshot = campaign.snapshots[index];
  const bounds = useMemo(() => collectBounds(snapshot), [snapshot]);
  const [minLon, minLat, maxLon, maxLat] = bounds;
  const width = 760;
  const height = 460;
  const margin = 24;
  const project = ([lon, lat]: [number, number]): [number, number] => [
    margin + ((lon - minLon) / (maxLon - minLon)) * (width - margin * 2),
    margin + ((maxLat - lat) / (maxLat - minLat)) * (height - margin * 2),
  ];
  const toPoints = (points: Array<[number, number]>) => points.map((point) => project(point).join(',')).join(' ');

  return (
    <div className="campaign-preview">
      <div className="campaign-preview__top">
        <div>
          <span className="dossier-kicker">GENERATED BATTLE SANDBOX · 示意预览</span>
          <h3>{campaign.title}</h3>
          <p>{campaign.subtitle ?? '用户上传战役信息生成 · 单页预览'}</p>
        </div>
        <span className="campaign-preview__badge">
          <Sparkles size={13} aria-hidden="true" />
          已生成 · {campaign.snapshots.length} 个阶段
        </span>
      </div>

      <div className="campaign-preview__timeline" role="group" aria-label="战役阶段">
        {campaign.snapshots.map((item, itemIndex) => (
          <button
            key={`${item.date}-${item.phase}-${itemIndex}`}
            type="button"
            className={`campaign-step ${itemIndex === index ? 'is-active' : ''}`.trim()}
            aria-pressed={itemIndex === index}
            onClick={() => setIndex(itemIndex)}
          >
            <span>{String(itemIndex + 1).padStart(2, '0')}</span>
            <b>{item.date}</b>
            <small>{item.phase}</small>
          </button>
        ))}
      </div>

      <div className="campaign-preview__layout">
        <div className="campaign-map" aria-label={`${snapshot.phase} 示意地图预览`} role="img">
          <svg viewBox={`0 0 ${width} ${height}`} role="presentation">
            <defs>
              <pattern id="campaign-grid" width="38" height="38" patternUnits="userSpaceOnUse">
                <path d="M 38 0 L 0 0 0 38" fill="none" stroke="rgba(132,167,172,0.1)" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width={width} height={height} fill="#071219" />
            <rect width={width} height={height} fill="url(#campaign-grid)" />
            {snapshot.zones.map((zone, zoneIndex) => (
              <polygon
                key={`zone-${zoneIndex}`}
                points={toPoints(zone.ring)}
                fill={ZONE_COLORS[zone.side]}
                stroke={ZONE_STROKES[zone.side]}
                strokeWidth={1.3}
                strokeDasharray={zone.side === 'CONTESTED' ? '5 4' : undefined}
              />
            ))}
            {snapshot.frontLine.length > 1 ? (
              <polyline points={toPoints(snapshot.frontLine)} fill="none" stroke="#f2d8a2" strokeWidth={2.2} strokeDasharray="8 5" strokeLinecap="round" />
            ) : null}
            {snapshot.strongpoints.map((point, pointIndex) => {
              const [x, y] = project([point.lon, point.lat]);
              return (
                <g key={`sp-${pointIndex}`}>
                  <rect x={x - 5} y={y - 5} width={10} height={10} transform={`rotate(45 ${x} ${y})`} fill={ZONE_STROKES[point.side]} stroke="#071219" strokeWidth={1.4} />
                  <text x={x + 9} y={y - 6} fill="#dce7e5" fontSize="11" fontFamily="sans-serif">
                    {point.name}
                  </text>
                  {point.status ? (
                    <text x={x + 9} y={y + 8} fill={ZONE_STROKES[point.side]} fontSize="9" fontFamily="sans-serif">
                      {point.status}
                    </text>
                  ) : null}
                </g>
              );
            })}
            {snapshot.units.map((unit, unitIndex) => {
              if (!unit.anchor) return null;
              const [x, y] = project(unit.anchor);
              const color = unit.side === 'UA' ? '#72bdd3' : '#d5907b';
              return (
                <g key={`unit-${unitIndex}`}>
                  <rect x={x - 6} y={y - 12} width={12} height={20} rx="2" fill="#071219" stroke={color} strokeWidth={1.6} />
                  <text x={x} y={y + 1} fill={color} fontSize="8" textAnchor="middle" fontFamily="monospace">
                    {unit.side}
                  </text>
                  <text x={x + 10} y={y + 2} fill="#e7eeea" fontSize="11" fontFamily="sans-serif">
                    {unit.name}
                  </text>
                </g>
              );
            })}
            {snapshot.zones.length === 0 && snapshot.frontLine.length === 0 && snapshot.strongpoints.length === 0 ? (
              <text x={width / 2} y={height / 2} textAnchor="middle" fill="#7e9498" fontSize="14">
                该阶段没有提供几何数据 — 可在 JSON 中补充 zones / frontLine / strongpoints
              </text>
            ) : null}
          </svg>
          <span className="campaign-map__scale">示意 SVG 预览 · 非地理配准地图</span>
        </div>

        <aside className="campaign-brief">
          <span className="eyebrow">STAGE BRIEF</span>
          <h4>
            {String(index + 1).padStart(2, '0')} / {String(campaign.snapshots.length).padStart(2, '0')} · {snapshot.phase}
          </h4>
          <time dateTime={snapshot.date}>{snapshot.date}</time>
          <div className="campaign-brief__block">
            <span>阶段事件</span>
            {snapshot.events.length ? (
              snapshot.events.map((event, eventIndex) => (
                <div key={`event-${eventIndex}`} className="campaign-brief__event">
                  <b>{event.title}</b>
                  {event.summary ? <p>{event.summary}</p> : null}
                </div>
              ))
            ) : (
              <small>该阶段没有事件。</small>
            )}
          </div>
          <div className="campaign-brief__block">
            <span>阶段部队（{snapshot.units.length}）</span>
            {snapshot.units.length ? (
              <div className="campaign-brief__units">
                {snapshot.units.map((unit, unitIndex) => (
                  <div key={`brief-unit-${unitIndex}`} className={`campaign-brief__unit is-${unit.side.toLowerCase()}`}>
                    <i aria-hidden="true" />
                    <b>{unit.name}</b>
                    <small>
                      {unit.side === 'UA' ? '乌方' : '俄方'}
                      {unit.strength ? ` · ${unit.strength}` : ''}
                    </small>
                  </div>
                ))}
              </div>
            ) : (
              <small>该阶段没有部队条目。</small>
            )}
          </div>
        </aside>
      </div>
      {campaign.note ? <p className="campaign-preview__note">{campaign.note}</p> : null}
      <p className="campaign-preview__disclaimer">
        这是根据你上传的数据在浏览器内直接渲染的示意预览，不经过服务器、不修改当前 20 节点主沙盘，也不会自动将自定义内容当作真实战况。
      </p>
    </div>
  );
}

export function CampaignModal() {
  const closeModal = useSandboxStore((state) => state.closeModal);
  const inputRef = useRef<HTMLInputElement>(null);
  const [campaign, setCampaign] = useState<CampaignPackage | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState<string>('');
  const [preview, setPreview] = useState(false);

  const loadText = (text: string, name: string) => {
    setFileName(name);
    setMessage('');
    try {
      const parsed: unknown = JSON.parse(text);
      const result = validateCampaign(parsed);
      if (result.errors.length || !result.campaign) {
        setCampaign(null);
        setErrors(result.errors.slice(0, 12));
        return;
      }
      setErrors(result.errors);
      setCampaign(result.campaign);
      setPreview(false);
      setMessage(`校验通过：${result.campaign.snapshots.length} 个阶段、${result.campaign.snapshots.reduce((sum, item) => sum + item.units.length, 0)} 条部队记录。`);
    } catch (error) {
      setCampaign(null);
      setErrors([`JSON 解析失败：${error instanceof Error ? error.message : '未知错误'}`]);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setCampaign(null);
      setErrors(['文件超过 3 MB 上限。请精简坐标或拆分为多个战役包。']);
      return;
    }
    try {
      loadText(await file.text(), file.name);
    } catch (error) {
      setCampaign(null);
      setErrors([`无法读取文件：${error instanceof Error ? error.message : '未知错误'}`]);
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob([`${JSON.stringify(SAMPLE_CAMPAIGN, null, 2)}\n`], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'campaign-sandbox-v1-template.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal onClose={closeModal} labelledBy="campaign-title" className="campaign-modal">
      <button
        type="button"
        className="icon-btn modal__close"
        aria-label="关闭战役工坊"
        title="关闭战役工坊"
        data-autofocus
        onClick={closeModal}
      >
        <X size={18} strokeWidth={1.8} aria-hidden="true" />
      </button>

      <div className="dossier-kicker">
        <span>CAMPAIGN WORKSHOP</span>
        <span className="dossier-kicker__line" aria-hidden="true" />
        <span>MVP 预览版</span>
      </div>
      <h2 id="campaign-title" className="modal-title">
        战役工坊
      </h2>

      {preview && campaign ? (
        <>
          <div className="campaign-preview-actions">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setPreview(false);
                setMessage('');
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              返回工坊
            </button>
            <span>当前为上传数据生成的单页示意沙盘。</span>
          </div>
          <CampaignPreview campaign={campaign} />
        </>
      ) : (
        <>
          <p className="modal-lede">
            上传一份战役信息 JSON，校验后即可在浏览器内<b>一键生成战役沙盘预览</b>。格式为<code>campaign-sandbox-v1</code>：
            阶段日期与名称、控制区多边形、接触线、据点、部队与事件。所有解析和绘图都在本地完成，不经过服务器。
          </p>

          <div className="campaign-steps">
            <div className="campaign-step-card">
              <span>01</span>
              <h3>准备战役信息</h3>
              <p>下载模板并编辑。坐标使用 [经度, 纬度]；控制区 ring 首尾闭合、至少 4 个点（未闭合时绘图会自动闭合）。</p>
            </div>
            <div className="campaign-step-card">
              <span>02</span>
              <h3>上传并校验</h3>
              <p>浏览器本地读取 JSON（≤ 3 MB，最多 60 个阶段），错误会给出 JSON 路径定位。</p>
            </div>
            <div className="campaign-step-card">
              <span>03</span>
              <h3>生成并翻阅</h3>
              <p>立即生成 SVG 示意沙盘：可切换阶段，查看事件、部队、控制区、接触线与据点。</p>
            </div>
          </div>

          <div className="campaign-upload-row">
            <input
              ref={inputRef}
              type="file"
              accept=".json,application/json"
              className="visually-hidden"
              aria-label="上传战役信息 JSON 文件"
              onChange={(event) => {
                void handleFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <button type="button" className="btn btn--primary campaign-upload-btn" onClick={() => inputRef.current?.click()}>
              <FileUp size={15} aria-hidden="true" />
              上传战役信息 JSON
            </button>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setFileName('示例：第聂伯河下游 · 桥头堡争夺演练');
                setCampaign(SAMPLE_CAMPAIGN);
                setErrors([]);
                setPreview(false);
                setMessage('已载入虚构演练示例：3 个阶段，可用于试用预览生成。');
              }}
            >
              <FileJson size={14} aria-hidden="true" />
              载入虚构示例
            </button>
            <button type="button" className="btn btn--ghost" onClick={downloadTemplate}>
              <Download size={14} aria-hidden="true" />
              下载 JSON 模板
            </button>
          </div>

          {fileName ? <p className="campaign-file">当前文件：{fileName}</p> : null}

          {errors.length > 0 ? (
            <div className="campaign-errors" role="alert">
              <div className="campaign-errors__head">
                <ShieldAlert size={15} aria-hidden="true" />
                校验未通过（{errors.length} 项）
              </div>
              <ul>
                {errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {message && errors.length === 0 && !preview ? (
            <p className="campaign-success">
              <CheckCircle2 size={15} aria-hidden="true" />
              {message}
            </p>
          ) : null}

          {campaign && errors.length === 0 ? (
            <div className="campaign-inventory">
              <div>
                <span>阶段</span>
                <b>{campaign.snapshots.length}</b>
              </div>
              <div>
                <span>控制区多边形</span>
                <b>{campaign.snapshots.reduce((sum, item) => sum + item.zones.length, 0)}</b>
              </div>
              <div>
                <span>据点</span>
                <b>{campaign.snapshots.reduce((sum, item) => sum + item.strongpoints.length, 0)}</b>
              </div>
              <div>
                <span>部队条目</span>
                <b>{campaign.snapshots.reduce((sum, item) => sum + item.units.length, 0)}</b>
              </div>
              <div>
                <span>事件</span>
                <b>{campaign.snapshots.reduce((sum, item) => sum + item.events.length, 0)}</b>
              </div>
              <button type="button" className="btn btn--primary campaign-generate-btn" onClick={() => setPreview(true)}>
                <Play size={15} aria-hidden="true" />
                一键生成战役沙盘
              </button>
            </div>
          ) : null}

          <details className="campaign-schema">
            <summary>CampaignPackage v1 字段速查</summary>
            <p>
              <code>schema</code>=<code>campaign-sandbox-v1</code>；<code>title</code>（必填）；<code>subtitle</code>；<code>note</code>；
              <code>snapshots[]</code>（1–60 个）：<code>date</code>（YYYY-MM-DD…，必填）、<code>phase</code>（必填）、
              <code>zones[]</code>（<code>side</code> + <code>ring</code>，最多 24 个）、<code>frontLine[]</code>（最多 5000 点）、
              <code>strongpoints[]</code>（<code>name/side/lon/lat[/status]</code>）、<code>units[]</code>（<code>name/side[/anchor/strength]</code>）、
              <code>events[]</code>（<code>title[/summary]</code>）。
            </p>
          </details>

          <div className="modal-footnote">
            <span>
              预览版边界：数据只在当前弹窗内存中处理，不上传服务器、不写入主沙盘；生成的是 SVG 示意预览，不是带实时同步与兵力曲线的主时间轴。
              主时间轴接入、IndexedDB 存档与更复杂的战役导入属于后续迭代。
            </span>
            <span>CAMPAIGN · MVP</span>
          </div>
        </>
      )}
    </Modal>
  );
}
