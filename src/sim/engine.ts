import type { CampaignPackage, LocalGeometry } from '../campaign/model';

export type Building = {
  id: string; name: string; district: string; points: LocalGeometry['points'];
  stock: number; capacity: number; supply: number; demand: number;
  staff: number; equipment: number; down: number; fatigue: number;
};
export type Road = {
  id: string; from: string; to: string; points: LocalGeometry['points'];
  minutes: number; slope: number; paved: boolean; limit: number; flow: number; waiting: number;
};
export type Level = 'city' | 'zone' | 'block';
export type Scope = { at: number; level: Level; detail: string[]; boundary: [number,number][] };
export type Model = {
  version: 'fog-1'; title: string; start: string; source: string; stepMinutes: number;
  land: {kind:'park'|'water';points:LocalGeometry['points']}[];
  scopes: Scope[]; streams: { at: number; seed: number }[];
  nodes: Building[]; roads: Road[]; orders: Order[]; seed: number;
  rules: { dryHours: number; rainEffect: boolean; fatigueEffect: boolean; maintenance: boolean;
    shift: number; recovery: number; noise: number; target: number; deadline: number };
};
export type Order = { id: string; step: number; target: string; field: 'stock'|'rain'|'flow'|'open'|'limit'|'supply'|'demand'|'repair'; value: number };
export type Frame = {
  step: number; stock: number[]; rain: number; wet: number; met: boolean;
  roads: { waiting: number; sent: number; minutes: number; flow: number; limit: number; open: boolean }[];
  crew: { fatigue: number; supply: number; demand: number; available: number; down: number; repairing: number; due: number }[];
  transit: { id: string; amount: number; to: number; due: number }[];
  added: number; consumed: number; removed: number; unassigned: number; unmet: number;
  events: string[]; fine: number;
  allocations: { group: string; delta: number; reason: string; shares: number[] }[];
};

const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);
export const total = (s: Frame) => sum(s.stock) + s.unassigned + s.transit.reduce((v, x) => v + x.amount, 0);
const byId = (a: {id: string}, b: {id: string}) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

// Largest remainder, then stable ID order. Limits are integer shares, never weights with zero capacity.
export function allocate(count: number, limits: number[]) {
  const pool = sum(limits);
  if (count >= pool) return limits.slice();
  const big = !Number.isSafeInteger(pool*count);
  const shares = limits.map(n => big ? Number(BigInt(n)*BigInt(count)/BigInt(pool)) : Math.floor(n * count / pool));
  let left = count - sum(shares);
  if (left) {
    const order = limits.map((n, i) => ({i, r: big ? Number(BigInt(n)*BigInt(count)%BigInt(pool)) : n * count % pool})).sort((a,b) => b.r - a.r || a.i - b.i);
    for (const {i} of order) {
      shares[i]++;
      if (!--left) break;
    }
  }
  return shares;
}

// Explicitly fictional routes. A crossing in the source geometry never creates a connection.
const links = [[0,3],[4,1],[2,5],[6,8],[0,1],[5,4],[7,6],[9,12],[11,14],[13,16],[15,14]];
export function template(pack: CampaignPackage): Model {
  const geo = pack.cities?.[0]?.geography ?? [];
  const features = (kind: string) => geo.filter(g => g.kind === kind).sort((a,b) =>
    a.points[0][0] - b.points[0][0] || a.points[0][1] - b.points[0][1]);
  const nodes = features('building').map((g,i) => ({
    id:g.id ?? 'B'+String(i+1).padStart(2,'0'), name:i === 0 ? pack.cities![0].name+'市集' : (i+1)+' 号楼',
    district:g.blockId ?? '街区'+(1+Math.floor(i/5)), points:g.points, stock:[3,7][i] ?? 12,
    capacity:36, staff:10, equipment:2, down:0, fatigue:0, supply:i%3===0 ? 5 : 2, demand:i%3===0 ? 1 : 3,
  }));
  if (!nodes.length) throw Error('缺少建筑轮廓。请补录逐栋资料，或单独打开雾河城虚构模板。');
  const roads = features('street').map((g,i) => {
    const [from,to] = links[i] ?? [i,i+1];
    return {id:g.id ?? 'R'+String(i+1).padStart(2,'0'), from:nodes[from%nodes.length].id,
      to:nodes[to%nodes.length].id, points:g.points, minutes:45, slope:i%4, paved:i%2===1, limit:4, flow:3, waiting:0};
  }).filter(r => r.from !== r.to);
  return {version:'fog-1', title:pack.cities![0].name+' · 虚构市集', start:pack.snapshots[0].date.slice(0,10),
    source:pack.title, stepMinutes:60, nodes, roads, orders:[], seed:47,
    land:geo.flatMap(g=>g.kind==='park'||g.kind==='water'?[{kind:g.kind,points:g.points}]:[]),
    streams:[], scopes:[{at:0,level:'city',detail:[],boundary:[]}],
    rules:{dryHours:4,rainEffect:true,fatigueEffect:true,maintenance:true,shift:16,recovery:8,noise:0,target:650,deadline:24}};
}

export const bounds = {stock:[-100000,100000], rain:[0,100], open:[0,1], flow:[0,10000],
  limit:[0,10000], supply:[0,10000], demand:[0,10000], repair:[1,96]};

// Counter-based draw per road and step. Worker scheduling cannot advance a shared stream.
function jitter(seed: number, id: string, step: number, noise: number) {
  if (!noise) return 0;
  let hash = seed ^ Math.imul(step, 0x9e3779b1);
  for (let i=0;i<id.length;i++) hash = Math.imul(hash ^ id.charCodeAt(i),16777619);
  hash = Math.imul(hash ^ (hash >>> 16),0x45d9f3b);
  return ((hash ^ (hash >>> 16)) >>> 0) % (2*noise+1) - noise;
}

export function prepare(model: Model) {
  const nodes = [...model.nodes].sort(byId);
  const roads = [...model.roads].sort(byId);
  const index = new Map(nodes.map((n,i) => [n.id,i]));
  const {rules} = model;
  const districts = new Map<string,number[]>();
  for (const [i,n] of nodes.entries()) {
    const key = '@'+n.district;
    if (!districts.has(key)) districts.set(key,[]);
    districts.get(key)!.push(i);
  }
  const roadIds = new Map(roads.map((r,i) => [r.id,i]));
  const calendar = new Map<number,Order[]>(), ids = new Map<string,Order>();
  for (const op of [...model.orders].sort(byId)) {
    const other = ids.get(op.id);
    if (other) {
      if (other.step!==op.step || other.target!==op.target || other.field!==op.field || other.value!==op.value)
        throw Error('重复操作编号 '+op.id);
      continue;
    }
    ids.set(op.id,op);
    const road = ['open','flow','limit'].includes(op.field);
    if (!(op.field==='rain' ? op.target==='*' : road ? roadIds.has(op.target) : index.has(op.target) || (op.field==='stock' && districts.has(op.target)))) throw Error('操作目标无效 '+op.target);
    if (!Object.hasOwn(bounds,op.field) || !Number.isInteger(op.value) || op.value<bounds[op.field][0] ||
      op.value>bounds[op.field][1] || !Number.isInteger(op.step) || op.step<1 || op.step>100000)
      throw Error('操作步号或参数超出范围 '+op.id);
    const day = calendar.get(op.step) ?? [];
    if (op.field!=='stock' && day.some(o=>o.field===op.field && o.target===op.target))
      throw Error('第 '+op.step+' 步冲突，请先撤回已有操作 '+op.target+' / '+op.field);
    day.push(op);
    calendar.set(op.step,day);
  }
  const starts = roads.map(r=>index.get(r.from)!);
  const ends = roads.map(r=>index.get(r.to)!);
  if (roads.some((_,i)=>starts[i]===undefined || ends[i]===undefined || starts[i]===ends[i]))
    throw Error('街道连接目标错误');
  function partition(scope: Scope) {
    const fine = new Set(scope.level==='city'?index.keys():scope.level==='zone'?scope.detail:[]);
    const names = nodes.map(n=>fine.has(n.id)?n.id:'@'+n.district);
    const groups = new Map<string,number[]>();
    for (const [i,name] of names.entries()) {
      if (!groups.has(name)) groups.set(name,[]);
      groups.get(name)!.push(i);
    }
    const exits = new Map<string,number[]>(), lanes = new Map<string,number[]>();
    for (let j=0;j<roads.length;j++) {
      const start = names[starts[j]], end = names[ends[j]];
      if (!exits.has(start)) exits.set(start,[]);
      exits.get(start)!.push(j);
      if (start.startsWith('@') && end.startsWith('@')) {
        const key = JSON.stringify([start,end]);
        if (!lanes.has(key)) lanes.set(key,[]);
        lanes.get(key)!.push(j);
      }
    }
    return {fine:fine.size,names,groups,exits,lanes};
  }
  const scopes = [...model.scopes].sort((a,b)=>a.at-b.at);
  const layouts = new Map<number,ReturnType<typeof partition>>();
  function layout(step:number) {
    let i=scopes.length-1;
    while (i>0 && scopes[i].at>step) i--;
    const at=scopes[i];
    if (!layouts.has(at.at)) layouts.set(at.at,partition(at));
    return layouts.get(at.at)!;
  }
  const initial: Frame = {
    step:0, stock:nodes.map(n=>n.stock), rain:0, wet:0, met:false,
    roads:roads.map(r=>({waiting:r.waiting,sent:0,minutes:r.minutes,flow:r.flow,limit:r.limit,open:true})),
    crew:nodes.map(n=>({fatigue:n.fatigue,available:n.equipment-n.down,down:n.down,repairing:0,due:0,supply:n.supply,demand:n.demand})),
    transit:[], added:0, consumed:0, removed:0, unassigned:0, unmet:0, events:[], fine:layout(0).fine, allocations:[],
  };
  function advance(prev: Frame): Frame {
    const step = prev.step + 1;
    const {fine,groups,exits,lanes,names} = layout(prev.step);
    const rate = (n:number) => Math.floor(step*n*model.stepMinutes/60) - Math.floor((step-1)*n*model.stepMinutes/60);
    const next: Frame = {...prev,step,stock:prev.stock.slice(),transit:[],events:[],fine,allocations:[],
      roads:prev.roads.map(r=>({...r,sent:0})),crew:prev.crew.map(v=>({...v}))};
    function change(group:string, members:number[], delta:number, reason:string) {
      if (!delta) return 0;
      const sign = Math.sign(delta);
      if (members.length===1) {
        const i=members[0];
        const n=sign>0 ? Math.min(delta,nodes[i].capacity-next.stock[i]) : Math.min(-delta,next.stock[i]);
        next.stock[i]+=sign*n;
        if (sign>0) next.unassigned+=delta-n;
        return n;
      }
      const limits=members.map(i=>sign>0 ? nodes[i].capacity-next.stock[i] : next.stock[i]);
      const shares=allocate(Math.abs(delta),limits);
      members.forEach((i,k)=>{ next.stock[i]+=sign*shares[k] });
      const done=sum(shares);
      if (sign>0) next.unassigned+=delta-done;
      next.allocations.push({group,delta,reason,shares});
      return done;
    }
    const hours = model.stepMinutes/60;
    for (const [i,c] of next.crew.entries()) if (c.due===step) {
      c.available += c.repairing;
      c.repairing = c.due = 0;
      next.events.push('restored:'+nodes[i].id);
    }
    for (const {id,target,field,value} of calendar.get(step) ?? []) {
      next.events.push(id);
      const i=index.get(target)!;
      switch (field) {
        case 'rain': next.rain=value; break;
        case 'stock': {
          const done=change(target,districts.get(target) ?? [i],value,id);
          if (value<0 && done!==-value) throw Error('第 '+step+' 步 '+target+' 库存不足，操作 '+id);
          if (value<0) next.removed-=value;
          else next.added+=value;
          break;
        }
        case 'supply': case 'demand': next.crew[i][field]=value; break;
        case 'repair': {
          if (!rules.maintenance) break;
          const c=next.crew[i];
          if (c.repairing || !c.available) throw Error(target+' 无可维护设备，操作 '+id);
          c.repairing=c.available;
          c.available=0;
          c.due=step+Math.ceil(value/hours);
          break;
        }
        case 'flow': case 'limit': next.roads[roadIds.get(target)!][field]=value; break;
        case 'open': next.roads[roadIds.get(target)!].open=Boolean(value); break;
      }
    }
    next.wet = !rules.rainEffect ? 0 : next.rain
      ? Math.min(100,prev.wet+Math.ceil(next.rain*5*hours))
      : Math.max(0,prev.wet-Math.ceil(100*hours/rules.dryHours));
    for (const cargo of prev.transit) {
      if (cargo.due === step) {
        const dest=names[cargo.to];
        change(dest,groups.get(dest)!,cargo.amount,cargo.id);
      }
      else next.transit.push(cargo);
    }
    for (const [name,members] of groups) {
      let supplied=0, requested=0;
      for (const i of members) {
        const n=nodes[i], c = next.crew[i];
        const working = ((step-1)*hours)%24 < rules.shift && c.available>0 && n.staff>0;
        const efficiency = rules.fatigueEffect ? 100-c.fatigue : 100;
        const output = Math.min(c.supply,n.staff);
        const supply = working ? rate(Math.floor(output*efficiency*c.available/(100*n.equipment))) : 0;
        const demand = rate(c.demand);
        c.fatigue = Math.max(0,Math.min(100,c.fatigue+Math.round(hours*(working?4:-rules.recovery))));
        supplied+=supply;
        requested+=demand;
      }
      change(name,members,supplied,'补充');
      next.added+=supplied;
      const used=change(name,members,-requested,'消耗');
      next.consumed+=used;
      next.unmet+=requested-used;
    }
    if (!next.met && step<=rules.deadline && next.consumed>=rules.target) {
      next.events.push('target');
      next.met=true;
    }
    let seed=model.seed;
    for (const entry of model.streams) if (entry.at<step) seed=entry.seed;
    const limits=roads.map((r,i)=>{
      const v=next.roads[i];
      v.waiting+=Math.max(0,rate(v.flow)+jitter(seed,r.id,step,rules.noise));
      const penalty=Math.floor(next.wet/(r.paved?2:1))+r.slope;
      v.minutes=Math.ceil(r.minutes*(100+penalty)/100);
      return v.open?rate(Math.floor(v.limit*100/(100+penalty))):0;
    });
    // Only fully aggregated connections pool open capacity. The boundary keeps one ID per shipment.
    const desired=limits.map((n,j)=>Math.min(n,next.roads[j].waiting));
    for (const ids of lanes.values()) {
      if (ids.length<2) continue;
      const quotas=allocate(sum(ids.map(j=>limits[j])),ids.map(j=>next.roads[j].open?next.roads[j].waiting:0));
      ids.forEach((j,k)=>{desired[j]=quotas[k]});
    }
    for (const [name,ids] of exits) {
      const members=groups.get(name)!;
      const shares = allocate(sum(members.map(i=>next.stock[i])),ids.map(j=>desired[j]));
      change(name,members,-sum(shares),'发出');
      for (const [k,j] of ids.entries()) {
        const amount = shares[k];
        if (!amount) continue;
        const state = next.roads[j];
        state.sent = amount;
        state.waiting -= amount;
        const due = step + Math.ceil(state.minutes/model.stepMinutes);
        next.transit.push({id:step+':'+roads[j].id,amount,to:ends[j],due});
      }
    }
    if (total(next) !== total(initial)+next.added-next.consumed-next.removed) throw Error('第 '+step+' 步收支失衡');
    return next;
  }
  return {nodes,roads,initial,advance};
}

export function replay(model: Model, end: number) {
  const sim = prepare(model);
  const frames = [sim.initial];
  for (let t=0;t<end;t++) frames.push(sim.advance(frames[t]));
  return frames;
}
