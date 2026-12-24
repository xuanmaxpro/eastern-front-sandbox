import type { FeatureCollection, Geometry } from 'geojson';
import type { LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import { assetUrl } from '../utils/url';

export const MAP_COLORS = {
  background: '#081e27',
  land: '#23383a',
  ukraineLand: '#293e40',
  countryLine: '#89958b',
  adminLine: '#79807a',
  lakeFill: '#0c1f30',
  lakeLine: '#295174',
  river: '#73aec0',
  graticule: '#84aeb7',
  zoneUA: '#397fc3',
  zoneUABorder: '#6cbcff',
  zoneRU: '#cc5647',
  zoneRUBorder: '#ff8075',
  contested: '#d6a25f',
  contestedBorder: '#e2b77d',
  frontLight: '#f0d49f',
  arrowUA: '#61c4ff',
  arrowRU: '#ff8674',
  roadMajor: '#cfb889',
  roadSecondary: '#a99e89',
  roadLocal: '#7e8479',
  railway: '#8ea5ae',
  hillshadeHighlight: '#91aaa2',
  hillshadeShadow: '#02090d',
  hillshadeAccent: '#3f6261',
};

export const ZONE_SOURCE_IDS = [0, 1, 2, 3, 4].map((slot) => `zone-${slot}`);
export const ZONE_LAYER_IDS = [0, 1, 2, 3, 4].flatMap((slot) => [
  `zone-${slot}-fill`,
  ...(slot >= 3 ? [`zone-${slot}-pattern`] : []),
  `zone-${slot}-line`,
]);
export const FRONTLINE_LAYER_IDS = ['frontline-glow', 'frontline-base', 'frontline-dash'];
export const ARROW_LAYER_IDS = ['arrows-glow', 'arrows-line', 'arrows-head'];
export const ROAD_LAYER_IDS = ['roads-local', 'roads-secondary', 'roads-major'];
export const RAIL_LAYER_IDS = ['railways-line'];
export const INFRA_LAYER_IDS = ['infra-airports-halo', 'infra-airports', 'infra-ports-halo', 'infra-ports'];
export const TERRAIN_LAYER_IDS = ['terrain-hillshade'];

const EMPTY_FC: FeatureCollection<Geometry> = { type: 'FeatureCollection', features: [] };

/** Mercator plate edges from the zoom 6 tile range [29,42) × [18,25). */
export function reliefSource():SourceSpecification {
  return {
    type:'image', url:assetUrl('art/relief.webp'),
    coordinates:[[-16.875,61.606396],[56.25,61.606396],[56.25,36.597889],[-16.875,36.597889]],
  };
}

export function gridPlate(file:string,z:number,x:number,y:number,w:number,h:number):SourceSpecification {
  const size=2**z;
  const lng=(col:number)=>col/size*360-180;
  const lat=(row:number)=>Math.atan(Math.sinh(Math.PI*(1-2*row/size)))*180/Math.PI;
  return { type:'image',url:assetUrl('art/'+file+'.webp'),coordinates:[
    [lng(x),lat(y)],[lng(x+w),lat(y)],[lng(x+w),lat(y+h)],[lng(x),lat(y+h)],
  ]};
}
export function buildMapStyle(): StyleSpecification {
  const sources: Record<string, SourceSpecification> = {
    relief: reliefSource(),
    regional: gridPlate('regional',8,143,83,16,12),
    countries: { type: 'geojson', data: assetUrl('geo/countries-region.geojson') },
    admin1: { type: 'geojson', data: assetUrl('geo/admin1-region.geojson') },
    lakes: { type: 'geojson', data: assetUrl('geo/lakes-region.geojson') },
    rivers: { type: 'geojson', data: assetUrl('geo/rivers-region.geojson') },
    graticule: { type: 'geojson', data: assetUrl('geo/graticule.geojson') },
    ukraine: { type: 'geojson', data: assetUrl('geo/ukraine.geojson') },
    roads: { type: 'geojson', data: assetUrl('geo/roads-region.geojson') },
    railways: { type: 'geojson', data: assetUrl('geo/railways-region.geojson') },
    infrastructure: { type: 'geojson', data: assetUrl('geo/infrastructure-region.geojson') },
    'terrain-dem': {
      type: 'raster-dem',
      tiles: ['sandbox-dem://dem/{z}/{x}/{y}.png'],
      tileSize: 256,
      minzoom: 4,
      maxzoom: 8,
      encoding: 'terrarium',
      attribution: 'Terrain Tiles · Mapzen / AWS Open Data（SRTM、GMTED2010 等）',
    },
    // 与地形网格分开的 DEM source：MapLibre 对同一 raster-dem 既作 terrain 又作 hillshade 会发出质量警告。
    'hillshade-dem': {
      type: 'raster-dem',
      tiles: ['sandbox-dem://dem/{z}/{x}/{y}.png'],
      tileSize: 256,
      minzoom: 4,
      maxzoom: 8,
      encoding: 'terrarium',
    },
    frontline: { type: 'geojson', data: EMPTY_FC },
    arrows: { type: 'geojson', data: EMPTY_FC },
  };
  for (const id of ZONE_SOURCE_IDS) {
    sources[id] = { type: 'geojson', data: EMPTY_FC };
  }

  const layers: LayerSpecification[] = [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': MAP_COLORS.background },
    },
    {
      id: 'countries-fill',
      type: 'fill',
      source: 'countries',
      paint: {
        'fill-color': ['match', ['get', 'iso'], 'UKR', MAP_COLORS.ukraineLand, MAP_COLORS.land],
        'fill-opacity': 1,
      },
    },
    {
      id: 'relief-plate', type: 'raster', source: 'relief',
      paint: { 'raster-opacity': 0.68, 'raster-fade-duration': 0 },
    },
    {
      id: 'regional-relief',type:'raster',source:'regional',
      paint:{'raster-opacity':['interpolate',['linear'],['zoom'],4,0.42,6,0.83,9,0.95],'raster-fade-duration':0},
    },
    {
      id: 'terrain-hillshade',
      type: 'hillshade',
      source: 'hillshade-dem',
      layout: { visibility: 'none' },
      paint: {
        'hillshade-illumination-direction': 315,
        'hillshade-exaggeration': 0.82,
        'hillshade-highlight-color': MAP_COLORS.hillshadeHighlight,
        'hillshade-shadow-color': MAP_COLORS.hillshadeShadow,
        'hillshade-accent-color': MAP_COLORS.hillshadeAccent,
      },
    },
    {
      id: 'admin1-lines',
      type: 'line',
      source: 'admin1',
      paint: {
        'line-color': MAP_COLORS.adminLine,
        'line-width': 0.55,
        'line-opacity': 0.85,
      },
    },
    {
      id: 'lakes-fill',
      type: 'fill',
      source: 'lakes',
      paint: { 'fill-color': MAP_COLORS.lakeFill, 'fill-opacity': 0.92 },
    },
    {
      id: 'lakes-outline',
      type: 'line',
      source: 'lakes',
      paint: { 'line-color': MAP_COLORS.lakeLine, 'line-width': 0.55, 'line-opacity': 0.9 },
    },
    {
      id: 'rivers-line',
      type: 'line',
      source: 'rivers',
      paint: {
        'line-color': MAP_COLORS.river,
        'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.45, 7, 1.1, 9, 2],
        'line-opacity': 0.9,
      },
    },
    {
      id: 'graticule-minor',
      type: 'line',
      source: 'graticule',
      filter: ['!', ['get', 'major']],
      paint: {
        'line-color': MAP_COLORS.graticule,
        'line-width': 0.5,
        'line-opacity': 0.13,
        'line-dasharray': [1, 4],
      },
    },
    {
      id: 'graticule-major',
      type: 'line',
      source: 'graticule',
      filter: ['get', 'major'],
      paint: {
        'line-color': MAP_COLORS.graticule,
        'line-width': 0.65,
        'line-opacity': 0.1,
      },
    },
    {
      id: 'countries-outline',
      type: 'line',
      source: 'countries',
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': MAP_COLORS.countryLine,
        'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.55, 7, 1],
        'line-opacity': 0.95,
      },
    },
    {
      id: 'ukraine-outline',
      type: 'line',
      source: 'ukraine',
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': '#d6b37c',
        'line-width': 1.1,
        'line-opacity': 0.42,
      },
    },
    {
      id: 'roads-local',
      type: 'line',
      source: 'roads',
      filter: ['==', ['get', 'class'], 'local'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': MAP_COLORS.roadLocal,
        'line-width': ['interpolate', ['linear'], ['zoom'], 4.5, 0.35, 7, 0.7, 9, 1.1],
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 0.12, 7, 0.28],
      },
    },
    {
      id: 'roads-secondary',
      type: 'line',
      source: 'roads',
      filter: ['==', ['get', 'class'], 'secondary'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': MAP_COLORS.roadSecondary,
        'line-width': ['interpolate', ['linear'], ['zoom'], 4.5, 0.5, 7, 0.95, 9, 1.5],
        'line-opacity': ['interpolate', ['linear'], ['zoom'], 4.5, 0.2, 7, 0.38, 9, 0.46],
      },
    },
    {
      id: 'roads-major',
      type: 'line',
      source: 'roads',
      filter: ['==', ['get', 'class'], 'major'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': MAP_COLORS.roadMajor,
        'line-width': ['interpolate', ['linear'], ['zoom'], 4.5, 0.65, 7, 1.25, 9, 2],
        'line-opacity': 0.42,
      },
    },
    {
      id: 'railways-line',
      type: 'line',
      source: 'railways',
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': MAP_COLORS.railway,
        'line-width': ['interpolate', ['linear'], ['zoom'], 4.5, 0.45, 7, 0.8, 9, 1.15],
        'line-opacity': 0.3,
        'line-dasharray': [2.2, 2.6],
      },
    },
    {
      id: 'infra-airports-halo',
      type: 'circle',
      source: 'infrastructure',
      minzoom: 5.05,
      filter: ['==', ['get', 'kind'], 'airport'],
      paint: {
        'circle-color': '#e4d4ac',
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 5.1, 4, 8, 7],
        'circle-opacity': 0.12,
        'circle-blur': 0.8,
      },
    },
    {
      id: 'infra-airports',
      type: 'circle',
      source: 'infrastructure',
      minzoom: 5.05,
      filter: ['==', ['get', 'kind'], 'airport'],
      paint: {
        'circle-color': '#e4d4ac',
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 5.1, 1.4, 8, 2.7],
        'circle-opacity': 0.86,
        'circle-stroke-color': '#08131a',
        'circle-stroke-width': 0.8,
      },
    },
    {
      id: 'infra-ports-halo',
      type: 'circle',
      source: 'infrastructure',
      minzoom: 5.05,
      filter: ['==', ['get', 'kind'], 'port'],
      paint: {
        'circle-color': '#9ac4cf',
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 5.1, 4, 8, 7],
        'circle-opacity': 0.12,
        'circle-blur': 0.8,
      },
    },
    {
      id: 'infra-ports',
      type: 'circle',
      source: 'infrastructure',
      minzoom: 5.05,
      filter: ['==', ['get', 'kind'], 'port'],
      paint: {
        'circle-color': '#9ac4cf',
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 5.1, 1.4, 8, 2.7],
        'circle-opacity': 0.84,
        'circle-stroke-color': '#08131a',
        'circle-stroke-width': 0.8,
      },
    },
  ];

  const zoneMeta = [
    { fill: MAP_COLORS.zoneUA, border: MAP_COLORS.zoneUABorder, opacity: 0.38, contested: false },
    { fill: MAP_COLORS.zoneRU, border: MAP_COLORS.zoneRUBorder, opacity: 0.43, contested: false },
    { fill: MAP_COLORS.zoneRU, border: MAP_COLORS.zoneRUBorder, opacity: 0.43, contested: false },
    { fill: MAP_COLORS.contested, border: MAP_COLORS.contestedBorder, opacity: 0.12, contested: true },
    { fill: MAP_COLORS.contested, border: MAP_COLORS.contestedBorder, opacity: 0.12, contested: true },
  ];
  zoneMeta.forEach((meta, slot) => {
    layers.push({
      id: `zone-${slot}-fill`,
      type: 'fill',
      source: `zone-${slot}`,
      paint: { 'fill-color': meta.fill, 'fill-opacity': meta.opacity },
    });
    if (meta.contested) {
      layers.push({
        id: `zone-${slot}-pattern`,
        type: 'fill',
        source: `zone-${slot}`,
        paint: {
          'fill-pattern': 'contested-hatch',
          'fill-opacity': 0.62,
        },
      });
    }
    layers.push({
      id: `zone-${slot}-line`,
      type: 'line',
      source: `zone-${slot}`,
      layout: { 'line-join': 'round' },
      paint: meta.contested
        ? {
            'line-color': meta.border,
            'line-width': 1.05,
            'line-opacity': 0.66,
            'line-dasharray': [2.6, 2.2],
          }
        : {
            'line-color': meta.border,
            'line-width': 0.85,
            'line-opacity': 0.58,
          },
    });
  });

  layers.push(
    {
      id: 'frontline-glow',
      type: 'line',
      source: 'frontline',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': MAP_COLORS.frontLight,
        'line-width': ['interpolate', ['linear'], ['zoom'], 4, 6, 7, 11],
        'line-opacity': 0.13,
        'line-blur': 5,
      },
    },
    {
      id: 'frontline-base',
      type: 'line',
      source: 'frontline',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': MAP_COLORS.frontLight,
        'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2.2, 7, 3.2],
        'line-opacity': 0.23,
      },
    },
    {
      id: 'frontline-dash',
      type: 'line',
      source: 'frontline',
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': '#ffe2ae',
        'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.3, 7, 1.9],
        'line-opacity': 0.96,
        'line-dasharray': [0.55, 1.55, 1.65, 1.55],
      },
    },
    {
      id: 'arrows-glow',
      type: 'line',
      source: 'arrows',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['match', ['get', 'side'], 'UA', MAP_COLORS.arrowUA, MAP_COLORS.arrowRU],
        'line-width': 8,
        'line-opacity': 0.1,
        'line-blur': 5,
      },
    },
    {
      id: 'arrows-line',
      type: 'line',
      source: 'arrows',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['match', ['get', 'side'], 'UA', MAP_COLORS.arrowUA, MAP_COLORS.arrowRU],
        'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.7, 7, 2.5, 9, 3],
        'line-opacity': 0.9,
      },
    },
    {
      id: 'arrows-head',
      type: 'fill',
      source: 'arrows',
      paint: {
        'fill-color': ['match', ['get', 'side'], 'UA', MAP_COLORS.arrowUA, MAP_COLORS.arrowRU],
        'fill-opacity': 0.92,
      },
    },
  );

  return {
    version: 8,
    name: 'Eastern Front Sandbox · offline vector base',
    sky: {
      'sky-color': '#0a1922',
      'sky-horizon-blend': 0.5,
      'horizon-color': '#27424b',
      'horizon-fog-blend': 0.4,
      'fog-color': '#0b161c',
      'fog-ground-blend': 0.15,
      'atmosphere-blend': 0.65,
    },
    sources,
    layers,
  };
}
