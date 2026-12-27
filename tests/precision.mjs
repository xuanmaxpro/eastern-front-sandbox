import fs from 'node:fs';
import assert from 'node:assert/strict';
import {template,prepare,total,replay} from '../src/sim/engine.ts';
const model=template(JSON.parse(fs.readFileSync('public/city-template.json')));
const scope=(level,at=0)=>({at,level,detail:level==='zone'?['B01','B02','B03','B04','B05']:[],boundary:[]});
const run=(level,orders=[])=>replay({...model,scopes:[scope(level)],orders},24);
const all=run('city'), zone=run('zone'), blocks=run('block');
assert.notDeepEqual(all.at(-1).stock,blocks.at(-1).stock,'须按街区合并结算');
assert.notDeepEqual(all.at(-1).stock,zone.at(-1).stock);
assert.notDeepEqual(zone.at(-1).stock,blocks.at(-1).stock);
for(const [i,s] of [blocks,zone,all].entries()) {
 assert.equal(s[1].fine,[0,5,17][i]);
 for(let t=1;t<=24;t++) {
  const before=s[t-1],now=s[t];
  assert.equal(total(now),total(s[0])+now.added-now.consumed-now.removed);
  assert.equal(now.transit.reduce((v,x)=>v+x.amount,0),before.transit.filter(x=>x.due>t).reduce((v,x)=>v+x.amount,0)+now.roads.reduce((v,x)=>v+x.sent,0));
  assert.equal(new Set(now.transit.map(x=>x.id)).size,now.transit.length);
  for(const [j,stock] of now.stock.entries())assert.ok(stock>=0&&stock<=model.nodes[j].capacity);
  for(const [j,r] of now.roads.entries())assert.equal(r.waiting,before.roads[j].waiting+model.roads[j].flow-r.sent);
 }
}
assert.ok(zone[1].transit.some(t=>t.id==='1:R03'&&t.amount>0));
const tiny={...structuredClone(model),roads:[],nodes:structuredClone(model.nodes.slice(0,2)),scopes:[scope('block')]};
tiny.nodes.forEach(n=>Object.assign(n,{supply:0,demand:0,capacity:10}));
const op=(target,value)=>({id:'for'+target,step:1,target,field:'stock',value});
const execute=orders=>{
 const test={...tiny,orders,scopes:[scope('block'),{...scope('zone',1),detail:['B01']},scope('city',2)]};
 const frames=replay(test,3);
 const reordered=structuredClone(test);
 reordered.nodes.reverse();
 assert.deepEqual(replay(reordered,3),frames);
 return frames;
};
assert.deepEqual(execute([])[3].stock,[3,7]);
assert.deepEqual(execute([op('B01',-2),op('B02',2)])[3].stock,[1,9]);
const plus=execute([op('@街区1',2)]);
assert.deepEqual(plus[3].stock,[4,8]);
assert.equal(total(plus[3]),12);
assert.ok(plus[1].allocations.some(a=>a.group==='@街区1'&&a.delta===2));
assert.equal(execute([op('@街区1',12)])[3].unassigned,2);
const reorder=structuredClone(model);
reorder.nodes.reverse();
reorder.roads.reverse();
assert.deepEqual(replay(reorder,24),all);
const branch=structuredClone(model);
branch.scopes=[scope('city'),scope('zone',11),scope('block',16)];
const rerun=replay(branch,24);
assert.deepEqual(rerun.slice(0,12),all.slice(0,12));
let state=structuredClone(all[11]);
const sim=prepare(branch);
for(let t=12;t<=24;t++){
 state=sim.advance(state);
 assert.deepEqual(state,rerun[t]);
}
console.log('PASS 三精度实算、街区余量分配和定向事件、跨区唯一在途、重排、从第 11 步切换');
