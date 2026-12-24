/**
 * 跨平台构建包装器：把 TMP / TEMP 指向工作区内的 .tmp-build，
 * 避免部分 Windows 环境（受管临时目录 / 杀软占用）下 esbuild 删除临时文件失败。
 * 用法：npm run build
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const localTmp = path.join(root, '.tmp-build');
fs.mkdirSync(localTmp, { recursive: true });
process.env.TMP = localTmp;
process.env.TEMP = localTmp;

await build({ root, configFile: path.join(root, 'vite.config.ts') });
