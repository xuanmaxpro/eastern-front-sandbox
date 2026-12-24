import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { forceTotalsForSnapshot } from '../utils/timeline';
import { formatSignedWan } from '../utils/format';
import type { SideTotals } from '../types';
import { RollingNumber } from './RollingNumber';

interface ForceSummaryProps {
  totals: SideTotals;
  nearestIndex: number;
}

function DeltaBadge({ value }: { value: number }) {
  const direction = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
  return (
    <span className={`delta-badge delta-badge--${direction}`}>
      {direction === 'up' ? (
        <ArrowUpRight size={11} strokeWidth={2} aria-hidden="true" />
      ) : direction === 'down' ? (
        <ArrowDownRight size={11} strokeWidth={2} aria-hidden="true" />
      ) : (
        <Minus size={11} strokeWidth={2} aria-hidden="true" />
      )}
      {formatSignedWan(value)}
    </span>
  );
}

export function ForceSummary({ totals, nearestIndex }: ForceSummaryProps) {
  const hasPrevious = nearestIndex > 0;
  const currentSnapshotTotals = forceTotalsForSnapshot(nearestIndex);
  const previousTotals = hasPrevious ? forceTotalsForSnapshot(nearestIndex - 1) : null;

  const metrics = [
    {
      id: 'committed',
      label: '总投入',
      hint: '累计投入的示意兵力当量',
      ua: totals.UA.committed / 10000,
      ru: totals.RU.committed / 10000,
      unit: '',
    },
    {
      id: 'remaining',
      label: '当前剩余',
      hint: '当前可用兵力，等于总投入减累计损耗',
      ua: totals.UA.remaining / 10000,
      ru: totals.RU.remaining / 10000,
      unit: '',
    },
    {
      id: 'losses',
      label: '累计损耗',
      hint: '示意性累计损耗，不是真实伤亡统计',
      ua: totals.UA.losses / 10000,
      ru: totals.RU.losses / 10000,
      unit: '',
    },
    {
      id: 'rate',
      label: '损耗率',
      hint: '损耗率 = 累计损耗 ÷ 总投入',
      ua: totals.UA.rate * 100,
      ru: totals.RU.rate * 100,
      unit: '%',
    },
  ] as const;

  return (
    <section className="panel-card force-card" aria-labelledby="force-summary-title">
      <div className="panel-card__head">
        <div>
          <h3 id="force-summary-title">总体对比</h3>
        </div>
        <span className="unit-tag" title="1 万 = 10,000 人；全部为演示用兵力当量">
          示意当量 · 万人
        </span>
      </div>

      <div className="force-table" role="group" aria-label="双方兵力总计对比">
        <div className="force-table__head-row">
          <span>指标</span>
          <span className="force-side-label tone-ua">
            <i aria-hidden="true" />
            乌克兰
          </span>
          <span className="force-side-label tone-ru">
            <i aria-hidden="true" />
            俄罗斯
          </span>
        </div>
        {metrics.map((metric) => (
          <div className="force-row" key={metric.id} title={metric.hint}>
            <span className="force-row__label">{metric.label}</span>
            <span
              className="force-row__value tone-ua"
            >
              <RollingNumber
                value={metric.ua}
                decimals={1}
                unit={metric.unit || undefined}
                tone="ua"
                label={`乌克兰${metric.label} ${metric.ua.toFixed(1)}${metric.unit || ' 万'}`}
              />
            </span>
            <span
              className="force-row__value tone-ru"
            >
              <RollingNumber
                value={metric.ru}
                decimals={1}
                unit={metric.unit || undefined}
                tone="ru"
                label={`俄罗斯${metric.label} ${metric.ru.toFixed(1)}${metric.unit || ' 万'}`}
              />
            </span>
            <span className="force-bar" aria-hidden="true" title="横条按该项数值占双方合计的比例绘制">
              <i style={{ width: (100 * metric.ua / (metric.ua + metric.ru || 1)) + '%' }} />
            </span>
          </div>
        ))}
      </div>

      {hasPrevious && previousTotals ? (
        <div className="force-delta" aria-label="与上一节点相比的示意变化">
          <div className="force-delta__head">
            <span>较上一节点</span>
            <span>投入变化 / 可用变化</span>
          </div>
          <div className="force-delta__row">
            <span className="force-delta__side tone-ua">乌方</span>
            <DeltaBadge value={currentSnapshotTotals.UA.committed - previousTotals.UA.committed} />
            <DeltaBadge value={currentSnapshotTotals.UA.remaining - previousTotals.UA.remaining} />
          </div>
          <div className="force-delta__row">
            <span className="force-delta__side tone-ru">俄方</span>
            <DeltaBadge value={currentSnapshotTotals.RU.committed - previousTotals.RU.committed} />
            <DeltaBadge value={currentSnapshotTotals.RU.remaining - previousTotals.RU.remaining} />
          </div>
        </div>
      ) : (
        <div className="force-delta force-delta--single">
          <span>起始推演节点 · 无上一节点可对比</span>
        </div>
      )}

      <p className="force-formula">
        横条表示双方在该项合计中的占比。损耗率为累计损耗除以总投入，均为示意值。
      </p>
    </section>
  );
}
