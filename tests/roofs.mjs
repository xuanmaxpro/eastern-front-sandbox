import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import fs from 'node:fs';
import {chromium} from 'playwright-core';
import {buildingPicker} from '../src/lab/picking.ts';
import {roofMesh} from '../src/lab/roof.ts';

// A ray just above the sloping eave must not hit the imaginary top of a box.
const pt=(x,y)=>[x/111320,y/111320];
const b={id:'house',base:0,height:9,roofHeight:3,center:pt(6,4),
  ring:[pt(0,0),pt(12,0),pt(12,8),pt(0,8),pt(0,0)],roof:'pyramidal'};
const view=([x,y],h)=>[x*111320,y*111320-h];
const raw=()=>b.id;
const pick=buildingPicker([b],view,raw,roofMesh);
assert.equal(pick([.1,-8.5]).id,'','坡屋檐上方必须留空');
assert.equal(buildingPicker([b],view,raw)([.1,-8.5]).id,b.id,'平顶引擎应保持原轮廓');
assert.equal(pick([4,-5.5]).id,b.id);
assert.equal(pick([4,4]).id,b.id);
assert.equal(buildingPicker([b],view,()=>undefined,roofMesh,()=>false)([4,4]).id,'');
const steep=([x,y],z)=>[x*111320,y*111320-z*2.14];
const apex=steep(b.center,b.height);
const fromBelow=buildingPicker([b],steep,raw,roofMesh);
assert.equal(fromBelow(apex).id,b.id,'视线贴近屋脊时应能点选实际顶点');
assert.equal(fromBelow([apex[0],apex[1]-.001]).id,'');
assert.equal(roofMesh({...b,holes:[b.ring]}),undefined);
assert.equal(roofMesh({...b,roof:'flat'}),undefined);
assert.equal(roofMesh({...b,roofHeight:0}),undefined);
assert.equal(roofMesh({...b,ring:[pt(0,0),pt(8,0),pt(8,1),pt(1,1),pt(1,8),pt(0,8),pt(0,0)]}),undefined);
const area=([a,c,d])=>((c[0]-a[0])*(d[1]-a[1])-(d[0]-a[0])*(c[1]-a[1]))*111320**2/2;
for(const roof of ['pyramidal','hipped','gabled']){
  for(const ring of [b.ring,b.ring.toReversed()]){
    const {eaves,faces}=roofMesh({...b,roof,ring});
    assert.equal(eaves,6);
    assert.equal(faces.length,roof==='pyramidal'?4:6);
    assert.equal(faces.filter(t=>Math.abs(area(t))<1e-6).length,roof==='gabled'?2:0);
    assert.ok(Math.abs(faces.reduce((s,t)=>s+area(t),0)-96)<1e-6);
  }
}
const counts={},city=name=>{
  const base='public/atlas/buildings/'+name;
  const original=JSON.parse(fs.readFileSync(base+'.json'));
  const {blocks,style}=JSON.parse(gunzipSync(fs.readFileSync(base+'.pack')));
  const parts=JSON.parse(fs.readFileSync('data/suburbs/manifest.json')).cities[name]?.tiles??[];
  const outer=parts.flatMap(p=>JSON.parse(fs.readFileSync('data/suburbs/'+p.file)));
  return original.map(b=>Object.assign(b,style[b.id])).concat(blocks,outer);
};
for(const name of ['kyiv','avdiivka','bakhmut','mariupol']){
  const tally=counts[name]={pyramidal:0,hipped:0,gabled:0,inferred:0};
  for(const block of city(name)){
    const mesh=roofMesh(block);
    if(!mesh)continue;
    tally[block.roof??'inferred']++;
    if(!block.roof)assert.ok(block.kind==='house'&&block.height<=7&&block.ring.length===5);
    assert.ok(!block.holes?.length&&mesh.eaves>0);
    const size=mesh.edge.reduce((s,p,i,r)=>s+area([block.center,p,r[(i+1)%r.length]]),0);
    const covered=mesh.faces.reduce((s,t)=>s+Math.abs(area(t)),0);
    assert.ok(Math.abs(size-covered)<1e-4,block.id+' roof must preserve footprint');
    for(const face of mesh.faces){
      assert.equal(Math.max(...face.map(q=>q[2])),block.height);
      assert.equal(Math.min(...face.map(q=>q[2])),mesh.eaves);
    }
  }
}
assert.ok(roofMesh({...b,roof:undefined,kind:'house',height:6,roofHeight:undefined}));
assert.equal(roofMesh({...b,roof:undefined,kind:'industrial',height:6}),undefined);
assert.equal(roofMesh({...b,roof:undefined,kind:'house',height:9}),undefined);
console.log('Roof geometry',counts);
if(process.argv.includes('--unit'))process.exit(0);

const dev=process.argv.includes('--dev');
const url=dev?'http://127.0.0.1:4201':(process.env.BASE_URL||'http://127.0.0.1:4173');
const out='test-results/m10/roofs/';
fs.mkdirSync(out,{recursive:true});
const checks=[],errors=[];
let browser,server;
try{
  if(dev){
    server=await (await import('vite')).createServer({
      configFile:false,server:{host:'127.0.0.1',port:4201,strictPort:true,hmr:false,watch:null},
      optimizeDeps:{entries:['lab/index.html']},cacheDir:'artifacts/m10/picking-vite',
    });
    await server.listen();
  }
  browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--enable-gpu','--ignore-gpu-blocklist']});
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  page.on('pageerror',e=>errors.push(e.message));
  const probe=(action,options)=>page.evaluate(([a,o])=>window.labProbe(a,o),[action,options]);
  const canvas=page.locator('.lab-map canvas');
  for(const [site,ids] of [['kyiv',['w45565614','w118190496','w36917689']],['mariupol',['w584367884']]]){
    await page.goto(url+'/lab/?measure=1&site='+site+'&layer=buildings&engine=cesium');
    await page.locator('main[data-engine=cesium][data-layer=buildings][data-status=ready]').waitFor();
    await page.locator('.labels').click();
    const source=city(site);
    for(const id of ids){
      const block=source.find(q=>q.id===site+'-'+id);
      const {edge,faces,eaves}=roofMesh(block),[lon,lat]=block.center;
      const ground=await probe('height',{lon,lat});
      // Look directly across the long side. Sample the near roof face and the
      // far empty strip that the former full-height extrusion used to occupy.
      const [a,c]=edge;
      const bearing=Math.atan2(c[1]-a[1],(a[0]-c[0])*Math.cos(lat*Math.PI/180))*180/Math.PI;
      await page.locator('.reset').click();
      await probe('set',{lon,lat,zoom:19,pitch:52,bearing});
      await page.waitForTimeout(650);
      const far=await probe('project',{lon:(a[0]+c[0])/2,lat:(a[1]+c[1])/2,z:ground+(eaves+block.height)/2});
      const near=faces.find(t=>t[0]===edge[2]&&t[1]===edge[3]);
      const avg=i=>near.reduce((s,q)=>s+q[i],0)/3;
      const slope=await probe('project',{lon:avg(0),lat:avg(1),z:ground+avg(2)});
      const click=async point=>{
        const result=await probe('pick',{point});
        await canvas.click({position:{x:point[0],y:point[1]}});
        return {point,native:result.native??'',computed:result.id,selected:await page.evaluate(()=>window.labMeasure().selected)};
      };
      await page.screenshot({path:out+block.id+'.png'});
      const gap=await click(far),surface=await click(slope);
      const row={id:block.id,shape:block.roof,height:block.height,eaves,gap,surface};
      checks.push(row);
      console.log(JSON.stringify(row));
      assert.equal(gap.computed,gap.native);
      assert.equal(gap.selected,gap.native);
      for(const key of ['native','computed','selected']){
        assert.notEqual(gap[key],block.id,'悬空区域不应命中原平顶');
        assert.equal(surface[key],block.id,'坡面应命中对应楼体');
      }
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS physical roof geometry, eaves, native and canvas selections');
}finally{
  fs.writeFileSync(out+'results.json',JSON.stringify({counts,checks,errors},null,2));
  await browser?.close();
  await server?.close();
}
