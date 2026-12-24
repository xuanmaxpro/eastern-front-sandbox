import { snapshots } from '../data';

const FIRST_UNITS = snapshots[0]?.units ?? [];

/** 将实时流中的 unitId 映射为界面使用的中文集群名。 */
export function unitDisplayName(unitId: string): string {
  return FIRST_UNITS.find((unit) => unit.id === unitId)?.name ?? unitId;
}
