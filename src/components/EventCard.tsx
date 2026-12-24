import { ArrowUpRight } from 'lucide-react';
import type { WarEvent } from '../types';
import { formatDateDot, pad2 } from '../utils/format';

interface EventCardProps {
  event: WarEvent;
  index: number;
  onOpen: (eventId: string) => void;
  compact?: boolean;
}

/** 左栏 / 移动端抽屉共用的事件卡片；点击后打开背景说明与兵力变动原因。 */
export function EventCard({ event, index, onOpen, compact = false }: EventCardProps) {
  return (
    <button
      type="button"
      className={`event-card ${compact ? 'event-card--compact' : ''}`.trim()}
      onClick={() => onOpen(event.id)}
      aria-label={`查看事件：${event.title}`}
    >
      <span className="event-card__meta">
        <span className="event-card__index">{pad2(index + 1)}</span>
        <time dateTime={event.date}>{formatDateDot(event.date)}</time>
        <ArrowUpRight size={15} aria-hidden="true" />
      </span>
      <span className="event-card__title">{event.title}</span>
      <span className="event-card__summary">{event.summary}</span>
    </button>
  );
}
