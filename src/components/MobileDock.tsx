import { BarChart3, BookOpen, ChevronDown, ChevronUp, ListTree } from 'lucide-react';
import { useState } from 'react';
import { snapshots } from '../data';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useSandboxStore } from '../store/useSandboxStore';
import { formatDateDot, formatWan } from '../utils/format';
import { cursorToDate, forcesAtCursor, eventsAt, asOfIndex } from '../utils/timeline';
import { EventCard } from './EventCard';
import { RightPanel } from './RightPanel';

type DockTab = 'forces' | 'events';

/**
 * <768px 专属：地图全屏 + 底部抽屉。
 * 收起时只露出「兵力速览」一行，展开后提供「兵力对比 / 阶段事件」两个标签。
 * 时间轴仍在抽屉下方固定，不随抽屉遮挡。
 */
export function MobileDock() {
  const isMobile = useMediaQuery('(max-width: 767px)');
  const [tab, setTab] = useState<DockTab>('forces');

  const sheetOpen = useSandboxStore((state) => state.sheetOpen);
  const setSheetOpen = useSandboxStore((state) => state.setSheetOpen);
  const cursor = useSandboxStore((state) => state.cursor);
  const displayCursor = useSandboxStore((state) => state.displayCursor);
  const openEvent = useSandboxStore((state) => state.openEvent);
  const openPhase = useSandboxStore((state) => state.openPhase);

  if (!isMobile) return null;

  const nearestIndex = asOfIndex(cursor);
  const snapshot = snapshots[nearestIndex];
  const events = eventsAt(cursor);
  const totals = forcesAtCursor(displayCursor);
  const dateLabel = formatDateDot(cursorToDate(cursor));

  const toggleSheet = () => setSheetOpen(!sheetOpen);

  return (
    <section
      className={`mobile-dock ${sheetOpen ? 'is-open' : ''}`.trim()}
      aria-label="移动端态势抽屉"
    >
      <div className="mobile-dock__peek">
        <span className="mobile-dock__grip" aria-hidden="true" />
        <button
          type="button"
          className="mobile-dock__peek-btn"
          onClick={toggleSheet}
          aria-expanded={sheetOpen}
          aria-controls="mobile-dock-body"
        >
          <span className="mobile-dock__peek-icon" aria-hidden="true">
            <BarChart3 size={17} strokeWidth={1.8} />
          </span>
          <span className="mobile-dock__peek-copy">
            <span className="mobile-dock__peek-title">
              {sheetOpen ? '态势详情' : '兵力速览'}
              <i>{dateLabel}</i>
            </span>
            <span className="mobile-dock__peek-stats">
              乌 投 <b>{formatWan(totals.UA.committed)}</b> 剩 <b>{formatWan(totals.UA.remaining)}</b>
              <em aria-hidden="true" />
              俄 投 <b>{formatWan(totals.RU.committed)}</b> 剩 <b>{formatWan(totals.RU.remaining)}</b>
              <span> · 万</span>
            </span>
          </span>
          <span className="mobile-dock__peek-action">
            {sheetOpen ? '收起' : '展开'}
            {sheetOpen ? (
              <ChevronDown size={15} strokeWidth={1.9} aria-hidden="true" />
            ) : (
              <ChevronUp size={15} strokeWidth={1.9} aria-hidden="true" />
            )}
          </span>
        </button>
      </div>

      {sheetOpen ? (
        <div className="mobile-dock__body" id="mobile-dock-body">
          <div className="dock-tabs" role="tablist" aria-label="态势详情标签">
            <button
              type="button"
              role="tab"
              id="dock-tab-forces"
              aria-selected={tab === 'forces'}
              aria-controls="dock-panel"
              className={`dock-tab ${tab === 'forces' ? 'is-active' : ''}`.trim()}
              onClick={() => setTab('forces')}
            >
              <BarChart3 size={14} strokeWidth={1.8} aria-hidden="true" />
              兵力对比
            </button>
            <button
              type="button"
              role="tab"
              id="dock-tab-events"
              aria-selected={tab === 'events'}
              aria-controls="dock-panel"
              className={`dock-tab ${tab === 'events' ? 'is-active' : ''}`.trim()}
              onClick={() => setTab('events')}
            >
              <ListTree size={14} strokeWidth={1.8} aria-hidden="true" />
              阶段事件
              <span className="dock-tab__count">{events.length}</span>
            </button>
            <span className="dock-tabs__hint">
              {snapshot.phase.length > 9 ? `${snapshot.phase.slice(0, 9)}…` : snapshot.phase}
            </span>
          </div>

          <div
            className="mobile-dock__scroll"
            id="dock-panel"
            role="tabpanel"
            aria-labelledby={tab === 'forces' ? 'dock-tab-forces' : 'dock-tab-events'}
          >
            {tab === 'forces' ? (
              <RightPanel variant="embedded" />
            ) : (
              <div className="dock-events">
                <div className="dock-events__intro">
                  <span className="eyebrow">PHASE EVENTS · 当前节点</span>
                  <p>
                    <BookOpen size={13} strokeWidth={1.7} aria-hidden="true" />
                    点击事件卡片，查看背景说明与兵力变动原因（示意）。
                  </p>
                </div>
                <div className="dock-events__list">
                  {events.map((event, index) => (
                    <EventCard
                      key={event.id}
                      event={event}
                      index={index}
                      onOpen={openEvent}
                      compact
                    />
                  ))}
                </div>
                <button type="button" className="phase-link" onClick={openPhase}>
                  查看本阶段完整档案与兵力变动
                  <span aria-hidden="true">→</span>
                </button>
                <p className="panel-footnote">
                  事件日期与背景参考公开报道整理；控制范围、兵力归因与箭头均为演示用示意设定。
                </p>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
