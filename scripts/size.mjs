import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Count logical file bytes, including hidden files and all generated build and test evidence.
export function usage(root) {
  const totals=Object.create(null);
  let bytes=0,files=0;
  function visit(dir,top) {
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      const file=path.join(dir,entry.name);
      if(entry.isDirectory())visit(file,top??entry.name);
      else if(entry.isFile()){
        const size=fs.statSync(file).size;
        const key=top??'.';
        totals[key]=(totals[key]??0)+size;
        bytes+=size;
        files++;
      }
    }
  }
  visit(root);
  return {bytes,files,totals};
}

export function checkSize(report,additional=0) {
  if(!Number.isSafeInteger(additional)||additional<0||report.bytes+additional>50_000_000_000)
    throw Error('预计项目容量超过 50 GB，已停止生成。未清理任何用户文件。');
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===path.resolve(process.argv[1])){
  const report=usage('.');
  console.log(JSON.stringify(report,null,2));
  checkSize(report,Number(process.argv[2]??0));
}
