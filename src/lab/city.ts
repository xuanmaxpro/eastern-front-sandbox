import type { Block, Point } from './scene';
import type { Cartesian3, GeometryInstance, Primitive, Scene } from 'cesium';
import { roofMesh, type Roof, type Vertex } from './roof';

export const selection='#ff9e36';
export function roof(b:Block){
  if(b.roofColor)return b.roofColor;
  const palette=b.kind==='industrial'?['#9fa9ac','#acb7bd']:
    b.kind==='house'||b.kind==='garage'?['#9b6752','#8d7771','#a37d67','#717d7a']:
    ['#b5a998','#a6a39c','#b5b7b5','#ad8c79','#939d9c','#bcb09f'];
  return palette[b.id.charCodeAt(b.id.length-1)%palette.length];
}

// Flat normals per face preserve sharp ridgelines. All tagged roofs and their
// walls are batched in one primitive per tile, with a pick ID per building.
function building(C:typeof import('cesium'),block:Block,mesh:Roof){
  const xyz=new Map<Vertex,Cartesian3>();
  const point=(v:Vertex)=>{
    if(!xyz.has(v))xyz.set(v,C.Cartesian3.fromDegrees(v[0],v[1],block.base+v[2]));
    return xyz.get(v)!;
  };
  const positions:number[]=[],normals:number[]=[];
  const u=new C.Cartesian3(),v=new C.Cartesian3(),normal=new C.Cartesian3();
  function face(a:Cartesian3,b:Cartesian3,c:Cartesian3){
    C.Cartesian3.subtract(b,a,u);
    C.Cartesian3.subtract(c,a,v);
    C.Cartesian3.cross(u,v,normal);
    C.Cartesian3.normalize(normal,normal);
    for(const q of [a,b,c]){
      positions.push(q.x,q.y,q.z);
      normals.push(normal.x,normal.y,normal.z);
    }
  }
  for(const [a,b,c] of mesh.faces)face(point(a),point(b),point(c));
  const top=mesh.edge.map(point),bottom=mesh.edge.map(([x,y])=>C.Cartesian3.fromDegrees(x,y,block.base-2));
  const centre=C.Cartesian3.fromDegrees(
    mesh.edge.reduce((s,q)=>s+q[0],0)/top.length,mesh.edge.reduce((s,q)=>s+q[1],0)/top.length,block.base-2);
  for(let i=0;i<top.length;i++){
    const j=(i+1)%top.length;
    face(bottom[i],bottom[j],top[j]);
    face(bottom[i],top[j],top[i]);
    face(bottom[j],bottom[i],centre);
  }
  const attributes=new C.GeometryAttributes();
  attributes.position=new C.GeometryAttribute({componentDatatype:C.ComponentDatatype.DOUBLE,
    componentsPerAttribute:3,values:new Float64Array(positions)});
  attributes.normal=new C.GeometryAttribute({componentDatatype:C.ComponentDatatype.FLOAT,
    componentsPerAttribute:3,values:new Float32Array(normals)});
  return new C.Geometry({attributes,boundingSphere:C.BoundingSphere.fromVertices(positions)});
}

// Positions relative to each footprint avoid losing window-scale detail in Earth coordinates.
const vertex=`
in vec3 position3DHigh;
in vec3 position3DLow;
in vec3 normal;
in vec4 color;
in float batchId;
out vec3 v_normalEC;
out vec4 v_color;
out vec3 facade;
out vec3 wall;
out vec2 tiles;
out vec2 deck;
flat out vec2 form;
void main(){
  vec4 anchor=czm_batchTable_anchor(batchId);
  vec4 style=czm_batchTable_form(batchId);
  vec3 up=normalize(anchor.xyz);
  vec3 local=position3DHigh-anchor.xyz+position3DLow;
  vec3 horizontal=cross(up,normal);
  vec3 east=normalize(vec3(-up.y,up.x,0.));
  vec3 along=east*cos(style.w)+cross(up,east)*sin(style.w);
  deck=vec2(dot(local,along),dot(local,cross(up,along)));
  form=style.yz;
  float bay=style.z==3.?6.:style.z==2.?3.6:3.2;
  facade=vec3(dot(local,horizontal)/bay,(dot(local,up)-style.x)/anchor.w,abs(dot(normal,up)));
  vec3 axis=horizontal/max(.001,length(horizontal));
  tiles=vec2(dot(local,axis)/.33,dot(local,cross(normal,axis))/.30);
  wall=czm_batchTable_wall(batchId).rgb;
  v_normalEC=czm_normal*normal;
  v_color=color;
  // Many adjacent roofs share one grey OSM swatch. Vary reflectance per building.
  float tone=fract(dot(floor(anchor.xyz*.1),vec3(.045,.091,.017)))-.5;
  if(abs(color.r-color.g)+abs(color.g-color.b)<.01)v_color.rgb*=1.+.24*tone;
  if(abs(wall.r-wall.g)+abs(wall.g-wall.b)<.01)wall*=1.+.14*tone;
  gl_Position=czm_modelViewProjectionRelativeToEye*czm_computePosition();
}`;
const fragment=`
in vec3 v_normalEC;
in vec4 v_color;
in vec3 facade;
in vec3 wall;
in vec2 tiles;
in vec2 deck;
flat in vec2 form;
void main(){
  vec3 normalEC=normalize(v_normalEC);
  float light=max(dot(normalEC,czm_lightDirectionEC),0.0);
  vec3 rgb=v_color.rgb;
  vec2 uv=abs(fract(facade.xy)-0.5);
  vec2 width=clamp(fwidth(facade.xy),0.005,0.5);
  if(facade.z<0.15){
    float nearView=1.-smoothstep(.13,.52,length(width));
    float floorID=floor(facade.y);
    float column=floor(facade.x);
    bool garage=form.y==2.;
    bool factory=form.y==3.;
    bool shop=form.y==4.;
    bool balcony=form.y==1.&&mod(column,4.)==1.&&floorID>0.;
    vec2 size=garage?vec2(.405,.38):factory?vec2(.36,.14):shop?vec2(.43,.33):balcony?vec2(.37,.31):vec2(.24,.245);
    vec2 offset=vec2(0.,garage?-.09:factory?.17:.025);
    vec2 q=fract(facade.xy)-.5-offset;
    vec2 panel=1.-smoothstep(size-width*.5,size+width*.5,abs(q));
    float pane=panel.x*panel.y*nearView*step(0.,facade.y);
    float mullion=1.-smoothstep(.009,.021+width.x,abs(q.x));
    float transom=1.-smoothstep(.008,.018+width.y,abs(q.y-size.y*.37));
    float trim=smoothstep(.465-width.y*.5,.49,uv.y)*nearView;
    float glass=fract(dot(floor(facade.xy),vec2(.691,.382)));
    vec3 glassColor=mix(vec3(.12,.18,.21),vec3(.39,.50,.56),glass);
    glassColor+=.06*q.y+.07*pow(max(0.,dot(normalEC,vec3(0.,0.,1.))),4.);
    glassColor*=1.-.32*smoothstep(size.y-.08,size.y,q.y);
    vec3 frame=wall*1.12;
    vec3 panelColor=mix(glassColor,frame,.78*max(mullion,transom));
    if(garage)panelColor=wall*(.62+.066*cos(88.*q.y)-.21*mullion);
    if(balcony){
      float ledge=1.-smoothstep(-.14,-.10+width.y,q.y);
      panelColor=mix(panelColor,wall*.72,ledge);
      panelColor*=1.-.27*smoothstep(.21,.31,q.y);
    }
    float top=smoothstep(form.x-.12,form.x,facade.y);
    float joints=step(.48,uv.x)*step(0.,facade.y)*nearView;
    float sill=(1.-smoothstep(.012,.034+width.y,abs(q.y+size.y)))*panel.x*nearView;
    rgb=mix(wall*(1.-.13*trim-.18*top-.08*joints),panelColor,pane);
    rgb+=sill*.09;
    rgb*=.74+.26*smoothstep(-.1,.65,facade.y);
  }else if(facade.z<.998){
    vec2 detail=fwidth(tiles);
    vec2 cell=tiles+vec2(.5*mod(floor(tiles.y),2.),0.);
    vec2 seam=smoothstep(vec2(.39),vec2(.49)+detail*.3,abs(fract(cell)-.5));
    float visible=1.-smoothstep(.18,.52,max(detail.x,detail.y));
    float tone=fract(dot(floor(cell),vec2(.37,.59)))-.5;
    rgb*=1.+visible*(.075*tone-.11*seam.y-.06*seam.x);
  }else{
    // Roof membranes and metal ribs follow the longest wall, in local metres.
    vec2 sheet=deck/(form.y==3.?vec2(.65,6.):vec2(1.25,3.6));
    vec2 d=fwidth(sheet);
    vec2 seam=smoothstep(vec2(.445),vec2(.495)+d*.3,abs(fract(sheet)-.5));
    float visible=1.-smoothstep(.18,.70,max(d.x,d.y));
    float tone=fract(dot(floor(sheet),vec2(.313,.741)))-.5;
    rgb*=1.+visible*(tone*.067-.13*seam.x-.06*seam.y);
  }
  out_FragColor=vec4(rgb*(.64+.50*light),1.0);
}`;

export function city(C:typeof import('cesium'),scene:Scene,blocks:Block[],shade:boolean){
  const ring=(points:Point[])=>C.Cartesian3.fromDegreesArray(points.slice(0,-1).flat());
  const flat:GeometryInstance[]=[],pitched:GeometryInstance[]=[];
  const models:Primitive[]=[];
  const lookup=new Map<string,{token:{id:string};block:Block;model:Primitive}>();
  const color=(b:Block)=>C.Color.fromCssColorString(roof(b));
  const wall=(b:Block)=>b.wallColor?C.Color.fromCssColorString(b.wallColor):
    C.Color.lerp(color(b),C.Color.fromCssColorString('#e6dbc4'),.44,new C.Color());
  const types=['other','apartments','garage','industrial','commercial','house'];
  for(const b of blocks){
    const p=C.Cartesian3.fromDegrees(...b.center,b.base);
    const mesh=roofMesh(b),eaves=mesh?.eaves??b.height;
    const floors=b.levels||Math.max(1,Math.round(eaves/3.2));
    const storey=eaves/floors;
    const origin=C.Cartesian3.fromArray([Math.fround(p.x),Math.fround(p.y),Math.fround(p.z)]);
    const offset=C.Cartesian3.dot(C.Cartesian3.subtract(p,origin,new C.Cartesian3()),C.Cartesian3.normalize(p,new C.Cartesian3()));
    let span=0,angle=0;
    for(let i=1;i<b.ring.length;i++){
      const dx=(b.ring[i][0]-b.ring[i-1][0])*Math.cos(b.center[1]*Math.PI/180),dy=b.ring[i][1]-b.ring[i-1][1];
      if(dx*dx+dy*dy>span){span=dx*dx+dy*dy;angle=Math.atan2(dy,dx)}
    }
    const group=mesh?pitched:flat;
    group.push(new C.GeometryInstance({
      id:{id:b.id,block:b},
      geometry:mesh?building(C,b,mesh):new C.PolygonGeometry({
        polygonHierarchy:new C.PolygonHierarchy(ring(b.ring),b.holes?.map(h=>new C.PolygonHierarchy(ring(h)))),
        height:b.base-2,extrudedHeight:b.base+b.height,vertexFormat:C.PerInstanceColorAppearance.VERTEX_FORMAT,
      }),
      attributes:{
        color:C.ColorGeometryInstanceAttribute.fromColor(color(b)),
        wall:C.ColorGeometryInstanceAttribute.fromColor(wall(b)),
        form:new C.GeometryInstanceAttribute({componentDatatype:C.ComponentDatatype.FLOAT,
          componentsPerAttribute:4,value:[offset,floors,types.indexOf(b.kind??'other'),angle]}),
        anchor:new C.GeometryInstanceAttribute({componentDatatype:C.ComponentDatatype.FLOAT,
          componentsPerAttribute:4,value:[p.x,p.y,p.z,storey]}),
      },
    }));
  }
  for(const instances of [flat,pitched]){
    if(!instances.length)continue;
    const model=new C.Primitive({
      geometryInstances:instances,asynchronous:instances===flat,shadows:shade?C.ShadowMode.ENABLED:C.ShadowMode.DISABLED,
      appearance:new C.PerInstanceColorAppearance({closed:true,translucent:false,
        vertexShaderSource:vertex,fragmentShaderSource:fragment}),
    });
    for(const {id} of instances)lookup.set(id.id,{token:id,block:id.block,model});
    scene.primitives.add(model);
    models.push(model);
  }
  let selected='';
  function paint(id:string,active:boolean){
    const entry=lookup.get(id);
    if(!entry||!entry.model.ready)return;
    const {model,token,block}=entry;
    const attr=model.getGeometryInstanceAttributes(token);
    attr.color=C.ColorGeometryInstanceAttribute.toValue(active?C.Color.fromCssColorString(selection):color(block));
    attr.wall=C.ColorGeometryInstanceAttribute.toValue(active?C.Color.fromCssColorString(selection):wall(block));
  }
  return {
    ready:()=>models.every(model=>model.ready),
    destroy:()=>{for(const model of models)scene.primitives.remove(model)},
    highlight(id:string){
      if(selected===id)return;
      const entry=lookup.get(id);
      if(entry&&!entry.model.ready)return;
      paint(selected,false);
      paint(id,true);
      selected=id;
      scene.requestRender();
    },
  };
}
