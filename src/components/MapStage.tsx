import {CityGate} from '../history/CityGate';
import {portals} from '../history/portals';
import maplibregl, { type GeoJSONSource } from 'maplibre-gl';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { MountainSnow, ArrowUpRight, BarChart3, Layers, LocateFixed, Maximize, Minimize, Minus, Plus, Columns2 } from 'lucide-react';
import { transitionFrame } from '../utils/transition';
import { useEffect, useMemo, useRef, useState } from 'react';
import { maneuvers, snapshots, SNAPSHOT_COUNT, strongpointRegistry } from '../data';
import { FORMATION_BY_ID, FORMATIONS } from '../data/formations';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { BASE_LABELS } from '../map/baseLabels';
import {
  ARROW_LAYER_IDS,
  buildMapStyle,
  FRONTLINE_LAYER_IDS,
  INFRA_LAYER_IDS,
  RAIL_LAYER_IDS,
  ROAD_LAYER_IDS,
  TERRAIN_LAYER_IDS,
  ZONE_LAYER_IDS,
} from '../map/mapConfig';
import { addDetailTowns } from '../map/detailTowns';
import { TerrainTools } from './TerrainTools';
import { arrangeLabels } from '../map/arrangeLabels';
import { registerDemProtocol } from '../map/terrainProtocol';
import { useSandboxStore } from '../store/useSandboxStore';
import { useLiveStore } from '../store/useLiveStore';
import { formatDateDot, formatWan, pad2 } from '../utils/format';
import { buildArrowFeatures } from '../utils/geo';
import { SIDE_META, STATUS_META, UNIT_ANCHORS, UNIT_SHORT_NAMES } from '../utils/labels';
import {
  activeStrongpointState,
  clampCursor,
  cursorToDate,
  asOfIndex,
  unitsAtCursor,
} from '../utils/timeline';
import { MapLegend } from './MapLegend';
import { StrongpointCard } from './StrongpointCard';
import { FormationCard } from './FormationCard';

const DESKTOP_BOUNDS: [[number, number], [number, number]] = [
  [22.05, 44.25],
  [41.45, 52.55],
];
/** 手机端聚焦中部与东部前线：保留全部关键据点，同时把西乌留给平移探索。 */
const MOBILE_BOUNDS: [[number, number], [number, number]] = [
  [27.2, 44.0],
  [41.3, 52.45],
];
const MOBILE_FIT_PADDING = { top: 99, right: 6, bottom: 103, left: 6 };
const DESKTOP_FIT_PADDING = { top: 38, right: 20, bottom: 58, left: 20 };
function initialView(mobile: boolean) {
  return {
    bounds: mobile ? MOBILE_BOUNDS : DESKTOP_BOUNDS,
    padding: mobile ? MOBILE_FIT_PADDING : DESKTOP_FIT_PADDING,
    minZoom: mobile ? 3.8 : 4.35,
  };
}
const MAP_ATTRIBUTION = 'Natural Earth  /  Mapzen DEM  /  MapLibre';

interface StrongHandle {
  marker: maplibregl.Marker;
  wrapper: HTMLDivElement;
  button: HTMLButtonElement;
  stateEl: HTMLSpanElement;
  nameEl: HTMLSpanElement;
}

interface UnitHandle {
  marker: maplibregl.Marker;
  wrapper: HTMLDivElement;
  nameEl: HTMLSpanElement;
  valueEl: HTMLSpanElement;
}

interface FormationHandle {
  marker: maplibregl.Marker;
  wrapper: HTMLDivElement;
  button: HTMLButtonElement;
  codeEl: HTMLSpanElement;
  echelonEl: HTMLSpanElement;
  readoutEl: HTMLSpanElement;
}

/** 用 canvas 生成争夺区斜线纹理，并通过 styleimagemissing 补充到 MapLibre 样式。 */
function addContestedHatch(map: maplibregl.Map): void {
  const cssSize = 16;
  const ratio = 2;
  const canvas = document.createElement('canvas');
  canvas.width = cssSize * ratio;
  canvas.height = cssSize * ratio;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(ratio, ratio);
  ctx.clearRect(0, 0, cssSize, cssSize);
  ctx.strokeStyle = 'rgba(231, 187, 122, 0.78)';
  ctx.lineWidth = 1.5;
  for (let offset = -cssSize; offset <= cssSize * 2; offset += 8) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + cssSize, cssSize);
    ctx.stroke();
  }
  try {
    if (!map.hasImage('contested-hatch')) {
      map.addImage('contested-hatch', ctx.getImageData(0, 0, canvas.width, canvas.height), {
        pixelRatio: ratio,
      });
    }
  } catch {
    // 同一帧内重复触发 styleimagemissing 时，图片可能已被添加。
  }
}

function createStrongMarkerElement(info: (typeof strongpointRegistry)[number]) {
  const wrapper = document.createElement('div');
  wrapper.className = 'sp-marker-wrap';
  wrapper.style.display = 'none';

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sp-marker';
  button.style.setProperty('--dx', `${info.labelDx}px`);
  button.style.setProperty('--dy', `${info.labelDy}px`);
  button.dataset.align = info.labelAlign;
  button.dataset.priority = String(info.priority);
  button.dataset.id = info.id;

  const pin = document.createElement('span');
  pin.className = 'sp-pin';
  pin.setAttribute('aria-hidden', 'true');
  const diamond = document.createElement('span');
  diamond.className = 'sp-diamond';
  pin.appendChild(diamond);

  const label = document.createElement('span');
  label.className = 'sp-label';
  const nameEl = document.createElement('span');
  nameEl.className = 'sp-name';
  nameEl.textContent = info.name;
  const stateEl = document.createElement('span');
  stateEl.className = 'sp-state';
  label.append(nameEl, stateEl);
  button.append(pin, label);

  button.addEventListener('click', (event) => {
    event.stopPropagation();
    useSandboxStore.getState().selectStrongpoint(info.id);
  });
  button.addEventListener('pointerdown', (event) => event.stopPropagation());
  button.addEventListener('keydown', (event) => {
    // 阻止全局空格/箭头热键劫持据点按钮的键盘激活。
    if (event.key === ' ' || event.key === 'Enter' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.stopPropagation();
    }
  });
  wrapper.appendChild(button);
  return { wrapper, button, nameEl, stateEl };
}

function setGeoJsonSource(
  map: maplibregl.Map,
  id: string,
  data: Feature<Geometry> | FeatureCollection<Geometry>,
): void {
  const source = map.getSource(id) as GeoJSONSource | undefined;
  source?.setData(data);
}

/**
 * 地图舞台：MapLibre 实例只创建一次、图层只创建一次，后续只更新 source 数据。
 * 几何与部署数值由 displayCursor（平滑光标）驱动，文本/据点状态由目标 cursor 驱动。
 */
export function MapStage() {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const strongHandlesRef = useRef<Map<string, StrongHandle> | null>(null);
  const unitHandlesRef = useRef<Map<string, UnitHandle> | null>(null);
  const focused = useSandboxStore(s => s.focused);
  const toggleFocus = useSandboxStore(s => s.toggleFocus);
  const welcome = useSandboxStore(s => s.welcome);
  const dismissWelcome = useSandboxStore(s => s.dismissWelcome);
  const openCompare = useSandboxStore(s => s.openCompare);
  const openGuide = useSandboxStore(s => s.openGuide);
  const openHistory = useSandboxStore(s => s.openHistory);
  const [relief, setRelief] = useState(true);
  const [failure, setFailure] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [mapReady, setMapReady] = useState(false);
  const formationHandlesRef = useRef<Map<string, FormationHandle> | null>(null);

  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    for(const id of ['relief-plate','regional-relief'])mapRef.current.setLayoutProperty(id,'visibility',relief ? 'visible' : 'none');
  },[relief,mapReady]);

  const cursor = useSandboxStore((state) => state.cursor);
  const displayCursor = useSandboxStore((state) => state.displayCursor);
  const playing = useSandboxStore((state) => state.playing);
  const layers = useSandboxStore((state) => state.layers);
  const selectedStrongpointId = useSandboxStore((state) => state.selectedStrongpointId);
  const selectedFormationId = useSandboxStore((state) => state.selectedFormationId);
  const formationUpdates = useLiveStore((state) => state.formationUpdates);
  const leftPanelOpen = useSandboxStore((state) => state.leftPanelOpen);
  const rightPanelOpen = useSandboxStore((state) => state.rightPanelOpen);
  const toggleLeftPanel = useSandboxStore((state) => state.toggleLeftPanel);
  const toggleRightPanel = useSandboxStore((state) => state.toggleRightPanel);
  const openPhase = useSandboxStore((state) => state.openPhase);
  const isMobile = useMediaQuery('(max-width: 767px)');

  const nearestIndex = asOfIndex(cursor);
  const snapshot = snapshots[nearestIndex];
  const dateIso = cursorToDate(cursor);
  const statusLabel = playing ? '推演中' : cursor >= SNAPSHOT_COUNT - 1 ? '已结束' : cursor > 0.001 ? '已暂停' : '已就绪';

  // 1) 初始化地图与所有只创建一次的 DOM Marker
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    const screen = window.matchMedia('(max-width: 767px)');
    const view = initialView(screen.matches);
    registerDemProtocol();

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container,
        style: buildMapStyle(),
        bounds: view.bounds,
        fitBoundsOptions: { padding: view.padding },
        minZoom: view.minZoom,
        maxZoom: 10.2,
        maxPitch: 65,
        maxBounds: [
          [12, 39.5],
          [53, 59],
        ],
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: true,
        touchPitch: false,
        keyboard: false,
        boxZoom: false,
        renderWorldCopies: false,
        fadeDuration: 0,
      });
    } catch (error) {
      console.warn('地图初始化失败', error);
      container.replaceChildren();
      container.classList.remove('maplibregl-map');
      setFailure(true);
      return;
    }
    mapRef.current = map;
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 85, unit: 'metric' }), 'bottom-right');
    (window as unknown as { __sandboxMap?: maplibregl.Map }).__sandboxMap = map;
    map.touchZoomRotate.disableRotation();

    let removeTowns: (()=>void)|undefined;
    let disposed = false;
    const baseLabelMarkers: maplibregl.Marker[] = [];
    const fallbackStrongMarkers: maplibregl.Marker[] = [];
    const fallbackUnitMarkers: maplibregl.Marker[] = [];
    const fallbackFormationMarkers: maplibregl.Marker[] = [];

    map.on('styleimagemissing', (event) => {
      if (event.id === 'contested-hatch' && !map.hasImage('contested-hatch')) {
        addContestedHatch(map);
      }
    });

    const updateZoomBucket = () => {
      const zoom = map.getZoom();
      const bucket = zoom < 4.95 ? 'far' : zoom < 5.85 ? 'mid' : 'near';
      if (stageRef.current && stageRef.current.dataset.zoomBucket !== bucket) {
        stageRef.current.dataset.zoomBucket = bucket;
      }
    };

    map.on('click', () => {
      const state = useSandboxStore.getState();
      if (state.selectedStrongpointId) state.selectStrongpoint(null);
      if (state.selectedFormationId) state.selectFormation(null);
    });
    map.on('zoom', updateZoomBucket);
    const resize = new ResizeObserver(() => {
      if (!disposed) map.resize();
    });
    resize.observe(container);
    const fitScreen = () => {
      const next = initialView(screen.matches);
      map.resize();
      map.setMinZoom(next.minZoom);
      map.fitBounds(next.bounds, { padding: next.padding, duration: 0, maxZoom: 9.2 });
    };
    screen.addEventListener('change', fitScreen);
    map.on('error', (event) => {
      // 地图资源错误不应让整个页面崩溃；控制台保留原始错误，便于排查本地底图是否缺失。
      console.error('[MapLibre]', event.error);
    });

    map.on('load', () => {
      if (disposed) return;
      if (!map.hasImage('contested-hatch')) addContestedHatch(map);

      // 基础地名
      for (const label of BASE_LABELS) {
        const element = document.createElement('span');
        element.className = `base-label base-label--${label.kind}`;
        element.textContent = label.text;
        if (label.title) element.title = label.title;
        const marker = new maplibregl.Marker({ element, anchor: 'center' })
          .setLngLat([label.lon, label.lat])
          .addTo(map);
        baseLabelMarkers.push(marker);
      }

      // 关键据点：为全部档案据点各建一个 Marker，按节点状态显示/隐藏。
      const strongHandles = new Map<string, StrongHandle>();
      for (const info of strongpointRegistry) {
        const { wrapper, button, nameEl, stateEl } = createStrongMarkerElement(info);
        const marker = new maplibregl.Marker({ element: wrapper, anchor: 'center' })
          .setLngLat([info.lon, info.lat])
          .addTo(map);
        strongHandles.set(info.id, { marker, wrapper, button, stateEl, nameEl });
      }
      strongHandlesRef.current = strongHandles;
      fallbackStrongMarkers.push(...Array.from(strongHandles.values()).map((handle) => handle.marker));

      // 部队部署标签：按 id 固定在示意后方地域，内容随 displayCursor 补间。
      const unitHandles = new Map<string, UnitHandle>();
      for (const unit of snapshots[0].units) {
        const anchor = UNIT_ANCHORS[unit.id];
        if (!anchor) continue;
        const wrapper = document.createElement('div');
        wrapper.className = 'unit-deploy-wrap';
        wrapper.style.display = 'none';
        wrapper.dataset.side = unit.side;
        wrapper.dataset.unit = unit.id;
        const chip = document.createElement('div');
        chip.className = 'unit-deploy';
        chip.setAttribute('aria-hidden', 'true');
        const pin = document.createElement('span');
        pin.className = 'unit-deploy__pin';
        const nameEl = document.createElement('span');
        nameEl.className = 'unit-deploy__name';
        const valueEl = document.createElement('span');
        valueEl.className = 'unit-deploy__value';
        const unitEl = document.createElement('span');
        unitEl.className = 'unit-deploy__unit';
        unitEl.textContent = '万';
        chip.append(pin, nameEl, valueEl, unitEl);
        wrapper.appendChild(chip);
        const marker = new maplibregl.Marker({ element: wrapper, anchor: 'center' })
          .setLngLat(anchor)
          .addTo(map);
        unitHandles.set(unit.id, { marker, wrapper, nameEl, valueEl });
      }
      unitHandlesRef.current = unitHandles;
      fallbackUnitMarkers.push(...Array.from(unitHandles.values()).map((handle) => handle.marker));

      // 军队番号牌：公开番号的代表性示例，固定使用示意后方锚点，点击打开完整部队档案。
      const formationHandles = new Map<string, FormationHandle>();
      for (const formation of FORMATIONS) {
        const wrapper = document.createElement('div');
        wrapper.className = 'formation-wrap';
        wrapper.style.display = 'none';
        wrapper.dataset.id = formation.id;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `formation-badge side-${formation.side.toLowerCase()}`;
        button.dataset.id = formation.id;
        button.dataset.side = formation.side;
        button.setAttribute('aria-pressed', 'false');
        const echelonEl = document.createElement('span');
        echelonEl.className = 'formation-badge__echelon';
        echelonEl.textContent = formation.echelonSymbol;
        const codeEl = document.createElement('span');
        codeEl.className = 'formation-badge__code';
        codeEl.textContent = formation.badge;
        const readoutEl = document.createElement('span');
        readoutEl.className = 'formation-badge__readout';
        button.append(echelonEl, codeEl, readoutEl);
        button.addEventListener('click', (event) => {
          event.stopPropagation();
          useSandboxStore.getState().selectFormation(formation.id);
        });
        button.addEventListener('pointerdown', (event) => event.stopPropagation());
        button.addEventListener('keydown', (event) => {
          if (event.key === ' ' || event.key === 'Enter' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.stopPropagation();
          }
        });
        wrapper.appendChild(button);
        const marker = new maplibregl.Marker({ element: wrapper, anchor: 'center' })
          .setLngLat(formation.anchor)
          .addTo(map);
        formationHandles.set(formation.id, { marker, wrapper, button, codeEl, echelonEl, readoutEl });
      }
      formationHandlesRef.current = formationHandles;
      fallbackFormationMarkers.push(...Array.from(formationHandles.values()).map((handle) => handle.marker));

      if(stageRef.current)removeTowns=addDetailTowns(map,stageRef.current);
      updateZoomBucket();
      setMapReady(true);
    });

    return () => {
      disposed = true;
      removeTowns?.();
      resize.disconnect();
      screen.removeEventListener('change', fitScreen);
      setMapReady(false);
      baseLabelMarkers.forEach((marker) => marker.remove());
      fallbackStrongMarkers.forEach((marker) => marker.remove());
      fallbackUnitMarkers.forEach((marker) => marker.remove());
      fallbackFormationMarkers.forEach((marker) => marker.remove());
      strongHandlesRef.current = null;
      unitHandlesRef.current = null;
      formationHandlesRef.current = null;
      mapRef.current = null;
      delete (window as unknown as { __sandboxMap?: maplibregl.Map }).__sandboxMap;
      map.remove();
    };
  }, [attempt]);

  const inCity = useSandboxStore(state => state.activeModal?.type === 'history');
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !inCity) return;
    map.stop();
    const camera = { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() };
    return () => { if (mapRef.current === map) map.jumpTo(camera); };
  }, [inCity]);

  // 镜头停止、图层切换或阶段变化时重新避让，不在拖动过程中反复测量布局。
  useEffect(() => {
    const map = mapRef.current;
    const stage = stageRef.current;
    if (!map || !mapReady || !stage) return;
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => arrangeLabels(stage));
    };
    schedule();
    map.on('moveend', schedule);
    map.on('resize', schedule);
    return () => {
      map.off('moveend', schedule);
      map.off('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, [mapReady, layers, nearestIndex, focused, welcome, selectedStrongpointId, selectedFormationId]);

  const frame = useMemo(() => {
    const c = clampCursor(displayCursor);
    return transitionFrame(snapshots[Math.floor(c)], snapshots[Math.ceil(c)], c % 1);
  }, [displayCursor]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (layers.zones) frame.zones.forEach((geometry,slot) => {
      setGeoJsonSource(map, `zone-${slot}`, {
        type: 'Feature', properties: { side: snapshots[0].controlZones[slot].side, slot }, geometry,
      });
    });
    if (layers.frontline) setGeoJsonSource(map, 'frontline', {
      type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: frame.line },
    });
  }, [frame, mapReady, layers.zones, layers.frontline]);

  // 3) 图层开关：只改 layout visibility，不删除/重建 source 或 layer。
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const visibility = (visible: boolean) => (visible ? 'visible' : 'none');
    for (const id of ZONE_LAYER_IDS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visibility(layers.zones));
    }
    for (const id of FRONTLINE_LAYER_IDS) {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, 'visibility', visibility(layers.frontline));
      }
    }
    for (const id of ARROW_LAYER_IDS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visibility(layers.arrows));
    }
    for (const id of ROAD_LAYER_IDS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visibility(layers.roads));
    }
    for (const id of RAIL_LAYER_IDS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visibility(layers.infrastructure));
    }
    for (const id of INFRA_LAYER_IDS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visibility(layers.infrastructure));
    }
    const stage = stageRef.current;
    if (stage) {
      stage.dataset.roads = String(layers.roads);
      stage.dataset.infrastructure = String(layers.infrastructure);
      stage.dataset.formations = String(layers.formations);
    }
  }, [
    layers.zones,
    layers.frontline,
    layers.arrows,
    layers.roads,
    layers.infrastructure,
    layers.formations,
    mapReady,
  ]);

  // 3b) 3D 地形：本地 DEM source + hillshade + 倾斜视角；关闭时恢复正俯视。
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const enabled = layers.terrain3d;
    for (const id of TERRAIN_LAYER_IDS) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', enabled ? 'visible' : 'none');
    }
    map.setTerrain(enabled ? { source: 'terrain-dem', exaggeration: 1.6 } : null);
    if (enabled) {
      if (!map.dragRotate.isEnabled()) map.dragRotate.enable();
      if (!map.touchPitch.isEnabled()) map.touchPitch.enable();
      map.touchZoomRotate.enableRotation();
      map.easeTo({ pitch: 42, bearing: -12, duration: 900 });
    } else {
      if (map.dragRotate.isEnabled()) map.dragRotate.disable();
      if (map.touchPitch.isEnabled()) map.touchPitch.disable();
      map.touchZoomRotate.disableRotation();
      if (map.getPitch() > 0.1 || Math.abs(map.getBearing()) > 0.1) {
        map.easeTo({ pitch: 0, bearing: 0, duration: 650 });
      }
    }
    if (stageRef.current) stageRef.current.dataset.terrain3d = String(enabled);
  }, [layers.terrain3d, mapReady]);

  // 3c) 军队番号牌：显示/隐藏、选中态与同步后的战备字段。
  useEffect(() => {
    const handles = formationHandlesRef.current;
    if (!handles || !mapReady) return;
    for (const [id, handle] of handles) {
      const formation = FORMATION_BY_ID.get(id);
      if (!formation || !layers.formations) {
        handle.wrapper.style.display = 'none';
        continue;
      }
      const live = formationUpdates[id];
      const readiness = live?.readiness ?? formation.readiness;
      const selected = selectedFormationId === id;
      handle.wrapper.style.display = '';
      handle.wrapper.style.zIndex = selected ? '14' : '9';
      handle.wrapper.classList.toggle('is-selected', selected);
      handle.wrapper.classList.toggle('has-live', Boolean(live));
      handle.button.className = `formation-badge side-${formation.side.toLowerCase()}${selected ? ' is-selected' : ''}`;
      handle.button.setAttribute('aria-pressed', selected ? 'true' : 'false');
      handle.button.setAttribute(
        'aria-label',
        `${formation.name}（${formation.badge}），${SIDE_META[formation.side].name}，${formation.echelon}，战备状态：${readiness}。点击查看部队详情`,
      );
      handle.button.title = `${formation.name} · ${formation.badge} · ${readiness}\n点击查看公开来源、坦克型号与估算数量`;
      handle.codeEl.textContent = formation.badge;
      handle.echelonEl.textContent = formation.echelonSymbol;
      handle.readoutEl.textContent = live?.liveNote ? '●' : '';
      handle.readoutEl.title = live?.liveNote ?? '';
    }
  }, [formationUpdates, layers.formations, mapReady, selectedFormationId]);

  // 5) 关键据点 Marker 的状态与可见性
  useEffect(() => {
    const handles = strongHandlesRef.current;
    if (!handles || !mapReady) return;
    for (const [id, handle] of handles) {
      const state = activeStrongpointState(dateIso, id);
      if (!state || !layers.strongpoints) {
        handle.wrapper.style.display = 'none';
        continue;
      }
      handle.wrapper.style.display = '';
      handle.wrapper.style.zIndex = selectedStrongpointId === id ? '8' : '5';
      const side = state.side ? SIDE_META[state.side].name : '城市档案';
      const status = state.status ? STATUS_META[state.status] : { label: '档案', long: '暂无据点状态' };
      handle.button.className = `sp-marker side-${state.side?.toLowerCase() ?? 'archive'} status-${state.status ?? 'unknown'}${
        selectedStrongpointId === id ? ' is-selected' : ''
      }`;
      handle.button.dataset.side = state.side ?? '';
      handle.button.dataset.status = state.status ?? 'unknown';
      handle.button.setAttribute('aria-pressed', selectedStrongpointId === id ? 'true' : 'false');
      handle.button.setAttribute(
        'aria-label',
        `${state.name}，${side}，${status.label}。点击查看据点详情`,
      );
      handle.nameEl.textContent = state.name;
      handle.stateEl.textContent = state.status === 'held' ? '' : status.label;
      handle.button.title = `${state.name} · ${side} · ${status.long}`;
    }
  }, [dateIso, mapReady, layers.strongpoints, selectedStrongpointId]);

  // 6) 进攻/反击箭头：按最近节点替换 GeoJSON，不重建 layer。
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const group = maneuvers[nearestIndex] ?? maneuvers[0];
    setGeoJsonSource(map, 'arrows', buildArrowFeatures(group?.arrows ?? []));
  }, [nearestIndex, mapReady]);

  // 7) 部队部署标签：数值随 displayCursor 平滑补间
  useEffect(() => {
    const handles = unitHandlesRef.current;
    if (!handles || !mapReady) return;
    if (!layers.deployment) {
      for (const handle of handles.values()) {
        if (handle.wrapper.style.display !== 'none') handle.wrapper.style.display = 'none';
      }
      return;
    }
    const units = unitsAtCursor(displayCursor);
    const byId = new Map(units.map((unit) => [unit.id, unit]));
    for (const [id, handle] of handles) {
      const unit = byId.get(id);
      if (!unit || !layers.deployment) {
        handle.wrapper.style.display = 'none';
        continue;
      }
      handle.wrapper.style.display = '';
      handle.wrapper.dataset.side = unit.side;
      handle.nameEl.textContent = UNIT_SHORT_NAMES[id] ?? unit.name;
      handle.valueEl.textContent = formatWan(unit.remaining);
      handle.wrapper.title = `${SIDE_META[unit.side].adjective} · ${unit.name}（${unit.branch}）\n示意部署 · 投入 ${formatWan(unit.committed)} 万 / 剩余 ${formatWan(unit.remaining)} 万 / 损耗 ${formatWan(unit.losses)} 万`;
    }
  }, [displayCursor, mapReady, layers.deployment]);

  // 8) 选中右侧档案卡覆盖范围内的据点时，轻轻平移地图，让菱形从卡片左侧露出。
  useEffect(() => {
    const map = mapRef.current;
    const stage = stageRef.current;
    if (!map || !mapReady || !stage || !selectedStrongpointId) return undefined;
    const point = activeStrongpointState(dateIso, selectedStrongpointId);
    if (!point) return undefined;
    let raf = 0;
    raf = requestAnimationFrame(() => {
      const card = stage.querySelector<HTMLElement>('.sp-card:not(.formation-card)');
      if (!card) return;
      const stageRect = stage.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const relativeLeft = cardRect.left - stageRect.left;
      // 仅处理右侧浮层卡片；手机端底部整宽卡片不强行平移，避免大幅跳动。
      if (cardRect.width > stageRect.width * 0.78 || relativeLeft < stageRect.width * 0.38) return;
      const screen = map.project([point.lon, point.lat]);
      const nearCard =
        screen.x > relativeLeft - 22 &&
        screen.x < cardRect.right - stageRect.left + 22 &&
        screen.y > cardRect.top - stageRect.top - 22 &&
        screen.y < cardRect.bottom - stageRect.top + 22;
      if (!nearCard) return;
      const targetX = Math.max(86, relativeLeft - 42);
      const shiftX = screen.x - targetX;
      if (shiftX > 4) map.panBy([shiftX, 0], { duration: 460 });
    });
    return () => cancelAnimationFrame(raf);
  }, [selectedStrongpointId, dateIso, mapReady]);

  // 8b) 番号牌被详情面板遮挡时做同样的轻量平移；选中番号不随时间光标变化。
  useEffect(() => {
    const map = mapRef.current;
    const stage = stageRef.current;
    if (!map || !mapReady || !stage || !selectedFormationId || !layers.formations) return undefined;
    const formation = FORMATION_BY_ID.get(selectedFormationId);
    if (!formation) return undefined;
    let raf = 0;
    raf = requestAnimationFrame(() => {
      const card = stage.querySelector<HTMLElement>('.formation-card');
      if (!card) return;
      const stageRect = stage.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      const relativeLeft = cardRect.left - stageRect.left;
      if (cardRect.width > stageRect.width * 0.78 || relativeLeft < stageRect.width * 0.38) return;
      const screen = map.project(formation.anchor);
      const nearCard =
        screen.x > relativeLeft - 22 &&
        screen.x < cardRect.right - stageRect.left + 22 &&
        screen.y > cardRect.top - stageRect.top - 22 &&
        screen.y < cardRect.bottom - stageRect.top + 22;
      if (!nearCard) return;
      const targetX = Math.max(92, relativeLeft - 52);
      const shiftX = screen.x - targetX;
      if (shiftX > 4) map.panBy([shiftX, 0], { duration: 460 });
    });
    return () => cancelAnimationFrame(raf);
  }, [selectedFormationId, mapReady, layers.formations]);

  const resetView = () => {
    const map = mapRef.current;
    if (!map) return;
    const terrainOn = useSandboxStore.getState().layers.terrain3d;
    const view = initialView(isMobile);
    map.fitBounds(view.bounds, { padding: view.padding, duration: terrainOn ? 0 : 650 });
    if (terrainOn) map.easeTo({ pitch: 42, bearing: -12, duration: 650 });
  };

  return (
    <section
      ref={stageRef}
      className={failure ? "map-stage map-failed" : "map-stage"}
      data-zoom-bucket="mid"
      aria-label="俄乌战争态势交互式沙盘地图"
    >
      <div key={attempt} ref={containerRef} className="map-canvas" />
      {!mapReady && <div className="map-message" role="status">
        {failure ? <>
          <b>地图无法启动</b>
          <span>请检查浏览器 WebGL 或硬件加速设置。时间轴、事件与数据面板仍可使用。</span>
          <button className="btn btn--ghost" onClick={() => { setFailure(false); setAttempt(v => v + 1); }}>重试加载</button>
        </> : '正在加载本地地图…'}
      </div>}
      <div className="map-vignette" aria-hidden="true" />
      <div className="map-overlays">
        <div className="phase-hud">
          <div className="phase-hud__top">
            <time className="phase-hud__date" dateTime={dateIso}>
              {formatDateDot(dateIso)}
            </time>
            <span className="phase-step" title="截至浏览日的关键节点">{pad2(nearestIndex + 1)} / {SNAPSHOT_COUNT}</span>
            <span className={`phase-hud__status ${playing ? 'is-live' : ''}`.trim()}>
              <i aria-hidden="true" />
              {statusLabel}
            </span>
          </div>
          <h2>{snapshot.phase}</h2>
          {frame.fallback && (layers.zones || layers.frontline) && <small>示意过渡 · 部分轮廓沿用前一节点</small>}
          <div className="phase-buttons">
            <button type="button" className="phase-hud__btn" onClick={openPhase}>
              阶段档案 <ArrowUpRight size={14} aria-hidden="true" />
            </button>
            <button type="button" className="phase-compare" onClick={openCompare} aria-label="节点对比">
              <Columns2 size={13} />节点对比
            </button>
          </div>
          <button className="city-shortcut" onClick={()=>openHistory()}>城市沙盘 · 4 场战役 <ArrowUpRight size={12}/></button>
          {welcome && <div className="welcome-note">
            <button onClick={openGuide} aria-label="查看操作引导">操作引导</button>
            <span>拖动时间轴查看示意数据</span>
            <button className="welcome-enter" onClick={dismissWelcome}>进入沙盘</button>
          </div>}
        </div>

        <div className="map-drawer-toggles">
          <button
            type="button"
            className={`map-chip-btn ${leftPanelOpen ? 'is-active' : ''}`.trim()}
            aria-pressed={leftPanelOpen}
            aria-label={leftPanelOpen ? '关闭图层面板' : '打开图层面板'}
            onClick={toggleLeftPanel}
          >
            <Layers size={14} strokeWidth={1.8} aria-hidden="true" />
            图层
          </button>
          {!isMobile ? (
            <button
              type="button"
              className={`map-chip-btn ${rightPanelOpen ? 'is-active' : ''}`.trim()}
              aria-pressed={rightPanelOpen}
              aria-label={rightPanelOpen ? '关闭兵力数据面板' : '打开兵力数据面板'}
              onClick={toggleRightPanel}
            >
              <BarChart3 size={14} strokeWidth={1.8} aria-hidden="true" />
              数据
            </button>
          ) : null}
        </div>

        <button type="button" className="focus-control map-chip-btn" onClick={toggleFocus}
          aria-label={focused ? '退出专注视图' : '专注视图'} title={focused ? '退出专注视图 (Esc)' : '专注视图 (F)'}>
          {focused ? <Minimize size={17} /> : <Maximize size={17} />}
          <span>{focused ? '退出专注' : '专注视图'}</span>
        </button>
        <button className="atlas-relief map-chip-btn" type="button" aria-label="地形晕渲" title="切换地形晕渲与平面底图" aria-pressed={relief} onClick={()=>setRelief(v=>!v)}>
          <MountainSnow size={16} /><span>{relief ? '晕渲底图' : '平面底图'}</span>
        </button>
        {mapReady && mapRef.current && <>
          <TerrainTools map={mapRef.current}/>
          {!inCity && <CityGate map={mapRef.current} targets={portals} date={dateIso} enter={openHistory}/>}
        </>}
        <MapLegend />
        <p className="map-attribution" aria-hidden="true">
          {MAP_ATTRIBUTION} / GeoNames
        </p>

        <div className="map-controls" role="group" aria-label="地图缩放与视角">
          <button
            type="button"
            className="map-control-btn tip tip--left"
            data-tip="放大地图"
            aria-label="放大地图"
            onClick={() => mapRef.current?.zoomIn({ duration: 260 })}
          >
            <Plus size={17} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <span className="map-controls__divider" aria-hidden="true" />
          <button
            type="button"
            className="map-control-btn tip tip--left"
            data-tip="缩小地图"
            aria-label="缩小地图"
            onClick={() => mapRef.current?.zoomOut({ duration: 260 })}
          >
            <Minus size={17} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <span className="map-controls__divider" aria-hidden="true" />
          <button
            type="button"
            className="map-control-btn tip tip--left"
            data-tip="复位到初始视角"
            aria-label="复位到初始视角"
            onClick={resetView}
          >
            <LocateFixed size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <StrongpointCard />
        <FormationCard />
      </div>
    </section>
  );
}
