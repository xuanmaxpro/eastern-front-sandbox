import { isRecord } from './model';

export function check(test: unknown, message: string): asserts test {
  if (!test) throw Error(message);
}

export function identifier(id: unknown): asserts id is string {
  check(typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,95}$/.test(id), '对象编号须为 1–96 位字母、数字或 . _ : -，并以字母或数字开头。');
}

export function integer(n: unknown, label: string, min = 0, max = 1e9): asserts n is number {
  check(typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max, label + ' 必须为 ' + min + ' 至 ' + max + ' 范围内的整数。');
}

export function fields(value: unknown, required: string, optional = ''): asserts value is Record<string, unknown> {
  check(isRecord(value), '情景记录必须是非空对象。');
  const keys = required.split(' ');
  for (const key of keys) check(value[key] != null, '缺失或为空的情景字段 ' + key);
  const allowed = keys.concat(optional.split(' ').filter(Boolean));
  for (const key of Object.keys(value)) check(allowed.includes(key), '当前版本不支持情景字段 ' + key + '，请保留原文件。');
}

const known: Record<string, string> = {
  history: 'schema id dataVersion title subtitle note snapshots factions cities source',
  factions: 'id name color',
  snapshots: 'date phase zones frontLine strongpoints units events',
  zones: 'side ring',
  strongpoints: 'id name side lon lat status',
  units: 'id name side anchor strength',
  events: 'id date title summary source',
  cities: 'id name center snapshots geography',
  geography: 'id kind points height blockId source',
};

// Scan even opaque extensions before legacy normalization. Imported links are never fetched.
export function inspectDocument(raw: unknown) {
  const scenario = isRecord(raw) && raw.schema === 'atlas-scenario-v1';
  const notes = new Set<string>();
  let count = 0;
  function visit(value: unknown, section: string, depth: number) {
    check(depth <= 32, '清单嵌套超过 32 层。');
    if (typeof value === 'string') {
      const compact = value.replace(/[\s\u0000-\u001f]+/g, '');
      check(!/^(?:(?:javascript|vbscript|data|file|blob|ftp|http):|[\\/]{2})/i.test(compact), '拒绝不可信外部链接。');
      if (/^https:/i.test(compact)) notes.add('外部链接仅作为文字保留，不会联网读取。');
    }
    if (value === null || typeof value !== 'object') return;
    check(++count <= 100000, '清单对象与数组总数超过 100000 上限。');
    if (Array.isArray(value)) {
      for (const item of value) visit(item, section, depth + 1);
      return;
    }
    const keys = known[section]?.split(' ');
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined) continue; // Old IndexedDB records contain normalized optional fields.
      check(!['__proto__', 'prototype', 'constructor'].includes(key), '不支持的对象键 ' + key);
      if (keys && !keys.includes(key)) notes.add('保留未识别字段 ' + section + '.' + key);
      if (keys && keys.includes(key)) {
        if (scenario) {
          check(item !== null, section + '.' + key + ' 不能为空。');
          if (['center', 'anchor', 'points', 'ring', 'frontLine'].includes(key) && Array.isArray(item)) {
            const coords = key === 'center' || key === 'anchor' ? [item] : item;
            check(coords.every(p => Array.isArray(p) && p.length === 2), '情景经纬度只接受 [lon, lat]。');
          }
          if (['subtitle', 'note', 'summary', 'status'].includes(key)) check(typeof item === 'string', key + ' 必须为文本。');
          if (key === 'strength') check(typeof item === 'string' || (typeof item === 'number' && Number.isFinite(item)), '历史 strength 必须为文本或有限数。');
        }
        if (key === 'id' || key === 'blockId' || key === 'dataVersion') identifier(item);
        if (key === 'source') check(typeof item === 'string' && !!item.trim() && item.length <= 500, '来源 source 必须是 1–500 字的文本。');
      }
      if (section === 'scenario' && key === 'extensions') {
        check(isRecord(item), 'extensions 必须是对象。');
        for (const name of Object.keys(item)) notes.add('保留未识别扩展 ' + name);
      }
      visit(item, (section === 'scenario' && key === 'history') || keys?.includes(key) ? key : '', depth + 1);
    }
  }
  visit(raw, scenario ? 'scenario' : 'history', 0);
  return [...notes];
}
