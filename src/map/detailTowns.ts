import maplibregl from 'maplibre-gl';
import { assetUrl } from '../utils/url';
import { arrangeLabels } from './arrangeLabels';

type Town = [number, number, string, number];

/** Keep only visible towns, and let higher-priority unit and city labels claim their space first. */
export function addDetailTowns(map: maplibregl.Map, host: HTMLElement) {
  const active = new Map<Town, maplibregl.Marker>();
  let towns: Town[] | undefined;
  let frame = 0;
  const controller = new AbortController();
  function render() {
    const zoom = map.getZoom();
    const keep = new Set<Town>();
    if (towns && zoom >= 6.3 && host.dataset.roads !== 'false') {
      const bounds = map.getBounds();
      const used: { x: number; y: number }[] = [];
      for (const town of towns) {
        const [x, y, text, threshold] = town;
        if (zoom < threshold || !bounds.contains([x, y])) continue;
        const pos = map.project([x, y]);
        if (pos.x < 24 || pos.x > host.clientWidth - 24 || pos.y < 12 || pos.y > host.clientHeight - 12)
          continue;
        if (used.some((a) => Math.abs(pos.x - a.x) < 84 && Math.abs(pos.y - a.y) < 34)) continue;
        used.push(pos);
        keep.add(town);
        if (!active.has(town)) {
          const node = document.createElement('span');
          node.className = 'base-label base-label--town detailed-town';
          node.textContent = text;
          active.set(town, new maplibregl.Marker({ element: node }).setLngLat([x, y]).addTo(map));
        }
        if (keep.size >= 90) break;
      }
    }
    active.forEach((marker, town) => {
      if (!keep.has(town)) {
        marker.remove();
        active.delete(town);
      }
    });
    if (towns) {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => arrangeLabels(host));
    }
  }
  fetch(assetUrl('geo/towns.json'), { signal: controller.signal })
    .then((r) => r.json())
    .then((list) => {
      if (controller.signal.aborted) return;
      towns = list;
      render();
    })
    .catch(() => {
      /* regional labels are still available offline */
    });
  const options = new MutationObserver(render);
  options.observe(host, { attributes: true, attributeFilter: ['data-roads'] });
  map.on('moveend', render);
  return () => {
    controller.abort();
    cancelAnimationFrame(frame);
    options.disconnect();
    map.off('moveend', render);
    active.forEach((m) => m.remove());
  };
}
