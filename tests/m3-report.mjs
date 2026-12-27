import fs from 'node:fs';
import assert from 'node:assert/strict';

const dir='test-results/m3/';
const read=name=>JSON.parse(fs.readFileSync(name,'utf8'));
const data=read('dist/m3/manifest.json'), perf=read(dir+'performance.json');
const quality=read(dir+'quality.json'), browser=read(dir+'run.json');
assert.equal(data.version,quality.version);
assert.equal(data.version,browser.version);
assert.equal(perf.version,read('dist/lab/install.json').version);
assert.deepEqual(browser.errors,[]);
assert.deepEqual(browser.external,[]);
const engines=['cesium','maplibre'];
const label={cesium:'CesiumJS',maplibre:'MapLibre'};
const image = file=>'data:image/png;base64,'+fs.readFileSync(dir+file+'.png').toString('base64');
const f=n=>n.toFixed(2);
const median=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
const summary=[];
for(const engine of engines){
  const d=perf.tests[engine];
  assert.equal(d.motion.length,3);
  assert.equal(d.cold.length,5);
  assert.equal(d.afterRelease.canvases,1);
  const checks=Object.values(d.checks);
  const sum=k=>checks.reduce((s,c)=>s+c[k],0);
  assert.ok(checks.every(c=>c.screen.length>=100));
  summary.push([label[engine],median(d.cold)+' ms',d.motion.map(t=>f(t.p95)).join(' / '),d.peakSampledHeap+' MiB',d.afterRelease.heap+' MiB',sum('nativeHits')+' / '+sum('count'),sum('hits')+' / '+sum('count')]);
}
const cross=Object.entries(perf.tests.cesium.checks);
const labels=data.scenes.map(s=>s.label);
function table(headers,rows){
  const row=(fields,tag)=>'<tr>'+fields.map(s=>'<'+tag+'>'+s+'</'+tag+'>').join('')+'</tr>';
  return '<div class="table"><table><thead>'+row(headers,'th')+'</thead><tbody>'+rows.map(fields=>row(fields,'td')).join('')+'</tbody></table></div>';
}
const metrics=table(['引擎','冷启动中位','连续移动 P95（ms，三轮）','JS 堆峰值采样','回到全球后','原生拾取','校正后拾取'],summary);
const measurements=data.scenes.map((s,i)=>[labels[i],...engines.flatMap(e=>{
  const m=perf.tests[e].scenes.find(t=>t.id===s.id);
  return [m.first,m.requests,f(m.bytes/1048576)];
}),s.city ? [0,45].map(a=>f(perf.tests.cesium.checks[s.id+'-'+a].crossP95)).join(' / '):'—']);
const rows=table(['样区','Cesium ms','请求','MiB','MapLibre ms','请求','MiB','俯视 / 倾斜 P95（px）'],measurements);
const scan=perf.tests.cesium.scenes.find(s=>s.id==='scan');
const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>同一镜头下的两套地图 · M3</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1240px;background:#0a1922;color:#d4e3e4;font:15px/1.7 "Microsoft YaHei",sans-serif;padding:3vw}h1,h2{color:#f5f1e7;font-family:SimSun,serif;margin:22px 0 8px}h1{font-size:clamp(22px,3vw,38px)}h2{margin-top:36px}
p{margin:6px 0 14px;color:#b6cbd0}small,th,a{color:#edc48a}nav{display:flex;gap:6px;flex-wrap:wrap;margin:15px 0}
button{border:1px solid #3a5562;background:#132a36;color:inherit;cursor:pointer;padding:8px 13px;border-radius:5px}
button[aria-pressed=true]{background:#efc380;color:#101e25}figure{margin:0;width:100%;position:relative;--cut:50%;border:1px solid #3a5562}
img{width:100%;display:block}figure img:last-child{position:absolute;top:0;clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
figure:after{content:"";position:absolute;top:0;bottom:0;left:var(--cut);border-left:2px solid #ffdc93}
label{display:flex;align-items:center;gap:12px;color:#efc380}input{flex:1;min-width:0;accent-color:#efc380;cursor:ew-resize}
.table{overflow:auto}table{border-collapse:collapse;font-variant-numeric:tabular-nums;width:100%;white-space:nowrap;text-align:right}
td,th{padding:8px 12px;border-bottom:1px solid #314653}td:first-child,th:first-child{text-align:left}th{background:#112933}
details img{max-width:880px}summary{cursor:pointer;color:#efc380}footer{font-size:12px;color:#acc2c9;margin-top:32px}
</style><body>
<small>寰宇沙盘　/　地图试验　/　${data.version}　·　${perf.browser}</small>
<h1>同一镜头下的两套地图</h1>
<p>主沙盘继续使用 MapLibre。CesiumJS 提供三维地球和扫描样本试验。拖动滑块比对同源截图，移到两端可查看单一引擎的完整画面。</p>
<nav>${labels.map((s,i)=>'<button data-n="'+i+'">'+s+'</button>').join('')}</nav>
<figure><img alt="MapLibre 原始截图"><img alt="CesiumJS 原始截图"></figure>
<label>CesiumJS<input type="range" min="0" max="100" value="50" aria-label="左右对照比例">MapLibre</label>
<p id="note"></p>
<h2>性能和拾取</h2>${metrics}
<p>同一台电脑，1366 × 768，无头 Edge，本机服务。各用 5 个新浏览器上下文测冷启动，再各执行 3 轮 60 秒连续移动。JS 堆为抽样值，实际显存未测。同一批屋顶坐标分别核对引擎原生拾取和校正后的楼体编号，重叠及遮挡计入分母。</p>
<h2>逐站对比</h2>${rows}
<p>毫秒值为各站单次切入至就绪，受缓存和创建引擎影响。请求数及传输体积按页面资源计时接口统计，跨引擎投影差用同组坐标测量。每城每个视角 121 点，最大 P95 为 ${f(Math.max(...cross.map(([,x])=>x.crossP95)))} 个 CSS 像素。仅反映显示偏差。</p>
<details><summary>独立的 3D Tiles 扫描样本　${scan.first} ms · ${scan.requests} 次请求 · ${f(scan.bytes/1048576)} MiB</summary>
<p>Poly Haven 的 Rock Face 02 由 Dario Barresi 制作。独立本地坐标，仅验证加载能力，未覆盖四城实景。</p><img src="${image('scan')}" alt="岩壁扫描样本"></details>
<footer>© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · ODbL · 2022-01 · 示意楼高　
<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen / EU-DEM / Copernicus / USGS / NOAA</a>　
<a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth</a>　
<a href="https://polyhaven.com/a/rock_face_02">Rock Face 02 · CC0</a></footer>
<script>
const files=${JSON.stringify(data.scenes.map(s=>engines.map(e=>image(e+'-'+s.id))))};
const info=${JSON.stringify(data.scenes.map(s=>{
 const q=quality.samples[s.id];
 if(s.id==='world')return 'CesiumJS · NOAA ETOPO 2022 分级地形。MapLibre · 全球概览。';
 if(s.id==='mountain')return 'Copernicus GLO-30 · 约 30 米地表模型。基础晕渲图为 Mapzen。';
 return s.source+(q?'　高程格距约 '+f(q.gridMetres)+' 米 · 纹理约 '+f(q.textureMetres)+' 米/像素 · 屏幕中心约 '+f(q.displayMetres)+' 米/像素':'　现代概览')+(s.blocks?' · '+s.blocks+' 栋示意建筑':'');
}))};
const buttons=document.querySelectorAll('nav button'), imgs=document.querySelectorAll('figure img');
for(const b of buttons)b.onclick=()=>{
  for(const t of buttons)t.setAttribute('aria-pressed',String(t===b));
  const n=+b.dataset.n;
  imgs[0].src=files[n][1];imgs[1].src=files[n][0];
  document.querySelector('#note').textContent=info[n];
};
const slider=document.querySelector('input');
slider.oninput=()=>document.querySelector('figure').style.setProperty('--cut',slider.value+'%');
buttons[4].click();
</script></body></html>`;
fs.mkdirSync('artifacts/m3',{recursive:true});
fs.writeFileSync('artifacts/m3/compare.html',html);
console.table(summary);
console.table(measurements);
