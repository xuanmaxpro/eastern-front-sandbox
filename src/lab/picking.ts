import type { Block, Point, Renderer } from './scene';
import type { Face, Roof, Vertex } from './roof';

// A city can contain thousands of buildings. Project the eight corners of each
// occupied cell first, including any part of a building outside its own cell.
function cells(blocks:Block[]){
  const groups=new Map<string,Block[]>();
  for(const b of blocks){
    const [x,y]=b.ring[0], key=Math.floor(x*200)+','+Math.floor(y*200);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(b);
  }
  return Array.from(groups.values(),items=>{
    let west=Infinity,south=Infinity,low=Infinity,east=-Infinity,north=-Infinity,high=-Infinity;
    for(const b of items){
      low=Math.min(low,b.base);high=Math.max(high,b.base+b.height);
      for(const [x,y] of b.ring){
        west=Math.min(west,x);east=Math.max(east,x);
        south=Math.min(south,y);north=Math.max(north,y);
      }
    }
    const corners:Point[]=[[west,south],[west,north],[east,south],[east,north]];
    return {items,corners,low,high};
  });
}

// Even–odd containment for concave rings.
function hit([x,y]:Point,ring:Point[]){
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [ax,ay]=ring[j], [bx,by]=ring[i];
    if((ay>y)!==(by>y)&&x<ax+(bx-ax)*(y-ay)/(by-ay))inside=!inside;
  }
  return inside;
}

// A downward ray first crosses the surface at the greatest elevation. Find
// where the projected horizontal edge of a wall passes the clicked pixel.
function wallHeight([x,y]:Point,a:Point,b:Point,low:number,high:number,project:Renderer['project']){
  const side=(z:number)=>{
    const [ax,ay]=project(a,z)!,[bx,by]=project(b,z)!;
    return (bx-ax)*(y-ay)>(by-ay)*(x-ax);
  };
  const start=side(low);
  while(high-low>.05){
    const mid=(low+high)/2;
    if(side(mid)===start)low=mid;else high=mid;
  }
  return (low+high)/2;
}

// Intersect the actual sloped surface, not its flat bounding box. Bisect the
// two rising edges in world space to keep depth correct under perspective.
function faceHeight(p:Point,[a,b,c]:Face,base:number,project:Renderer['project']){
  const point=([x,y,z]:Vertex)=>project([x,y],base+z);
  const u=point(a),v=point(b),w=point(c);
  if(!u||!v||!w)return -Infinity;
  // Include exact ridge and apex hits without expanding the silhouette.
  const side=(s:Point,t:Point)=>(t[0]-s[0])*(p[1]-s[1])-(t[1]-s[1])*(p[0]-s[0]);
  const covers=(s:Point,t:Point)=>{
    const a=side(s,t),b=side(t,w),c=side(w,s);
    return (a>0||b>0||c>0)!==(a<0||b<0||c<0);
  };
  if(!covers(u,v))return -Infinity;
  const along=(q:Vertex,t:number)=>point([q[0]+(c[0]-q[0])*t,q[1]+(c[1]-q[1])*t,q[2]+(c[2]-q[2])*t])!;
  let low=0,high=1;
  while((high-low)*Math.abs(c[2]-a[2])>.05){
    const m=(low+high)/2;
    if(covers(along(a,m),along(b,m)))low=m;else high=m;
  }
  return base+a[2]+(c[2]-a[2])*(low+high)/2;
}

export function buildingPicker(blocks:Block[],project:Renderer['project'],raw:(p:Point)=>string|undefined,
    shape?:(b:Block)=>Roof|undefined,visible?:(b:Block,z:number)=>boolean):Renderer['pick']{
  const index=cells(blocks);
  return p=>{
    const native=raw(p), hits:{block:Block;roof:boolean;z:number}[]=[];
    for(const {items,corners,low,high} of index){
      const box=corners.flatMap(q=>[project(q,low),project(q,high)]);
      if(box.every(q=>!q)||box.every(q=>q&&q[0]<p[0])||box.every(q=>q&&q[0]>p[0])||
         box.every(q=>q&&q[1]<p[1])||box.every(q=>q&&q[1]>p[1]))continue;
      for(const b of items){
        const mesh=shape?.(b);
        if(mesh){
          const z=Math.max(...mesh.faces.map(f=>faceHeight(p,f,b.base,project)));
          if(z>-Infinity){
            hits.push({block:b,roof:true,z});
            continue;
          }
        }
        const rings=[b.ring,...b.holes??[]],eaves=b.base+(mesh?.eaves??b.height);
        const top=rings.map(r=>r.map(q=>project(q,eaves)));
        if(top.some(r=>r.includes(undefined)))continue;
        const [outer,...holes]=top as Point[][];
        if(!mesh&&hit(p,outer)&&!holes.some(r=>hit(p,r))){
          hits.push({block:b,roof:true,z:b.base+b.height});
          continue;
        }
        // Keep actual façades clickable. A raw engine hit alone is insufficient
        // in a courtyard or on bare ground beside a tilted extrusion.
        let z=-Infinity;
        rings.forEach((r,k)=>{
          const base=r.map(q=>project(q,b.base));
          base.forEach((a,i)=>{
            const next=(i+1)%r.length, c=base[next];
            if(a&&c&&hit(p,[a,c,top[k][next]!,top[k][i]!]))
              z=Math.max(z,wallHeight(p,r[i],r[next],b.base,eaves,project));
          });
        });
        if(z>-Infinity)hits.push({block:b,roof:false,z});
      }
    }
    if(visible)for(let i=hits.length-1;i>=0;i--){
      const {block,z}=hits[i];
      if(native!==block.id&&!visible(block,z))hits.splice(i,1);
    }
    hits.sort((a,b)=>b.z-a.z||Number(b.block.id===native)-Number(a.block.id===native));
    // Only prefer a smaller roof if its actual footprint lies inside the
    // enclosing building. Separate buildings may overlap only in screen space.
    if(hits[0]?.roof){
      for(let i=1;i<hits.length;i++){
        if(hits[i].roof&&hits[i].block.ring.every(q=>hit(q,hits[0].block.ring)))
          hits.unshift(...hits.splice(i,1));
      }
    }
    const overlap=hits.map(h=>h.block.id);
    return {id:overlap[0]??'',native,overlap};
  };
}
