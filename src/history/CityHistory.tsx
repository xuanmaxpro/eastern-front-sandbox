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
import { chapters, sites, sources, type Site } from './chapters';

function camera(index: number, map: maplibregl.Map, tilt: boolean) {
  const [lon, lat, zoom, bearing] = chapters[index].camera;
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

export default function CityHistory() {
  const close = useSandboxStore((s) => s.closeModal);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [tilt, setTilt] = useState(true);
  const [blocks, setBlocks] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [map, setMap] = useState<maplibregl.Map>();
  const host = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLElement>(null);
  const text = useRef<HTMLElement>(null);
  const chapter = chapters[index];
  const last = chapters.length - 1;
  const motion = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 850;

  function seek(i: number) {
    setPlaying(false);
    setIndex(Math.min(last, Math.max(0, i)));
  }
  function play() {
    if (!playing && index === last) setIndex(0);
    setPlaying(!playing);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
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
    if (!playing || !map) return;
    if (index === last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setIndex((i) => Math.min(i + 1, last)), 11500);
    return () => clearTimeout(timer);
  }, [playing, index, map, last]);
  useEffect(() => {
    const el = host.current!;
    registerDemProtocol();
    let instance: maplibregl.Map;
    try {
      instance = new maplibregl.Map({
        container: el,
        style: cityStyle(),
        attributionControl: false,
        keyboard: false,
        renderWorldCopies: false,
        center: [37.57, 47.105],
        zoom: 11.6,
        minZoom: 10.4,
        maxZoom: 15.5,
        maxPitch: 65,
        maxBounds: [
          [37.31, 46.965],
          [37.85, 47.25],
        ],
        fadeDuration: 0,
      });
    } catch {
      setFailed(true);
      return;
    }
    instance.addControl(new maplibregl.ScaleControl({ maxWidth: 90 }), 'bottom-left');
    instance.on('error', () => setFailed(true));
    instance.on('load', () => setMap(instance));
    instance.on('dragstart', () => setPlaying(false));
    const resize = new ResizeObserver(() => instance.resize());
    resize.observe(el);
    return () => {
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
    map.setTerrain(tilt ? { source: 'ground', exaggeration: 2 } : null);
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
    if (!map) return;
    map.setLayoutProperty('blocks', 'visibility', blocks ? 'visible' : 'none');
    map.setPaintProperty('blocks', 'fill-extrusion-height', tilt ? ['get', 'h'] : 0);
  }, [map, tilt, blocks]);
  useEffect(() => {
    if (!map) return;
    map.easeTo({ ...camera(index, map, tilt), duration: motion });
    for (const layer of ['chapter-zone', 'chapter-border']) {
      map.setFilter(
        layer,
        chapter.where === 'illich' ? ['in', 'site', 'plant', 'illich'] : ['==', 'site', chapter.where],
      );
    }
    const markers = (Object.keys(sites) as Site[]).map((key) => {
      const site = sites[key];
      const el = document.createElement('div');
      const active = key === chapter.where;
      el.className = 'history-pin ' + key + (active ? ' selected' : '');
      el.textContent = site.name;
      return { active, marker: new maplibregl.Marker({ element: el }).setLngLat(site.coord).addTo(map) };
    });
    function layout() {
      const boxes: DOMRect[] = [];
      const viewport = map!.getContainer().getBoundingClientRect();
      for (const item of markers.slice().sort((a, b) => Number(b.active) - Number(a.active))) {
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
  }, [map, index, tilt, motion, chapter]);

  return (
    <Modal labelledBy="history-title" className="city-history" onClose={close}>
      <header className="history-head">
        <Factory size={22} />
        <div>
          <small>城市战史　/　马里乌波尔　·　2022</small>
          <h2 id="history-title">亚速钢铁厂围困</h2>
        </div>
        <button className="btn btn--ghost" aria-label="关闭城市战史" data-autofocus onClick={close}>
          返回沙盘
          <X size={16} />
        </button>
      </header>
      <div className="history-body">
        <div className="history-map">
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
                map?.easeTo({ ...camera(0, map, tilt), duration: motion });
              }}
            >
              全城
            </button>
            <button
              onClick={() => {
                setPlaying(false);
                map?.easeTo({ ...camera(3, map, tilt), duration: motion });
              }}
            >
              钢铁厂
            </button>
            <button aria-pressed={tilt} onClick={() => setTilt(!tilt)}>
              3D 地形
            </button>
            <button aria-pressed={blocks} onClick={() => setBlocks(!blocks)}>
              建筑
            </button>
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
              onClick={() => map?.easeTo({ ...camera(index, map, tilt), duration: motion })}
            >
              <LocateFixed size={16} />
            </button>
          </div>
          <div className="history-credit">
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              © OpenStreetMap 贡献者
            </a>{' '}
            · 2022.01 / Mapzen
          </div>
        </div>
        <article ref={text} className="history-article">
          <div className="history-meta">
            <time>2022.{chapter.date}</time>
            <span>{chapter.kind}</span>
          </div>
          <h3 aria-live="polite">{chapter.title}</h3>
          <p>{chapter.body}</p>
          <div className="history-context">
            <b>{sites[chapter.where].name}　/　读图</b>
            <p>{chapter.context}</p>
          </div>
          <div className="history-sources">
            {chapter.refs.map((ref) => (
              <a key={ref} href={sources[ref][1]} target="_blank" rel="noreferrer">
                {sources[ref][0]}
                <ArrowUpRight size={14} />
              </a>
            ))}
          </div>
          <div className="history-key">
            <span>工业用地</span>
            <span>主要道路</span>
            <span>水域</span>
          </div>
          <small>
            底图为战前地貌，金色标记表示关注地点，亮色边界为相关工业用地。厂房及大型建筑按示意高度显示，未复原战损或战时控制线。3D
            高程放大 2 倍。
          </small>
        </article>
      </div>
      <footer className="history-footer">
        <div>
          <button aria-label="上一章" disabled={!index} className="icon-btn" onClick={() => seek(index - 1)}>
            <ChevronLeft size={16} />
          </button>
          <button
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
            <button key={c.date} aria-current={index === i ? 'step' : undefined} onClick={() => seek(i)}>
              <time>{c.date}</time>
              {c.label}
            </button>
          ))}
        </nav>
      </footer>
    </Modal>
  );
}
