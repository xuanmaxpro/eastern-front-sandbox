import { useState } from 'react';
import {
  EQUIPMENT_METHOD_NOTE,
  EQUIPMENT_SOURCES,
  REFERENCE_LOSSES,
} from '../data/equipment';
import type { EquipmentCategoryCount, EquipmentModelCount } from '../types';

interface SideEquipment {
  tankTotal: number;
  tankModels: EquipmentModelCount[];
  categories: EquipmentCategoryCount[];
}

interface EquipmentBreakdownProps {
  sides: { UA: SideEquipment; RU: SideEquipment };
  liveApplied: boolean;
  liveCount: number;
}

const SIDE_LABELS = { UA: '乌方', RU: '俄方' } as const;
const SIDE_TONES = { UA: 'tone-ua', RU: 'tone-ru' } as const;

/**
 * 装备结构卡：展示当前节点“在编可用估算”的主战坦克型号拆分与其他装甲/火力类别。
 * 所有数值来自 src/data/equipment.ts 的可解释推算，绝非真实编制表。
 */
export function EquipmentBreakdown({ sides, liveApplied, liveCount }: EquipmentBreakdownProps) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const total = sides.UA.tankTotal + sides.RU.tankTotal;

  return (
    <section className="panel-card equipment-card" aria-labelledby="equipment-title">
      <div className="panel-card__head equipment-card__head">
        <div>
          <span className="eyebrow">ARMOUR LEDGER · 公开资料估算</span>
          <h3 id="equipment-title">主战坦克型号</h3>
        </div>
        <span className="equipment-card__total" title="当前节点双方在编可用主战坦克估算合计">
          ≈ {total.toLocaleString('zh-CN')} 辆
        </span>
      </div>

      <div className="equipment-grid">
        {(['UA', 'RU'] as const).map((side) => {
          const data = sides[side];
          const models = data.tankModels.filter((model) => model.count > 0).sort((a, b) => b.count - a.count);
          return (
            <div className={`equipment-col equipment-col--${side.toLowerCase()} ${SIDE_TONES[side]}`} key={side}>
              <div className="equipment-col__head">
                <span className="equipment-col__side">
                  <i aria-hidden="true" />
                  {SIDE_LABELS[side]}
                </span>
                <span className="equipment-col__count">
                  <b>{data.tankTotal.toLocaleString('zh-CN')}</b> 辆
                </span>
              </div>
              <ul className="equipment-models" aria-label={`${SIDE_LABELS[side]}主战坦克型号及估算数量`}>
                {models.map((model) => {
                  const share = data.tankTotal > 0 ? model.count / data.tankTotal : 0;
                  return (
                    <li className="equipment-model" key={model.id} title={`${model.family} · 估算 ${model.count} 辆`}>
                      <div className="equipment-model__row">
                        <span className="equipment-model__name">{model.name}</span>
                        <b className="equipment-model__count">{model.count}</b>
                      </div>
                      <span className="equipment-model__bar" aria-hidden="true">
                        <i style={{ width: `${Math.max(share * 100, 2)}%` }} />
                      </span>
                    </li>
                  );
                })}
              </ul>
              <dl className="equipment-cats">
                {data.categories.map((category) => (
                  <div key={category.id}>
                    <dt>{category.label}</dt>
                    <dd>{category.count.toLocaleString('zh-CN')}</dd>
                  </div>
                ))}
              </dl>
            </div>
          );
        })}
      </div>

      <div className="equipment-card__foot">
        <span>
          估算口径 · 在编可用 · 不含库存封存
          {liveApplied ? <em className="equipment-card__live">已叠加实时增量 {liveCount} 项</em> : null}
        </span>
        <button
          type="button"
          className="text-btn equipment-card__method-btn"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((open) => !open)}
        >
          {detailsOpen ? '收起口径与来源' : '口径 · 损失 · 来源'}
        </button>
      </div>

      {detailsOpen ? (
        <div className="equipment-method">
          <p>{EQUIPMENT_METHOD_NOTE}</p>
          <p>
            <b>{REFERENCE_LOSSES.label}</b>（读取于 {REFERENCE_LOSSES.accessedAt}）：俄方主战坦克{' '}
            <b>{REFERENCE_LOSSES.russian.tanksTotal.toLocaleString('zh-CN')}</b> 辆，乌方主战坦克{' '}
            <b>{REFERENCE_LOSSES.ukrainian.tanksTotal.toLocaleString('zh-CN')}</b> 辆。{REFERENCE_LOSSES.note}
          </p>
          <div className="equipment-loss-groups" aria-label="Oryx 主要坦克型号损失条目">
            <div>
              <span>俄方清单条目</span>
              {REFERENCE_LOSSES.russian.fromRuList.map((item) => (
                <small key={item.label}>
                  {item.label} <b>{item.count.toLocaleString('zh-CN')}</b>
                </small>
              ))}
            </div>
            <div>
              <span>乌方清单条目</span>
              {REFERENCE_LOSSES.ukrainian.fromUaList.map((item) => (
                <small key={item.label}>
                  {item.label} <b>{item.count.toLocaleString('zh-CN')}</b>
                </small>
              ))}
            </div>
          </div>
          <ul className="equipment-sources">
            {EQUIPMENT_SOURCES.map((source) => (
              <li key={source.url}>
                <a href={source.url} target="_blank" rel="noreferrer noopener">
                  {source.label}
                </a>
                <span>{source.note}</span>
              </li>
            ))}
          </ul>
          <p className="equipment-method__warning">
            以上为公开资料的估算与演示口径。真实战场上，装备型号会在维修、损失、缴获与交付之间频繁变化；本卡不提供、也不能替代情报来源。
          </p>
        </div>
      ) : null}
    </section>
  );
}
