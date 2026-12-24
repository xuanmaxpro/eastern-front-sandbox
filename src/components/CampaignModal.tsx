import {
  CheckCircle2,
  Download,
  FileJson,
  FileUp,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useSandboxStore } from '../store/useSandboxStore';
import { Modal } from './Modal';

import {
  SAMPLE_CAMPAIGN,
  validateCampaign,
  sideOf,
  type CampaignPackage,
  type CampaignSnapshot,
} from '../campaign/model';
import { hundredDays } from '../campaign/hundredDays';
import { Library, openPackage } from '../campaign/Library';
import { readPackage, exportPackage, limit } from '../campaign/archive';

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
  const toPoints = (points: Array<[number, number]>) =>
    points.map((point) => project(point).join(',')).join(' ');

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
                fill={sideOf(campaign, zone.side).color + '55'}
                stroke={sideOf(campaign, zone.side).color}
                strokeWidth={1.3}
                strokeDasharray={zone.side === 'CONTESTED' ? '5 4' : undefined}
              />
            ))}
            {snapshot.frontLine.length > 1 ? (
              <polyline
                points={toPoints(snapshot.frontLine)}
                fill="none"
                stroke="#f2d8a2"
                strokeWidth={2.2}
                strokeDasharray="8 5"
                strokeLinecap="round"
              />
            ) : null}
            {snapshot.strongpoints.map((point, pointIndex) => {
              const [x, y] = project([point.lon, point.lat]);
              return (
                <g key={`sp-${pointIndex}`}>
                  <rect
                    x={x - 5}
                    y={y - 5}
                    width={10}
                    height={10}
                    transform={`rotate(45 ${x} ${y})`}
                    fill={sideOf(campaign, point.side).color}
                    stroke="#071219"
                    strokeWidth={1.4}
                  />
                  <text x={x + 9} y={y - 6} fill="#dce7e5" fontSize="11" fontFamily="sans-serif">
                    {point.name}
                  </text>
                  {point.status ? (
                    <text
                      x={x + 9}
                      y={y + 8}
                      fill={sideOf(campaign, point.side).color}
                      fontSize="9"
                      fontFamily="sans-serif"
                    >
                      {point.status}
                    </text>
                  ) : null}
                </g>
              );
            })}
            {snapshot.units.map((unit, unitIndex) => {
              if (!unit.anchor) return null;
              const [x, y] = project(unit.anchor);
              const color = sideOf(campaign, unit.side).color;
              return (
                <g key={`unit-${unitIndex}`}>
                  <rect
                    x={x - 6}
                    y={y - 12}
                    width={12}
                    height={20}
                    rx="2"
                    fill="#071219"
                    stroke={color}
                    strokeWidth={1.6}
                  />
                  <text x={x} y={y + 1} fill={color} fontSize="8" textAnchor="middle" fontFamily="monospace">
                    {unit.side}
                  </text>
                  <text x={x + 10} y={y + 2} fill="#e7eeea" fontSize="11" fontFamily="sans-serif">
                    {unit.name}
                  </text>
                </g>
              );
            })}
            {snapshot.zones.length === 0 &&
            snapshot.frontLine.length === 0 &&
            snapshot.strongpoints.length === 0 ? (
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
            {String(index + 1).padStart(2, '0')} / {String(campaign.snapshots.length).padStart(2, '0')} ·{' '}
            {snapshot.phase}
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
                  <div
                    key={`brief-unit-${unitIndex}`}
                    className={`campaign-brief__unit is-${unit.side.toLowerCase()}`}
                  >
                    <i aria-hidden="true" />
                    <b>{unit.name}</b>
                    <small>
                      {sideOf(campaign, unit.side).name}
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
        这是根据你上传的数据在浏览器内直接渲染的示意预览，不经过服务器、不修改当前 20
        节点主沙盘，也不会自动将自定义内容当作真实战况。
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
      void openPackage(result.campaign);
    } catch (error) {
      setCampaign(null);
      setErrors([`JSON 解析失败：${error instanceof Error ? error.message : '未知错误'}`]);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > limit + (file.name.endsWith('.campaign') ? 4096 : 0)) {
      setCampaign(null);
      setErrors(['文件超过 3 MB 上限。请精简坐标或拆分为多个战役包。']);
      return;
    }
    try {
      loadText(await readPackage(file), file.name);
    } catch (error) {
      setCampaign(null);
      setErrors([`无法读取文件：${error instanceof Error ? error.message : '未知错误'}`]);
    }
  };

  const downloadTemplate = (sample: CampaignPackage) => {
    const blob = new Blob([`${JSON.stringify(sample, null, 2)}\n`], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = sample.schema + '-template.json';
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
        <span>ATLAS　/　CAMPAIGN LIBRARY</span>
        <span className="dossier-kicker__line" aria-hidden="true" />
        <span>本地战役库</span>
      </div>
      <h2 id="campaign-title" className="modal-title">
        战役库与工坊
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
            <button className="btn atlas-gold" onClick={() => void openPackage(campaign)}>
              保存并进入主地图
            </button>
          </div>
          <CampaignPreview campaign={campaign} />
        </>
      ) : (
        <>
          <Library />
          <h3 className="shelf-head">导入战役</h3>
          <div
            className="drop-plate"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void handleFile(e.dataTransfer.files[0]);
            }}
          >
            <p>将 .campaign 或 JSON 文件拖到此处，校验通过后自动存入本机并打开。每包最多 3 MB、60 个阶段。</p>
            <div className="campaign-upload-row">
              <input
                ref={inputRef}
                type="file"
                accept=".json,.campaign,application/json"
                className="visually-hidden"
                aria-label="上传战役信息 JSON 文件"
                onChange={(event) => {
                  void handleFile(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
              <button
                type="button"
                className="btn btn--primary campaign-upload-btn"
                onClick={() => inputRef.current?.click()}
              >
                <FileUp size={15} aria-hidden="true" />
                选择文件并打开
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
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => downloadTemplate(SAMPLE_CAMPAIGN)}
              >
                <Download size={14} aria-hidden="true" />
                旧版模板
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => downloadTemplate(hundredDays)}>
                <Download size={14} />
                下载多阵营模板
              </button>
                <a className="btn btn--ghost" href={new URL('./city-template.json',document.baseURI).href} download="city-template.json"><Download size={14}/>三级地图模板</a>
            </div>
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
              <button className="btn atlas-gold" onClick={() => void openPackage(campaign)}>
                保存并进入主地图
              </button>
              <button className="btn btn--ghost" onClick={() => exportPackage(campaign)}>
                导出战役包
              </button>
              <button
                type="button"
                className="btn btn--ghost campaign-generate-btn"
                onClick={() => setPreview(true)}
              >
                <Play size={15} aria-hidden="true" />
                一键生成战役沙盘
              </button>
            </div>
          ) : null}

          <details className="campaign-schema">
            <summary>战役格式 · campaign-sandbox-v1 / v2</summary>
            <p>
              <code>schema</code>=<code>campaign-sandbox-v1</code>；<code>title</code>（必填）；
              <code>subtitle</code>；<code>note</code>；<code>snapshots[]</code>（1–60 个）：<code>date</code>
              （YYYY-MM-DD…，必填）、<code>phase</code>（必填）、
              <code>zones[]</code>（<code>side</code> + <code>ring</code>，最多 24 个）、
              <code>frontLine[]</code>（最多 5000 点）、
              <code>strongpoints[]</code>（<code>name/side/lon/lat[/status]</code>）、<code>units[]</code>（
              <code>name/side[/anchor/strength]</code>）、
              <code>events[]</code>（<code>title[/summary]</code>）。
            </p>
          </details>

          <div className="modal-footnote">
            <span>
              战役保存在当前浏览器。清除网站数据前请先导出战役包。v2 的 cities 可附带城市底图与独立时间轴。旧包可按地点进入近景。
            </span>
            <span>ATLAS · 2.0</span>
          </div>
        </>
      )}
    </Modal>
  );
}
