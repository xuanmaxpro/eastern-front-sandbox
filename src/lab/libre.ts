import { roof, selection } from './city';
import maplibregl from 'maplibre-gl';
import { buildingPicker } from './picking';
import type { Data, Hooks, Point, Renderer, View } from './scene';

export function libre(host:HTMLElement,d:Data,view:View,h:Hooks):Renderer {
  const {west,east,north,south,site}=d;
  // Keep the overview globe projection in the lightweight viewer.
  const grid=site.id==='world'?null:site.grid;
  // MapLibre samples terrain at the mean of the unclosed ring vertices.
  // The selection anchor can be far from there on concave or hollow buildings.
  if(d.detailed)for(const b of d.blocks){
    let x=0,y=0,count=0;
    for(const ring of [b.ring,...b.holes??[]])for(let i=0;i<ring.length-1;i++){
      x+=ring[i][0];y+=ring[i][1];count++;
    }
    b.base=d.height(x/count,y/count)??b.base;
  }
  const a=d.base;
  const sources:maplibregl.StyleSpecification['sources']={
    plate:{type:'image',url:a.texture,coordinates:[[a.west,a.north],[a.east-1e-8,a.north],[a.east-1e-8,a.south],[a.west,a.south]]},
    buildings:{type:'geojson',promoteId:'id',tolerance:0,maxzoom:16,buffer:256,data:{type:'FeatureCollection',features:d.blocks.map(b=>({
      type:'Feature',properties:{id:b.id,height:b.height,roof:roof(b)},geometry:{type:'Polygon',coordinates:[b.ring,...b.holes??[]]},
    }))}},
  };
  if(d.street){
    const {west,east,north,south,texture}=d.street;
    sources.streets={type:'image',url:texture,coordinates:[[west,north],[east,north],[east,south],[west,south]]};
  }
  if(grid){
    maplibregl.addProtocol('labterrain',async ({url})=>{
      const key=url.slice('labterrain://'.length);
      if(!d.files[key])throw Error('缺少高程 '+key);
      return {data:new Uint8Array(d.files[key]).buffer};
    });
    sources.height={type:'raster-dem',tiles:['labterrain://{z}/{x}/{y}.png'],tileSize:d.pixelSize,
      bounds:[west+1e-7,south+1e-7,east-1e-7,north-1e-7],encoding:'terrarium',minzoom:grid[0],maxzoom:grid[0]};
  }
  const camera=(v:View)=>({center:[v.lon,v.lat] as Point,zoom:v.zoom,pitch:v.pitch,bearing:v.bearing});
  const map=new maplibregl.Map({
    container:host,pixelRatio:d.options.quality==='low'?.75:undefined,attributionControl:false, ...camera(view),renderWorldCopies:false,maxPitch:65,
    style:{version:8,sources, projection:{type:grid?'mercator':'globe'},
      terrain:grid?{source:'height',exaggeration:1}:undefined,
      layers:[
        {id:'sea',type:'background',paint:{'background-color':'#102435'}},
        {id:'plate',type:'raster',source:'plate',paint:{'raster-fade-duration':0}},
        ...d.street?[{id:'streets',type:'raster' as const,source:'streets',paint:{'raster-fade-duration':0}}]:[],
        {id:'buildings',type:'fill-extrusion',source:'buildings',paint:{
          'fill-extrusion-color':['case',['boolean',['feature-state','active'],false],selection,['get','roof']],'fill-extrusion-height':['get','height'],
        }},
      ]},
  });
  let idle=false,selected='';
  const detail=d.overlay;
  if(detail){
    const {n,west,north,east,south,depth,file}=detail;
    const start=maplibregl.MercatorCoordinate.fromLngLat([west,north]);
    const end=maplibregl.MercatorCoordinate.fromLngLat([east,south]);
    const corner=(x:number,y:number):Point=>new maplibregl.MercatorCoordinate(
      start.x+(end.x-start.x)*x/n,start.y+(end.y-start.y)*y/n).toLngLat().toArray();
    const refresh=()=>{
      const view=map.getBounds();
      const pixels=(end.x-start.x)*map.transform.worldSize;
      const level=Math.min(depth,Math.max(0,Math.ceil(Math.log2(pixels*2**depth/(n*detail.tileSize)))));
      for(let z=0;z<=depth;z++){
        const step=2**(depth-z);
        for(let y=0;y*step<n;y++)for(let x=0;x*step<n;x++){
          const id='detail-'+z+'-'+x+'-'+y;
          const [w,t]=corner(x*step,y*step),[e,b]=corner((x+1)*step,(y+1)*step);
          if(z===level&&w<view.getEast()&&e>view.getWest()&&t>view.getSouth()&&b<view.getNorth()){
            if(map.getSource(id))continue;
            map.addSource(id,{type:'image',url:file(x,y,z),
              coordinates:[[w,t],[e,t],[e,b],[w,b]]});
            map.addLayer({id,type:'raster',source:id,paint:{'raster-fade-duration':0}},'buildings');
          }else if(map.getSource(id)){
            map.removeLayer(id);
            map.removeSource(id);
          }
        }
      }
    };
    map.once('load',()=>{refresh();map.on('moveend',refresh)});
  }
  const project:Renderer['project']=(p,z)=>{
    if(!grid){const q=map.project(p);return [q.x,q.y]}
    // map.project samples the terrain. Roof vertices need their own elevation
    // in metres with Mercator x/y in world pixels, exactly as in the renderer.
    const t=map.transform, m=t.modelViewProjectionMatrix;
    const q=maplibregl.MercatorCoordinate.fromLngLat(p), x=q.x*t.worldSize, y=q.y*t.worldSize;
    const clip=(i:number)=>x*m[i]+y*m[i+4]+z*m[i+8]+m[i+12];
    const w=clip(3);
    return w>0?[(1+clip(0)/w)*t.width/2,(1-clip(1)/w)*t.height/2]:undefined;
  };
  const pick=buildingPicker(d.blocks,project,p=>map.queryRenderedFeatures(p,{layers:['buildings']})[0]?.properties.id);
  map.on('error',e=>{
    if('sourceId' in e&&String(e.sourceId).startsWith('detail-'))h.warn();
    else h.fail(e.error.message);
  });
  map.on('render',h.frame);
  map.on('movestart',()=>{idle=false});
  map.on('idle',()=>{idle=true});
  map.on('click',e=>{
    if(!idle&&!map.isSourceLoaded('buildings'))return;
    const {id,overlap}=pick([e.point.x,e.point.y]);
    h.pick(id,overlap);
  });
  return {
    loaded:()=>idle,
    highlight(id){
      if(selected)map.removeFeatureState({source:'buildings',id:selected},'active');
      if(id)map.setFeatureState({source:'buildings',id},{active:true});
      selected=id;
    },
    view:()=>({lon:map.getCenter().lng,lat:map.getCenter().lat,zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()}),
    set:v=>{map.jumpTo(camera(v))},
    project,pick,
    destroy:()=>{map.remove();if(grid)maplibregl.removeProtocol('labterrain')},
  };
}
