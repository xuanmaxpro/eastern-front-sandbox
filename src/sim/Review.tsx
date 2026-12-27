import { useEffect, useMemo, useState } from 'react';
import { prepare,replay,total,type Frame } from './engine';
import { fork,type Experiment } from './session';
import { download,read,type Saved } from './files';

const wait=(s:Frame)=>s.roads.reduce((a,r)=>a+r.waiting,0);
const totals=(s:Frame)=>[s.step,s.rain,s.wet,s.roads[0]?.minutes??0,wait(s),s.added,s.consumed,s.removed,s.unmet,s.unassigned,total(s)];
export function Review({doc,books,selected,branch,compare,report}:{
  doc:Experiment; books:Saved[];selected:string;branch:(next:Experiment)=>void;
  compare:(pair:{a:Frame;b?:Frame}|undefined)=>void;report:(msg:string)=>void;
}){
  const {model,checkpoint}=doc;
  const a=useMemo(()=>replay(model,checkpoint.step),[doc]);
  const [b,setB]=useState<Frame[]>();
  const [cursor,go]=useState(checkpoint.step);
  const [name,title]=useState('');
  const [flip,reverse]=useState(false);
  const sim=useMemo(()=>prepare(model),[model]);
  const i=sim.nodes.findIndex(n=>n.id===selected);
  const frame=a[cursor],alt=b?.[cursor];
  const current=flip&&alt?alt:frame;
  const other=flip?frame:alt;
  const first=b?a.findIndex((f,k)=>b[k]&&JSON.stringify(f)!==JSON.stringify(b[k])):-1;
  useEffect(()=>{compare({a:current,b:other})},[current,other]);
  function useBase(){
    const base=structuredClone(model);
    base.orders=base.orders.map(o=>o.field==='rain'&&o.value?{...o,value:4}:o);
    setB(replay(base,checkpoint.step));title('降雨 4 mm/h 对照');reverse(false);
  }
  async function useSaved(id:string){
    if(!id)return;
    try {
      const {doc:reference}=await read(id);
      const ref=prepare(reference.model);
      if(model.start!==reference.model.start||model.stepMinutes!==reference.model.stepMinutes||
        ['nodes','roads'].some(key=>{
          const list=key as 'nodes'|'roads';
          return sim[list].map(n=>n.id).join('|')!==ref[list].map(n=>n.id).join('|');
        }))throw Error('起始日期、步长或地物编号不同，无法逐步对齐。');
      const end=Math.min(checkpoint.step,reference.checkpoint.step);
      setB(replay(reference.model,end));title(reference.title);go(end);reverse(false);report('');
    }catch(e){report((e as Error).message)}
  }
  const prev=a[Math.max(0,cursor-1)];
  const max=b?b.length-1:checkpoint.step;
  return <>
    <h3>同步复盘 <small>第 {cursor} / {max} 步</small></h3>
    <button id="compare-base" className="gold" onClick={useBase}>对比原雨量</button>
    <select aria-label="参照分支" defaultValue="" onChange={e=>void useSaved(e.target.value)}>
      <option value="">选另一条已保存分支</option>
      {books.map(({doc:d})=><option value={d.id} key={d.id}>{d.title} · 第 {d.checkpoint.step} 步</option>)}
    </select>
    {b&&<div data-first-diff={first}>
      <p>参照 · {name}　{first<0?'共同时间范围内一致':'首次差异在第 '+first+' 步'}</p>
      {first>=0&&<button onClick={()=>go(first)}>定位首次差异</button>}
      <button onClick={()=>reverse(!flip)}>{flip?'交换回原方向':'交换 A / B'}</button>
    </div>}
    <input type="range" min="0" max={max} value={cursor} aria-label="复盘步" onChange={e=>go(+e.target.value)}/>
    <div className="actions"><button disabled={!cursor} onClick={()=>go(cursor-1)}>上一步</button>
    <button disabled={cursor>=max} onClick={()=>go(cursor+1)}>下一步</button>
    <button onClick={()=>{
      const next=fork(doc);
      next.checkpoint=frame;
      next.parent!.step=cursor;
      next.model.scopes=next.model.scopes.filter(s=>s.at<=cursor);
      next.model.streams=next.model.streams.filter(s=>s.at<=cursor);
      branch(next);
    }}>从此步分叉</button></div>
    <div className="sheet"><table><thead><tr><th>指标</th><th>当前 A</th><th>对照 B</th><th>差值</th></tr></thead>
      <tbody>{['步','雨量','路面湿度','首段耗时','等待','补充','消耗','移除','未满足','未分配','资源合计','所选楼库存'].map((s,k)=>{
        const value=[...totals(current),current.stock[i]][k],base=other?[...totals(other),other.stock[i]][k]:undefined;
        return <tr key={s}><td>{s}</td><td>{value}</td><td>{base??'—'}</td><td>{base!=null?value-base:'—'}</td></tr>;
      })}</tbody>
    </table></div>
    <h3>原分支 · 第 {cursor} 步记录</h3>
    <p>库存 {prev.stock[i]} → {frame.stock[i]}，疲劳 {frame.crew[i].fatigue}%，设备可用 {frame.crew[i].available} 台，维护 {frame.crew[i].repairing} 台。</p>
    <p>降雨 {frame.rain} mm/h → 湿度 {frame.wet}% → 首段耗时 {frame.roads[0]?.minutes??'—'} 分钟。等待由流量、通行上限和可供量共同决定。</p>
    <p>事件 {frame.events.join('、')||'无'}　{model.orders.filter(o=>o.step===cursor).map(o=>o.target+' '+o.field+' '+o.value).join('、')}</p>
    <details><summary>本步在途与街区分配</summary>
      {frame.transit.map(t=><p key={t.id}>{t.id} → {sim.nodes[t.to].name} {t.amount} 份，第 {t.due} 步到达</p>)}
      {frame.allocations.map((x,k)=><p key={k}>{x.group} · {x.reason} {x.delta}，按编号顺序分摊 {x.shares.join(' / ')}</p>)}
    </details>
    <button onClick={()=>download('逐步收支.csv',['步,降雨,湿度,首段分钟,等待,补充,消耗,移除,未满足,未分配,资源合计',...a.map(s=>totals(s).join(','))].join('\n'))}>导出逐步 CSV</button>
  </>;
}
