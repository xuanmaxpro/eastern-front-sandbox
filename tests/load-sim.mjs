import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { template,prepare } from '../src/sim/engine.ts';
const fog=template(JSON.parse(fs.readFileSync('public/city-template.json')));
const durations=[];
const synth=(n,m)=>{
  const key=i=>'b'+String(i).padStart(6,'0');
  return {...fog,nodes:Array.from({length:n},(_,i)=>({...fog.nodes[i%17],district:'d'+Math.floor(i/8),id:key(i)})),
    roads:Array.from({length:m},(_,j)=>({...fog.roads[j%11],id:'r'+j,from:key(j%n),to:key((j+1)%n)}))};
};
for(const [name,n,m] of [['fog',17,11],['S1',100,300],['S2',1000,3000],['city4',6437,34674],['S3',12874,69348]]){
 const model=name==='fog'?fog:synth(n,m);
 const times=[];
 const stamps=[];
 for(const reuse of [false,true]){
   const t=performance.now();
   const sim=prepare(model);
   let state=sim.initial;
   const fingerprints=[];
   let elapsed=performance.now()-t;
   for(let step=1;step<=24;step++){
     const start=performance.now();
     state=(reuse?sim:prepare(model)).advance(state);
     elapsed+=performance.now()-start;
     const digest=createHash('sha256').update(JSON.stringify(state)).digest('hex');
     if(reuse)assert.equal(digest,stamps[0][step-1],name+' state '+step);
     fingerprints.push(digest);
   }
   times.push(Math.round(elapsed*100)/100);
   stamps.push(fingerprints);
 }
 durations.push({name,n,m,referenceMs:times[0],reusedMs:times[1],fingerprints:stamps[0]});
 console.log(name,n,m,times,'24/24 steps identical');
 fs.writeFileSync('docs/m4/stress.json',JSON.stringify(durations,null,2));
}
