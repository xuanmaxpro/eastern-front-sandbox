import { Unzip, UnzipInflate, strToU8, zipSync } from 'fflate';
import type { CampaignPackage } from './model';
import type { Scenario } from './scenario';
import type { Experiment } from '../sim/session';

const MiB = 1024 * 1024;
export const limit = 3 * MiB;
const fileLimit = 4 * MiB;
const inflatedLimit = 6 * MiB;
const decode = new TextDecoder('utf-8', { fatal: true });

// fflate streams local entries even if the central directory is missing or truncated.
function checkDirectory(bytes: Uint8Array) {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (i: number) => data.getUint16(i, true);
  const u32 = (i: number) => data.getUint32(i, true);
  const broken = Error('战役包损坏或目录不完整。');
  let end = bytes.length - 22;
  while (end >= 0 && end >= bytes.length - 65557 && u32(end) !== 0x06054b50) end--;
  if (end < 0 || end + 22 + u16(end + 20) !== bytes.length || u32(end + 4)) throw broken;
  const count = u16(end + 10);
  let offset = u32(end + 16);
  if (!count || count !== u16(end + 8) || offset + u32(end + 12) !== end) throw broken;
  let size = 0, crc = 0, found = false;
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || u32(offset) !== 0x02014b50) throw broken;
    const next = offset + 46 + u16(offset + 28);
    if (next > end) throw broken;
    const name = decode.decode(bytes.subarray(offset + 46, next));
    size += u32(offset + 24);
    if (size > inflatedLimit) throw Error('解压总量超过 6 MiB 上限。');
    if (name === 'manifest.json') {
      if (found) throw Error('包内有重复的 manifest.json。');
      found = true;
      crc = u32(offset + 16);
      if (count === 1) {
        if (size > limit) throw Error('清单超过 3 MiB 上限。');
        if (offset < 30 || u32(0) !== 0x04034b50 || u32(offset + 42) || u16(6) & 1) throw broken;
        const length = 30 + u16(26) + u16(28) + u32(offset + 20);
        if (u16(6) !== u16(offset + 8) || u16(8) !== u16(offset + 10)) throw broken;
        if (u16(6) & 8) {
          if ((length + 12 !== offset && length + 16 !== offset) || u32(offset - 12) !== crc ||
              u32(offset - 8) !== u32(offset + 20) || u32(offset - 4) !== size) throw broken;
        } else if (length !== offset || u32(14) !== crc || u32(18) !== u32(offset + 20) || u32(22) !== size) throw broken;
      }
    }
    offset = next + u16(offset + 30) + u16(offset + 32);
  }
  if (offset !== end) throw broken;
  if (!found || count !== 1) throw Error('战役包仅支持一个 manifest.json，不能包含额外文件。');
  return { size, crc };
}

export async function readPackage(file: File) {
  if (file.size > fileLimit) throw Error('单个文件超过 4 MiB 上限。');
  const name = file.name.toLowerCase();
  if (!/\.(json|campaign)$/.test(name)) throw Error('仅支持 .json 和 .campaign 文件。');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (name.endsWith('.json')) {
    if (bytes.length > limit) throw Error('清单超过 3 MiB 上限。');
    return decode.decode(bytes);
  }
  const { size, crc } = checkDirectory(bytes);
  const out = new Uint8Array(size);
  let length = 0, done = false, value = -1;
  const zip = new Unzip((item) => {
    if (item.name !== 'manifest.json' || done) throw Error('清单名不一致或存在重复清单。');
    item.ondata = (error, chunk, final) => {
      if (error) throw Error('战役包解压失败，数据损坏或实际解压量超限。');
      if (length + chunk.length > size) throw Error('实际解压量超过清单声明的上限。');
      for (const byte of chunk) {
        value ^= byte;
        for (let i = 0; i < 8; i++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
      }
      out.set(chunk, length);
      length += chunk.length;
      done = final;
    };
    item.start();
  });
  zip.register(UnzipInflate);
  for (let i = 0; i < bytes.length; i += 2048)
    zip.push(bytes.subarray(i, i + 2048), i + 2048 >= bytes.length);
  if (!done || length !== size || (~value >>> 0) !== crc) throw Error('清单不完整或 CRC 校验失败。');
  return decode.decode(out);
}

export function packageBytes(pack: CampaignPackage | Scenario | Experiment) {
  const manifest = strToU8(JSON.stringify(pack));
  if (manifest.length > limit) throw Error('战役数据超过 3 MiB，请分段导出。');
  return zipSync({ 'manifest.json': manifest }, { level: 5 });
}

export function exportPackage(pack: CampaignPackage | Scenario | Experiment) {
  let data;
  try {
    data = packageBytes(pack);
  } catch (error) {
    window.alert(error instanceof Error ? error.message : '导出失败。');
    return;
  }
  const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'application/zip' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = pack.title + '.campaign';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
