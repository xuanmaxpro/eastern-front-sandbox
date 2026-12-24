import { ChartNoAxesColumn, X } from 'lucide-react';
import { equipmentAtCursor } from '../data/equipment';
import { useSandboxStore } from '../store/useSandboxStore';
import { useLiveStore } from '../store/useLiveStore';
import { cursorToDate, sumForces, nearestIndexFor, unitsAtCursor } from '../utils/timeline';
import { formatDateDot } from '../utils/format';
import { ForceSummary } from './ForceSummary';
import { EquipmentBreakdown } from './EquipmentBreakdown';
import { LossTrendChart } from './LossTrendChart';
import { UnitList } from './UnitList';

interface RightPanelProps {
  variant?: 'desktop' | 'drawer' | 'embedded';
}

export function RightPanel({ variant = 'desktop' }: RightPanelProps) {
  const displayCursor = useSandboxStore((state) => state.displayCursor);
  const cursor = useSandboxStore((state) => state.cursor);
  const equipmentDeltas = useLiveStore((state) => state.equipmentDeltas);
  const liveAppliedCount = useLiveStore((state) => state.appliedCount);
  const rightPanelOpen = useSandboxStore((state) => state.rightPanelOpen);
  const closePanels = useSandboxStore((state) => state.closePanels);

  const nearestIndex = nearestIndexFor(cursor);
  const dateLabel = formatDateDot(cursorToDate(cursor));
  const units = unitsAtCursor(displayCursor);
  const totals = sumForces(units);
  const equipment = equipmentAtCursor(displayCursor, equipmentDeltas);
  const isEmbedded = variant === 'embedded';

  return (
    <aside
      className={`side-panel right-panel panel-texture right-panel--${variant} ${
        rightPanelOpen && !isEmbedded ? 'is-open' : ''
      }`.trim()}
      aria-label="兵力数据面板"
    >
      {!isEmbedded ? (
        <div className="panel-heading right-panel__heading">
          <h2><ChartNoAxesColumn size={19} />兵力对比</h2>
          <div className="right-panel__heading-side">
            <span className="date-chip" title="当前时间轴日期">
              截至 <b>{dateLabel}</b>
            </span>
            <button
              type="button"
              className="icon-btn drawer-close drawer-only"
              aria-label="关闭兵力数据面板"
              title="关闭兵力数据面板"
              onClick={closePanels}
            >
              <X size={17} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}

      <div className={`panel-scroll right-panel__scroll ${isEmbedded ? 'right-panel__scroll--embedded' : ''}`.trim()}>
        <ForceSummary totals={totals} nearestIndex={nearestIndex} />
        <LossTrendChart cursor={displayCursor} totals={totals} />
        <EquipmentBreakdown sides={equipment.sides} liveApplied={liveAppliedCount > 0} liveCount={liveAppliedCount} />
        <UnitList units={units} equipmentByUnit={equipment.byUnit} />
        <p className="panel-footnote right-panel__footnote">
          数据口径：每个节点提供双方各 4 个对称编制的示意兵力曲线。可用 = 投入 − 损耗；损耗率 = 损耗 ÷ 投入。
          兵力数值、事件归因与箭头均为演示用途，不代表任何一方的真实统计或官方立场。
        </p>
      </div>
    </aside>
  );
}
