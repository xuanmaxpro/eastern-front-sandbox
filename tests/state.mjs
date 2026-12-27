import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'vite';
import { extended } from './packages.mjs';
import { packageBytes, readPackage } from '../src/campaign/archive.ts';
import { SAMPLE_CAMPAIGN, chapterEvents, validateCampaign } from '../src/campaign/model.ts';

const server = await createServer({ configFile:false, server:{middlewareMode:true,hmr:false,watch:null}, optimizeDeps:{noDiscovery:true} });
const { parseDocument, migrate, fork } = await server.ssrLoadModule('/src/campaign/scenario.ts').finally(()=>server.close());
const raw = structuredClone(extended);
const [,second] = raw.cities[0].geography.filter(x=>x.kind==='building');
Object.assign(second,{id:'b2',height:18,blockId:'blockA',source:'测试档案'});
const original = structuredClone(raw);
const { pack, notices } = parseDocument(raw);
assert.ok(notices.join(' ').includes('custom') && notices.join(' ').includes('extra'));
assert.ok(!chapterEvents(pack.snapshots,0).some(e=>e.date));
assert.ok(chapterEvents(pack.snapshots,1).some(e=>e.date==='1900-03-02'));
const sample = migrate(SAMPLE_CAMPAIGN,0);
assert.equal(parseDocument(sample).pack.schema,'campaign-sandbox-v1');
const doc = migrate(raw,0);
assert.deepEqual(raw,original);
assert.equal(doc.history.cities[0].geography.find(x=>x.id==='b1').custom.year,1900);
assert.equal(validateCampaign(doc.history).errors.length,0);
const cp = doc.checkpoint;
for (const [id,n] of [['b1',3],['b2',7]]) {
  doc.objects.find(x=>x.id===id).initial=n;
  cp.balances.find(x=>x.id===id).amount=n;
}
cp.step=11;
cp.log.push({id:'past',step:2,objectId:'b1',delta:1,reason:'入库'},{id:'used',step:4,objectId:'b1',delta:-1,reason:'领用'});
cp.queue.push({id:'future',step:12,objectId:'b2',delta:2,reason:'补充'});
cp.randomState=272; cp.completedTrials=['trial1'];
cp.balances.find(x=>x.id==='b2').inTransit=2;
doc.extensions={memo:{value:'原样保留'}};
const archive = data=>new File([packageBytes(data)],'test.campaign');
const save = async data=>parseDocument(JSON.parse(await readPackage(archive(data)))).document;
const restored=await save(doc);
assert.deepEqual(restored,doc);
const reordered=structuredClone(restored);
reordered.history.cities[0].geography.reverse(); reordered.objects.reverse(); reordered.checkpoint.balances.reverse();
const next=await save(reordered);
assert.deepEqual(next,reordered);
const sortById=items=>[...items].sort((a,b)=>a.id.localeCompare(b.id));
for (const [a,b] of [[next.objects,doc.objects],[next.history.cities[0].geography,doc.history.cities[0].geography],[next.checkpoint.balances,cp.balances]]) assert.deepEqual(sortById(a),sortById(b));
const branch=fork(next,'b1',3);
assert.equal(branch.parent.id,doc.id);
assert.equal(branch.parent.step,11);
assert.equal(branch.checkpoint.queue.length,2);
assert.deepEqual(next,reordered);
assert.deepEqual(await save(branch),branch);
const bad=[
  [d=>d.objects.push(d.objects[0]), /重复/],
  [d=>d.objects[0].id=null, /字段 id|编号/],
  [d=>d.objects[0].kind='unknown', /类型/],
  [d=>d.objects[0].initial=NaN, /范围|整数/],
  [d=>d.rules.unit='吨', /单位/],
  [d=>d.history.id=null, /编号|为空/],
  [d=>d.history.dataVersion='next', /版本/],
  [d=>d.history.cities[0].geography[0].points[0].push(null), /经纬度|空/],
  [d=>d.history.snapshots[0].events[0].summary=null, /空/],
  [d=>d.maps[0].version='other', /atlas-base@other/],
  [d=>d.checkpoint.randomState=-1, /随机状态/],
  [d=>d.checkpoint.completedTrials=['n','n'], /重复/],
  [d=>d.checkpoint.balances[0].waiting=1e12, /等待量/],
  [d=>d.rules.version='next', /规则/],
  [d=>d.history.snapshots.reverse(), /升序/],
  [d=>d.history.snapshots[0].date='1900-02-30', /日期/],
  [d=>d.history.cities[0].geography[1].blockId='absent', /引用/],
  [d=>d.history.cities[0].geography[1].height=-1, /height/],
  [d=>delete d.history.cities[0].geography[0].id, /编号/],
  [d=>d.checkpoint.queue[0].step=11, /步/],
  [d=>d.checkpoint.queue[0].objectId='absent', /引用/],
  [d=>d.checkpoint.log.reverse(), /步/],
  [d=>d.checkpoint.queue[0].id='past', /重复/],
  [d=>d.checkpoint.balances.pop(), /库存|余额/],
  [d=>d.checkpoint.balances[0].amount++, /日志/],
  [d=>d.checkpoint.log[0].delta=1.5, /整数/],
  [d=>d.camera={zoom:9}, /camera/],
  [d=>d.rules.code='abc', /code/],
  [d=>d.extensions.url='javascript:alert(1)', /链接/],
  [d=>d.extensions.url='http://localhost/', /链接/],
  [d=>d.maps=[{id:'atlas-base',version:'9'},{id:'new',version:'3'}], /atlas-base@9.*new@3/],
  [d=>d.extensions.list=Array(100001).fill({}), /对象/],
];
for (const [change,pattern] of bad) {
  const copy=structuredClone(doc);change(copy);
  assert.throws(()=>parseDocument(copy),pattern,String(change));
}
assert.ok(parseDocument({...raw,source:'https://example.org/'}).notices.join(' ').includes('链接'));
fs.writeFileSync('test-results/packages/extended.json',JSON.stringify(raw));
fs.writeFileSync('test-results/packages/fog.campaign',packageBytes(doc));
fs.writeFileSync('test-results/packages/reordered.campaign',packageBytes(reordered));
console.log('PASS copy migration v1/v2, events, original, reordered geography, all fields, 3 + 7, step 11, queue, branch isolation and '+bad.length+' invalid scenarios');
