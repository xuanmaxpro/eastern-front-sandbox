import { intervals } from './relief';
import { roofMesh } from './roof';
import { city } from './city';
import { resolution, type Data, type Hooks, type Point, type Renderer, type View } from './scene';
import type { Cesium3DTileset, PerspectiveFrustum } from 'cesium';
import { buildingPicker } from './picking';

type API=typeof import('cesium');
declare global {interface Window {Cesium?: API; CESIUM_BASE_URL?: string}}
async function cesium() {
  if (!window.Cesium) {
    const root=new URL('../cesium/', document.baseURI).href;
    window.CESIUM_BASE_URL=root;
    const script=document.createElement('script');
    script.src=root+'Cesium.js';
    const css=document.createElement('link');
    css.rel='stylesheet';
    css.href=root+'Widgets/CesiumWidget/CesiumWidget.css';
    await new Promise<void>((resolve,reject)=>{
      script.onload=()=>resolve();
      script.onerror=()=>reject(Error('CesiumJS 资源不可用'));
      document.head.append(css,script);
    });
  }
  return window.Cesium!;
}

export async function globe(host:HTMLElement,d:Data|undefined,initial:View,h:Hooks,signal:AbortSignal):Promise<Renderer> {
  const C=await cesium();
  signal.throwIfAborted();
  const {toDegrees:deg,toRadians:rad}=C.Math;
  const size=d?.planet?intervals+1:65;
  const grid=new C.GeographicTilingScheme();
  const terrainProvider=d?.site.grid ? new C.CustomHeightmapTerrainProvider({
    width:size,height:size,tilingScheme:grid,
    callback(x,y,level){
      if(d.planet)return d.planet.tile(x,y,level);
      const rect=grid.tileXYToRectangle(x,y,level);
      const out=new Float32Array(size*size);
      if(deg(rect.west)>d.east||deg(rect.east)<d.west||deg(rect.north)<d.south||deg(rect.south)>d.north)return out;
      for(let j=0;j<size;j++){
        const lat=deg(rect.north-rect.height*j/(size-1));
        for(let i=0;i<size;i++){
          const lon=deg(rect.west+rect.width*i/(size-1));
          // Outside the sample only the reference ellipsoid is drawn, with no height reading.
          out[j*size+i]=d.height(lon,lat)??0;
        }
      }
      return out;
    },
  }) : new C.EllipsoidTerrainProvider();
  const opts=d?.options;
  const shade=!!(opts?.shadows&&opts.quality!=='low');
  const app=new C.CesiumWidget(host,{
    baseLayer:false,terrainProvider,skyBox:false,skyAtmosphere:opts?.sky?new C.SkyAtmosphere():false,shadows:shade,
    requestRenderMode:true,maximumRenderTimeChange:Infinity,showRenderLoopErrors:false,
  });
  const {scene,camera}=app;
  const dispose=()=>{ if(!app.isDestroyed())app.destroy() };
  signal.addEventListener('abort',dispose,{once:true});
  try {
    scene.backgroundColor=C.Color.fromCssColorString('#07151e');
    scene.globe.baseColor=C.Color.fromCssColorString('#102435');
    scene.globe.maximumScreenSpaceError=1.5;
    scene.globe.showGroundAtmosphere=!!opts?.sky;
    if(d?.detailed)scene.globe.depthTestAgainstTerrain=true;
    if(shade){
      scene.shadowMap.softShadows=true;
      scene.shadowMap.darkness=.60;
      scene.postProcessStages.fxaa.enabled=true;
    }
    if(opts){
      scene.globe.enableLighting=opts.lighting;
      const date=d?.site.city?'2022-01-01':opts.layer==='winter'?'2004-01-15':'2004-07-15';
      const day=d?.photo?.date.match(/^\d{4}-\d\d-\d\d/)?.[0]??date;
      if(opts.lighting||shade)app.clock.currentTime=C.JulianDate.fromIso8601(day+'T'+String(opts.hour).padStart(2,'0')+':00:00Z');
      app.clock.shouldAnimate=false;
      if(opts.quality==='high')scene.globe.maximumScreenSpaceError=1;
      if(opts.quality==='low')app.resolutionScale=.7;
    }
    scene.fog.enabled=false;
    scene.postRender.addEventListener(h.frame);
    if(opts?.quality==='auto'){
      let slow=0, last=0;
      scene.postRender.addEventListener(()=>{
        const now=performance.now(),dt=now-last;
        last=now;
        if(dt>34&&dt<200)slow++;
        else slow=Math.max(0,slow-1);
        if(slow>=8)app.resolutionScale=.8;
      });
      camera.moveEnd.addEventListener(()=>{
        if(app.resolutionScale<1){app.resolutionScale=1;slow=0;scene.requestRender()}
      });
    }
    scene.renderError.addEventListener((_:unknown, e:Error)=>h.fail(e.message));
    const point=([x,y]:Point,z:number)=>C.Cartesian3.fromDegrees(x,y,z);
    let tiles:Cesium3DTileset|undefined;
    let visible=false;
    // Batch by neighbourhood so a close street view never constructs the whole city.
    const districts=new Map<string,{blocks:Data['blocks'];sphere:import('cesium').BoundingSphere;model?:ReturnType<typeof city>}>();
    const cell=([x,y]:Point)=>Math.floor(x*55)+'/'+Math.floor(y*80);
    let selected='';
    if(d?.blocks.length){
      const groups=new Map<string,Data['blocks']>();
      for(const b of d.blocks){
        const key=cell(b.center);
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key)!.push(b);
      }
      for(const [key,blocks] of groups){
        const sphere=C.BoundingSphere.fromPoints(blocks.map(b=>point(b.center,b.base+b.height/2)));
        sphere.radius+=350;
        districts.set(key,{blocks,sphere});
      }
    }
    function refresh(){
      if(!districts.size)return;
      const volume=camera.frustum.computeCullingVolume(camera.positionWC,camera.directionWC,camera.upWC);
      for(const district of districts.values()){
        const visible=volume.computeVisibility(district.sphere)!==C.Intersect.OUTSIDE;
        if(visible&&!district.model)district.model=city(C,scene,district.blocks,shade);
        else if(!visible&&district.model){
          district.model.destroy();
          district.model=undefined;
        }
      }
      scene.requestRender();
    }
    if(districts.size){
      camera.percentageChanged=.16;
      camera.changed.addEventListener(refresh);
      camera.moveEnd.addEventListener(refresh);
      scene.postRender.addEventListener(()=>{
        if(selected)for(const {model} of districts.values())model?.highlight(selected);
      });
    }
    function set(v:View) {
      if(!d)return;
      const vertical=2*Math.atan(1/3);
      const aspect=host.clientWidth/host.clientHeight;
      (camera.frustum as PerspectiveFrustum).fov=aspect>1?2*Math.atan(aspect/3):vertical;
      const range=resolution(v)*host.clientHeight*1.5;
      camera.lookAt(point([v.lon,v.lat],d.height(v.lon,v.lat)??0),
        new C.HeadingPitchRange(rad(v.bearing),rad(v.pitch-90),range));
      camera.lookAtTransform(C.Matrix4.IDENTITY);
      refresh();
      scene.requestRender();
    }
    if(d){
      const meters=6378137;
      const corner=(lon:number,lat:number)=>new C.Cartesian2(meters*rad(lon),meters*Math.asinh(Math.tan(rad(lat))));
      function plate(area:Data['base'],width:number,detail?:Data['overlay']){
        const sw=corner(area.west,area.south),ne=corner(area.east,area.north);
        const depth=detail?.depth??0,scale=2**depth/(detail?.n??1);
        sw.y=ne.y-(ne.y-sw.y)*scale;
        ne.x=sw.x+(ne.x-sw.x)*scale;
        const tilingScheme=new C.WebMercatorTilingScheme({rectangleSouthwestInMeters:sw,rectangleNortheastInMeters:ne});
        const provider=new C.UrlTemplateImageryProvider({
          url:area.texture,tilingScheme,rectangle:C.Rectangle.fromDegrees(area.west,area.south,area.east,area.north),
          customTags:detail?{folder:(_:unknown,_x:number,_y:number,z:number)=>z===depth?'.':String(z)}:undefined,
          minimumLevel:0,maximumLevel:depth,tileWidth:width,tileHeight:width,
        });
        provider.errorEvent.addEventListener(detail?h.warn:()=>h.fail('底图纹理加载失败'));
        scene.imageryLayers.addImageryProvider(provider);
      }
      // Cesium stretches the bottom layer at its edges. Keep the sample strictly inside its bounds.
      if (d.site.grid) {
        const color=scene.globe.baseColor;
        scene.imageryLayers.addImageryProvider(new C.GridImageryProvider({color,backgroundColor:color,glowColor:color}));
      }
      plate(d.base,d.photo?.width??d.site.width);
      if(d.street)plate(d.street,d.street.width);
      if(d.overlay)plate(d.overlay,d.overlay.tileSize,d.overlay);
      if(d.site.id==='world'&&d.photo&&opts?.quality!=='low'){
        const url=new URL('../atlas/earth/'+d.photo.layer+'/',document.baseURI).href;
        const tiles=new C.UrlTemplateImageryProvider({
          url:url+'{z}/{x}-{y}.webp',tilingScheme:grid,minimumLevel:0,maximumLevel:5,tileWidth:1350,tileHeight:1350,
        });
        tiles.errorEvent.addEventListener(h.warn);
        scene.imageryLayers.addImageryProvider(tiles);
      }
      set(initial);
    } else {
      scene.globe.show=false;
      tiles=await C.Cesium3DTileset.fromUrl('../scan/tileset.json');
      if(signal.aborted){tiles.destroy();signal.throwIfAborted()}
      scene.primitives.add(tiles);
      tiles.tileVisible.addEventListener(()=>{visible=true});
      tiles.tileFailed.addEventListener(()=>h.fail('扫描样本分片读取失败'));
      camera.lookAt(tiles.boundingSphere.center,new C.HeadingPitchRange(.2,-.32,6.6));
      scene.requestRender();
    }
    const project:Renderer['project']=(p,z)=>{
      const q=C.SceneTransforms.worldToWindowCoordinates(scene,point(p,z));
      return q?[q.x,q.y]:undefined;
    };
    let terrain=-Infinity;
    const pick=buildingPicker(d?.blocks??[],project,([x,y])=>{
      const screen=new C.Cartesian2(x,y);
      if(d?.detailed){
        const ray=camera.getPickRay(screen),ground=ray&&scene.globe.pick(ray,scene);
        terrain=ground?C.Cartographic.fromCartesian(ground).height:-Infinity;
      }
      return scene.pick(screen,1,1)?.id?.id;
    },roofMesh,(b,z)=>z>=terrain-.3&&!!districts.get(cell(b.center))?.model?.ready());
    app.screenSpaceEventHandler.setInputAction(({position:p}:{position:import('cesium').Cartesian2})=>{
      const {id,overlap}=pick([p.x,p.y]);h.pick(id,overlap);
    },C.ScreenSpaceEventType.LEFT_CLICK);
    return {
      set,pick,destroy:dispose,
      highlight(id){selected=id;for(const {model} of districts.values())model?.highlight(id)},
      loaded:()=>tiles?visible&&tiles.tilesLoaded:scene.globe.tilesLoaded&&Array.from(districts.values()).every(({model})=>!model||model.ready()),
      project,
      view:()=>{
        const ray=camera.getPickRay(new C.Cartesian2(host.clientWidth/2,host.clientHeight/2));
        const hit=ray&&scene.globe.pick(ray,scene);
        if(!hit)return initial;
        const c=C.Cartographic.fromCartesian(hit);
        const lat=deg(c.latitude);
        const distance=C.Cartesian3.distance(camera.positionWC,hit);
        const zoom=Math.log2(40075016.686*Math.cos(c.latitude)*host.clientHeight*1.5/(512*distance));
        return {lon:deg(c.longitude),lat,zoom,pitch:Math.max(0,Math.min(65,90+deg(camera.pitch))),bearing:deg(camera.heading)};
      },
    };
  }catch(e){dispose();throw e}
}
