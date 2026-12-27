import { CityGate } from '../history/CityGate';
import type { Entry, Portal } from '../history/portals';
import { useEffect, useRef, useState } from 'react';
import maplibregl, { type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import { LocateFixed, Minus, Plus } from 'lucide-react';
import countries from './countries.json';
import { reliefSource } from '../map/mapConfig';
import { assetUrl } from '../utils/url';
import { sideOf, type CampaignPackage, type CampaignSnapshot } from './model';

export function worldStyle(): StyleSpecification {
  return {
    version: 8,
    sources: {
      relief: reliefSource(),
      land: { type: 'geojson', data: assetUrl('geo/ne_50m_admin_0_countries.geojson') },
      rivers: { type: 'geojson', data: assetUrl('geo/ne_50m_rivers_lake_centerlines.geojson') },
      lakes: { type: 'geojson', data: assetUrl('geo/ne_50m_lakes.geojson') },
      frames: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': '#0b232d' } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': '#2b4142' } },
      { id: 'terrain', type: 'raster', source: 'relief', paint: { 'raster-opacity': 0.72 } },
      {
        id: 'borders',
        type: 'line',
        source: 'land',
        paint: { 'line-color': '#b3bfaa', 'line-width': 0.85, 'line-opacity': 0.65 },
      },
      { id: 'lakes', type: 'fill', source: 'lakes', paint: { 'fill-color': '#102b37' } },
      {
        id: 'rivers',
        type: 'line',
        source: 'rivers',
        paint: { 'line-color': '#7baab6', 'line-opacity': 0.65, 'line-width': 1 },
      },
      {
        id: 'areas',
        type: 'fill',
        source: 'frames',
        filter: ['==', '$type', 'Polygon'],
        paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.36 },
      },
      {
        id: 'edges',
        type: 'line',
        source: 'frames',
        filter: ['==', '$type', 'Polygon'],
        paint: { 'line-color': ['get', 'color'], 'line-width': 1.2 },
      },
      {
        id: 'line',
        type: 'line',
        source: 'frames',
        filter: ['==', '$type', 'LineString'],
        paint: { 'line-color': '#ffdd9c', 'line-width': 2.5, 'line-dasharray': [3, 2] },
      },
    ],
  };
}

function fit(map: maplibregl.Map, pack: CampaignPackage) {
  const b = new maplibregl.LngLatBounds();
  pack.cities?.forEach((c) => b.extend(c.center));
  for (const stage of pack.snapshots) {
    stage.zones.forEach((z) => z.ring.forEach((p) => b.extend(p)));
    stage.frontLine.forEach((p) => b.extend(p));
    stage.strongpoints.forEach((p) => b.extend([p.lon, p.lat]));
    stage.units.forEach((u) => u.anchor && b.extend(u.anchor));
  }
  if (b.isEmpty()) {
    map.jumpTo({ center: [0, 20], zoom: 1 });
    return;
  }
  const el = map.getContainer();
  const margin = Math.min(85, el.clientWidth * 0.2, el.clientHeight * 0.23);
  map.fitBounds(b, { padding: margin, maxZoom: 8, duration: 0 });
}

export function areas(pack: CampaignPackage, s: CampaignSnapshot): FeatureCollection {
  const out: FeatureCollection = { type: 'FeatureCollection', features: [] };
  for (const zone of s.zones) {
    const ring = zone.ring.slice();
    const [x, y] = ring[0],
      last = ring[ring.length - 1];
    if (last[0] !== x || last[1] !== y) ring.push(ring[0]);
    out.features.push({
      type: 'Feature',
      properties: { color: sideOf(pack, zone.side).color },
      geometry: { type: 'Polygon', coordinates: [ring] },
    });
  }
  if (s.frontLine.length)
    out.features.push({
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: s.frontLine },
    });
  return out;
}

export function WorldMap({
  pack,
  stage,
  places,
  units,
  zones,
  targets,
  enter,
  inCity,
}: {
  inCity: boolean;
  targets: Portal[];
  enter: (e: Entry) => void;
  pack: CampaignPackage;
  stage: CampaignSnapshot;
  places: boolean;
  units: boolean;
  zones: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<maplibregl.Map>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const container = el.current!;
    let instance: maplibregl.Map;
    try {
      instance = new maplibregl.Map({
        container,
        style: worldStyle(),
        attributionControl: false,
        maxZoom: 12,
        dragRotate: false,
      });
    } catch {
      setFailed(true);
      return;
    }
    fit(instance, pack);
    instance.addControl(new maplibregl.ScaleControl({ maxWidth: 90 }), 'bottom-left');
    let disposed = false;
    instance.on('load', () => { if (!disposed) setMap(instance); });
    instance.on('error', () => { if (!disposed) setFailed(true); });
    const observer = new ResizeObserver(() => {
      instance.resize();
    });
    observer.observe(container);
    return () => {
      disposed = true;
      observer.disconnect();
      instance.remove();
    };
  }, [pack, attempt]);
  useEffect(() => {
    if (!map || !inCity) return;
    map.stop();
    const camera = { center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() };
    return () => { if (map.getContainer().isConnected) map.jumpTo(camera); };
  }, [map, inCity]);
  useEffect(() => {
    if (!map) return;
    map
      .getSource<GeoJSONSource>('frames')
      ?.setData(zones ? areas(pack, stage) : { type: 'FeatureCollection', features: [] });
    const markers: maplibregl.Marker[] = [];
    const mark = (coord: [number, number], title: string, side: string, status?: string) => {
      const node = document.createElement('div');
      node.className = 'world-label' + (status === '本期事件' ? ' active' : '');
      node.style.setProperty('--mark', sideOf(pack, side).color);
      const text = document.createElement('span');
      text.textContent = title;
      node.append(text);
      node.title = [title, status].filter(Boolean).join(' · ');
      markers.push(new maplibregl.Marker({ element: node }).setLngLat(coord).addTo(map));
    };
    if (places) stage.strongpoints.forEach((p) => mark([p.lon, p.lat], p.name, p.side, p.status));
    if (units) stage.units.forEach((u) => u.anchor && mark(u.anchor, u.name, u.side, u.strength));
    // Only create DOM nodes for labels in view. Reserve space for the campaign markers first.
    const names = new Map<string, maplibregl.Marker>();
    function arrange() {
      const m = map!;
      const boxes: { x: number; y: number }[] = [];
      const { clientWidth: w, clientHeight: h } = m.getContainer();
      for (const pin of markers) {
        const { x, y } = m.project(pin.getLngLat());
        const node = pin.getElement();
        node.classList.toggle('leftward', x > w - 118);
        const hidden = boxes.some((b) => Math.abs(x - b.x) < 107 && Math.abs(y - b.y) < 30);
        node.classList.toggle('crowded', hidden);
        boxes.push({ x, y });
      }
      const keep = new Set<string>();
      for (const p of countries) {
        if (m.getZoom() < p.min + 0.65) continue;
        const { x, y } = m.project([p.x, p.y]);
        if (x < 45 || x > w - 45 || y < 28 || y > h - 36 || (x > w - 120 && y < 150)) continue;
        if (boxes.some((b) => Math.abs(b.x - x) < 140 && Math.abs(b.y - y) < 42)) continue;
        boxes.push({ x, y });
        keep.add(p.text);
        if (names.has(p.text)) continue;
        const node = document.createElement('div');
        node.className = 'world-country';
        node.textContent = p.text;
        names.set(p.text, new maplibregl.Marker({ element: node }).setLngLat([p.x, p.y]).addTo(m));
      }
      names.forEach((label, name) => {
        if (!keep.has(name)) {
          label.remove();
          names.delete(name);
        }
      });
    }
    arrange();
    map.on('moveend', arrange);
    return () => {
      map.off('moveend', arrange);
      markers.forEach((m) => m.remove());
      names.forEach((m) => m.remove());
    };
  }, [map, stage, pack, places, units, zones]);
  return (
    <section className="reader-field" aria-label="战役地图">
      <div ref={el} key={attempt} className="map-canvas" />
      <div className="map-vignette" />
      {map && !inCity && <CityGate map={map} targets={targets} enter={enter} date={stage.date} />}
      {!map && !failed && (
        <div className="map-message" role="status">
          载入全球底图…
        </div>
      )}
      {failed && (
        <div className="map-message" role="alert">
          地图加载失败
          <button
            className="btn btn--ghost"
            onClick={() => {
              setMap(undefined);
              setFailed(false);
              retry((n) => n + 1);
            }}
          >
            重试
          </button>
        </div>
      )}
      <div className="map-controls">
        <button className="map-control-btn" aria-label="放大地图" onClick={() => map?.zoomIn()}>
          <Plus size={16} />
        </button>
        <button className="map-control-btn" aria-label="缩小地图" onClick={() => map?.zoomOut()}>
          <Minus size={16} />
        </button>
        <button className="map-control-btn" aria-label="显示战役全貌" onClick={() => map && fit(map, pack)}>
          <LocateFixed size={16} />
        </button>
      </div>
      <small className="world-credit">Natural Earth / Mapzen · 现代边界</small>
    </section>
  );
}
