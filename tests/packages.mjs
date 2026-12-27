import assert from 'node:assert/strict';
import fs from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import { validateCampaign, SAMPLE_CAMPAIGN } from '../src/campaign/model.ts';
import { readPackage } from '../src/campaign/archive.ts';

const template = JSON.parse(fs.readFileSync('public/city-template.json','utf8'));
export const extended = structuredClone(template);
const building = extended.cities[0].geography.find(x => x.kind === 'building');
Object.assign(building,{id:'b1',height:12,blockId:'blockA',source:'测试档案',custom:{year:1900}});
extended.snapshots[0].events[0].date='1900-03-02';
extended.extra={description:'原样保留'};
const normalized = validateCampaign(extended);
assert.equal(normalized.errors.length,0);
const restored = normalized.campaign.cities[0].geography.find(x=>x.kind==='building');
assert.deepEqual(restored,building);
assert.equal(normalized.campaign.snapshots[0].events[0].date,'1900-03-02');
assert.deepEqual(normalized.campaign.extra,extended.extra);
assert.ok(validateCampaign(SAMPLE_CAMPAIGN).campaign);

const file = data => new File([data],'test.campaign');
const contents = strToU8(JSON.stringify(template));
const bytes = zipSync({'manifest.json':contents});
assert.deepEqual(JSON.parse(await readPackage(file(bytes))),template);
await assert.rejects(readPackage(file(bytes.slice(0,-7))),/损坏|不完整/);
const wrong = bytes.slice();
wrong[14]^=1;
await assert.rejects(readPackage(file(wrong)),/校验|损坏/);
const duplicate=zipSync({'manifest.json':contents,'manifesz.json':contents});
for (let i=0;i<duplicate.length-12;i++) {
  if (duplicate[i]===109 && new TextDecoder().decode(duplicate.slice(i,i+13))==='manifesz.json') duplicate[i+7]=116;
}
await assert.rejects(readPackage(file(duplicate)),/重复/);
await assert.rejects(readPackage(file(zipSync({'manifest.json':contents,'extra.json':contents}))),/额外|仅支持/);
await assert.rejects(readPackage(file(zipSync({'manifest.json':new Uint8Array(3145729)}))),/上限|超过/);
await assert.rejects(readPackage(file(new Uint8Array(4194305))),/过大|上限/);
await assert.rejects(readPackage(file(zipSync({'manifest.json':new Uint8Array(6291457)}))),/解压总量/);
await assert.rejects(readPackage(new File(['{}'],'test.xyz')),/仅支持/);
const stored=zipSync({'manifest.json':contents},{level:0});
stored[50]^=1;
await assert.rejects(readPackage(file(stored)),/CRC/);
const forged=bytes.slice();
const view=new DataView(forged.buffer);
view.setUint32(22,1,true);
view.setUint32(view.getUint32(forged.length-6,true)+24,1,true);
await assert.rejects(readPackage(file(forged)),/实际解压量/);
console.log('v1, v2, extended geometry and events, corrupt / duplicate / extra / oversized archive checks passed');
fs.mkdirSync('test-results/packages',{recursive:true});
fs.writeFileSync('test-results/packages/duplicate.campaign',duplicate);
