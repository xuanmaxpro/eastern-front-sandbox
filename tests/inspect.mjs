export const eps = 1e-10;
const sign = n => Math.abs(n) <= eps ? 0 : Math.sign(n);
const side = ([x,y], [u,v], [a,b]) => sign((u-x)*(b-y) - (v-y)*(a-x));
const overlap = (a,b,c,d) => Math.min(Math.max(a,b), Math.max(c,d)) - Math.max(Math.min(a,b), Math.min(c,d));
export function inspect(ring, closed = true) {
  const issues = {};
  if (closed && ring[0].some((n,i) => n !== ring.at(-1)[i])) issues.open = true;
  for (let i = 0; i < ring.length-1; i++) {
    const a = ring[i], b = ring[i+1];
    for (let j = i+2; j < ring.length-1; j++) {
      if (closed && !i && j === ring.length-2) continue;
      const c = ring[j], d = ring[j+1];
      const x = overlap(a[0],b[0],c[0],d[0]), y = overlap(a[1],b[1],c[1],d[1]);
      if (Math.min(x,y) < -eps) continue;
      const s = side(a,b,c), t = side(a,b,d), u = side(c,d,a), v = side(c,d,b);
      if (s*t > 0 || u*v > 0) continue;
      const kind = s*t < 0 && u*v < 0 ? 'cross' :
        !s && !t && !u && !v && Math.max(x,y) > eps ? 'overlap' : 'touch';
      issues[kind] ??= [i,j];
    }
  }
  return issues;
}
