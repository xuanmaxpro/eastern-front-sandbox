import { useId, useState } from 'react';
import type { SideTotals } from '../types';
import { cursorToDate, lossTrend } from '../utils/timeline';
import { useSandboxStore } from '../store/useSandboxStore';
import { formatDateDot, formatPercent, formatWan } from '../utils/format';

// 用唯一的节点序号作横坐标。同一个月内可以有多个节点。
const last = lossTrend.length - 1;
const top = Math.ceil(Math.max(...lossTrend.flatMap(d => [d.uaLoss, d.ruLoss])) / 3) * 3;
const x = (index: number) => 24 + index * 270 / last;
const y = (value: number) => 112 - value / top * 98;
const lines = (['uaLoss', 'ruLoss'] as const).map((key, i) => ({
  key, color: i ? 'var(--ru)' : 'var(--ua)',
  path: lossTrend.map((d, j) => (j ? 'L' : 'M') + x(j) + ',' + y(d[key])).join(' '),
}));
const ticks = lossTrend.filter((d, i) => !i || d.date.slice(0, 4) !== lossTrend[i - 1].date.slice(0, 4));

export function LossTrendChart({ cursor, totals }: { cursor: number; totals: SideTotals }) {
  const id = useId();
  const jump = useSandboxStore(s => s.jumpTo);
  const [hover, setHover] = useState<number | null>(null);
  const datum = hover === null ? null : lossTrend[hover];
  const date = useSandboxStore(s => formatDateDot(cursorToDate(s.cursor)));
  const indexAt = (target: SVGSVGElement, clientX: number) => {
    const rect = target.getBoundingClientRect();
    const index = ((clientX - rect.left) * 312 / rect.width - 24) / 270 * last;
    return Math.max(0, Math.min(last, Math.round(index)));
  };
  return (
    <section className="panel-card trend-card" aria-label="累计损耗趋势">
      <div className="panel-card__head trend-card__head">
        <h3>累计损耗趋势</h3>
        <div className="chart-legend">
          <span className="chart-legend__item tone-ua"><i />乌方</span>
          <span className="chart-legend__item tone-ru"><i />俄方</span>
          <span className="chart-legend__unit">万人</span>
        </div>
      </div>
      <div className="trend-chart" role="img"
        aria-label={date + '，乌方损耗 ' + formatWan(totals.UA.losses) + ' 万，损耗率 ' + formatPercent(totals.UA.rate)
          + '，俄方损耗 ' + formatWan(totals.RU.losses) + ' 万，损耗率 ' + formatPercent(totals.RU.rate)}>
        <svg viewBox="0 0 312 138" preserveAspectRatio="none" aria-hidden="true"
          onPointerMove={e => setHover(indexAt(e.currentTarget, e.clientX))}
          onPointerLeave={() => setHover(null)}
          onClick={e => jump(indexAt(e.currentTarget, e.clientX))}>
          {[0, 1, 2, 3].map(n => <g key={n}>
            <text x="14" y={y(top * n / 3) + 3} textAnchor="end">{top * n / 3}</text>
            <path d={'M24,' + y(top * n / 3) + 'h270'} stroke="var(--line-strong)" strokeDasharray="3 4" />
          </g>)}
          {ticks.map(d => <text key={d.index} x={x(d.index)} y={132} textAnchor="middle">{d.date.slice(2, 4)}年</text>)}
          {lines.map(({ key, path, color }) => <g key={key}>
            <defs><linearGradient id={id + key} x2="0%" y2="100%">
              <stop stopColor={color} stopOpacity="0.22" /><stop offset="1" stopColor={color} stopOpacity="0" />
            </linearGradient></defs>
            <path d={path + ' L294,112 H24Z'} fill={'url(#' + id + key + ')'} />
            <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
          </g>)}
          <g className="trend-live">
            <line className="trend-live__line" x1={x(cursor)} x2={x(cursor)} y1="6" y2="112" stroke="var(--gold)" strokeDasharray="3 3" />
            {lines.map(({ key, color }, i) => <g key={key} fill={color}
              transform={'translate(' + x(cursor) + ' ' + y((i ? totals.RU : totals.UA).losses / 10000) + ')'}>
              <circle r="7" opacity=".22" /><circle r="3.6" stroke="var(--bg-panel)" />
            </g>)}
          </g>
          {datum && <line x1={x(datum.index)} x2={x(datum.index)} y1={6} y2={112} stroke="var(--text-2)" />}
        </svg>
        {datum && <div className="chart-tooltip" style={datum.index < last / 2 ? { right: 0 } : { left: 0 }}>
          <div className="chart-tooltip__date">{formatDateDot(datum.date)}</div>
          {lines.map(({ key }, i) => <div key={key} className={'chart-tooltip__row tone-' + (i ? 'ru' : 'ua')}>
            <i />{i ? '俄方' : '乌方'}<b>{datum[key].toFixed(1)} 万</b><span>{(i ? datum.ruRate : datum.uaRate).toFixed(1)}%</span>
          </div>)}
        </div>}
      </div>
      <div className="trend-foot">点击曲线可跳转至对应节点</div>
    </section>
  );
}
