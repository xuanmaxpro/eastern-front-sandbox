import assert from 'node:assert/strict';
import snapshots from '../src/data/snapshots.json' with {type:'json'};
import { inspect } from './inspect.mjs';
import { transitionFrame } from '../src/utils/transition.ts';

const counts={ rings:0, lines:0, skipped:0, failed:0, fallback:0, lineFallback:0 };
const intervals = {};
function check(path, closed, original, from, to, slot, k) {
  const key = closed ? 'rings' : 'lines';
  counts[key]++;
  if (!path?.length) { counts.skipped++; return; }
  const problems = inspect(path,closed);
  if (Object.keys(problems).length) counts.failed++;
  if (path === original) {
    counts[closed ? 'fallback' : 'lineFallback']++;
    const id = [from,to,slot].join('/');
    const runs = intervals[id] ??= [];
    if (runs.at(-1)?.[1] === k-1) runs.at(-1)[1] = k;
    else runs.push([k,k]);
  }
}
const source = JSON.stringify(snapshots);
for (const [i,a] of snapshots.entries()) {
  const b = snapshots[i+1];
  for (const z of a.controlZones) assert.deepEqual(inspect(z.geometry.coordinates[0]),{});
  assert.deepEqual(inspect(a.frontLine.coordinates,false),{});
  if (!b) continue;
  for (const [t,s] of [[0,a],[1,b]]) {
    const f=transitionFrame(a,b,t);
    assert.deepEqual(f.zones,s.controlZones.map(z=>z.geometry));
    assert.deepEqual(f.line,s.frontLine.coordinates);
  }
  for (let k=1;k<1000;k++) {
    const frame=transitionFrame(a,b,k/1000);
    a.controlZones.forEach((z,slot)=>check(frame.zones[slot]?.coordinates[0],true,z.geometry.coordinates[0],a.date,b.date,slot,k));
    check(frame.line,false,a.frontLine.coordinates,a.date,b.date,'line',k);
  }
}
console.log(JSON.stringify({counts,interpolated:counts.rings-counts.fallback-counts.skipped,intervals},null,2));
assert.equal(counts.rings,94905);
assert.equal(counts.lines,18981);
assert.equal(counts.failed+counts.skipped,0);
assert.ok(counts.fallback < counts.rings/2);
assert.equal(JSON.stringify(snapshots),source);
const a=snapshots[0], b=structuredClone(snapshots[1]);
b.controlZones[0].geometry.coordinates.push([[0,0]]);
b.controlZones[1].geometry.coordinates[0].reverse();
b.controlZones[2].geometry.coordinates[0].pop();
b.controlZones[3].side='UA';
b.frontLine.coordinates.pop();
const frame = transitionFrame(a,b,.5);
for (let i=0;i<4;i++) assert.equal(frame.zones[i],a.controlZones[i].geometry);
assert.equal(frame.line,a.frontLine.coordinates);
assert.equal(frame.fallback,true);
