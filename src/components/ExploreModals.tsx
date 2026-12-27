import {portals} from '../history/portals';
import { ArrowRight, ArrowRightLeft, Search, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { snapshots } from '../data';
import type { Snapshot } from '../types';
import { useSandboxStore } from '../store/useSandboxStore';
import { formatDateDot, formatPercent, formatSignedPercent, formatSignedWan, formatWan, pad2 } from '../utils/format';
import { SIDE_META, STATUS_META } from '../utils/labels';
import { dateCursor, forceTotalsForSnapshot, asOfIndex } from '../utils/timeline';
import { Modal } from './Modal';

function ExploreDialog({ title, children }: { title: string; children: ReactNode }) {
  const close = useSandboxStore(s => s.closeModal);
  return (
    <Modal className="explore" labelledBy="explore-title" onClose={close}>
      <div className="modal__topbar">
        <h2 id="explore-title">{title}</h2>
        <button className="icon-btn" onClick={close} aria-label="关闭"><X size={18} /></button>
      </div>
      {children}
    </Modal>
  );
}

const normalize = (value: string) => value.normalize('NFKC').toLowerCase()
  .replace(/(\d{4})[年./-](\d{1,2})(?:[月./-](\d{1,2}))?[月日]?/g,
    (_, year, month, day) => year + month.padStart(2, '0') + (day ? day.padStart(2, '0') : ''))
  .replace(/\s/g, '');
const entries = snapshots.flatMap((s, index) => [
  { index, date: s.date, title: s.phase, details: s.strongpoints.map(p => p.name).join(' '), eventId: '' },
  ...s.events.map(e => ({ index: dateCursor(e.date), title: e.title, date: e.date, details: e.summary, eventId: e.id })),
]);

export function SearchModal() {
  const current = useSandboxStore(s => asOfIndex(s.cursor));
  const navigate = useSandboxStore(s => s.navigate);
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('');
  const term = normalize(query);
  const cityMatches=term?portals.filter(p=>(!year||p.years.includes(year))&&[p.name,p.title,p.point,p.id,...p.aliases].some(s=>s.includes(term))):[];
  const cityMatch=cityMatches[0];
  const openHistory=useSandboxStore(s=>s.openHistory);
  const matches = entries.filter(e => e.date.startsWith(year) && (term
    ? [e.date, e.title, e.details].some(field => normalize(field).includes(term))
    : !e.eventId));
  return (
    <ExploreDialog title="节点与事件">
      <label className="explore-input">
        <Search size={18} />
        <input type="search" placeholder="输入日期、地点或关键词" aria-label="搜索节点与事件" data-autofocus
          value={query} onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter') {
              // Closing the dialog restores focus to its trigger before the browser dispatches a click.
              e.preventDefault();
              if (cityMatch) openHistory({id:cityMatch.id});
              else if (matches.length) navigate(matches[0].index, matches[0].eventId);
              return;
            }
            if (e.key === 'ArrowDown') document.querySelector<HTMLButtonElement>('.search-list button')?.focus();
          }} />
      </label>
      <div className="year-filter">
        {['', ...new Set(snapshots.map(s => s.date.slice(0, 4)))].map(y =>
          <button key={y} aria-pressed={year === y} onClick={() => setYear(y)}>{y || '全部'}</button>)}
      </div>
      <div className="search-list" key={term + year}
        onKeyDown={e => {
          const item = e.target as HTMLElement;
          if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          const next = e.key === 'ArrowDown' ? item.nextElementSibling : item.previousElementSibling ?? document.querySelector('.explore-input input');
          if (next instanceof HTMLElement) next.focus();
        }}>
        {cityMatches.map(p=><button key={p.id} onClick={()=>openHistory({id:p.id})}><small>沙盘</small><time>{p.years}</time><span>{p.name} · {p.title}</span><ArrowRight size={14}/></button>)}
        {matches.map(m =>
          <button key={m.eventId || m.index} onClick={() => navigate(m.index, m.eventId)}
            aria-current={!m.eventId && m.index === current ? 'step' : undefined}>
            <small>{m.eventId ? '事件' : pad2(m.index + 1)}</small>
            <time>{formatDateDot(m.date)}</time><span>{m.title}</span><ArrowRight size={14} />
          </button>)}
        {!cityMatch && !matches.length && <p role="status">没有匹配结果。请更换关键词或选择其他年份。</p>}
      </div>
      <p className="explore-hint">选择节点可跳转时间轴。搜索关键词还可打开相关事件档案。</p>
    </ExploreDialog>
  );
}

type Point = Snapshot['strongpoints'][number];
const pointLabel = (p?: Point) => !p ? '未列入节点' : p.side === 'CONTESTED' ? '争夺中'
  : SIDE_META[p.side].short + ' · ' + STATUS_META[p.status].label;

function NodeSelect({ label, index, change }: { label: string; index: number; change: (n: number) => void }) {
  return <label>{label}
    <select value={index} onChange={e => change(Number(e.target.value))}>
      {snapshots.map((s, i) => <option value={i} key={s.date}>{formatDateDot(s.date)}　{s.phase}</option>)}
    </select>
  </label>;
}

export function CompareModal() {
  const current = useSandboxStore(s => asOfIndex(s.cursor));
  const navigate = useSandboxStore(s => s.navigate);
  const [a, setA] = useState(Math.max(0, current - 1));
  const [b, setB] = useState(current || 1);
  const base = forceTotalsForSnapshot(a);
  const end = forceTotalsForSnapshot(b);
  const left = new Map(snapshots[a].strongpoints.map(p => [p.id, p]));
  const right = new Map(snapshots[b].strongpoints.map(p => [p.id, p]));
  const changed = [...new Set([...left.keys(), ...right.keys()])].filter(id => pointLabel(left.get(id)) !== pointLabel(right.get(id)));
  const metrics = [['committed', '总投入'], ['remaining', '当前剩余'], ['losses', '累计损耗'], ['rate', '损耗率']] as const;

  return (
    <ExploreDialog title="节点对比">
      <div className="compare-pickers">
        <NodeSelect label="基准节点" index={a} change={setA} />
        <button className="icon-btn" aria-label="交换节点" onClick={() => { setA(b); setB(a); }}><ArrowRightLeft size={16} /></button>
        <NodeSelect label="对照节点" index={b} change={setB} />
      </div>
      <p className="explore-hint">变化量按对照值减去基准值计算，先相减再取一位小数。兵力单位为万人，均为示意值。</p>
      <table className="compare-table">
        <thead><tr><th>指标</th><th>基准</th><th>对照</th><th>变化量</th></tr></thead>
        {(['UA', 'RU'] as const).map(side =>
          <tbody key={side} className={side === 'UA' ? 'tone-ua' : 'tone-ru'}>
            {metrics.map(([key, label]) => {
              const format = key === 'rate' ? formatPercent : formatWan;
              const diff = end[side][key] - base[side][key];
              return <tr key={key}>
                <th scope="row">{SIDE_META[side].short} {label}</th>
                <td>{format(base[side][key])}</td><td>{format(end[side][key])}</td>
                <td>{key === 'rate' ? formatSignedPercent(diff) : formatSignedWan(diff)}</td>
              </tr>;
            })}
          </tbody>)}
      </table>
      <h3>据点状态变化 · {changed.length}</h3>
      {!changed.length && <p className="explore-hint">{a === b ? '已选择同一节点。' : '两个节点列出的据点状态一致。'}</p>}
      {changed.map(id => <div key={id} className="point-diff">
        <b>{(left.get(id) ?? right.get(id))?.name}</b><span>{pointLabel(left.get(id))}</span>
        <ArrowRight size={14} /><span>{pointLabel(right.get(id))}</span>
      </div>)}
      <div className="compare-actions">
        <button className="btn btn--ghost" onClick={() => navigate(a)}>查看基准节点</button>
        <button className="btn btn--primary" onClick={() => navigate(b)}>查看对照节点 <ArrowRight size={15} /></button>
      </div>
    </ExploreDialog>
  );
}
