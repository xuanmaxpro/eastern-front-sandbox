import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';

const out = 'artifacts/m0';
fs.mkdirSync(out, { recursive: true });
const sha = data => createHash('sha256').update(data).digest('hex');
const summary = {};
function manifest(name, entries) {
  const map = new Map();
  let bytes = 0;
  for (const [file,data] of entries) {
    map.set(file, sha(data));
    bytes += data.length;
  }
  summary[name] = { files: map.size, bytes };
  fs.writeFileSync(out + '/' + name + '.sha256',
    [...map].sort().map(([file,hash]) => hash + '  ' + file).join('\n') + '\n');
  return map;
}
function archive(name, revision) {
  const git = (...args) => execFileSync('git',args,{ encoding:'utf8' });
  const path = out + '/' + name + '.zip';
  // gh-pages has no .gitattributes. Keep Git's LF bytes on Windows too.
  git('-c','core.autocrlf=false','archive','--format=zip','-o',path,revision);
  const bytes = fs.readFileSync(path);
  const map = manifest(name, Object.entries(unzipSync(bytes)).filter(([file]) => !file.endsWith('/')));
  summary[name].commit = git('rev-parse',revision).trim();
  summary[name].archiveSha256 = sha(bytes);
  return map;
}
const source = archive('source','349804b');
const pages = archive('pages','6b85375');
const dist = manifest('dist', fs.readdirSync('dist',{recursive:true,withFileTypes:true})
  .filter(d => d.isFile()).map(d => {
    const path = (d.parentPath + '/' + d.name).replaceAll('\\','/');
    return [path.slice(5), fs.readFileSync(path)];
  }));
summary.lockSha256 = sha(fs.readFileSync('package-lock.json'));
assert.equal(summary.lockSha256,source.get('package-lock.json'));
summary.differences = [...new Set([...pages.keys(), ...dist.keys()])].filter(k => pages.get(k) !== dist.get(k));
console.log(JSON.stringify(summary,null,2));
assert.deepEqual(summary.differences, fs.existsSync('public/.nojekyll') ? [] : ['.nojekyll']);
assert.equal(pages.get('.nojekyll'), sha(''));
