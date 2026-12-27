import { useEffect, useState, useRef } from 'react';
import { LngLat, Marker, type Map as GLMap } from 'maplibre-gl';
import type { Portal, Entry } from './portals';

// Only a user zoom gesture can cross a scene boundary. Programmatic flights and reset never do.
export function CityGate({
  map,
  targets,
  date,
  enter,
}: {
  map: GLMap;
  targets: Portal[];
  date: string;
  enter: (e: Entry) => void;
}) {
  const [near, setNear] = useState<Portal>();
  const now = useRef({ enter, date });
  now.current = { enter, date };
  useEffect(() => {
    const el = map.getContainer();
    function find() {
      const center = map.getCenter();
      const limit = Math.min(18000, Math.max(3800, 14000 / 2 ** (map.getZoom() - 7)));
      const pixelLimit = Math.min(el.clientWidth, el.clientHeight) * 0.24;
      return targets
        .flatMap((p) =>
          [p.center, ...(p.focus ? [p.focus] : [])].map((anchor) => ({
            p,
            anchor,
            d: center.distanceTo(LngLat.convert(anchor)),
            px: map.project(anchor).dist(map.project(center)),
          })),
        )
        .filter((t) => t.d < limit && t.px < pixelLimit)
        .sort((a, b) => a.d - b.d)[0];
    }
    const plant = targets.find((p) => p.id === 'azovstal');
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.className = 'gate-plant';
    badge.textContent = '◆ 亚速钢铁厂';
    badge.onclick = () =>
      plant &&
      now.current.enter({ id: plant.id, anchor: plant.focus, date: now.current.date, viaZoom: true });
    const label = plant?.focus
      ? new Marker({ element: badge, anchor: 'top-left', offset: [2, 12] }).setLngLat(plant.focus).addTo(map)
      : null;
    function update() {
      badge.hidden = map.getZoom() < 7.2;
      setNear(map.getZoom() >= 6.6 ? find()?.p : undefined);
    }
    let zoomStart = map.getZoom();
    function begin() { zoomStart = map.getZoom(); }
    function cross() {
      if (document.querySelector('[aria-modal="true"]')) return false;
      const t = find();
      if (!t) return false;
      map.stop();
      now.current.enter({ id: t.p.id, anchor: t.anchor, date: now.current.date, viaZoom: true });
      return true;
    }
    function wheel(e: WheelEvent) {
      if (e.deltaY >= 0 || e.altKey || e.shiftKey || map.getZoom() < 8.15) return;
      if (cross()) {
        e.preventDefault();
        e.stopPropagation();
      }
    }
    function end(e: { originalEvent?: Event }) {
      update();
      if (
        e.originalEvent &&
        map.getZoom() > zoomStart && map.getZoom() >= 8.85 &&
        (e.originalEvent.type === 'touchend' || (e.originalEvent as WheelEvent).deltaY < 0)
      )
        cross();
    }
    update();
    map.on('moveend', update);
    map.on('zoomstart', begin);
    map.on('zoomend', end);
    el.addEventListener('wheel', wheel, { capture: true, passive: false });
    return () => {
      label?.remove();
      map.off('moveend', update);
      map.off('zoomstart', begin);
      map.off('zoomend', end);
      el.removeEventListener('wheel', wheel, true);
    };
  }, [map, targets]);
  return near ? (
    <button
      className="city-gate"
      onClick={() => enter({ id: near.id, date, viaZoom: true, anchor: near.center })}
    >
      继续放大进入 · {near.name}　↗
    </button>
  ) : null;
}
