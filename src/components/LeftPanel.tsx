import {
  Activity,
  CalendarDays,
  Layers,
  MapPin,
  Mountain,
  MoveUpRight,
  Radar,
  Route,
  RotateCcw,
  Spline,
  Flag,
  Users,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { snapshots } from '../data';
import { DEFAULT_LAYERS, useSandboxStore, type LayerKey } from '../store/useSandboxStore';
import { nearestIndexFor } from '../utils/timeline';
import { EventCard } from './EventCard';
import { LayerToggle } from './LayerToggle';

const LAYER_ITEMS: Array<{
  key: LayerKey;
  label: string;
  description: string;
  icon: ReactNode;
}> = [
  {
    key: 'zones',
    label: '控制区',
    description: '乌方 · 俄方 · 争夺区概略范围',
    icon: <Layers size={16} strokeWidth={1.7} />,
  },
  {
    key: 'frontline',
    label: '接触线',
    description: '双方地面交战的示意分界',
    icon: <Spline size={16} strokeWidth={1.7} />,
  },
  {
    key: 'strongpoints',
    label: '关键据点',
    description: '点击菱形查看背景与归因',
    icon: <MapPin size={16} strokeWidth={1.7} />,
  },
  {
    key: 'deployment',
    label: '部队部署',
    description: '双方示意集群与当前可用兵力',
    icon: <Users size={16} strokeWidth={1.7} />,
  },
  {
    key: 'arrows',
    label: '攻防箭头',
    description: '阶段内示意性进攻 / 反击方向',
    icon: <MoveUpRight size={16} strokeWidth={1.7} />,
  },
];

const EXTRA_LAYER_ITEMS: Array<{
  key: LayerKey;
  label: string;
  description: string;
  icon: ReactNode;
}> = [
  {
    key: 'terrain3d',
    label: '3D 地形',
    description: '本地 DEM 起伏与山体阴影，开启后倾斜视角',
    icon: <Mountain size={15} strokeWidth={1.7} />,
  },
  {
    key: 'roads',
    label: '城镇与路网',
    description: '主干 / 次干公路，放大后显示次级城镇',
    icon: <Route size={15} strokeWidth={1.7} />,
  },
  {
    key: 'infrastructure',
    label: '铁路与枢纽',
    description: '铁路干线、机场与港口标记',
    icon: <Radar size={15} strokeWidth={1.7} />,
  },
  {
    key: 'formations',
    label: '军队番号',
    description: '公开番号示意牌，点击查看部队详情',
    icon: <Flag size={15} strokeWidth={1.7} />,
  },
];

const ALL_LAYER_COUNT = LAYER_ITEMS.length + EXTRA_LAYER_ITEMS.length;

export function LeftPanel() {
  const openHistory = useSandboxStore(s => s.openHistory);
  const openCampaign = useSandboxStore(s=>s.openCampaign);
  const leftPanelOpen = useSandboxStore((state) => state.leftPanelOpen);
  const closePanels = useSandboxStore((state) => state.closePanels);
  const layers = useSandboxStore((state) => state.layers);
  const toggleLayer = useSandboxStore((state) => state.toggleLayer);
  const resetLayers = useSandboxStore((state) => state.resetLayers);
  const nearestIndex = useSandboxStore((state) => nearestIndexFor(state.cursor));
  const openEvent = useSandboxStore((state) => state.openEvent);
  const openPhase = useSandboxStore((state) => state.openPhase);

  const snapshot = snapshots[nearestIndex];
  const activeCount = Object.values(layers).filter(Boolean).length;
  const isDefaultLayers = (Object.keys(DEFAULT_LAYERS) as LayerKey[]).every((key) => layers[key] === DEFAULT_LAYERS[key]);

  return (
    <aside
      className={`side-panel left-panel panel-texture ${leftPanelOpen ? 'is-open' : ''}`.trim()}
      aria-label="图层与阶段事件"
    >
      <button type="button" className="atlas-cover dnipro" onClick={openCampaign} aria-label="切换战役">
        <small>ATLAS　/　01</small>
        <strong>俄乌战争</strong>
        <span>2022 — 2026　·　20 个节点</span>
        <MoveUpRight size={16} />
      </button>
      <button className="city-link" onClick={()=>openHistory()}><span>城市沙盘</span>4 场战役 · 31 节点 <MoveUpRight size={14}/></button>
      <div className="panel-heading">
        <h2><Layers size={18} />地图图层</h2>
        <span className="layer-count">{activeCount} / {ALL_LAYER_COUNT}</span>
        <button type="button" className="text-btn" onClick={resetLayers} disabled={isDefaultLayers} title="恢复默认图层组合">
          <RotateCcw size={13} />重置
        </button>
        <button
          type="button"
          className="icon-btn drawer-close drawer-only"
          aria-label="关闭图层面板"
          title="关闭图层面板"
          onClick={closePanels}
        >
          <X size={17} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>

      <div className="panel-scroll left-panel__scroll">
        <section className="panel-section" aria-label="地图图层">
          <div className="layer-list">
            {LAYER_ITEMS.map((item) => (
              <LayerToggle
                key={item.key}
                label={item.label}
                description={item.description}
                icon={item.icon}
                checked={layers[item.key]}
                onChange={() => toggleLayer(item.key)}
              />
            ))}
          </div>
          <div className="extra-layer-grid" role="group" aria-label="增强地图图层">
            {EXTRA_LAYER_ITEMS.map((item) => (
              <button
                key={item.key}
                type="button"
                role="switch"
                aria-checked={layers[item.key]}
                className={`extra-layer ${layers[item.key] ? 'is-on' : 'is-off'}`}
                title={`${item.label}：${item.description}`}
                onClick={() => toggleLayer(item.key)}
              >
                <span className="extra-layer__icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="extra-layer__copy">
                  <b>{item.label}</b>
                  <small>{item.description}</small>
                </span>
                <span className="extra-layer__switch" aria-hidden="true">
                  <i />
                </span>
              </button>
            ))}
          </div>
        </section>
        <section className="panel-section events-section" aria-labelledby="events-title">
          <div className="section-heading">
            <h3 id="events-title"><CalendarDays size={17} />阶段事件</h3>
            <span className="section-count">{snapshot.events.length} 条</span>
          </div>
          <div className="events-list">
            {snapshot.events.map((event, index) => (
              <EventCard key={event.id} event={event} index={index} onOpen={openEvent} />
            ))}
          </div>
          <button type="button" className="phase-link" onClick={openPhase}>
            <Activity size={14} strokeWidth={1.8} aria-hidden="true" />
            查看阶段档案
            <span aria-hidden="true">→</span>
          </button>
        </section>

        <p className="panel-footnote">
          色块为战役级概略范围；被围或争夺中的城市以独立据点符号叠加标注。
          事件日期与背景参考公开报道整理；兵力归因、控制范围与箭头均为本地生成的示意设定。
        </p>
      </div>
    </aside>
  );
}
