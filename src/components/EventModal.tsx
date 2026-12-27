import { Activity, ArrowLeft, ArrowRight, BookOpen, Info, X } from 'lucide-react';
import { useState } from 'react';
import { snapshots, SNAPSHOT_COUNT } from '../data';
import { useSandboxStore } from '../store/useSandboxStore';
import { formatDateDot, formatDateCn, pad2 } from '../utils/format';
import { cursorToDate, dateCursor, asOfIndex } from '../utils/timeline';
import { Modal } from './Modal';

interface EventModalProps {
  eventId: string;
}

function findEventContext(eventId: string) {
  for (let index = 0; index < snapshots.length; index += 1) {
    const snapshot = snapshots[index];
    const event = snapshot.events.find((item) => item.id === eventId);
    if (event) return { event, snapshot, index };
  }
  return null;
}

/** 事件卡片详情：背景说明 + 兵力变动原因（示意）。 */
export function EventModal({ eventId }: EventModalProps) {
  const closeModal = useSandboxStore((state) => state.closeModal);
  const jumpTo = useSandboxStore((state) => state.jumpTo);
  const cursor = useSandboxStore((state) => state.cursor);
  const [context] = useState(() => findEventContext(eventId));

  if (!context) return null;
  const { event, snapshot, index } = context;
  const currentIndex = asOfIndex(cursor);
  const handleLocate = () => {
    jumpTo(dateCursor(event.date));
    closeModal();
  };

  return (
    <Modal onClose={closeModal} labelledBy="event-modal-title" className="event-modal">
      <div className="modal__topbar">
        <span className="eyebrow">EVENT BRIEF · 事件卡片</span>
        <button
          type="button"
          className="icon-btn modal__close"
          aria-label="关闭事件详情"
          title="关闭事件详情"
          onClick={closeModal}
          data-autofocus
        >
          <X size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>

      <div className="event-modal__meta">
        <span className="modal-chip">
          <span className="modal-chip__dot" aria-hidden="true" />
          节点 {pad2(index + 1)} / {SNAPSHOT_COUNT}
        </span>
        <span className="modal-chip modal-chip--ghost">{snapshot.phase}</span>
        <time dateTime={event.date}>{formatDateDot(event.date)} · {formatDateCn(event.date)}</time>
      </div>

      <h2 id="event-modal-title" className="event-modal__title">
        {event.title}
      </h2>

      <section className="brief-section" aria-labelledby="event-background-title">
        <div className="brief-section__head">
          <span className="brief-section__icon tone-ua" aria-hidden="true">
            <BookOpen size={16} strokeWidth={1.8} />
          </span>
          <div>
            <span className="eyebrow">BACKGROUND</span>
            <h3 id="event-background-title">背景说明</h3>
          </div>
        </div>
        <p>{event.summary}</p>
      </section>

      <section className="brief-section brief-section--cause" aria-labelledby="event-cause-title">
        <div className="brief-section__head">
          <span className="brief-section__icon tone-gold" aria-hidden="true">
            <Activity size={16} strokeWidth={1.8} />
          </span>
          <div>
            <span className="eyebrow">FORCE ATTRIBUTION · ILLUSTRATIVE</span>
            <h3 id="event-cause-title">兵力变动原因 <small>示意</small></h3>
          </div>
        </div>
        <p>{event.cause}</p>
        <div className="brief-section__note">
          <Info size={13} strokeWidth={1.7} aria-hidden="true" />
          <span>这是推演脚本对示意兵力曲线变化的解释，不是对真实战损、伤亡或各方官方叙事的认定。</span>
        </div>
      </section>

      <div className="event-modal__context">
        <div>
          <span className="eyebrow">CURRENT NODE</span>
          <p>
            {currentIndex === index ? '正在查看当前阶段' : `当前停在节点 ${pad2(currentIndex + 1)}`}
            <i aria-hidden="true">·</i>
            {formatDateDot(cursorToDate(cursor))}
          </p>
        </div>
        <button type="button" className="btn btn--ghost" onClick={handleLocate}>
          <ArrowLeft size={14} strokeWidth={1.8} aria-hidden="true" />
          定位到事件当天
        </button>
      </div>

      <div className="modal__footer">
        <span className="modal__footnote">示意数据 · 来源于公开报道整理，仅供参考</span>
        <button type="button" className="btn btn--primary" onClick={closeModal}>
          返回沙盘
          <ArrowRight size={15} strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>
    </Modal>
  );
}
