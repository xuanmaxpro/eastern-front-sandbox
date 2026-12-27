import type { CampaignPackage, CampaignSnapshot, LocalGeometry } from './model';
import { check, identifier } from './validation';

export type Kind = LocalGeometry['kind'] | 'block' | 'unit' | 'point';

// Assign missing identities only while migrating a private copy. Array order is never an identity.
export function identities(history: CampaignPackage, migrating = false) {
  const kinds = new Map<string, Kind>();
  const cities = new Set<string>();
  const blocks = new Set<string>();
  function add(id: string | undefined, kind: Kind, recurring = false) {
    identifier(id);
    check(!kinds.has(id) || (recurring && kinds.get(id) === kind), '对象编号重复或类型冲突 ' + id);
    kinds.set(id, kind);
  }
  function stages(snapshots: CampaignSnapshot[]) {
    const aliases = new Map<string, string>();
    for (const s of snapshots) {
      const used = new Set<string>();
      for (const kind of ['point', 'unit'] as const) {
        for (const item of (kind === 'point' ? s.strongpoints : s.units) ?? []) {
          if (migrating && !item.id) {
            const key = JSON.stringify([kind, item.name, kind === 'unit' && item.side]);
            item.id = aliases.get(key) ?? crypto.randomUUID();
            aliases.set(key, item.id);
          }
          identifier(item.id);
          check(!used.has(item.id), '同一日期内编号重复 ' + item.id + '，请补充唯一编号。');
          used.add(item.id);
          add(item.id, kind, true);
        }
      }
    }
  }
  stages(history.snapshots);
  for (const city of history.cities ?? []) {
    if (migrating) city.id ??= crypto.randomUUID();
    identifier(city.id);
    check(!cities.has(city.id), '城市编号重复 ' + city.id);
    cities.add(city.id);
    stages(city.snapshots);
    for (const g of city.geography ?? []) {
      if (migrating) g.id ??= crypto.randomUUID();
      add(g.id, g.kind);
      if (g.blockId) blocks.add(g.blockId);
    }
  }
  for (const id of blocks) add(id, 'block');
  return kinds;
}
