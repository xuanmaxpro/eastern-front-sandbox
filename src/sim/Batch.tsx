import { useEffect, useState } from 'react';
import { fork, jobs, summary, variant, type Config, type Experiment, type Result } from './session';
import { download } from './files';

export function Batch({doc,commit,enter,report,lock,saved}:{
  saved:boolean; doc:Experiment; commit:(s:Experiment)=>void; enter:(s:Experiment)=>void;
  report:(msg:string)=>void; lock:(value:boolean)=>void;
}) {
  const [config,setConfig]=useState<Config>(doc.batch?.config??{
    from:4,to:12,interval:4,second:0,seed:doc.model.seed,repeats:12,end:Math.max(24,doc.checkpoint.step+24),
  });
  const [state,setState]=useState<'idle'|'active'|'paused'|'cancelled'>('idle');
  const [workers,setWorkers]=useState(innerWidth<=760?1:Math.min(4,Math.max(1,navigator.hardwareConcurrency-1)));
  const [metric,setMetric]=useState<'waiting'|'consumed'|'unmet'|'minutes'>('waiting');
  const [take,setTake]=useState('');
  const batch=doc.batch, results=batch?.results??[];
  const list=batch?jobs(batch.config):[];
  const finished=!!batch&&list.length===results.length;
  const busy=state==='active';
  const byId=new Map(results.map(r=>[r.id,r]));
  const ok=list.filter(j=>{const r=byId.get(j.id);return r&&!('error' in r)});
  const selected=ok.find(j=>j.id===take)??ok[0];
  const table=summary(results,metric);
  function start() {
    try {
      const size=jobs(config).length;
      const steps=config.end-doc.checkpoint.step;
      if(steps<=0)throw Error('结束步必须晚于当前步');
      if(size*steps*(doc.model.nodes.length+doc.model.roads.length)>5000000)throw Error('超过单个试验包的可复验规模，请分成多批。');
      report('');
      commit({...fork(doc),batch:{config,results:[]}});
      setState('active');
    }catch(e){report((e as Error).message)}
  }
  useEffect(()=>{
    if(state!=='active'||!batch)return;
    const todo=list.filter(j=>!byId.has(j.id));
    const output=results.slice();
    const source={...doc};
    delete source.batch;
    let stopped=false, cursor=0;
    const pool:Worker[]=[];
    lock(true);
    const pause=()=>{ if(document.hidden)setState('paused') };
    document.addEventListener('visibilitychange',pause);
    function send(w:Worker) {
      if(cursor<todo.length)w.postMessage(todo[cursor++]);
    }
    for(let i=0;i<Math.min(workers,todo.length);i++){
      const w=new Worker(new URL('./trials.worker.ts',import.meta.url),{type:'module'});
      pool.push(w);
      w.onmessage=({data}:MessageEvent<Result>)=>{
        if(stopped)return;
        output.push(data);
        const done=output.length===list.length;
        if(done||output.length%4===0||output.length<4){
          const ordered=output.slice().sort((a,b)=>a.id.localeCompare(b.id,'en'));
          commit({...source,batch:{config:batch.config,results:ordered}});
        }
        if(done)setState('idle');
        else send(w);
      };
      w.onerror=()=>{report('计算线程失败，已保留最近完成的批次。');setState('paused')};
      w.postMessage({source,config:batch.config});
      send(w);
    }
    return ()=>{
      stopped=true;lock(false);
      pool.forEach(w=>w.terminate());
      document.removeEventListener('visibilitychange',pause);
    };
  },[state]);
  return <>
    <h3>成对试验 <small>从第 {doc.checkpoint.step} 步复制</small></h3>
    <div className="fields">
      {([['from','最小雨量'],['to','最大雨量'],['interval','间隔 mm/h'],['second','路 1 到达量¹'],['seed','起始种子'],['repeats','重复次数'],['end','结束步']] as const).map(([key,label])=>
        <label key={key}>{label}<input type="number" id={'config-'+key} value={config[key]} disabled={busy}
          onChange={e=>setConfig({...config,[key]:e.target.valueAsNumber})}/></label>)}
      <label>并发<select id="workers" value={workers} disabled={busy} onChange={e=>setWorkers(+e.target.value)}>{[1,2,3,4].map(n=><option key={n}>{n}</option>)}</select></label>
    </div>
    <p>对照保留队列。实验组从下一步改变降雨。¹ 填 0 关闭第二因素，正数增加一组指定到达量的试验。</p>
    <div className="actions">
      {!busy&&<button className="gold" id="batch-start" disabled={!saved} onClick={start}>{batch?'另存并开始新一批':'开始批量'}</button>}
      {busy&&<button id="batch-pause" onClick={()=>setState('paused')}>暂停队列</button>}
      {batch&&!busy&&!finished&&<button id="batch-resume" onClick={()=>setState('active')}>继续未完成项</button>}
      {batch&&state!=='cancelled'&&!finished&&<button id="batch-cancel" onClick={()=>setState('cancelled')}>取消运行</button>}
    </div>
    {batch&&<>
      <progress value={results.length} max={list.length}/>
      <p data-finished={finished}>{finished?'已完成':busy?'运行中':state==='cancelled'?'已取消':'已暂停'}　{results.length} / {list.length}　失败 {results.length-ok.length}　待运行 {list.length-results.length}</p>
      <label>输出指标<select value={metric} onChange={e=>setMetric(e.target.value as typeof metric)}>
        <option value="waiting">等待量</option><option value="consumed">已消耗</option><option value="unmet">未满足</option><option value="minutes">首段耗时</option>
      </select></label>
      <div className="sheet"><table><thead><tr>{['试验','有效','P05','中位','P95','达标%','配对差'].map(s=><th key={s}>{s}</th>)}</tr></thead>
      <tbody>{table.map(row=><tr key={row.label}>{[row.label,row.n,row.p05,row.median,row.p95,row.rate,row.delta?.toFixed(2)].map((v,i)=><td key={i}>{v??'—'}</td>)}</tr>)}</tbody></table></div>
      <p>达标率仅描述当前假设。配对差按同一种子减去对照，失败样本单列。</p>
      {results.filter(r=>'error' in r).map(r=><p key={r.id}>{r.id} · {'error' in r&&r.error}</p>)}
      {selected&&!busy&&<>
        <label>单次试验<select value={selected.id} onChange={e=>setTake(e.target.value)}>
          {ok.map(j=><option key={j.id} value={j.id}>{j.id} · 种子 {j.seed}</option>)}</select></label>
        <div className="actions">
          <button className="gold" id="takeover" onClick={()=>enter(variant(doc,batch.config,selected))}>接管并复盘</button>
          <button onClick={()=>download('批量明细.csv',['id,seed,rain,flow,consumed,waiting,unmet,minutes,met,error',
            ...results.map(r=>[r.id,r.seed,r.rain,r.flow,...('error' in r?['','','','','',JSON.stringify(r.error)]:[r.consumed,r.waiting,r.unmet,r.minutes,r.met,''])].join(','))].join('\n'))}>明细 CSV</button>
          <button onClick={()=>download('试验报告.md',['# '+doc.title,'虚构参数试验 · '+metric,' ','| 分组 | 有效 | 失败 | P05 | 中位 | P95 | 达标率 % | 配对差 |','|---|---|---|---|---|---|---|---|',
            ...table.map(r=>'| '+[r.label,r.n,r.failed,r.p05,r.median,r.p95,r.rate,r.delta].map(v=>v??'—').join(' | ')+' |')].join('\n'))}>对比报告</button>
        </div>
      </>}
    </>}
  </>;
}
