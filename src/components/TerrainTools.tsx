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
          <small>1× 为原始高程。放大只改变视觉起伏。</small>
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
