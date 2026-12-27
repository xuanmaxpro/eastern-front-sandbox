import { useEffect, useState } from 'react';
import type { Map as MapLibre } from 'maplibre-gl';
import { SlidersHorizontal, X, Navigation2 } from 'lucide-react';
import { useSandboxStore } from '../store/useSandboxStore';

export function TerrainTools({ map }: { map: MapLibre }) {
  const enabled = useSandboxStore((s) => s.layers.terrain3d);
  const toggle = useSandboxStore((s) => s.toggleLayer);
  const [show, setShow] = useState(false);
  const [angle, setAngle] = useState(42);
  const [gain, setGain] = useState(1.6);
  const [bearing, setBearing] = useState(0);
  const [gap,setGap] = useState('');
  useEffect(() => {
    const notify = (event:Event) => setGap((event as CustomEvent<string>).detail);
    window.addEventListener('atlas-terrain-gap',notify);
    return () => window.removeEventListener('atlas-terrain-gap',notify);
  },[]);
  const [quality, setQuality] = useState('auto');
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const base = Math.min(2, window.devicePixelRatio);
    const target = quality === 'low' ? .75 : quality === 'high' ? Math.min(2.5, base * 1.25) : base;
    const budget = window.innerWidth < 768 ? 40 : 25;
    let slow = 0, previous = 0, recovery = 0;
    const apply = (ratio: number) => {
      if (Math.abs(map.getPixelRatio() - ratio) > .01) map.setPixelRatio(ratio);
      setReduced(ratio < target);
    };
    apply(target);
    if (quality !== 'auto') return;
    const sample = () => {
      const now = performance.now(), gap = now - previous;
      previous = now;
      if (gap > 250) slow = 0;
      else slow = Math.max(0, slow + (gap > budget ? 1 : -1));
      if (slow >= 8 && map.getPixelRatio() === target) apply(Math.max(.75, target * .75));
      if (map.getPixelRatio() < target) {
        clearTimeout(recovery);
        recovery = window.setTimeout(() => { slow = 0; apply(target); }, 800);
      }
    };
    map.on('render', sample);
    return () => {
      clearTimeout(recovery);
      map.off('render', sample);
    };
  }, [map, quality]);
  useEffect(() => {
    const update = () => {
      setAngle(Math.round(map.getPitch()));
      setBearing(Math.round(map.getBearing()));
      setGain(map.getTerrain()?.exaggeration ?? 1.6);
    };
    const close = () => setShow(false);
    update();
    map.on('moveend', update);
    map.on('click', close);
    return () => {
      map.off('moveend', update);
      map.off('click', close);
    };
  }, [map]);
  return (
    <div className="terrain-tools">
      <button
        type="button"
        className="map-chip-btn"
        aria-label="地形与视角"
        aria-expanded={show}
        onClick={() => setShow((v) => !v)}
      >
        <SlidersHorizontal size={15} />
        <span>地形视角</span>
      </button>
      {show && (
        <div className="terrain-menu">
          <div>
            <b>地形与视角</b>
            <button aria-label="收起地形设置" className="text-btn" onClick={() => setShow(false)}>
              <X size={17} />
            </button>
          </div>
          <div>
            <button className="btn btn--ghost" aria-pressed={enabled} onClick={() => toggle('terrain3d')}>
              {enabled ? '关闭' : '开启'} 3D 地形
            </button>
            <button className="text-link" onClick={() => map.easeTo({ bearing: 0 })}>
              <Navigation2 size={14} style={{ transform: 'rotate(' + -bearing + 'deg)' }} />
              朝北
            </button>
          </div>
          <label>
            俯仰角 <output>{angle}°</output>
            <input
              aria-label="俯仰角"
              type="range"
              disabled={!enabled}
              min={0}
              max={65}
              value={angle}
              onChange={(e) => {
                const value = Number(e.target.value);
                setAngle(value);
                map.stop().setPitch(value);
              }}
            />
          </label>
          <label>
            高程放大 <output>{gain.toFixed(1)}×</output>
            <input
              aria-label="高程放大"
              type="range"
              disabled={!enabled}
              min={1}
              max={4}
              step={0.1}
              value={gain}
              onChange={(e) => {
                const value = Number(e.target.value);
                setGain(value);
                map.setTerrain({ source: 'terrain-dem', exaggeration: value });
              }}
            />
          </label>
          {gap&&<small role="status">最近一次回退 · {gap}</small>}
          <label>显示画质
            <select id="render-quality" value={quality} onChange={e => setQuality(e.target.value)}>
              <option value="auto">自动</option>
              <option value="high">最高</option>
              <option value="low">轻量</option>
            </select>
          </label>
          <small>{reduced ? '连续慢帧，暂降显示分辨率，停稳后恢复。' : '1× 为原始高程。画质不影响推演。'}</small>
          <div>
            {(
              [
                ['喀尔巴阡山', 24.4, 48.18],
                ['第聂伯河', 32.3, 49.15],
              ] as const
            ).map(([label, x, y]) => (
              <button
                className="btn btn--ghost"
                key={label}
                onClick={() => {
                  if (!enabled) toggle('terrain3d');
                  setShow(false);
                  requestAnimationFrame(() =>
                    map.easeTo({ center: [x, y], zoom: 8.65, bearing: -23, pitch: 57, duration: 950 }),
                  );
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
