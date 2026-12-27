import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { exportPackage } from '../campaign/archive';
import { prepare, total, type Frame, type Level, type Order, type Scope } from './engine';
import { create, edit, fork, run, turn, validateModel, type Experiment } from './session';
import { download, fog, importRun, initial, read, save, vault, type Saved } from './files';
import { Diagram, center, inside } from './Diagram';
import { Batch } from './Batch';
import { Review } from './Review';
import './studio.css';

const levels={block:'统一街区',zone:'分区精细',city:'全域逐栋'};
const tabs={edit:'条件',scope:'精度',play:'运行',review:'复盘'};
type Tab=keyof typeof tabs;
const fields={stock:'定向增减（份）',supply:'补充（份/小时）',demand:'需求（份/小时）',repair:'维修（小时）',flow:'到达（份/小时）',limit:'通行上限（份/小时）',open:'开放 1 / 关闭 0'};
const names={...fields,rain:'降雨（mm/h）'};
const today=(doc:Experiment,step:number)=>new Date(Date.parse(doc.model.start)+step*doc.model.stepMinutes*60000).toISOString().slice(0,16).replace('T',' ');
const waiting=(s:Frame)=>s.roads.reduce((v,r)=>v+r.waiting,0);

function Studio({start,open}:{start:Saved;open:(s:Saved)=>void}) {
  const [value,set]=useState(start);
  const {doc,selected,rain,when}=value;
  const {model,checkpoint:state}=doc;
  const {step}=state;
  const scope=model.scopes.at(-1)!;
  const {nodes,roads}=useMemo(()=>prepare(model),[model]);
  const idx=nodes.findIndex(n=>n.id===selected), unit=nodes[idx]??nodes[0];
  const [tab,tabTo]=useState<Tab>('play');
  const [mode,modeTo]=useState(doc.batch?'batch':'live');
  const [speed,setSpeed]=useState(1), [playing,play]=useState(false), [busy,lock]=useState(false);
  const [horizon,until]=useState(Math.max(24,step));
  const [preview,showPreview]=useState<Experiment>();
  const [error,report]=useState(''), [message,notice]=useState('');
  const [status,setStatus]=useState('待保存');
  const [books,setBooks]=useState<Saved[]>([]);
  const [drawer,expand]=useState<'half'|'small'|'full'>('half');
  const [level,setLevel]=useState<Level>(scope.level);
  const [detail,focus]=useState(scope.detail.length?scope.detail:nodes.slice(0,5).map(n=>n.id));
  const [poly,draw]=useState(scope.boundary);
  const [drawing,setDrawing]=useState(false);
  const [costs,setCosts]=useState<{level:Level;ms:number;frame:Frame}[]>([]);
  const trialEnd=Math.min(step+24,100000);
  useEffect(()=>setCosts([]),[doc,detail]);
  const [field,setField]=useState<keyof typeof fields>('stock');
  const [delta,setDelta]=useState(2),[roadId,chooseRoad]=useState(roads[0]?.id??'');
  const [quality,chooseQuality]=useState('auto');
  const [comparison,compare]=useState<{a:Frame;b?:Frame}>();
  const [adding,append]=useState(false);
  const [length,setLength]=useState(0);
  const dim=quality==='low'||(quality==='auto'&&(playing&&speed>=4||busy));
  const live=playing||busy;
  const locked=busy||!!preview;
  const fine=scope.level==='zone'?scope.detail:scope.level==='city'?nodes.map(n=>n.id):[];
  const currentDetail=tab==='scope'?level==='zone'?detail:level==='city'?nodes.map(n=>n.id):[]:fine;
  const adjustable=fine.includes(unit.id);
  const options=model.orders.filter(o=>o.step>step);
  const selectedWeather=model.orders.find(o=>o.step===Number(when)&&o.field==='rain');
  const change=(patch:Partial<Saved>)=>set(v=>({...v,...patch,updated:Date.now()}));
  const commit=(next:Experiment)=>{
    const at=next.checkpoint.step;
    change({doc:next,...(at>step&&Number(when)<=at?{when:String(at+1)}:{})});
  };
  const fail=(e:unknown)=>{report(e instanceof Error?e.message:'操作失败');play(false);showPreview(undefined)};
  const act=(f:()=>void|Promise<void>)=>{report('');notice('');try{const p=f();if(p)p.catch(fail)}catch(e){fail(e)}};
  function progress(end:number) {
    if(doc.batch)throw Error('此分支包含批量记录，请先另存分支或接管单次试验。');
    if(!Number.isInteger(horizon)||horizon>100000)throw Error('结束步应是 1 至 100000 的整数');
    if(end>horizon)throw Error('已到终点，可延长结束步');
    return run(doc,end);
  }
  function pick(id:string) {
    change({selected:id});
    if(adding&&tab==='scope')focus(a=>a.includes(id)?a.filter(v=>v!==id):[...a,id]);
  }
  async function branch(next:Experiment) {
    await save(value);
    const at=next.checkpoint.step;
    open({...value,doc:next,when:Number(when)<=at?String(at+1):when,updated:Date.now()});
  }
  function scopesFor(level:Level) {
    const entry:Scope={level,at:step,detail:level==='zone'?detail:[],boundary:level==='zone'?poly:[]};
    return model.scopes.filter(s=>s.at<step).concat(entry);
  }
  function estimate() {
    setCosts((Object.keys(levels) as Level[]).map(level=>{
      const candidate={...doc,model:{...model,scopes:scopesFor(level)}};
      const before=performance.now();
      const frame=run(candidate,trialEnd).checkpoint;
      return {level,ms:performance.now()-before,frame};
    }));
  }
  function schedule(order:Order){
    if(!Number.isInteger(order.step)||order.step<=step)throw Error('请选择未结算的未来步');
    const target=order.step+length;
    let changed=edit(fork(doc),order);
    if(order.field==='rain'&&length>0)changed=edit(changed,{...order,id:'dry.'+target,step:target,value:0});
    return branch(changed);
  }
  useEffect(()=>{
    let current=true;
    setStatus('保存中');
    save(value).then(()=>{if(current)setStatus('已存本机')}).catch(()=>{if(current)setStatus('未保存 · 请导出')});
    return ()=>{current=false};
  },[value]);
  useEffect(()=>{
    history.replaceState(null,'','?run='+encodeURIComponent(doc.id));
    vault<Saved[]>(s=>s.getAll()).then(entries=>setBooks(entries.filter(e=>e.doc.id!==doc.id).sort((a,b)=>b.updated-a.updated))).catch(()=>setBooks([]));
  },[doc.id]);
  useEffect(()=>{
    if(!playing)return;
    if(step>=horizon){play(false);return}
    const timer=setTimeout(()=>act(()=>{
      const next=progress(Math.min(step+1,horizon));
      commit(next);
      if(next.checkpoint.step===horizon)play(false);
    }),600/speed);
    return ()=>clearTimeout(timer);
  },[playing,step,speed,horizon,doc]);
  useEffect(()=>{
    const hide=()=>{if(document.hidden)play(false)};
    const key=(e:KeyboardEvent)=>{
      if(e.isComposing||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLTextAreaElement)return;
      if(e.key==='Escape'){play(false);showPreview(undefined);setDrawing(false);expand('half')}
      if(e.code==='Space'&&mode==='live'&&!(e.target instanceof HTMLButtonElement)){
        e.preventDefault();play(v=>!v);
      }
    };
    document.addEventListener('visibilitychange',hide);window.addEventListener('keydown',key);
    return ()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('keydown',key)};
  },[mode]);
  const data={step,waiting:waiting(state),total:total(state),consumed:state.consumed,wet:state.wet,stock:state.stock};
  const endTurn=Math.min(horizon,turn(doc));
  const chooseTab=(next:Tab)=>{
    tabTo(next);expand('half');report('');notice('');setDrawing(false);append(false);
    if(next!=='play'){play(false);showPreview(undefined)}
    if(next!=='review')compare(undefined);
  };
  const caption=playing?'运行中':busy?'批量运行':preview?'待确认':step>=horizon?'已完成':'已暂停';
  return <div className="studio" data-drawer={drawer}>
    <header>
      <a href="../" title="返回主沙盘"><img src="../favicon.svg" alt=""/>寰宇沙盘</a>
      <strong>推演工坊</strong><span className="fiction">虚构实验</span>
      <div className="spacer"/>
      <button id="new-run" disabled={live} onClick={()=>act(async()=>open(await fog()))}>新建雾河城</button>
      <label className="file">导入<input id="import-run" type="file" accept=".campaign,.json" disabled={live} onChange={e=>{
        const f=e.target.files?.[0];e.target.value='';
        if(f)act(async()=>open(await importRun(f)));
      }}/></label>
      <button id="export-run" className="gold" onClick={()=>exportPackage(doc)}>导出存档</button>
    </header>
    <main>
      <section className="workspace">
        <div className="headline">
          <div><h1>{doc.title}</h1><small>{today(doc,step)}　{caption} · {status}</small></div>
          <span data-level={scope.level}>{levels[scope.level]}</span>
        </div>
        <Diagram model={model} frame={comparison?.a??state} other={comparison?.b} selected={unit.id} focus={currentDetail} onSelect={pick}
          drawing={drawing} poly={tab==='scope'?poly:scope.boundary} onVertex={p=>draw([...poly,p])} dim={dim}/>
        <div id="metrics" data-step={step} data-state={JSON.stringify(data)}>
          {[['模拟步',step+' / '+horizon],['降雨 mm/h',state.rain],['等待',data.waiting],['已消耗',data.consumed],['未满足',state.unmet],['未分配',state.unassigned]].map(([k,v])=>
            <div key={k}><small>{k}</small><b>{v}</b></div>)}
        </div>
      </section>
      <aside>
        <nav>
          {(Object.keys(tabs) as Tab[]).map(key=><button key={key} data-tab={key} disabled={busy&&key!=='play'} aria-pressed={tab===key} onClick={()=>chooseTab(key)}>{tabs[key]}</button>)}
          <button className="size" onClick={()=>expand(drawer==='half'?'full':drawer==='full'?'small':'half')}>{drawer==='half'?'展开':drawer==='full'?'收起':'半屏'}</button>
        </nav>
        {error&&<div role="alert">{error}</div>}
        {message&&<div role="status">{message}</div>}
        <article key={tab}>
          <div className="bar"><b>{unit.name} · {state.stock[idx]} 份</b><small>{unit.district} · {adjustable?'逐栋':'街区推算'}</small></div>
          <select aria-label="定位建筑" value={unit.id} onChange={e=>pick(e.target.value)}>
            {nodes.map(n=><option key={n.id} value={n.id}>{n.name} · {n.id}</option>)}
          </select>
          {tab==='scope'&&<>
            <h3>计算范围</h3>
            <label>精度<select id="level" value={level} onChange={e=>setLevel(e.target.value as Level)}>
              {(Object.keys(levels) as Level[]).map(k=><option key={k} value={k}>{levels[k]}</option>)}
            </select></label>
            {level==='zone'&&<>
              <p>金色为当前建筑，青色为精细区。可追加点选、整区选择或在地图画边界。</p>
              <div className="actions">
                <button aria-pressed={adding} onClick={()=>{append(!adding);setDrawing(false)}}>追加点选</button>
                <button onClick={()=>focus(nodes.filter(n=>n.district===unit.district).map(n=>n.id))}>同街区</button>
                <button onClick={()=>{focus([]);draw([])}}>清空</button>
                <button aria-pressed={drawing} onClick={()=>{draw([]);setDrawing(true);append(false)}}>圈选</button>
                {drawing&&<>
                  <button onClick={()=>draw(poly.slice(0,-1))}>撤销顶点</button>
                  <button disabled={poly.length<3} onClick={()=>{focus(nodes.filter(n=>inside(center(n),poly)).map(n=>n.id));setDrawing(false)}}>完成圈选</button>
                  <button onClick={()=>{draw([]);setDrawing(false)}}>取消</button>
                </>}
              </div>
              <div className="chips">{nodes.map(n=><button aria-pressed={detail.includes(n.id)} key={n.id}
                onClick={()=>focus(detail.includes(n.id)?detail.filter(id=>id!==n.id):[...detail,n.id])}>{n.name}</button>)}</div>
            </>}
            <h3>切换预览</h3>
            <p>共 {nodes.length} 栋、{roads.length} 条连接。逐栋 {currentDetail.length} 栋，其余 {nodes.length-currentDetail.length} 栋按街区汇总。现有 {options.length} 条操作按原编号执行。在途 {state.transit.length} 笔，未分配 {state.unassigned} 份。</p>
            <p>已完成的第 {step} 步保留。新增按剩余容量、扣减按当前余额分摊，定向事件保留明细。精度切换不推进时钟。</p>
            <button id="sample-cost" disabled={drawing||!detail.length||trialEnd<=step} onClick={()=>act(estimate)}>从当前步试算三档</button>
            {!!costs.length&&<>
              <p>同一初态至第 {trialEnd} 步，精细区选中 {detail.length} 栋。单次本机计算含准备时间，结果仅供比较。</p>
              <div className="sheet"><table id="scope-cost"><thead><tr><th>精度</th><th>毫秒</th><th>已消耗</th><th>等待</th><th>未满足</th></tr></thead>
                <tbody>{costs.map(({level,ms,frame})=><tr key={level}><td>{levels[level]}</td><td>{ms.toFixed(2)}</td><td>{frame.consumed}</td><td>{waiting(frame)}</td><td>{frame.unmet}</td></tr>)}</tbody>
              </table></div>
            </>}
            <button id="switch-level" className="gold" disabled={drawing||level==='zone'&&!detail.length} onClick={()=>act(async()=>{
              const next=fork(doc);
              next.model.scopes=scopesFor(level);
              validateModel(next.model);
              if(!step)next.checkpoint=create(next.model).checkpoint;
              await branch(next);
            })}>保存原分支并切换</button>
          </>}
          {tab==='edit'&&<>
            <h3>降雨条件 <small>全域 · 毫米 / 小时</small></h3>
            <div className="fields">
              <label>生效步<input id="when" type="number" min={step+1} value={when} onChange={e=>change({when:e.target.value})}/></label>
              <label>降雨 mm/h<input type="number" id="rain" min={0} max={100} value={rain} onChange={e=>change({rain:e.target.value})}/></label>
            </div>
            <input type="range" aria-label="雨量滑杆" min={0} max={100} value={+rain} onChange={e=>change({rain:e.target.value})}/>
            <label>持续步数（0 为持续至下次调整）<input type="number" min={0} max={96} value={length} onChange={e=>setLength(e.target.valueAsNumber)}/></label>
            <p>原值 {selectedWeather?.value??state.rain} → 草稿 {rain}　变化 {Number(rain)-(selectedWeather?.value??state.rain)} mm/h。仅改变输入，尚未结算。</p>
            <button id="apply-rain" className="gold" onClick={()=>act(()=>{
              if(!rain||!Number.isInteger(length)||length<0||length>96)throw Error('请检查雨量和持续步数范围');
              return schedule({id:'rain.'+when,step:+when,field:'rain',target:'*',value:Number(rain)});
            })}>保存降雨分支</button>
            <h3>定向操作 <small>第 {when} 步</small></h3>
            <div className="fields"><label>变量<select value={field} onChange={e=>setField(e.target.value as typeof field)}>
              {(Object.keys(fields) as (keyof typeof fields)[]).map(key=><option key={key} value={key}>{fields[key]}</option>)}
            </select></label><label>数值<input type="number" value={delta} onChange={e=>setDelta(e.target.valueAsNumber)}/></label></div>
            {['open','flow','limit'].includes(field)?<label>目标道路<select value={roadId} onChange={e=>chooseRoad(e.target.value)}>
              {roads.map(r=><option value={r.id} key={r.id}>{r.id} · {r.from} → {r.to}</option>)}</select></label>
              :<p>{adjustable?'目标建筑 '+unit.id:'当前按 '+unit.district+' 结算。逐栋设置请切换精度。'}</p>}
            <button disabled={!adjustable&&['repair','supply','demand'].includes(field)} onClick={()=>act(()=>schedule({
              id:crypto.randomUUID(),field,step:+when,value:delta,target:['open','flow','limit'].includes(field)?roadId:adjustable?unit.id:'@'+unit.district,
            }))}>加入新分支队列</button>
            <details><summary>初态与规则 · {model.version}</summary>
              <p>估计模板 · 库存与流量单位为份。第 0 步可修改，结算后可在复盘中回到初态分叉。</p>
              <form key={unit.id} onSubmit={e=>{
                e.preventDefault();
                const data=new FormData(e.currentTarget);
                act(async()=>{
                  const next=fork(doc),m=next.model;
                  for(const k of ['stock','capacity','supply','demand','fatigue','staff','equipment','down'] as const)
                    if(adjustable)m.nodes.find(n=>n.id===unit.id)![k]=Number(data.get(k));
                  for(const k of ['dryHours','shift','recovery','noise','target','deadline'] as const)m.rules[k]=Number(data.get(k));
                  for(const k of ['rainEffect','fatigueEffect','maintenance'] as const)m.rules[k]=data.has(k);
                  m.seed=Number(data.get('seed'));m.stepMinutes=Number(data.get('minutes'));
                  validateModel(m);
                  next.checkpoint=create(m).checkpoint;
                  await branch(next);
                });
              }}>
                <fieldset disabled={!!step}>
                  {!adjustable&&<p>仅可更改全局规则。</p>}
                  <div className="fields">
                  {adjustable&&([['stock','库存'],['capacity','容量'],['supply','补充 / 时'],['demand','消耗 / 时'],['fatigue','疲劳 %'],['staff','人手'],['equipment','设备'],['down','停用']] as const).map(([key,name])=>
                    <label key={key}>{name}<input name={key} type="number" required min={0} defaultValue={unit[key]}/></label>)}
                  {([['dryHours','干燥小时'],['shift','班次小时'],['recovery','休息恢复 / 时'],['noise','随机幅度 ±'],['target','任务消耗量'],['deadline','截止步']] as const).map(([key,name])=>
                    <label key={key}>{name}<input name={key} type="number" required min={0} defaultValue={model.rules[key]}/></label>)}
                  <label>种子<input type="number" required name="seed" defaultValue={model.seed}/></label>
                  <label>分钟 / 步<select name="minutes" defaultValue={model.stepMinutes}><option>30</option><option>60</option></select></label>
                  </div>
                  {([['rainEffect','降雨影响路面'],['fatigueEffect','疲劳影响工作'],['maintenance','启用维护']] as const).map(([key,name])=>
                    <label key={key}><input type="checkbox" name={key} defaultChecked={model.rules[key]}/>{name}</label>)}
                  <button type="submit">按上述初态新建分支</button>
                </fieldset>
              </form>
            </details>
          </>}
          {tab==='play'&&<>
            <h3>调度方式 <small>{model.stepMinutes} 分钟 / 步</small></h3>
            <label>模式<select id="mode" value={mode} disabled={locked} onChange={e=>{play(false);modeTo(e.target.value);report('')}}>
              <option value="live">实时接管</option><option value="turn">回合决策</option><option value="batch">批量实验</option>
            </select></label>
            {mode==='batch'?<Batch doc={doc} commit={commit} saved={status==='已存本机'} enter={next=>act(()=>branch(run(next,doc.batch!.config.end)))} lock={lock} report={report}/>:<>
              <div className="fields">
                <label>结束步<input type="number" min={step} max={100000} value={horizon} disabled={playing||!!preview} onChange={e=>until(e.target.valueAsNumber)}/></label>
                {mode==='live'&&<label>倍速<select id="speed" value={speed} onChange={e=>setSpeed(+e.target.value)}>
                  {[1,2,4,8,16].map(v=><option key={v} value={v}>{v} ×</option>)}</select></label>}
              </div>
              {mode==='live'?<div className="actions">
                <button id="play" className="gold" disabled={step>=horizon} onClick={()=>act(()=>play(!playing))}>{playing?'暂停':'开始运行'}</button>
                <button id="next" disabled={playing||step>=horizon} onClick={()=>act(()=>commit(progress(step+1)))}>推进一步</button>
                <button disabled={playing} onClick={()=>chooseTab('edit')}>接管调整</button>
              </div>:preview?<div className="preview">
                <p>预览第 {step+1} 至 {endTurn} 步 · 待执行 {options.filter(o=>o.step<=endTurn).map(o=>o.id).join('、')||'无'}</p>
                <p>新增消耗 {preview.checkpoint.consumed-state.consumed} 份 · 等待 {data.waiting} → {waiting(preview.checkpoint)} 份</p>
                <button id="confirm" className="gold" onClick={()=>{commit(preview);showPreview(undefined)}}>确认本回合</button>
                <button onClick={()=>showPreview(undefined)}>取消</button>
              </div>:<button id="preview" disabled={step>=horizon} className="gold" onClick={()=>act(()=>showPreview(progress(endTurn)))}>预览到第 {endTurn} 步</button>}
            </>}
            <h3>待生效操作 <small>{options.length} 条</small></h3>
            {options.map(o=><div className="order" key={o.id}>
              <span>第 {o.step} 步 · {o.target==='*'?'全域':o.target} · {names[o.field]} {o.value}</span>
              <button disabled={live||!!preview} onClick={()=>act(()=>{
                const next=fork(doc);next.model.orders=next.model.orders.filter(x=>x.id!==o.id);return branch(next);
              })}>撤回</button></div>)}
            <h3>任务进度 <small>{state.met?'已达标':step>=model.rules.deadline?'未达标':'进行中'}</small></h3>
            <progress max={model.rules.target} value={state.consumed}/>
            <p>第 {model.rules.deadline} 步前累计消耗 {model.rules.target} 份。现有 {data.total} 份，含在途与未分配。已补充 {state.added} 份，移除 {state.removed} 份。</p>
            <details><summary>连通表与路况 · {roads.length} 条</summary>
              <p>路面湿度 {state.wet}% · 耗时按分钟，等待量按份。连通表为独立假设。</p>
              <div className="sheet"><table><thead><tr><th>编号</th><th>起终点</th><th>耗时</th><th>等待</th><th>发出</th></tr></thead>
                <tbody>{roads.map((r,i)=><tr key={r.id}><td>{r.id}</td><td>{r.from} → {r.to}</td><td>{state.roads[i].minutes}</td><td>{state.roads[i].waiting}</td><td>{state.roads[i].sent}</td></tr>)}</tbody>
              </table></div>
            </details>
          </>}
          {tab==='review'&&<Review doc={doc} books={books} selected={unit.id} branch={next=>act(()=>branch(next))} compare={compare} report={report}/>}
          <hr/>
          <label>本机分支 · {doc.id.slice(0,8)}
            <select id="branches" disabled={live} value="" onChange={e=>{const id=e.target.value;if(id)act(async()=>open(await read(id)))}}>
              <option value="">切换到已保存的分支</option>
              {books.map(({doc:d})=><option key={d.id} value={d.id}>{d.title} · 第 {d.checkpoint.step} 步 · {d.id.slice(0,6)}</option>)}
            </select>
          </label>
          <div className="actions">
            <button disabled={live} onClick={()=>act(()=>branch(fork(doc)))}>另存分支</button>
            <button onClick={()=>download('情景清单.json',JSON.stringify(doc))}>导出 JSON</button>
          </div>
          <label>显示质量<select value={quality} onChange={e=>chooseQuality(e.target.value)}>
            <option value="auto">自动</option><option value="high">最高</option><option value="low">轻量</option>
          </select></label>
          {dim&&<small>{quality==='auto'?'高速或批量运行，暂停后恢复完整标注。':'已隐藏次要标注。'}计算精度保持不变。</small>}
          <p>{model.source} · {model.version} · 种子 {model.seed}。地物位置来自模板，库存、连通、工时和设备数均为情景假设。不同分支单独保存。</p>
        </article>
      </aside>
    </main>
  </div>;
}

function App(){
  const [start,setStart]=useState<Saved>();
  const [problem,error]=useState('');
  function open(entry:Saved) {
    setStart({...entry,updated:Date.now()});
  }
  useEffect(()=>{initial().then(open).catch(e=>error(e.message))},[]);
  if(!start)return <section className="opening">{problem||'正在读取情景…'}
    {problem&&<><a href="./">新建雾河城</a><a href="../">返回主沙盘</a></>}</section>;
  return <Studio key={start.doc.id+start.updated} start={start} open={open}/>;
}
createRoot(document.getElementById('root')!).render(<App/>);
