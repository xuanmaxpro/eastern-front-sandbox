import { check, fields, identifier, inspectDocument, integer } from '../campaign/validation';
import { limit } from '../campaign/archive';
import { prepare, type Frame, type Model, type Order } from './engine';

export type Config = {
  from: number; to: number; interval: number; seed: number; repeats: number; end: number; second: number;
};
export type Job = {id: string; seed: number; rain: number; flow: number};
export type Result = Job & ({error: string} | {
  consumed: number; waiting: number; unmet: number; met: boolean; minutes: number;
});
export type Experiment = {
  schema:'atlas-run-v1'; id:string; title:string; model:Model; checkpoint:Frame;
  parent?: {id:string;step:number};
  batch?: {config:Config;results:Result[]};
};
export function create(model:Model):Experiment {
  return {schema:'atlas-run-v1',id:crypto.randomUUID(),title:model.title,model,checkpoint:prepare(model).initial};
}
export function fork(doc:Experiment):Experiment {
  const id=crypto.randomUUID();
  const {batch:_,...source}=doc;
  const copy=structuredClone(source);
  return {...copy,id,title:doc.model.title.slice(0,100)+' · '+id.slice(0,6),parent:{id:doc.id,step:doc.checkpoint.step}};
}

export function edit(doc:Experiment, order:Order) {
  check(order.step>doc.checkpoint.step,'操作只能安排在未来步骤。');
  const orders=doc.model.orders.filter(o=>o.id!==order.id &&
    (order.field==='stock'||o.target!==order.target||o.step!==order.step||o.field!==order.field));
  check(!doc.model.orders.some(o=>o.id===order.id&&o.step<=doc.checkpoint.step),'已执行操作不可修改');
  const model={...doc.model,orders:[...orders,order].sort((a,b)=>a.step-b.step)};
  prepare(model);
  const next={...doc,model};
  delete next.batch;
  return next;
}

export function turn(doc:Experiment) {
  const stride=240/doc.model.stepMinutes;
  return (Math.floor(doc.checkpoint.step/stride)+1)*stride;
}

export function run(doc:Experiment,end:number,record?:(s:Frame)=>void) {
  integer(end,'目标步',doc.checkpoint.step,100000);
  check((doc.model.nodes.length+doc.model.roads.length)*(end+1)<=3000000,'当前存档的重放规模过大');
  const {advance}=prepare(doc.model);
  let checkpoint=doc.checkpoint;
  while (checkpoint.step<end) {
    checkpoint=advance(checkpoint);
    record?.(checkpoint);
  }
  return {...doc,checkpoint};
}

export function jobs(c:Config) {
  fields(c,'from to interval seed repeats end second');
  integer(c.from,'起始降雨',0,100);
  integer(c.to,'终止降雨',c.from,100);
  integer(c.interval,'间距',1,100);
  integer(c.seed,'种子',0,0xffffffff);
  integer(c.end,'结束步',1,100000);
  integer(c.repeats,'重复次数',1,500);
  integer(c.second,'附加到达量',0,10000);
  const list:Job[]=[];
  for(let i=0;i<c.repeats;i++) {
    const seed=(c.seed+i)>>>0;
    list.push({id:'base-'+i,seed,rain:-1,flow:0});
    for(let rain=c.from;rain<=c.to;rain+=c.interval)
      for(const flow of c.second?[0,c.second]:[0])
        list.push({id:'r'+rain+'-f'+flow+'-'+i,seed,rain,flow});
    check(list.length<=2000,'每批上限 2000 次，请分批保存');
  }
  return list;
}

export function variant(doc:Experiment,c:Config,job:Job) {
  const at=doc.checkpoint.step;
  check(c.end>at,'批量结束步须在当前步之后');
  let branch=fork(doc);
  branch.title=doc.model.title.slice(0,80)+' · '+job.id;
  branch.model.streams=branch.model.streams.filter(v=>v.at<at).concat({at,seed:job.seed});
  if (job.rain>=0) branch=edit(branch,{step:at+1,target:'*',field:'rain',value:job.rain,id:'batch.rain.'+at});
  if (job.flow) {
    const road=prepare(branch.model).roads[0];
    check(road,'没有可调整的道路');
    branch=edit(branch,{step:at+1,target:road.id,field:'flow',value:job.flow,id:'batch.flow.'+at});
  }
  return branch;
}

export function trial(doc:Experiment,c:Config,job:Job):Result {
  try {
    const s=run(variant(doc,c,job),c.end).checkpoint;
    return {...job,consumed:s.consumed,waiting:s.roads.reduce((a,r)=>a+r.waiting,0),
      unmet:s.unmet,met:s.met,minutes:s.roads[0]?.minutes??0};
  } catch(e) {
    return {...job,error:e instanceof Error?e.message:'试验未完成'};
  }
}
export function summary(results:Result[],field:'waiting'|'consumed'|'unmet'|'minutes'='waiting') {
  const baselines=new Map<number,number>();
  for(const r of results) if (r.rain<0 && !('error' in r)) baselines.set(r.seed,r[field]);
  const groups=new Map<string,Result[]>();
  for(const r of results) {
    const key=r.rain<0?'对照':r.rain+' mm/h'+(r.flow?' · 流量 '+r.flow:'');
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(r);
  }
  return [...groups].map(([label,rows])=>{
    const values:number[]=[],paired:number[]=[];
    let met=0;
    for(const r of rows) if(!('error' in r)) {
      values.push(r[field]);
      if(r.met)met++;
      if(baselines.has(r.seed))paired.push(r[field]-baselines.get(r.seed)!);
    }
    values.sort((a,b)=>a-b);
    const q=(p:number)=>values[Math.ceil(p*values.length)-1]??null;
    return {label,n:values.length,failed:rows.length-values.length,p05:q(.05),median:q(.5),p95:q(.95),
      rate:values.length?Math.round(100*met/values.length):null,
      pairs:paired.length,delta:paired.length?paired.reduce((a,b)=>a+b,0)/paired.length:null};
  });
}

function label(value:unknown, max=120) {
  check(typeof value==='string' && value.trim() && value.length<=max,'名称或来源缺失或过长');
}
function points(list:unknown, min:number) {
  check(Array.isArray(list)&&list.length>=min&&list.length<=4096,'地物坐标数量不合要求');
  for(const p of list) {
    check(Array.isArray(p)&&p.length===2,'坐标须为经纬度对');
    check(Number.isFinite(p[0])&&Math.abs(p[0])<=180,'经度超出范围');
    check(Number.isFinite(p[1])&&Math.abs(p[1])<=90,'纬度超出范围');
  }
}
export function validateModel(m:Model) {
  fields(m,'version title start source stepMinutes nodes roads orders seed rules scopes streams land');
  check(m.version==='fog-1','未知的情景或规则版本');
  label(m.title);label(m.source,500);
  check(typeof m.start==='string' && /^\d{4}-\d\d-\d\d$/.test(m.start) &&
    Number.isFinite(Date.parse(m.start)) && new Date(m.start).toISOString().startsWith(m.start),'情景起始日期错误');
  check([30,60].includes(m.stepMinutes),'此版本仅支持 30 或 60 分钟步长');
  integer(m.seed,'种子',0,0xffffffff);
  const rules=m.rules;
  fields(rules,'rainEffect fatigueEffect maintenance dryHours shift recovery noise target deadline');
  for(const v of [rules.rainEffect,rules.fatigueEffect,rules.maintenance])check(typeof v==='boolean','规则开关类型错误');
  integer(rules.dryHours,'干燥时间',1,96);
  integer(rules.recovery,'休息恢复',0,100);
  integer(rules.shift,'工作时间',0,24);
  integer(rules.target,'目标',1);
  integer(rules.deadline,'截止步',1,100000);
  integer(rules.noise,'随机到达量',0,100);
  check(Array.isArray(m.land)&&m.land.length<=4096,'背景地物数量错误');
  for (const g of m.land) {
    fields(g,'kind points');
    check(g.kind==='water'||g.kind==='park','背景地物类型无效');
    points(g.points,3);
  }
  const ids=new Set<string>();
  function unique(id:string) {
    identifier(id);
    check(!ids.has(id),'编号重复 '+id);
    ids.add(id);
  }
  check(Array.isArray(m.nodes)&&m.nodes.length>0&&m.nodes.length<=10000,'建筑数量错误');
  for(const n of m.nodes) {
    fields(n,'id name district points capacity stock supply demand staff equipment down fatigue');
    unique(n.id);label(n.name);label(n.district,96);points(n.points,3);
    integer(n.capacity,'容量',0,1000000);
    integer(n.stock,'初始库存',0,n.capacity);
    integer(n.supply,'补充',0,10000);
    integer(n.demand,'消耗',0,10000);
    integer(n.staff,'人手',0,10000);
    integer(n.fatigue,'疲劳度',0,100);
    integer(n.equipment,'设备',1,10000);
    integer(n.down,'停用',0,n.equipment);
  }
  check(Array.isArray(m.scopes)&&m.scopes.length>0&&m.scopes.length<=256&&m.scopes[0]?.at===0,'缺少初始精度');
  let at=-1;
  for(const s of m.scopes) {
    fields(s,'at level detail boundary');
    integer(s.at,'精度切换步',at+1,100000);
    at=s.at;
    check(['city','block','zone'].includes(s.level)&&Array.isArray(s.detail)&&s.detail.every(id=>ids.has(id)) &&
      new Set(s.detail).size===s.detail.length && (s.level==='zone'?s.detail.length>0:!s.detail.length),'精度或精细区编号无效');
    points(s.boundary,0);
  }
  check(Array.isArray(m.roads)&&m.roads.length<=20000,'街道数量错误');
  for(const r of m.roads) {
    fields(r,'id from to points minutes slope paved limit flow waiting');
    unique(r.id);identifier(r.from);identifier(r.to);points(r.points,2);
    integer(r.minutes,'基础耗时',1,1440);
    integer(r.slope,'坡度',0,100);
    check(typeof r.paved==='boolean','路面类型不符');
    integer(r.limit,'通行上限',0,10000);
    integer(r.flow,'到达率',0,10000);
    integer(r.waiting,'等待量',0,1000000);
  }
  check(Array.isArray(m.orders)&&m.orders.length<=10000,'操作数量错误');
  for(const o of m.orders) {
    fields(o,'id target step field value');
    identifier(o.id);label(o.target);
    check(typeof o.field==='string','操作字段错误');
  }
  check(Array.isArray(m.streams)&&m.streams.length<=256,'随机流数量错误');
  at=-1;
  for(const v of m.streams) {
    fields(v,'at seed');integer(v.seed,'随机种子',0,0xffffffff);
    integer(v.at,'随机流步号',at+1,100000);
    at=v.at;
  }
  prepare(m);
}

export function restore(raw:unknown):Experiment {
  inspectDocument(raw);
  check(new TextEncoder().encode(JSON.stringify(raw)).length<=limit,'推演包超过 3 MiB');
  fields(raw,'schema id title model checkpoint','parent batch');
  check(raw.schema==='atlas-run-v1','推演存档版本不兼容');
  identifier(raw.id);label(raw.title);
  const doc=raw as unknown as Experiment;
  validateModel(doc.model);
  const step=doc.checkpoint?.step;
  integer(step,'当前步',0,100000);
  const size=doc.model.nodes.length+doc.model.roads.length;
  if ('parent' in raw) {
    fields(raw.parent,'id step');identifier(raw.parent.id);
    check(raw.parent.id!==doc.id,'父分支不能引用自身');
    integer(raw.parent.step,'分叉步',0,step);
  }
  const expected=run(create(doc.model),step);
  check(JSON.stringify(expected.checkpoint)===JSON.stringify(doc.checkpoint),'检查点与逐步重放不符，请保留原始文件');
  if ('batch' in raw) {
    fields(raw.batch,'config results');
    const {config,results}=doc.batch!;
    const catalog=new Map(jobs(config).map(j=>[j.id,j]));
    check(config.end>step && Array.isArray(results) && results.length<=2000,'批量结果数量或结束步错误');
    check(size*results.length*(config.end-step)<=5000000,'批量重放规模过大');
    for(const r of results) {
      const job=catalog.get(r?.id);
      check(job,'重复或未知试验编号');
      catalog.delete(job.id);
      check(JSON.stringify(r)===JSON.stringify(trial(expected,config,job)),'试验结果与重放不符 '+job.id);
    }
  }
  return doc;
}
