import assert from 'node:assert/strict';
import fs from 'node:fs';
import snapshots from '../../src/data/snapshots.json' with { type: 'json' };

// Freeze the 2.2 interpolation here so later renderer changes cannot alter the reference.
import { eps, inspect } from '../inspect.mjs';

assert.deepEqual(inspect([[0,0],[1,1],[0,1],[1,0],[0,0]]).cross, [0,2]);
assert.ok(inspect([[0,0],[2,0],[1,1],[1,0],[0,0]]).touch);
assert.ok(inspect([[0,0],[3,0],[2,0],[1,0],[0,0]]).overlap);
const counts = { original: {}, transition: {} };
const rows = ['from,to,slot,perMille,kind,edgeA,edgeB'];
const intervals = {};
function record(group, from, to, slot, k, ring) {
  const tally = counts[group];
  tally.total = (tally.total ?? 0) + 1;
  for (const [kind, edges] of Object.entries(inspect(ring))) {
    tally[kind] = (tally[kind] ?? 0) + 1;
    rows.push([from,to,slot,k,kind,...(edges === true ? ['',''] : edges)].join(','));
    const key = [from,to,slot,kind].join('/');
    intervals[key] = (intervals[key] ?? 0) + 1;
  }
}
for (const [i, snap] of snapshots.entries()) {
  const next = snapshots[i+1];
  for (const [slot, zone] of snap.controlZones.entries()) {
    const a = zone.geometry.coordinates[0];
    record('original', snap.date, snap.date, slot, 0, a);
    if (!next) continue;
    const b = next.controlZones[slot].geometry.coordinates[0];
    assert.equal(a.length, b.length);
    for (let k = 1; k < 1000; k++) {
      const t = k / 1000;
      record('transition', snap.date, next.date, slot, k, a.map(([x,y],j) =>
        [x+(b[j][0]-x)*t, y+(b[j][1]-y)*t]));
    }
  }
}
fs.mkdirSync('test-results/m0', { recursive: true });
fs.writeFileSync('test-results/m0/geometry.csv', rows.join('\n') + '\n');
console.log(JSON.stringify({ eps, counts, intervals }, null, 2));
assert.equal(counts.original.total, 100);
assert.equal(counts.original.cross ?? 0, 0);
assert.equal(counts.transition.total, 94905);
assert.equal(counts.transition.cross, 1165);
assert.equal(intervals['2022-02-24/2022-03-28/0/cross'], 710);
assert.equal(intervals['2022-09-11/2022-11-11/0/cross'], 455);
