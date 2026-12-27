import type { Snapshot } from '../types';

type Path = number[][];
const eps = 1e-10;
const cross = ([x,y]: number[], [u,v]: number[], [a,b]: number[]) => (u-x)*(b-y) - (v-y)*(a-x);
const sign = (n: number) => Math.abs(n) <= eps ? 0 : Math.sign(n);
const same = (a: number[], b: number[]) => a[0] === b[0] && a[1] === b[1];
function winding(path: Path) {
  if (path.length < 4 || !same(path[0],path[path.length-1])) return 0;
  let area = 0;
  for (let i=2;i<path.length;i++) area += cross(path[0],path[i-1],path[i]);
  return sign(area);
}

// Reject zero-length edges, folds, crossings, non-adjacent touches and collinear overlap.
function simple(path: Path, closed: boolean) {
  for (let i=0;i<path.length-1;i++) {
    const a=path[i], b=path[i+1];
    if (same(a,b) || !a.every(Number.isFinite) || !b.every(Number.isFinite)) return false;
    const next = path[i+2] ?? (closed ? path[1] : null);
    if (next && !sign(cross(a,b,next)) &&
      (a[0]-b[0])*(next[0]-b[0]) + (a[1]-b[1])*(next[1]-b[1]) > 0) return false;
    for (let j=i+2;j<path.length-1;j++) {
      if (closed && i===0 && j===path.length-2) continue;
      const c=path[j], d=path[j+1];
      if (Math.max(a[0],b[0])+eps < Math.min(c[0],d[0]) || Math.max(c[0],d[0])+eps < Math.min(a[0],b[0]) ||
          Math.max(a[1],b[1])+eps < Math.min(c[1],d[1]) || Math.max(c[1],d[1])+eps < Math.min(a[1],b[1])) continue;
      if (sign(cross(a,b,c))*sign(cross(a,b,d)) <= 0 && sign(cross(c,d,a))*sign(cross(c,d,b)) <= 0) return false;
    }
  }
  return true;
}

function blend(a: Path, b: Path, t: number, closed: boolean) {
  if (a.length !== b.length || a.length < 2) return a;
  const direction = closed ? winding(a) : 1;
  if (!direction || (closed && winding(b) !== direction)) return a;
  const path = a.map(([x,y],i) => [x+(b[i][0]-x)*t, y+(b[i][1]-y)*t]);
  return (!closed || winding(path) === direction) && simple(path, closed) ? path : a;
}

export function transitionFrame(a: Snapshot, b: Snapshot, t: number) {
  if (t <= 0 || t >= 1 || a === b) {
    const node = t >= 1 ? b : a;
    return { zones: node.controlZones.map(z => z.geometry), line: node.frontLine.coordinates, fallback: false };
  }
  // Only the generated main map has stable ZONE_SLOTS and resampled vertex indices.
  const zones = a.controlZones.map(({geometry,side},i) => {
    const target = b.controlZones[i];
    if (a.controlZones.length !== b.controlZones.length || target?.side !== side ||
        geometry.coordinates.length !== 1 || target.geometry.coordinates.length !== 1) return geometry;
    const ring = blend(geometry.coordinates[0], target.geometry.coordinates[0], t, true);
    return ring === geometry.coordinates[0] ? geometry : { ...geometry, coordinates: [ring] };
  });
  const line = blend(a.frontLine.coordinates,b.frontLine.coordinates,t,false);
  const fallback = line === a.frontLine.coordinates || zones.some((z,i) => z === a.controlZones[i].geometry);
  return { zones, line, fallback };
}
