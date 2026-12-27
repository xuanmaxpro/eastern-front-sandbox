export const decode = (r:number,g:number,b:number) => (r-128)*256+g+b/256;

export async function readTile(url:string, signal:AbortSignal, load:typeof fetch=fetch) {
  signal.throwIfAborted();
  try {
    const response = await load(url,{signal});
    if(!response.ok)return;
    const data=await response.arrayBuffer();
    signal.throwIfAborted();
    if(data.byteLength<45)return;
    const view=new DataView(data);
    if(view.getUint32(0)===0x89504e47 && view.getUint32(4)===0x0d0a1a0a &&
      view.getUint32(16)===256 && view.getUint32(20)===256 &&
      view.getUint32(data.byteLength-8)===0x49454e44)return data;
  }catch(e) {
    signal.throwIfAborted();
    if(e instanceof DOMException&&e.name==='AbortError')throw e;
  }
}
