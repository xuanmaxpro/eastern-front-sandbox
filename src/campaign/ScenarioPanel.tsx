import { useState } from 'react';
import type { Book } from './session';
import { assumptions, fork, migrate } from './scenario';
import { openPackage } from './Library';

const labels = { street: '街道', building: '建筑', park: '公园', water: '水域', block: '街区', point: '地点', unit: '单位' };

export function ScenarioPanel({ book, index }: { book: Book; index: number }) {
  const doc = book.document ?? book.pack;
  const scenario = doc.schema === 'atlas-scenario-v1' ? doc : null;
  const cp = scenario?.checkpoint;
  const [id, setId] = useState(cp?.balances[0]?.id ?? '');
  const [delta, setDelta] = useState('1');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const row = cp?.balances.find(b => b.id === id);
  async function save() {
    setSaving(true);
    try {
      await openPackage(doc.schema === 'atlas-scenario-v1' ? fork(doc, id, Number(delta)) : migrate(doc, index));
    } catch (e) {
      setError(e instanceof Error ? e.message : '情景保存失败。');
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="scenario">
      {book.pack.cities?.some(c=>c.geography?.some(g=>g.kind==='building')) && !book.temporary &&
        <a className="text-link" href={'./sim/?book='+encodeURIComponent(book.id)+'&page='+index} target="_blank" rel="noreferrer">使用地图创建虚构推演 ↗</a>}
      {!!book.notices?.length && <details>
        <summary>导入提示 · {book.notices.length} 项</summary>
        <p>{book.notices.join('。 ')}</p>
      </details>}
      <details>
        <summary>{cp ? `假设情景 · 第 ${cp.step} 步 · 待执行 ${cp.queue.length} 项` : '创建假设情景'}</summary>
        {scenario && cp ? (
          <>
            <p>{scenario.source} · {scenario.startDate}<br />
              数据 {scenario.dataVersion} · {scenario.rules.version} · 每步 {scenario.rules.stepMinutes} 分钟 · {scenario.maps.map(m => m.id + '@' + m.version).join('、')}</p>
            <p>{scenario.assumptions}</p>
            {scenario.parent && <p>从 {scenario.parent.id} 第 {scenario.parent.step} 步分出。</p>}
            <details>
              <summary>已执行 {cp.log.length} 项 · 待执行 {cp.queue.length} 项</summary>
              {[...cp.log, ...cp.queue].map(op => <p key={op.id}>
                第 {op.step} 步 · {op.objectId} · {op.delta > 0 && '+'}{op.delta} 份 · {op.reason}
              </p>)}
            </details>
            {row && <>
              <label>对象编号
                <select value={id} onChange={e => setId(e.target.value)}>
                  {scenario.objects.map(item => <option key={item.id} value={item.id}>{labels[item.kind]} · {item.id}</option>)}
                </select>
              </label>
              <p>库存 {row.amount} 份 · 在途 {row.inTransit} 份 · 等待 {row.waiting} 份</p>
              <label>第 {cp.step + 1} 步增减量（份）
                <input type="number" step="1" min="-1000000000" max="1000000000" value={delta} onChange={e => setDelta(e.target.value)} />
              </label>
              <p>仅把操作加入新分支的队列。历史回放不会推进结算。</p>
            </>}
          </>
        ) : <p>复制当前节点（{book.pack.snapshots[index].date}）及原始记录，保留原包。{assumptions}</p>}
        {(!cp || row) && <button className="btn atlas-gold" disabled={saving} onClick={save}>
          {cp ? '另存为分支' : '创建情景副本'}
        </button>}
        {error && <p role="alert">{error}</p>}
      </details>
    </div>
  );
}
