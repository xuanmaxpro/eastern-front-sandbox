/**
 * 跨平台构建包装器：把 TMP / TEMP 指向工作区内的 .tmp-build，
 * 避免部分 Windows 环境（受管临时目录 / 杀软占用）下 esbuild 删除临时文件失败。
 * 用法：npm run build
 */
import fs from 'node:fs';
import os from 'node:os';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const localTmp = path.join(root, '.tmp-build');
fs.mkdirSync(localTmp, { recursive: true });
process.env.TMP = localTmp;
process.env.TEMP = localTmp;

await build({ root, configFile: path.join(root, 'vite.config.ts') });

// The offline lab is isolated under /lab/. Its service worker never controls the campaign reader.
const dist = path.join(root, 'dist');
const digest = data => createHash('sha256').update(data).digest('hex');
const catalog = JSON.parse(fs.readFileSync(path.join(dist,'m3/manifest.json')));
const files = ['lab/index.html','favicon.svg','m3/manifest.json',...catalog.scenes.map(s=>'m3/'+s.path)];
const entry = fs.readFileSync(path.join(dist,'lab/index.html'),'utf8');
for (const [,file] of entry.matchAll(/"\.\.\/(assets\/[^"]+)"/g)) files.push(file);
for (const dir of ['cesium','scan','atlas']) {
  for (const name of fs.readdirSync(path.join(dist,dir),{recursive:true})) {
    const file=dir+'/'+name.replaceAll('\\','/');
    if (/^cesium\/(Assets\/Textures\/(NaturalEarthII|maki|SkyBox)\/|Widgets\/(?!CesiumWidget\/))/.test(file)) continue;
    if (fs.statSync(path.join(dist,file)).isFile()) files.push(file);
  }
}
function inventory(files) {
  return files.sort().map(file=>{
    const data=fs.readFileSync(path.join(dist,file));
    return {path:file,sha256:digest(data),size:data.length};
  });
}
function writeInventory(name,files) {
  const parts=inventory(files);
  fs.writeFileSync(path.join(dist,name),JSON.stringify({version:digest(JSON.stringify(parts)).slice(0,12),parts}));
}
writeInventory('lab/install.json',files);
const reader=['index.html','sim/index.html','favicon.svg','city-template.json'];
for(const dir of ['assets','art','geo']) {
  for(const name of fs.readdirSync(path.join(dist,dir),{recursive:true})) {
    const file=dir+'/'+name.replaceAll('\\','/');
    if(fs.statSync(path.join(dist,file)).isFile())reader.push(file);
  }
}
writeInventory('reader.json',reader);
