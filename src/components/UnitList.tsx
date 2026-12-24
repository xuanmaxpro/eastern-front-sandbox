import { ChevronDown } from 'lucide-react';
import type { EquipmentProfile, UnitState } from '../types';
import { useSandboxStore, type UnitSort } from '../store/useSandboxStore';
import { formatWan, formatPercent } from '../utils/format';
import { SIDE_META } from '../utils/labels';

const SORT_OPTIONS: Array<{ key: UnitSort; label: string; hint: string }> = [
  { key: 'committed', label: '投入', hint: '按总投入从高到低排序' },
  { key: 'remaining', label: '剩余', hint: '按当前剩余从高到低排序' },
  { key: 'losses', label: '损耗', hint: '按累计损耗从高到低排序' },
];

interface UnitListProps {
  units: UnitState[];
  equipmentByUnit?: Record<string, EquipmentProfile>;
}

function UnitCard({ unit, rank, equipment }: { unit: UnitState; rank: number; equipment?: EquipmentProfile }) {
  const remainingShare = unit.committed > 0 ? unit.remaining / unit.committed : 0;
  const lossesShare = Math.max(0, 1 - remainingShare);
  return (
    <article
      className={`unit-card tone-${unit.side.toLowerCase()}`}
      title={`${unit.name} · ${unit.branch}｜投入 ${formatWan(unit.committed)} 万，剩余 ${formatWan(unit.remaining)} 万，损耗 ${formatWan(unit.losses)} 万（${formatPercent(lossesShare)}）`}
    >
      <div className="unit-card__head">
        <div className="unit-card__identity">
          <span className="unit-card__marker" aria-hidden="true" />
          <div>
            <h4>{unit.name}</h4>
            <p>{unit.branch}</p>
          </div>
        </div>
        <span className="unit-card__rank" aria-hidden="true">
          {String(rank + 1).padStart(2, '0')}
        </span>
      </div>

      <div className="unit-card__metrics">
        <span>
          投入 <b>{formatWan(unit.committed)}</b>
        </span>
        <span>
          剩余 <b>{formatWan(unit.remaining)}</b>
        </span>
        <span>
          损耗 <b>{formatWan(unit.losses)}</b>
        </span>
      </div>

      <div
        className="unit-card__bar"
        role="img"
        aria-label={`${unit.name}：投入 ${formatWan(unit.committed)} 万，剩余 ${formatWan(unit.remaining)} 万，损耗 ${formatWan(unit.losses)} 万，损耗率 ${formatPercent(lossesShare)}`}
      >
        <span
          className="unit-card__bar-segment unit-card__bar-segment--remaining"
          style={{ flexGrow: Math.max(remainingShare, 0.001) }}
        />
        <span
          className="unit-card__bar-segment unit-card__bar-segment--losses"
          style={{ flexGrow: Math.max(lossesShare, 0.001) }}
        />
      </div>
      <div className="unit-card__bar-caption" aria-hidden="true">
        <span>可用 {formatWan(unit.remaining)} 万</span>
        <span>损耗 {formatWan(unit.losses)} 万 · {formatPercent(lossesShare)}</span>
      </div>
      {equipment ? (
        <div
          className="unit-card__equipment"
          title={`主战坦克 ${equipment.tankTotal} 辆｜${equipment.tankModels
            .filter((model) => model.count > 0)
            .map((model) => `${model.name} ×${model.count}`)
            .join('；')}`}
        >
          <span className="unit-card__tanks">
            主战坦克 <b>{equipment.tankTotal}</b> 辆
          </span>
          <span className="unit-card__tank-models">
            {equipment.tankModels
              .filter((model) => model.count > 0)
              .sort((a, b) => b.count - a.count)
              .slice(0, 2)
              .map((model) => `${model.name.split(' / ')[0]} ×${model.count}`)
              .join(' · ')}
          </span>
        </div>
      ) : null}
    </article>
  );
}

export function UnitList({ units, equipmentByUnit }: UnitListProps) {
  const unitSort = useSandboxStore((state) => state.unitSort);
  const setUnitSort = useSandboxStore((state) => state.setUnitSort);
  const groupsOpen = useSandboxStore((state) => state.unitGroupsOpen);
  const toggleUnitGroup = useSandboxStore((state) => state.toggleUnitGroup);

  const renderGroup = (side: 'UA' | 'RU') => {
    const sideUnits = units
      .filter((unit) => unit.side === side)
      .sort(
        (a, b) =>
          b[unitSort] - a[unitSort] ||
          a.name.localeCompare(b.name, 'zh-Hans-CN'),
      );
    const committed = sideUnits.reduce((sum, unit) => sum + unit.committed, 0);
    const remaining = sideUnits.reduce((sum, unit) => sum + unit.remaining, 0);
    const losses = sideUnits.reduce((sum, unit) => sum + unit.losses, 0);
    const rate = committed > 0 ? losses / committed : 0;
    const open = groupsOpen[side];
    const meta = SIDE_META[side];
    return (
      <section className={`unit-group unit-group--${side.toLowerCase()}`} key={side}>
        <button
          type="button"
          className="unit-group__toggle"
          aria-expanded={open}
          aria-controls={`unit-group-${side}`}
          onClick={() => toggleUnitGroup(side)}
        >
          <span className="unit-group__title">
            <i className="unit-group__dot" aria-hidden="true" />
            <span>
              <b>{meta.adjective}</b>
              <small>{sideUnits.length} 个示意集群</small>
            </span>
          </span>
          <span className="unit-group__summary">
            可用 <b>{formatWan(remaining)}</b> 万
            <i aria-hidden="true">·</i>
            损耗率 {formatPercent(rate)}
          </span>
          <ChevronDown
            size={15}
            strokeWidth={1.8}
            className={`unit-group__chevron ${open ? 'is-open' : ''}`.trim()}
            aria-hidden="true"
          />
        </button>
        {open ? (
          <div className="unit-group__body" id={`unit-group-${side}`}>
            {sideUnits.map((unit, index) => (
              <UnitCard key={unit.id} unit={unit} rank={index} equipment={equipmentByUnit?.[unit.id]} />
            ))}
          </div>
        ) : null}
      </section>
    );
  };

  return (
    <section className="units-section" aria-labelledby="units-title">
      <div className="units-section__head">
        <div>
          <span className="eyebrow">ORDER OF BATTLE · 示意编制</span>
          <h3 id="units-title">作战集群</h3>
        </div>
        <div className="sort-control" role="group" aria-label="单位排序方式">
          <span className="sort-control__label">排序</span>
          {SORT_OPTIONS.map((option) => (
            <button
              key={option.key}
              type="button"
              className={`sort-btn ${unitSort === option.key ? 'is-active' : ''}`.trim()}
              aria-pressed={unitSort === option.key}
              title={option.hint}
              onClick={() => setUnitSort(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <p className="units-section__caption">
        条形 = 可用兵力 + 损耗（合计为总投入）· 点击方面标题可折叠
      </p>
      <div className="unit-groups">
        {renderGroup('UA')}
        {renderGroup('RU')}
      </div>
    </section>
  );
}
