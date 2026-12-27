import ranges from '../map/cityRanges.json';
import type { Scene } from './scenes';
import type { StyleSpecification, RasterDEMSourceSpecification, LayerSpecification } from 'maplibre-gl';
import { gridPlate } from '../map/mapConfig';
import { assetUrl } from '../utils/url';

export function cityStyle(name: NonNullable<Scene['map']>): StyleSpecification {
  const [l, r, t, b] = name === 'mariupol' ? [2472, 2478, 1435, 1441] : ranges[name][12];
  const dem: RasterDEMSourceSpecification = {
    type: 'raster-dem',
    tiles: ['sandbox-dem://dem/{z}/{x}/{y}.png'],
    tileSize: 256,
    minzoom: 10,
    maxzoom: 12,
    encoding: 'terrarium',
  };
  const fill = (k: string, color: string, opacity: number): LayerSpecification => ({
    id: k,
    type: 'fill',
    source: 'city',
    filter: ['==', 'k', k],
    paint: { 'fill-color': color, 'fill-opacity': opacity },
  });
  const line = (k: string, color: string, width: number, opacity: number): LayerSpecification => ({
    id: k + '-line',
    type: 'line',
    source: 'city',
    filter: ['==', 'k', k],
    layout: { 'line-join': 'round' },
    paint: {
      ...(k === 'rail' ? { 'line-dasharray': [4, 2] } : {}),
      'line-color': color,
      'line-opacity': opacity,
      'line-width': ['interpolate', ['linear'], ['zoom'], 10, width * 0.31, 13, width, 15, width * 2.3],
    },
  });
  return {
    version: 8,
    sources: {
      city: { type: 'geojson', data: assetUrl('geo/' + name + '-2022.geojson'), maxzoom: 15, tolerance: 0.5 },
      relief: gridPlate(name === 'mariupol' ? 'coast' : name, 12, l, t, r - l + 1, b - t + 1),
      ground: { ...dem },
      shade: { ...dem },
    },
    light: { anchor: 'map', color: '#fff1c9', intensity: 0.52, position: [1.5, 312, 42] },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': '#253a3b' } },
      { id: 'relief', type: 'raster', source: 'relief', paint: { 'raster-opacity': 0.82 } },
      {
        id: 'shade',
        type: 'hillshade',
        source: 'shade',
        paint: {
          'hillshade-exaggeration': 0.7,
          'hillshade-shadow-color': '#080e12',
          'hillshade-highlight-color': '#cdbf9b',
        },
      },
      fill('urban', '#577074', 0.41),
      fill('green', '#456850', 0.65),
      fill('industry', '#887659', 0.46),
      fill('sea', '#082534', 1),
      fill('water', '#124056', 1),
      line('water', '#588597', 1, 0.6),
      line('sea', '#72a0a9', 1.25, 0.72),
      line('river', '#619bab', 1.8, 0.95),
      line('industry', '#d9ad6a', 1, 0.76),
      {
        id: 'chapter-zone',
        type: 'fill',
        source: 'city',
        filter: ['==', 'site', 'none'],
        paint: { 'fill-color': '#f5ad52', 'fill-opacity': 0.19 },
      },
      {
        id: 'chapter-border',
        type: 'line',
        source: 'city',
        filter: ['==', 'site', 'none'],
        paint: { 'line-color': '#f9c270', 'line-width': 2.2, 'line-opacity': 0.95 },
      },
      line('street', '#9fb0a6', 0.85, 0.56),
      line('main', '#e6d2a2', 1.7, 0.87),
      line('rail', '#cfbead', 1.05, 0.62),
      { ...fill('block', '#566461', 1), minzoom: 11 },
      {
        id: 'blocks',
        source: 'city',
        type: 'fill-extrusion',
        filter: ['==', 'k', 'block'],
        minzoom: 11,
        paint: {
          'fill-extrusion-color': '#b5b19e',
          'fill-extrusion-opacity': 1,
          'fill-extrusion-height': ['get', 'h'],
        },
      },
    ],
  };
}
