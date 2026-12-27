import { unzlibSync } from 'fflate';
import { verified, type Part } from './cache';

const base='../atlas/relief/';
async function relief(name:string,signal:AbortSignal){
  const index:Record<string,Part>=await (await fetch(base+name+'.json',{signal})).json();
  return async (path:string)=>verified(await fetch(base+path,{signal}),index[path]);
}

export async function mountain(signal:AbortSignal){
  return (await relief('mountain',signal))('mountain.pack');
}

// Sixteen 85-node tiles share one block of elevation data, including the outer edge.
export const intervals=84;
const edge=intervals*16, side=edge+1;
function sample(field:Int16Array,x:number,y:number){
  const i=Math.min(edge-1,Math.floor(x)),j=Math.min(edge-1,Math.floor(y));
  const k=j*side+i, a=x-i,b=y-j;
  return (1-b)*((1-a)*field[k]+a*field[k+1])+b*((1-a)*field[k+side]+a*field[k+side+1]);
}
export async function earth(signal:AbortSignal){
  const read=await relief('world',signal);
  async function load(path:string){
    const data=unzlibSync(new Uint8Array(await read(path)));
    if(data.byteLength!==2*side*side)throw Error('高程块尺寸有误');
    const values=new Int16Array(data.buffer,data.byteOffset,side*side);
    for(let row=0;row<values.length;row+=side){
      for(let i=row+1;i<row+side;i++)values[i]+=values[i-1];
    }
    return values;
  }
  const coarse=await Promise.all([load('4-0-0.bin'),load('4-1-0.bin')]);
  const cache=new Map<string,Promise<Int16Array>>();
  function block(z:number,x:number,y:number){
    if(z===4)return Promise.resolve(coarse[x]);
    const key=z+'-'+x+'-'+y+'.bin';
    const found=cache.get(key);
    if(found)cache.delete(key);
    else if(cache.size>=16)cache.delete(cache.keys().next().value!);
    const value=found??load(key);
    cache.set(key,value);
    return value;
  }
  function height(lon:number,lat:number){
    if(Math.abs(lat)>90||Math.abs(lon)>180)return undefined;
    const x=(lon+180)/180,i=Math.min(1,Math.floor(x));
    return sample(coarse[i],(x-i)*edge,(90-lat)/180*edge);
  }
  async function tile(x:number,y:number,level:number){
    const z=Math.min(7,Math.max(4,level));
    const span=2**(level-z)*16;
    const left=Math.floor(x/span),top=Math.floor(y/span);
    const result=new Float32Array((intervals+1)**2);
    try{
      const field=await block(z,left,top);
      const step=2**(z-level);
      const u=(x%span)*intervals*step,v=(y%span)*intervals*step;
      for(let j=0,k=0;j<=intervals;j++)for(let i=0;i<=intervals;i++)
        result[k++]=sample(field,u+i*step,v+j*step);
    }catch{
      if(!signal.aborted){
        const scale=180/2**level;
        for(let j=0,k=0;j<=intervals;j++)for(let i=0;i<=intervals;i++)
          result[k++]=height((x+i/intervals)*scale-180,90-(y+j/intervals)*scale)??0;
      }
    }
    return result;
  }
  async function detail(lon:number,lat:number){
    if(Math.abs(lat)>90||Math.abs(lon)>180)return undefined;
    const x=(lon+180)/180*8,y=(90-lat)/180*8;
    const i=Math.min(15,Math.floor(x)),j=Math.min(7,Math.floor(y));
    return sample(await block(7,i,j),(x-i)*edge,(y-j)*edge);
  }
  return {height,tile,detail};
}
