import { useMemo, useRef, useState } from 'react';
import type { Building, Frame, Model } from './engine';

type Point=[number,number];
export const center=(n:Building):Point=>[0,1].map(k=>n.points.reduce((sum,p)=>sum+p[k],0)/n.points.length) as Point;
export function inside([x,y]:Point, polygon:Point[]) {
  let found=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [a,b]=polygon[i],[c,d]=polygon[j];
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)found=!found;
  }
  return found;
}

export function Diagram({model,frame,other,selected,focus,onSelect,drawing,poly,onVertex,dim}:{
  model:Model;frame:Frame;other?:Frame;selected:string;focus:string[];
  onSelect:(id:string)=>void; drawing:boolean;poly:Point[];onVertex:(p:Point)=>void;dim:boolean;
}) {
  const [camera,setCamera]=useState({x:0,y:0,z:1});
  const points=useRef(new Map<number,Point>());
  const moved=useRef(false);
  const [tilt,setTilt]=useState(false);
  const svg=useRef<SVGSVGElement>(null);
  const {nodes,roads,project,inverse}=useMemo(()=>{
    const byId=(a:{id:string},b:{id:string})=>a.id<b.id?-1:1;
    const nodes=model.nodes.slice().sort(byId),roads=model.roads.slice().sort(byId);
    const all=nodes.flatMap(n=>n.points);
    const edges=[0,1].map(i=>all.reduce(([l,h],p)=>[Math.min(l,p[i]),Math.max(h,p[i])],[Infinity,-Infinity]));
    const [[l,r],[b,t]]=edges;
    const x=(l+r)/2,y=(t+b)/2,k=Math.max(.01,Math.cos(y*Math.PI/180));
    const scale=Math.min(760/Math.max(1e-7,(r-l)*k),450/Math.max(1e-7,t-b));
    const project=([u,v]:Point):Point=>[(u-x)*scale*k,(y-v)*scale];
    const inverse=([u,v]:Point):Point=>[x+u/(scale*k),y-v/scale];
    return {nodes,roads,project,inverse};
  },[model.nodes,model.roads]);
  const xy=(p:Point[])=>p.map(project).join(' ');
  const local=(x:number,y:number)=>{
    const p=new DOMPoint(x,y).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    return [p.x,p.y] as Point;
  };
  const zoom=(ratio:number,[x,y]:Point=[0,0],dx=0,dy=0)=>setCamera(c=>{
    const z=Math.min(8,Math.max(.45,c.z*ratio));
    return {z,x:x-(x-c.x)*z/c.z+dx,y:y-(y-c.y)*z/c.z+dy};
  });
  const sy=tilt?.73:1;
  return <div className="diagram">
    <svg ref={svg} role="group" aria-label="推演地图" viewBox="-475 -310 950 620"
      onWheel={e=>zoom(Math.exp(-e.deltaY*.0015),local(e.clientX,e.clientY))}
      onPointerDown={e=>{
        points.current.set(e.pointerId,local(e.clientX,e.clientY));
        moved.current=points.current.size>1;
        svg.current!.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e=>{
        const p=points.current.get(e.pointerId);
        if(!p)return;
        const q=local(e.clientX,e.clientY),dx=q[0]-p[0],dy=q[1]-p[1];
        if(!moved.current&&Math.hypot(dx,dy)<5)return;
        moved.current=true;
        const second=[...points.current.values()].find(v=>v!==p);
        if(second){
          const distance=(v:Point)=>Math.hypot(v[0]-second[0],v[1]-second[1]);
          zoom(distance(q)/Math.max(1,distance(p)),[(p[0]+second[0])/2,(p[1]+second[1])/2],dx/2,dy/2);
        }else zoom(1,[0,0],dx,dy);
        points.current.set(e.pointerId,q);
      }}
      onPointerCancel={e=>points.current.delete(e.pointerId)}
      onPointerUp={e=>{
        points.current.delete(e.pointerId);
        if(moved.current)return;
        const [x,y]=local(e.clientX,e.clientY);
        const pos:Point=[(x-camera.x)/camera.z,(y-camera.y)/(camera.z*sy)];
        if(drawing){onVertex(inverse(pos));return}
        const nearest=nodes.map(n=>{
          const p=project(center(n));
          return {n,d:Math.hypot(p[0]-pos[0],p[1]-pos[1])};
        }).sort((a,b)=>a.d-b.d)[0];
        if(nearest.d<54)onSelect(nearest.n.id);
      }}>
      <g transform={'translate('+camera.x+' '+camera.y+') scale('+camera.z+' '+camera.z*sy+')'}>
      {model.land.map((g,i)=><polygon key={i} className={g.kind} points={xy(g.points)}/>)}
      {roads.map((r,j)=><polyline key={r.id} points={xy(r.points)} className={!frame.roads[j].open?'closed':frame.roads[j].waiting>10?'queued':'road'}/>)}
      {nodes.map((n,i)=>{
        const [x,y]=project(center(n));
        const diff=other?frame.stock[i]-other.stock[i]:0;
        return <g key={n.id} data-node={n.id} className={n.id===selected?'selected':focus.includes(n.id)?'detail':''}>
          <title>{n.name} · {frame.stock[i]} 份</title>
          {tilt&&!dim&&<polygon className="wall" points={xy(n.points)} transform="translate(0 9)"/>}
          <polygon className="roof" points={xy(n.points)}/>
          <text x={x} y={y+6}>{other?(diff>0?'+':'')+diff:frame.stock[i]}</text>
          {(!dim||n.id===selected)&&<text x={x} y={y-39} className="label">{n.name}</text>}
        </g>;
      })}
      {!!poly.length&&<polygon className="boundary" points={xy(poly)}/>}
      {drawing&&poly.map((p,i)=><circle key={i} cx={project(p)[0]} cy={project(p)[1]} r="6" fill="#f4c583"/>)}
      </g>
    </svg>
    <div className="mapbar">
      <button aria-label="地图放大" onClick={()=>zoom(1.3)}>＋</button><button aria-label="地图缩小" onClick={()=>zoom(1/1.3)}>−</button>
      <button onClick={()=>setTilt(!tilt)}>{tilt?'俯视':'倾斜'}</button>
      <button onClick={()=>{setTilt(false);setCamera({x:0,y:0,z:1})}}>复位</button>
    </div>
    <div className="mapkey">{drawing?'点选顶点 · 在精度面板完成圈选':other?'数字为当前 − 参照库存':'数字为库存（份）'}　<span>◆</span> 当前　<b>■</b> 精细区</div>
  </div>;
}
