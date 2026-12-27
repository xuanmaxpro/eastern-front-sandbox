import fs from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';

const images=[];
for(const [key,title,note] of [
  ['road-street','公寓前道路','基辅 · 25 层公寓。移去立体遮挡，对照同一坐标的街道底图。灰线为路面，深色轮廓为楼体底面。'],
  ['road-west','住宅院落','基辅 · 住宅楼端部。沿楼外侧衔接原有道路，原始 OSM 数据保留。'],
  ['road-east','路口','基辅 · 路口东侧的三层住宅。道路宽度与绕行线用于制图。'],
  ['street','公寓立面','基辅 · 三维视角看公寓沿街外立面和屋面接缝。'],
  ['west','院落近景','基辅 · 同一地点查看转弯处的道路与建筑。'],
  ['east','路口近景','基辅 · 低层住宅周围的道路和楼体。'],
  ['pitched','住宅屋顶','马里乌波尔 · 屋檐与窗框、墙面细节。'],
  ['kyiv','基辅卫星图','主景 2023-09-24。左侧为单景，右侧为多日期融合，源观测间距均为 10 m。'],
  ['bakhmut','巴赫穆特卫星图','主景 2023-05-03。左侧为单景，右侧为多日期融合，源观测间距均为 10 m。'],
  ['avdiivka','阿夫杰耶夫卡卫星图','主景 2023-05-03。左侧为单景，右侧为多日期融合，源观测间距均为 10 m。'],
  ['mariupol','马里乌波尔卫星图','主景 2023-08-06。左侧为单景，右侧为多日期融合，源观测间距均为 10 m。']
]){
  const pair=[];
  for(const dir of ['before','after']){
    const data=fs.readFileSync('test-results/m10/'+dir+'/'+key+'.png');
    const {width,height}=await sharp(data).metadata();
    assert.deepEqual([width,height],key.startsWith('road-')?[256,144]:[1366,768]);
    pair.push('data:image/png;base64,'+data.toString('base64'));
  }
  assert.notEqual(pair[0],pair[1]);
  images.push({title,note,pair});
}
fs.writeFileSync('artifacts/m10/compare.html',`<!DOCTYPE html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>寰宇沙盘 · 三维地图升级对照</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0a1820;color:#e7ebdf;font:15px/1.7 "Microsoft YaHei",sans-serif}
main{max-width:1366px;margin:auto;padding:24px 3%}small{font:bold 12px monospace;letter-spacing:.15em;color:#ddba87}
h1{font:600 clamp(25px,3vw,39px) "SimSun",serif;letter-spacing:.05em;margin:12px 0 18px}
nav{display:flex;gap:6px;flex-wrap:wrap}button{padding:7px 17px;border-radius:5px;background:#122b35;border:1px solid #38515a;color:#e0e8e1;cursor:pointer;font:inherit}
button[aria-pressed=true]{background:#eac187;color:#121f26;border-color:#eac187}p{font-size:14px;color:#aec4c6;margin:14px 0}
figure{margin:0;position:relative;width:100%;aspect-ratio:1366/768;--split:46%;border:1px solid #445c63;overflow:hidden}
img{width:100%;position:absolute;display:block}
#old{clip-path:inset(0 calc(100% - var(--split)) 0 0)}
figure:after{position:absolute;content:"";left:var(--split);top:0;bottom:0;width:2px;background:#ffdc9e;pointer-events:none}
label{display:flex;gap:16px;align-items:center;color:#eac187;font-weight:bold;padding-top:13px}input{flex:1;min-width:0;accent-color:#efc184;cursor:ew-resize}
@media(max-width:600px){main{padding:16px 3%}button{font-size:13px;padding:6px 11px}}
</style>
<main><small>寰宇沙盘　/　CESIUMJS　/　2.3.0 RC.3 → RC.4</small>
<h1>三维地图升级对照</h1>
<nav aria-label="样区"></nav><p id="note" aria-live="polite"></p>
<figure><img id="new" alt="升级后"><img id="old" alt="升级前"></figure>
<label>升级前<input aria-label="对照位置" type="range" min="0" max="100" value="46">升级后</label>
<p>移动滑块，对照同一位置的地面瓦片或浏览器截图。四城使用 2022 年 1 月 1 日的 OpenStreetMap 历史记录，立面、部分屋顶尺寸与道路宽度为示意。影像拍摄日期见上方。</p>
<p>© OpenStreetMap contributors · ODbL　/　Mapzen　/　Contains modified Copernicus Sentinel data 2023</p></main>
<script>
const rows=${JSON.stringify(images)};
const $=q=>document.querySelector(q);
for(const row of rows){
  const b=document.createElement('button');
  b.textContent=row.title;
  b.onclick=()=>{
    for(const item of document.querySelectorAll('nav button'))item.setAttribute('aria-pressed',String(item===b));
    $('#note').textContent=row.note;
    $('#old').src=row.pair[0];$('#new').src=row.pair[1];
  };
  $('nav').append(b);
}
$('input').oninput=()=> $('figure').style.setProperty('--split',$('input').value+'%');
$('nav button').click();
</script></html>`);
console.log('PASS',images.length,'pairs',fs.statSync('artifacts/m10/compare.html').size);
