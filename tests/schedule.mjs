import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {template,replay} from '../src/sim/engine.ts';
import {packageBytes,readPackage} from '../src/campaign/archive.ts';
assert.ok(fs.existsSync('src/sim/session.ts'),'缺少可重放的推演存档和调度');
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},optimizeDeps:{noDiscovery:true}});
const api=await server.ssrLoadModule('/src/sim/session.ts').finally(()=>server.close());
const {create,restore,fork,run,turn,variant,trial,summary,jobs,edit}=api;
const templateData=JSON.parse(fs.readFileSync('public/city-template.json'));
const transfer=async v=>restore(JSON.parse(await readPackage(new File([packageBytes(v)],'sim.campaign'))));
const log=[];
for(const level of ['city','zone','block']){
 const model=template(templateData);
 model.rules.noise=2;
 model.scopes=[{level,at:0,detail:level==='zone'?['B01','B02','B03','B04','B05']:[],boundary:[]}];
 model.orders.push({id:'rain',step:12,field:'rain',target:'*',value:4});
 const initial=create(model);
 const reference=replay(model,24);
 for(const rhythm of [1,4,'turn']){
   let x=initial;
   const frames=[x.checkpoint];
   while(x.checkpoint.step<24){
     x=run(x,rhythm==='turn'?turn(x):x.checkpoint.step+rhythm,s=>frames.push(s));
   }
   assert.deepEqual(frames,reference);
 }
 const eleven=run(initial,11), before=structuredClone(eleven);
 const old=await transfer(eleven);
 const resumed=[];
 run(old,24,s=>resumed.push(s));
 assert.deepEqual(resumed,reference.slice(12));
 const twelve=run(old,turn(old));
 assert.equal(twelve.checkpoint.step,12);
 assert.deepEqual(twelve.checkpoint,reference[12]);
 assert.deepEqual(run(twelve,24).checkpoint,reference[24]);
 const config={from:4,to:12,interval:4,seed:47,repeats:3,end:24,second:0};
 const batch=jobs(config);
 assert.equal(batch.length,12);
 const outputs=batch.map(job=>trial(old,config,job));
 assert.deepEqual(batch.slice().reverse().map(job=>trial(old,config,job)).reverse(),outputs);
 assert.equal(outputs[0].consumed,reference[24].consumed);
 const selected=variant(old,config,batch[0]);
 const batchTrace=[];
 assert.deepEqual(run(selected,24,s=>batchTrace.push(s)).checkpoint,reference[24]);
 assert.deepEqual(batchTrace,reference.slice(12));
 assert.deepEqual(summary(outputs).map(g=>g.n),[3,3,3,3]);
 assert.deepEqual(await transfer({...old,batch:{config,results:outputs}}),{...old,batch:{config,results:outputs}});
 const taken=run(variant(old,config,batch.at(-1)),24);
 assert.equal(taken.checkpoint.rain,12);
 assert.deepEqual(await transfer(taken),taken);
 assert.deepEqual(eleven,before);
 const branch=fork(old);
 const changed=edit(branch,{id:'storm',target:'*',field:'rain',step:12,value:12});
 const trajectory=replay(changed.model,24);
 assert.equal(trajectory.flatMap(f=>f.events).filter(v=>v==='storm').length,1);
 assert.deepEqual(trajectory.slice(0,12),reference.slice(0,12));
 assert.notEqual(trajectory[12].roads[0].minutes,reference[12].roads[0].minutes);
 assert.equal(changed.parent.id,old.id);
 assert.equal(old.model.orders[0].value,4);
 assert.throws(()=>edit(old,{id:'past',step:11,field:'rain',target:'*',value:9}),/未来/);
 log.push({level,trace:reference.map(s=>[s.step,s.consumed,s.stock,s.events]),outputs});
 if(level==='city'){
   const tiny={...structuredClone(model),roads:[],orders:[],nodes:structuredClone(model.nodes.slice(0,2)).reverse(),
     scopes:[{level:'block',at:0,detail:[],boundary:[]},{level:'zone',at:1,detail:['B01'],boundary:[]},{level:'city',at:2,detail:[],boundary:[]}]};
   tiny.nodes.forEach(n=>Object.assign(n,{supply:0,demand:0,capacity:10}));
   const op=(target,value)=>({step:1,id:'change'+value,target,field:'stock',value});
   for(const [orders,stock] of [[[],[3,7]],[[op('B01',-2),op('B02',2)],[1,9]],[[op('@街区1',2)],[4,8]]]){
      const round=await transfer(run(create({...tiny,orders}),3));
      assert.deepEqual(round.checkpoint.stock,stock);
   }
   assert.throws(()=>run(create({...tiny,nodes:Array.from({length:90},(_,i)=>({...tiny.nodes[0],id:'B'+(i+1).toString().padStart(2,'0')}))}),99999),/重放规模/);
   fs.writeFileSync('docs/m4/fog-step11.campaign',packageBytes(old));
   fs.writeFileSync('docs/m4/fog-batch.campaign',packageBytes({...old,batch:{config,results:outputs}}));
   const cases=[
    [x=>x.checkpoint.stock[1]++,/重放/],[x=>x.model.nodes[0].stock=-2,/库存/],
    [x=>x.model.nodes[1].id=x.model.nodes[0].id,/重复/],
    [x=>x.model.roads[0].to='missing',/连接/],[x=>x.model.scopes[0].level='bad',/精度/],
    [x=>x.model.rules.dryHours=0,/范围/],[x=>x.model.unknown=1,/字段/],
    [x=>x.model.version='missing',/版本/],[x=>x.model.seed='5',/种子/],
    [x=>x.model.nodes[0].points[0][0]=234,/经度/],
    [x=>x.checkpoint.step=1000000,/步/],[x=>x.batch.results[0].consumed++,/结果/],
    [x=>x.batch.results.push(x.batch.results[0]),/重复/],
    [x=>x.model.orders[0].target='bad',/目标/],[x=>x.parent={id:x.id,step:0},/父/]
   ];
   for (const [mutate,pattern] of cases) {
    const doc=structuredClone({...old,batch:{config,results:outputs}});
    mutate(doc);
    assert.throws(()=>restore(doc),pattern);
   }
 }
}
fs.writeFileSync('docs/m4/modes.json',JSON.stringify(log));
console.log('PASS 3 精度 × 1/4 倍、回合、批量、重载逐步对照，接管、去重、分叉、归档与异常样本');
