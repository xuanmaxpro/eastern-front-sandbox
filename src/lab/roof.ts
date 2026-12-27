import type { Block, Point } from './scene';

// Longitude, latitude and height above the footprint's base. Each triangle
// starts with a horizontal edge, shared by the renderer and the picking ray.
export type Vertex = [number,number,number];
export type Face = [Vertex,Vertex,Vertex];
export type Roof = {eaves:number;edge:Vertex[];faces:Face[]};
const cache=new WeakMap<Block,Roof|null>();

export function roofMesh(b:Block){
  if(b.holes?.length||(!b.roof&&(b.kind!=='house'||b.height<3||b.height>7||(b.levels??0)>2)))return;
  if(!cache.has(b))cache.set(b,build(b)??null);
  return cache.get(b)??undefined;
}

function build(b:Block):Roof|undefined{
  const pyramid=b.roof==='pyramidal';
  if(b.roof&&!pyramid&&b.roof!=='hipped'&&b.roof!=='gabled')return;
  const ring=b.ring.slice(0,-1), n=ring.length;
  if(n<3||n>12||(!pyramid&&n!==4))return;
  const x=ring.reduce((s,q)=>s+q[0],0)/n, y=ring.reduce((s,q)=>s+q[1],0)/n;
  const east=111320*Math.cos(y*Math.PI/180);
  const length=(a:Point,c:Point)=>Math.hypot((a[0]-c[0])*east,(a[1]-c[1])*111320);
  const sides=ring.map((p,i)=>length(p,ring[(i+1)%n]));
  const short=Math.min(...sides);
  if(short<.5)return;
  // Untagged low houses only. Reject skewed footprints and long sheds.
  if(!b.roof){
    if(short<4||short>15||Math.max(...sides)>2.5*short)return;
    for(let i=0;i<4;i++){
      const a=sides[i],c=sides[(i+1)%4],d=length(ring[i],ring[(i+2)%4]);
      if(Math.abs(a*a+c*c-d*d)>.24*a*c)return;
    }
  }
  // Reject footprints whose centre cannot see the whole perimeter. A fan on
  // such a building would cover setbacks, courtyards or neighbouring roofs.
  const cross=ring.map(([a,c],i)=>{
    const [u,v]=ring[(i+1)%n];
    return (a-x)*(v-y)-(c-y)*(u-x);
  });
  if(cross.every(d=>d<0))ring.reverse();
  else if(!cross.every(d=>d>0))return;
  const rise=b.roofHeight??Math.min(4,.22*short,.24*b.height);
  if(rise<=0||rise>=b.height)return;
  const eaves=b.height-rise;
  const edge:Vertex[]=ring.map(([lon,lat])=>[lon,lat,eaves]);
  if(pyramid){
    const peak:Vertex=[x,y,b.height];
    return {eaves,edge,faces:edge.map((a,i)=>[a,edge[(i+1)%n],peak])};
  }
  if(sides[0]+sides[2]<sides[1]+sides[3])edge.push(edge.shift()!);
  const [a,c,d,e]=edge;
  const inset=b.roof==='hipped'?Math.min(.45,short/(2*Math.max(...sides))):0;
  const ridge=(t:number):Vertex=>[
    ((a[0]+e[0])*(1-t)+(c[0]+d[0])*t)/2,
    ((a[1]+e[1])*(1-t)+(c[1]+d[1])*t)/2,b.height,
  ];
  const left=ridge(inset),right=ridge(1-inset);
  return {eaves,edge,faces:[
    [a,c,right],[right,left,a],[c,d,right],[d,e,left],[left,right,d],[e,a,left],
  ]};
}
