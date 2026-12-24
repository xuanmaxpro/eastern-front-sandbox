import {portals} from '../history/portals';
import { Activity, ArrowUpRight, Info, X } from 'lucide-react';
import { snapshots } from '../data';
import { useSandboxStore } from '../store/useSandboxStore';
import { formatDateDot } from '../utils/format';
import { SIDE_META, STATUS_META } from '../utils/labels';
import {
  activeStrongpointState,
  nearestIndexFor,
  relatedEventForStrongpoint,
} from '../utils/timeline';

/**
 * 点击菱形据点后浮现在地图右侧的档案卡：
 * 背景说明（为什么重要）+ 阶段关联事件 + 兵力变动原因（示意）+ 战术价值。
 */
export function StrongpointCard() {
  const selectedId = useSandboxStore((state) => state.selectedStrongpointId);
  const cursor = useSandboxStore((state) => state.cursor);
  const selectStrongpoint = useSandboxStore((state) => state.selectStrongpoint);
  const openHistory = useSandboxStore(s => s.openHistory);
  const openPhase = useSandboxStore((state) => state.openPhase);

  if (!selectedId) return null;
  const city=portals.find(p=>p.point===selectedId);
  const nearestIndex = nearestIndexFor(cursor);
  const point = activeStrongpointState(nearestIndex, selectedId);
  if (!point) return null;

  const snapshot = snapshots[nearestIndex];
  const relatedEvent = relatedEventForStrongpoint(snapshot, point.name) ?? snapshot.events[0];
  const sideTone = point.side === 'RU' ? 'ru' : point.side === 'UA' ? 'ua' : 'mixed';
  const statusLabel =
    point.side === 'CONTESTED'
      ? '争夺中'
      : `${SIDE_META[point.side].short} · ${STATUS_META[point.status].label}`;

  return (
    <aside
      className={`sp-card sp-card--${sideTone}`}
      role="dialog"
      aria-label={`${point.name}据点详情`}
    >
      <button
        type="button"
        className="icon-btn sp-card__close tip tip--left"
        data-tip="关闭据点详情 · Esc"
        aria-label="关闭据点详情"
        onClick={() => selectStrongpoint(null)}
      >
        <X size={16} strokeWidth={1.8} aria-hidden="true" />
      </button>

      <div className="sp-card__eyebrow">
        <span>STRONGPOINT DOSSIER</span>
        <span className="sp-card__region">{point.region}</span>
      </div>

      <div className="sp-card__heading">
        <div>
          <h3>{point.name}</h3>
          <span className="sp-card__en">{point.nameEn}</span>
        </div>
        <span className={`state-badge state-badge--${point.status} state-badge--${sideTone}`}>
          <i aria-hidden="true" />
          {statusLabel}
        </span>
      </div>
      <p className="sp-card__role">{point.role}</p>
      {city && <button className="btn atlas-gold" onClick={()=>openHistory({id:city.id})}>进入{city.title} <ArrowUpRight size={14}/></button>}

      <div className="sp-card__block">
        <h4>
          <span className="sp-card__marker" aria-hidden="true" />
          背景说明
        </h4>
        <p>{point.background}</p>
      </div>

      <div className="sp-card__value">
        <span>战术价值</span>
        <p>{point.strategic}</p>
      </div>

      {relatedEvent ? (
        <>
          <div className="sp-card__event">
            <div className="sp-card__event-meta">
              <span>阶段关联</span>
              <time dateTime={relatedEvent.date}>{formatDateDot(relatedEvent.date)}</time>
            </div>
            <h4>{relatedEvent.title}</h4>
            <p>{relatedEvent.summary}</p>
          </div>
          <div className="sp-card__cause">
            <span className="sp-card__cause-title">
              <Activity size={12} strokeWidth={1.8} aria-hidden="true" />
              兵力变动原因（示意）
            </span>
            <p>{relatedEvent.cause}</p>
          </div>
        </>
      ) : null}

      <div className="sp-card__footer">
        <button type="button" className="text-link" onClick={openPhase}>
          打开本阶段完整档案
          <ArrowUpRight size={13} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <span className="sp-card__note">
          <Info size={11} strokeWidth={1.7} aria-hidden="true" />
          示意说明，非实时战况
        </span>
      </div>
    </aside>
  );
}
