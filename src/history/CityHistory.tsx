import { useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Factory,
  LocateFixed,
  Minus,
  Pause,
  Play,
  Plus,
  X,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { useSandboxStore } from '../store/useSandboxStore';
import { registerDemProtocol } from '../map/terrainProtocol';
import { cityStyle } from './cityStyle';
import { scenes, type Scene } from './scenes';
import { worldStyle } from '../campaign/WorldMap';
import type { Entry } from './portals';

function camera(view: Scene['overview'], map: maplibregl.Map, tilt: boolean) {
  const [lon, lat, zoom, bearing] = view;
  const size = map.getContainer();
  const adjustment = Math.max(
    -1.15,
    Math.min(0.4, Math.log2(Math.min(size.clientWidth / 850, size.clientHeight / 610))),
  );
  return {
    center: [lon, lat] as [number, number],
    zoom: zoom + adjustment,
    pitch: tilt ? 48 : 0,
    bearing: tilt ? bearing : 0,
  };
}

export default function CityHistory({
  entry,
  list = scenes,
  exit,
  change,
}: {
  entry: Entry;
  list?: Scene[];
  exit?: () => void;
  change?: (e: Entry) => void;
}) {
  const storeClose = useSandboxStore((s) => s.closeModal);
  const close = exit ?? storeClose;
  const scene = list.find((c) => c.id === entry.id) ?? list[0];
  const chapters = scene.frames;
  const [browseDay, setBrowseDay] = useState(entry.date?.slice(0, 10));
  const [index, setIndex] = useState(() => Math.max(0,
    chapters.filter(c => c.date <= (browseDay ?? chapters[0].date)).length - 1));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [locked, setLocked] = useState(false);
  const [events, setEvents] = useState(true);
  const [focus, setFocus] = useState<string>();
  const [detail, setDetail] = useState(false);
  const [tilt, setTilt] = useState(Boolean(scene.map || scene.geography));
  const [leaving, setLeaving] = useState(false);
  const marksRef = useRef(chapters[index].marks);
  marksRef.current = chapters[index].marks;
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(close, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 300);
    return () => clearTimeout(timer);
  }, [leaving, close]);
  const entered = useRef(false);
  const [ready, setReady] = useState(false);
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setDelayed(true), 1200);
    return () => clearTimeout(timer);
  }, [ready]);
  const [blocks, setBlocks] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [map, setMap] = useState<maplibregl.Map>();
  const host = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLElement>(null);
  const text = useRef<HTMLElement>(null);
  const chapter = chapters[index];
  const sites = chapter.marks;
  const last = chapters.length - 1;
  const inspect = (key: string) => {
    setPlaying(false);
    setFocus(key);
    setDetail(true);
    text.current?.scrollTo(0, 0);
    if (map) map.easeTo({ center: sites[key].coord, zoom: Math.max(13.6, map.getZoom()), duration: motion });
  };
  function switchScene(id: string) {
    const next = { id, date: browseDay ?? chapter.date };
    if (change) change(next);
    else useSandboxStore.getState().openHistory(next);
  }
  const motion = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 850;

  function seek(i: number) {
    setBrowseDay(undefined);
    setPlaying(false);
    setFocus(undefined);
    setDetail(false);
    setIndex(Math.min(last, Math.max(0, i)));
  }
  function play() {
    if (!last) return;
    setBrowseDay(undefined);
    setFocus(undefined);
    setDetail(false);
    if (!playing && index === last) setIndex(0);
    setPlaying(!playing);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        (e.target as HTMLElement)?.closest?.('select,input,textarea,[contenteditable]') ||
        e.isComposing ||
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey
      )
        return;
      if (e.key === 'ArrowLeft') seek(index - 1);
      else if (e.key === 'ArrowRight') seek(index + 1);
      else if (e.code === 'Space' && !(e.target as HTMLElement).closest('button,a')) play();
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  useEffect(() => {
    if (!playing) return;
    if (index === last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setIndex((i) => Math.min(i + 1, last)), 8200 / speed);
    return () => clearTimeout(timer);
  }, [playing, index, speed, last]);
  useEffect(() => {
    const el = host.current!;
    registerDemProtocol();
    let instance: maplibregl.Map;
    try {
      instance = new maplibregl.Map({
        container: el,
        style: scene.map ? cityStyle(scene.map) : worldStyle(),
        attributionControl: false,
        keyboard: false,
        renderWorldCopies: false,
        center: entry.anchor ?? [scene.overview[0], scene.overview[1]],
        zoom: entry.viaZoom ? 9.45 : scene.overview[2],
        minZoom: scene.map ? 9.4 : 5,
        maxZoom: 15.8,
        maxPitch: 65,
        maxBounds: scene.bounds,
        fadeDuration: 0,
      });
    } catch {
      setFailed(true);
      return;
    }
    instance.addControl(new maplibregl.ScaleControl({ maxWidth: 90 }), 'bottom-left');
    let disposed = false;
    instance.on('error', () => { if (!disposed) setFailed(true); });
    instance.on('load', () => {
      if (disposed) return;
      if (scene.geography) {
        instance.addSource('local-base', { type: 'geojson', data: scene.geography });
        instance.addLayer(
          {
            id: 'local-fill',
            source: 'local-base',
            type: 'fill',
            filter: ['in', 'kind', 'water', 'park'],
            paint: { 'fill-color': ['match', ['get', 'kind'], 'water', '#0b2c3b', '#426751'] },
          },
          'areas',
        );
        instance.addLayer(
          {
            id: 'local-street',
            source: 'local-base',
            type: 'line',
            filter: ['==', 'kind', 'street'],
            paint: { 'line-color': '#e4d6a6', 'line-width': 2 },
          },
          'areas',
        );
        instance.addLayer(
          {
            id: 'blocks',
            source: 'local-base',
            type: 'fill-extrusion',
            filter: ['==', 'kind', 'building'],
            paint: { 'fill-extrusion-color': '#b7b5a1', 'fill-extrusion-height': ['coalesce', ['get', 'height'], 16] },
          },
          'areas',
        );
      }
      instance.addSource('stage-events', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      for (const [id, radius, opacity, blur] of [
        ['glow', 100, 0.38, 0.65],
        ['ring', 43, 0.09, 0.02],
      ] as const) {
        instance.addLayer({
          id,
          type: 'circle',
          source: 'stage-events',
          paint: {
            'circle-color': ['get', 'color'],
            'circle-radius': [
              'interpolate',
              ['linear'],
              ['zoom'],
              9,
              radius * 0.45,
              13,
              radius,
              16,
              radius * 1.55,
            ],
            'circle-opacity': opacity,
            'circle-blur': blur,
            'circle-pitch-alignment': 'map',
            'circle-stroke-color': ['get', 'color'],
            'circle-stroke-width': id === 'ring' ? 1.5 : 0,
            'circle-stroke-opacity': 0.86,
          },
        });
      }
      setMap(instance);
      setReady(true);
    });
    // MapLibre clamps the minimum zoom when the viewport is wider than the city bounds.
    // Derive the boundary from the live canvas size, including after rotating a phone.
    const threshold = () => {
      if (!scene.bounds) return 8.5;
      const [sw,ne]=scene.bounds.map(p=>maplibregl.MercatorCoordinate.fromLngLat(p));
      return Math.max(10.05, Math.log2(Math.max(el.clientWidth/(ne.x-sw.x),el.clientHeight/(sw.y-ne.y))/512)+.15);
    };
    let exiting=false;
    const zoomOut = () => {
      if(exiting)return;
      exiting=true;
      setLeaving(true);
      if (entry.anchor)
        instance.easeTo({ zoom: 9.4, center: entry.anchor, pitch: 0, duration: motion ? 285 : 0 });
    };
    let zoomStart = instance.getZoom();
    const wheel = (e: WheelEvent) => {
      if (e.deltaY <= 0) return;
      if (instance.getZoom() <= threshold() + 0.1) {
        e.preventDefault();
        e.stopPropagation();
        zoomOut();
      }
    };
    el.addEventListener('wheel', wheel, { capture: true, passive: false });
    instance.on('zoomend', (e) => {
      if (
        instance.getZoom() <= threshold() &&
        e.originalEvent &&
        instance.getZoom() < zoomStart &&
        (e.originalEvent.type === 'touchend' || (e.originalEvent as WheelEvent).deltaY > 0)
      )
        zoomOut();
      else if (e.originalEvent) {
        const closeUp = instance.getZoom() >= 13.45;
        setDetail(closeUp);
        const mid = instance.project(instance.getCenter());
        const nearest = Object.entries(marksRef.current)
          .map(([key, m]) => ({ key, d: mid.dist(instance.project(m.coord)) }))
          .sort((a, b) => a.d - b.d)[0];
        setFocus(closeUp && nearest?.d < 140 ? nearest.key : undefined);
      }
    });
    instance.on('dragstart', () => setPlaying(false));
    instance.on('zoomstart', (e) => {
      zoomStart = instance.getZoom();
      if (e.originalEvent) setPlaying(false);
    });
    const resize = new ResizeObserver(() => instance.resize());
    resize.observe(el);
    return () => {
      disposed = true;
      el.removeEventListener('wheel', wheel, true);
      resize.disconnect();
      instance.remove();
    };
  }, [attempt]);
  useEffect(() => {
    rail.current?.children[index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (text.current) text.current.scrollTop = 0;
  }, [index]);
  useEffect(() => {
    if (!map) return;
    if (scene.map) map.setTerrain(tilt ? { source: 'ground', exaggeration: 2 } : null);
    if (tilt) {
      map.dragRotate.enable();
      map.touchZoomRotate.enableRotation();
      map.touchPitch.enable();
    } else {
      map.dragRotate.disable();
      map.touchZoomRotate.disableRotation();
      map.touchPitch.disable();
    }
  }, [map, tilt]);
  useEffect(() => {
    if (!map || !(scene.map || scene.geography)) return;
    map.setLayoutProperty('blocks', 'visibility', blocks ? 'visible' : 'none');
    if (scene.map) map.setLayoutProperty('block', 'visibility', blocks ? 'visible' : 'none');
    map.setPaintProperty('blocks', 'fill-extrusion-height', tilt ? (scene.map ? ['get', 'h'] : ['coalesce', ['get', 'height'], 16]) : 0);
  }, [map, tilt, blocks]);
  useEffect(() => {
    if (!map) return;
    if (!entered.current || !locked) {
      const opening = !entered.current && entry.viaZoom && entry.anchor;
      const target = opening
        ? ([opening[0], opening[1], Math.max(11.75, scene.overview[2]), 0] as Scene['overview'])
        : chapter.camera;
      map.easeTo({ ...camera(target, map, tilt), duration: motion });
    } else if (!map.isMoving()&&((!tilt&&map.getPitch()>0)||(tilt&&map.getPitch()===0))) map.easeTo({ pitch: tilt ? 48 : 0, duration: motion });
    entered.current = true;
  }, [map, index, chapter, motion, tilt]);
  useEffect(() => {
    if (!map) return;
    if (scene.map)
      for (const layer of ['chapter-zone', 'chapter-border']) {
        map.setFilter(
          layer,
          !events
            ? ['==', 'site', 'none']
            : chapter.where === 'illich'
              ? ['in', 'site', 'plant', 'illich']
              : ['==', 'site', chapter.where],
        );
      }
    if (chapter.areas)
      (map.getSource('frames') as maplibregl.GeoJSONSource).setData(
        events ? chapter.areas : { type: 'FeatureCollection', features: [] },
      );
    (map.getSource('stage-events') as maplibregl.GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: events
        ? Object.values(sites)
            .filter((m) => m.color)
            .map((m) => ({
              type: 'Feature',
              geometry: { type: 'Point', coordinates: m.coord },
              properties: { color: m.color },
            }))
        : [],
    });
    const markers = Object.entries(sites).map(([key, site]) => {
      const el = document.createElement('button');
      const active = key === chapter.where;
      el.className = 'history-pin ' + key + (active ? ' selected' : '');
      el.textContent = site.name;
      el.type = 'button';
      el.title = '查看地点 · ' + site.name;
      if (events && site.color) {
        el.style.setProperty('--spot', site.color);
        el.classList.add('tinted');
        if (site.status) {
          const badge = document.createElement('em');
          badge.textContent = site.status;
          el.append(badge);
        }
      }
      el.onclick = () => inspect(key);
      return { active, priority:active?2:site.color?1:0, marker: new maplibregl.Marker({ element: el,opacityWhenCovered:'0.93' }).setLngLat(site.coord).addTo(map) };
    });
    function layout() {
      const boxes: DOMRect[] = [];
      const viewport = map!.getContainer().getBoundingClientRect();
      for (const item of markers.slice().sort((a, b) => b.priority - a.priority)) {
        const node = item.marker.getElement();
        const box = node.getBoundingClientRect();
        const hidden =
          box.left < viewport.left ||
          box.right > viewport.right ||
          box.top < viewport.top + 53 ||
          box.bottom > viewport.bottom - 35 ||
          boxes.some(
            (b) =>
              b.left < box.right + 8 &&
              b.right > box.left - 8 &&
              b.top < box.bottom + 7 &&
              b.bottom > box.top - 7,
          );
        node.style.visibility = hidden ? 'hidden' : 'visible';
        if (!hidden) boxes.push(box);
      }
    }
    let raf = requestAnimationFrame(layout);
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(layout);
    };
    map.on('moveend', schedule);
    map.on('idle', schedule);
    return () => {
      cancelAnimationFrame(raf);
      map.off('moveend', schedule);
      map.off('idle', schedule);
      markers.forEach((p) => p.marker.remove());
    };
  }, [map, index, tilt, motion, chapter, events]);

  return (
    <Modal
      labelledBy="history-title"
      className={
        'city-history' +
        (leaving ? ' is-leaving' : '') +
        (entry.viaZoom && !ready && !failed && !delayed ? ' is-loading' : '')
      }
      onClose={close}
    >
      <header className="history-head">
        <Factory size={22} />
        <div>
          <small>
            战役全图　/　{scene.name}　/　{detail ? '事件近景' : '城市沙盘'}
          </small>
          <h2 id="history-title">{scene.title}</h2>
        </div>
        <select
          className="scene-switch"
          aria-label="切换城市战役"
          value={scene.id}
          onChange={(e) => switchScene(e.target.value)}
        >
          {list.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button className="btn btn--ghost" aria-label="关闭城市战史" data-autofocus onClick={close}>
          返回沙盘
          <X size={16} />
        </button>
      </header>
      <div className="history-body">
        <div className="history-map" data-ready={ready} data-scene={scene.id}>
          <div key={attempt} className="map-canvas" ref={host} />
          <div className="map-vignette" />
          {(!map || failed) && (
            <div className="map-message" role="status">
              {failed ? (
                <>
                  <b>城市底图暂未载入，可继续阅读史料</b>
                  <button
                    className="btn btn--ghost"
                    onClick={() => {
                      setMap(undefined);
                      setReady(false);
                      entered.current = false;
                      setFailed(false);
                      setAttempt((n) => n + 1);
                    }}
                  >
                    重试
                  </button>
                </>
              ) : (
                '正在加载战前城市底图…'
              )}
            </div>
          )}
          <div className="history-views">
            <button
              onClick={() => {
                setPlaying(false);
                setFocus(undefined);
                setDetail(false);
                map?.easeTo({ ...camera(scene.overview, map, tilt), duration: motion });
              }}
            >
              全城
            </button>
            <button
              aria-pressed={detail}
              onClick={() => inspect(scene.id === 'azovstal' ? 'plant' : chapter.where)}
            >
              {scene.id === 'azovstal' ? '钢铁厂' : '事件近景'}
            </button>
            {(scene.map || scene.geography) && (
              <button aria-pressed={tilt} onClick={() => setTilt(!tilt)}>
                {scene.map ? '3D 地形' : '3D 视角'}
              </button>
            )}
            {(scene.map || scene.geography) && (
              <button aria-pressed={blocks} onClick={() => setBlocks(!blocks)}>
                建筑
              </button>
            )}
            <button aria-pressed={events} onClick={() => setEvents(!events)}>
              态势
            </button>
          </div>
          <div className="scene-stamp">
            <time>{chapter.date.replaceAll('-', '.')}</time>　{chapter.label}
          </div>
          <div className="map-controls">
            <button className="map-control-btn" aria-label="放大城市" onClick={() => map?.zoomIn()}>
              <Plus size={17} />
            </button>
            <button className="map-control-btn" aria-label="缩小城市" onClick={() => map?.zoomOut()}>
              <Minus size={17} />
            </button>
            <button
              className="map-control-btn"
              aria-label="复位本章镜头"
              onClick={() => {
                setFocus(undefined);
                setDetail(false);
                map?.easeTo({ ...camera(chapter.camera, map, tilt), duration: motion });
              }}
            >
              <LocateFixed size={16} />
            </button>
          </div>
          <div className="history-credit">
            {scene.map && <a href={'./lab/?layer=buildings&site='+scene.map+'&date='+(browseDay??chapter.date)}
              target="_blank" rel="noreferrer" onClick={()=>setPlaying(false)}>三维建筑 ↗　</a>}
            {scene.map && <a href={'./lab/?atlas=1&site='+scene.map+'&date='+(browseDay??chapter.date)}
              target="_blank" rel="noreferrer" onClick={()=>setPlaying(false)}>卫星参考 ↗　</a>}
            {!scene.map ? (
              'Natural Earth / Mapzen'
            ) : (
              <>
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                  © OpenStreetMap 贡献者
                </a>{' '}
                · 2022.01 / Mapzen
              </>
            )}
          </div>
        </div>
        <article ref={text} className="history-article">
          <div className="history-meta">
            <time>{chapter.date.replaceAll('-', '.')}</time>
            <span>{chapter.kind}</span>
          </div>
          {browseDay && browseDay !== chapter.date && (
            <div className="chapter-day">
              浏览日 {browseDay} · {browseDay < chapters[0].date || browseDay > chapters[last].date
                ? '超出档案范围，以下为最近章节' : '以下为当时最近的记录'}
              <button className="text-link" onClick={() => seek(index)}>跳至 {chapter.date}</button>
            </div>
          )}
          <h3 aria-live="polite">{chapter.title}</h3>
          <div className="scene-places">
            {Object.entries(sites)
              .filter(([k, v]) => v.color || k === focus)
              .map(([k, v]) => (
                <button key={k} aria-pressed={focus === k} onClick={() => inspect(k)}>
                  <i style={{ background: v.color }} />
                  {v.name} · {v.status || '查看地点'}
                </button>
              ))}
          </div>
          {focus && sites[focus] && (
            <div className="scene-lens">
              <b>事件近景　{sites[focus].name}</b>
              <p>
                {sites[focus].status || '地理参照'} · {chapter.date}
              </p>
              {chapters.map(
                (c, j) =>
                  c.marks[focus]?.color && (
                    <button key={j} aria-pressed={index === j} onClick={() => seek(j)}>
                      {c.date.slice(5)} {c.label}
                    </button>
                  ),
              )}
            </div>
          )}
          <p>{chapter.body}</p>
          <div className="history-context">
            <b>{sites[chapter.where].name}　/　读图</b>
            <p>{chapter.context}</p>
          </div>
          <div className="history-sources">
            {chapter.refs.map(([name, url]) => (
              <a key={url} href={url} target="_blank" rel="noreferrer">
                {name}
                <ArrowUpRight size={14} />
              </a>
            ))}
          </div>
          {scene.map && (
            <div className="history-key">
              <span>工业用地</span>
              <span>主要道路</span>
              <span>水域</span>
            </div>
          )}
          <small>
            {scene.map ? '战前底图，楼高示意。高程放大 2 倍。' : '区域与界线来自战役包。'}
            {scene.auto ? '依据主时间轴生成地点视图。' : '光圈仅标出事件所在地点，不代表实际控制边界。'}{' '}
            点击地名进入近景，持续缩小返回全图。
          </small>
        </article>
      </div>
      <div className="scene-track">
        <button aria-pressed={!locked} onClick={() => setLocked(!locked)}>
          {locked ? '固定视角' : '镜头跟随'}
        </button>
        <input
          aria-label="城市时间轴"
          type="range"
          min={0}
          max={last}
          step={1}
          disabled={!last}
          value={index}
          onChange={(e) => seek(+e.target.value)}
          style={{
            background: 'linear-gradient(to right,#edc487 ' + (100 * index) / (last || 1) + '%,#36494f 0)',
          }}
        />
        <select aria-label="回放速度" value={speed} onChange={(e) => setSpeed(+e.target.value)}>
          {[0.5, 1, 2, 4].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
      </div>
      <footer className="history-footer">
        <div>
          <button aria-label="上一章" disabled={!index} className="icon-btn" onClick={() => seek(index - 1)}>
            <ChevronLeft size={16} />
          </button>
          <button
            disabled={!last}
            aria-label={playing ? '暂停战史' : '播放战史'}
            className="icon-btn atlas-gold"
            onClick={play}
          >
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <button
            aria-label="下一章"
            disabled={index === last}
            className="icon-btn"
            onClick={() => seek(index + 1)}
          >
            <ChevronRight size={16} />
          </button>
          <small>
            {index + 1} / {chapters.length}
          </small>
        </div>
        <nav ref={rail} aria-label="城市战史时间轴">
          {chapters.map((c, i) => (
            <button key={i} aria-current={index === i ? 'step' : undefined} onClick={() => seek(i)}>
              <time>{c.date.slice(5).replace('-', '.')}</time>
              {c.label}
            </button>
          ))}
        </nav>
      </footer>
    </Modal>
  );
}
