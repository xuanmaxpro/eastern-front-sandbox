import { Activity, ExternalLink, Info, MapPin, Radio, Shield, Users, X } from 'lucide-react';
import { FORMATION_BY_ID, FORMATION_SOURCE_NOTE } from '../data/formations';
import { useLiveStore } from '../store/useLiveStore';
import { useSandboxStore } from '../store/useSandboxStore';
import { SIDE_META } from '../utils/labels';

/**
 * 点击地图番号牌后的完整部队详情面板：
 * 番号 / 编制 / 人员估算 / 战备状态 / 坦克型号与数量 / 其他装备 / 活动线索 / 公开来源。
 */
export function FormationCard() {
  const selectedId = useSandboxStore((state) => state.selectedFormationId);
  const selectFormation = useSandboxStore((state) => state.selectFormation);
  const formationUpdates = useLiveStore((state) => state.formationUpdates);
  if (!selectedId) return null;
  const formation = FORMATION_BY_ID.get(selectedId);
  if (!formation) return null;
  const live = formationUpdates[formation.id];
  const readiness = live?.readiness ?? formation.readiness;
  const tone = formation.side === 'RU' ? 'ru' : 'ua';
  const otherTotal = formation.otherEquipment.reduce((sum, item) => sum + item.count, 0);

  return (
    <aside
      className={`sp-card formation-card sp-card--${tone} formation-card--${tone}`}
      role="dialog"
      aria-label={`${formation.name}部队详情`}
    >
      <button
        type="button"
        className="icon-btn sp-card__close tip tip--left"
        data-tip="关闭部队详情 · Esc"
        aria-label="关闭部队详情"
        onClick={() => selectFormation(null)}
      >
        <X size={16} strokeWidth={1.8} aria-hidden="true" />
      </button>

      <div className="sp-card__eyebrow">
        <span>ORDER OF BATTLE · 公开番号档案</span>
        <span className="formation-card__anchor">
          <MapPin size={10} strokeWidth={1.8} aria-hidden="true" />
          {formation.anchorLabel}
        </span>
      </div>

      <div className="formation-card__heading">
        <span className={`formation-emblem formation-emblem--${tone}`} aria-hidden="true">
          <span className="formation-emblem__echelon">{formation.echelonSymbol}</span>
          <span className="formation-emblem__badge">{formation.badge}</span>
        </span>
        <div className="formation-card__name">
          <h3>{formation.name}</h3>
          <p>
            {formation.echelon} · {formation.branch}
          </p>
        </div>
      </div>

      <div className="formation-card__chips">
        <span className={`formation-chip formation-chip--${tone}`}>
          <Shield size={11} strokeWidth={1.8} aria-hidden="true" />
          {SIDE_META[formation.side].adjective}
        </span>
        <span className="formation-chip formation-chip--readiness">
          <Radio size={11} strokeWidth={1.8} aria-hidden="true" />
          {readiness}
        </span>
        <span className="formation-chip">置信度 {formation.confidence}</span>
      </div>

      {live?.liveNote ? (
        <div className="formation-card__live">
          <Activity size={12} strokeWidth={1.9} aria-hidden="true" />
          实时增量：{live.liveNote}
        </div>
      ) : null}

      <p className="formation-card__summary">{formation.summary}</p>

      <dl className="formation-facts">
        <div>
          <dt>人员规模估计</dt>
          <dd>{formation.personnel.label}</dd>
          <small>{formation.personnel.basis}</small>
        </div>
        <div>
          <dt>当前战备状态</dt>
          <dd>{readiness}</dd>
          <small>{live?.readiness ? '已叠加实时流更新' : '公开资料 + 演练估算'}</small>
        </div>
        <div className="formation-facts__wide">
          <dt>上级 / 作战方向</dt>
          <dd>{formation.parent}</dd>
        </div>
      </dl>

      <section className="formation-card__section" aria-label="主战坦克型号和数量估算">
        <h4>
          <span>ARMOUR · 主战坦克型号估算</span>
          <b>{formation.tankTotal} 辆</b>
        </h4>
        <ul className="formation-tanks">
          {formation.tanks.map((tank) => (
            <li key={tank.model}>
              <span>{tank.model}</span>
              <b>{tank.count}</b>
              {tank.note ? <small>{tank.note}</small> : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="formation-card__section" aria-label="其他主要装备估算">
        <h4>
          <span>OTHER EQUIPMENT · 其他主要装备</span>
          {otherTotal > 0 ? <b>共 {otherTotal} 项/辆估算</b> : null}
        </h4>
        <ul className="formation-other">
          {formation.otherEquipment.map((item) => (
            <li key={`${item.category}-${item.models}`}>
              <div>
                <span>{item.category}</span>
                <b>{item.count > 0 ? `${item.count}` : '—'}</b>
              </div>
              <p>{item.models}</p>
              <small>{item.basis}</small>
            </li>
          ))}
        </ul>
        <p className="formation-card__note">{formation.equipmentNote}</p>
      </section>

      <div className="formation-card__activity">
        <span>公开活动线索</span>
        <p>{formation.activity}</p>
        <small>地图锚点为后方示意位置，不代表实时驻地或前沿坐标。</small>
      </div>

      <section className="formation-card__sources" aria-label="公开资料来源">
        <h4>公开来源（点击在新标签页打开）</h4>
        <ul>
          {formation.sources.map((source) => (
            <li key={source.url}>
              <a href={source.url} target="_blank" rel="noreferrer noopener">
                {source.title}
                <ExternalLink size={10} strokeWidth={1.8} aria-hidden="true" />
              </a>
              <span>
                {source.publisher}
                {source.date ? ` · ${source.date}` : ''}
              </span>
              {source.note ? <small>{source.note}</small> : null}
            </li>
          ))}
        </ul>
      </section>

      <div className="formation-card__footer">
        <span>
          <Users size={11} strokeWidth={1.7} aria-hidden="true" />
          演示估算 · 非真实在编数
        </span>
        <span>更新 {formation.updatedAt}</span>
      </div>
      <p className="formation-card__disclaimer">
        <Info size={11} strokeWidth={1.7} aria-hidden="true" />
        {FORMATION_SOURCE_NOTE}
      </p>
    </aside>
  );
}
