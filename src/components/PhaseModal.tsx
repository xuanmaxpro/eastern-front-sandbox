import { Activity, ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Info, X } from 'lucide-react';
import { snapshots, SNAPSHOT_COUNT } from '../data';
import { useSandboxStore } from '../store/useSandboxStore';
import { formatDateDot, formatSignedWan, formatWan, pad2 } from '../utils/format';
import { cursorToDate, eventsAt, forceTotalsForSnapshot, asOfIndex, totalsDelta } from '../utils/timeline';
import { Modal } from './Modal';

const SIDES = [
  { key: 'UA' as const, label: '乌克兰方面', tone: 'ua' },
  { key: 'RU' as const, label: '俄罗斯方面', tone: 'ru' },
];

function pctPoint(deltaRate: number): string {
  const sign = deltaRate > 0 ? '+' : deltaRate < 0 ? '−' : '';
  return `${sign}${(Math.abs(deltaRate) * 100).toFixed(1)}pp`;
}

/** 阶段档案：当前节点的全部事件（背景 + 归因）与兵力对比、较上一节点变化。 */
export function PhaseModal() {
  const closeModal = useSandboxStore((state) => state.closeModal);
  const jumpTo = useSandboxStore((state) => state.jumpTo);
  const cursor = useSandboxStore((state) => state.cursor);
  const nearestIndex = asOfIndex(cursor);
  const snapshot = snapshots[nearestIndex];
  const events = eventsAt(cursor);
  const day = cursorToDate(cursor);
  const totals = forceTotalsForSnapshot(nearestIndex);
  const hasPrevious = nearestIndex > 0;

  const goToNode = (index: number) => {
    if (index < 0 || index > SNAPSHOT_COUNT - 1) return;
    jumpTo(index);
  };

  return (
    <Modal onClose={closeModal} labelledBy="phase-modal-title" className="phase-modal">
      <div className="modal__topbar">
        <span className="eyebrow">PHASE DOSSIER · 阶段档案</span>
        <div className="phase-modal__nav">
          <button
            type="button"
            className="icon-btn"
            aria-label="查看上一节点阶段档案"
            title="上一节点"
            disabled={nearestIndex <= 0}
            onClick={() => goToNode(nearestIndex - 1)}
          >
            <ChevronLeft size={17} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <span className="phase-modal__nav-count">
            {pad2(nearestIndex + 1)} <i>/</i> {SNAPSHOT_COUNT}
          </span>
          <button
            type="button"
            className="icon-btn"
            aria-label="查看下一节点阶段档案"
            title="下一节点"
            disabled={nearestIndex >= SNAPSHOT_COUNT - 1}
            onClick={() => goToNode(nearestIndex + 1)}
          >
            <ChevronRight size={17} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="icon-btn modal__close"
            aria-label="关闭阶段档案"
            title="关闭阶段档案"
            data-autofocus
            onClick={closeModal}
          >
            <X size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="phase-modal__hero">
        <div className="phase-modal__hero-meta">
          <span className="modal-chip">
            <span className="modal-chip__dot" aria-hidden="true" />
            NODE {pad2(nearestIndex + 1)} / {SNAPSHOT_COUNT}
          </span>
          <time dateTime={day}>{formatDateDot(day)}</time>
          {hasPrevious ? (
            <span className="phase-modal__delta-note">含相对上一节点变化</span>
          ) : (
            <span className="phase-modal__delta-note">起始推演节点</span>
          )}
        </div>
        <h2 id="phase-modal-title">{snapshot.phase}</h2>
        <p className="phase-modal__lead">
          截至浏览日，本阶段有 <b>{events.length}</b> 条公开报道线索。{formatDateDot(snapshot.date)} 节点的双方各有 <b>4</b> 个示意集群的兵力快照。以下“兵力变动原因”为推演脚本的示意性解释。
        </p>
      </div>

      <div className="phase-modal__grid">
        <div className="phase-modal__events">
          <div className="dossier-section-title">
            <span className="eyebrow">PHASE EVENTS</span>
            <h3>阶段事件与归因</h3>
          </div>
          {events.map((event, index) => (
            <article className="dossier-event" key={event.id}>
              <div className="dossier-event__meta">
                <span className="dossier-event__index">{pad2(index + 1)}</span>
                <time dateTime={event.date}>{formatDateDot(event.date)}</time>
              </div>
              <h4>{event.title}</h4>
              <div className="dossier-event__row">
                <span className="dossier-event__label dossier-event__label--bg">背景说明</span>
                <p>{event.summary}</p>
              </div>
              <div className="dossier-event__row">
                <span className="dossier-event__label dossier-event__label--cause">
                  <Activity size={12} strokeWidth={1.8} aria-hidden="true" />
                  兵力变动原因 <small>示意</small>
                </span>
                <p>{event.cause}</p>
              </div>
            </article>
          ))}
        </div>

        <aside className="phase-modal__forces" aria-label="当前节点兵力摘要">
          <div className="dossier-section-title">
            <span className="eyebrow">FORCE LEDGER</span>
            <h3>示意兵力摘要</h3>
          </div>
          <p className="phase-modal__force-unit">单位：万人 · 当前节点示意值</p>
          <table className="phase-force-table">
            <thead>
              <tr>
                <th scope="col">方面</th>
                <th scope="col">总投入</th>
                <th scope="col">当前剩余</th>
                <th scope="col">累计损耗</th>
                <th scope="col">损耗率</th>
              </tr>
            </thead>
            <tbody>
              {SIDES.map((side) => {
                const total = totals[side.key];
                const delta = hasPrevious ? totalsDelta(nearestIndex, side.key) : null;
                return (
                  <tr key={side.key}>
                    <th scope="row" className={`tone-${side.tone}`}>
                      <i aria-hidden="true" />
                      {side.label}
                    </th>
                    <td>
                      <b>{formatWan(total.committed)}</b>
                      {delta ? <small className={delta.committed >= 0 ? 'is-up' : 'is-down'}>{formatSignedWan(delta.committed)}</small> : null}
                    </td>
                    <td>
                      <b>{formatWan(total.remaining)}</b>
                      {delta ? <small className={delta.remaining >= 0 ? 'is-up' : 'is-down'}>{formatSignedWan(delta.remaining)}</small> : null}
                    </td>
                    <td>
                      <b>{formatWan(total.losses)}</b>
                      {delta ? <small className="is-loss">{formatSignedWan(delta.losses)}</small> : null}
                    </td>
                    <td>
                      <b>{(total.rate * 100).toFixed(1)}%</b>
                      {delta ? <small className={delta.rate >= 0 ? 'is-loss' : 'is-up'}>{pctPoint(delta.rate)}</small> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="phase-modal__formula">
            <Info size={13} strokeWidth={1.7} aria-hidden="true" />
            <p>
              剩余 = 总投入 − 累计损耗；损耗率 = 累计损耗 ÷ 总投入。小字为相对上一节点变化，pp 表示百分点。
              所有数值均为演示用兵力当量，不是真实伤亡统计。
            </p>
          </div>
          <div className="phase-modal__force-bars" aria-hidden="true">
            {SIDES.map((side) => {
              const total = totals[side.key];
              return (
                <div className="phase-force-bar" key={side.key}>
                  <div className="phase-force-bar__label">
                    <span className={`tone-${side.tone}`}>{side.label}</span>
                    <b>{(total.rate * 100).toFixed(1)}%</b>
                  </div>
                  <div className={`phase-force-bar__track tone-${side.tone}`}>
                    <span style={{ width: `${(1 - total.rate) * 100}%` }} />
                    <i style={{ width: `${total.rate * 100}%` }} />
                  </div>
                  <div className="phase-force-bar__legend">
                    <span>可用 {formatWan(total.remaining)} 万</span>
                    <span>损耗 {formatWan(total.losses)} 万</span>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      </div>

      <div className="modal__footer">
        <span className="modal__footnote">示意数据，来源于公开报道整理，仅供参考</span>
        <div className="modal__footer-actions">
          <button
            type="button"
            className="btn btn--ghost"
            disabled={nearestIndex <= 0}
            onClick={() => goToNode(nearestIndex - 1)}
          >
            <ArrowLeft size={14} strokeWidth={1.8} aria-hidden="true" />
            上一阶段
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            disabled={nearestIndex >= SNAPSHOT_COUNT - 1}
            onClick={() => goToNode(nearestIndex + 1)}
          >
            下一阶段
            <ArrowRight size={14} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button type="button" className="btn btn--primary" onClick={closeModal}>
            返回沙盘
          </button>
        </div>
      </div>
    </Modal>
  );
}
