import { Unzip, UnzipInflate, strToU8, zipSync } from 'fflate';
import type { CampaignPackage } from './model';

export const limit = 3 * 1024 * 1024;

export async function readPackage(file: File) {
  if (file.size > limit + 4096) throw Error('战役包过大。');
  if (!file.name.toLowerCase().endsWith('.campaign')) return file.text();
  // Stream only manifest.json with a limit on the actual output, including deflated ZIP entries.
  const bytes = new Uint8Array(await file.arrayBuffer());
  const out = new Uint8Array(limit);
  let length = 0,
    done = false,
    found = false;
  const zip = new Unzip((item) => {
    if (item.name !== 'manifest.json') return;
    if (found) throw Error('包内有重复的 manifest.json。');
    found = true;
    item.ondata = (error, chunk, final) => {
      if (error) throw error;
      if (length + chunk.length > limit) throw Error('解压后的战役信息超过 3 MB。');
      out.set(chunk, length);
      length += chunk.length;
      done = final;
    };
    item.start();
  });
  zip.register(UnzipInflate);
  for (let i = 0; i < bytes.length; i += 2048)
    zip.push(bytes.subarray(i, i + 2048), i + 2048 >= bytes.length);
  if (!done) throw Error('战役包缺少完整的 manifest.json。');
  return new TextDecoder('utf-8', { fatal: true }).decode(out.subarray(0, length));
}

export function exportPackage(pack: CampaignPackage) {
  const manifest = strToU8(JSON.stringify(pack));
  if (manifest.length > limit) {
    window.alert('战役数据超过 3 MB，请分段导出。');
    return;
  }
  const data = zipSync({ 'manifest.json': manifest }, { level: 5 });
  const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'application/zip' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = pack.title + '.campaign';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
