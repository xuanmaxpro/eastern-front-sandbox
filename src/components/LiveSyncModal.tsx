import { Activity, AlertTriangle, Cpu, Globe, Pause, Play, Radio, RotateCcw, X } from 'lucide-react';
import { useState } from 'react';
import { DEMO_LIVE_FEED } from '../data/liveFeed';
import { equipmentCategoryLabel, equipmentModelName } from '../data/equipment';
import type { EquipmentDelta } from '../types';
import { unitDisplayName } from '../utils/liveLabels';
import { useLiveStore } from '../store/useLiveStore';
import { useSandboxStore } from '../store/useSandboxStore';
import { Modal } from './Modal';

const STATUS_LABEL: Record<string, string> = {
  idle: '未运行',
  live: '同步中',
  connecting: '连接中',
  complete: '演练完成',
  error: '重试中',
};

function formatTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 19).replace('T', ' ');
  return date.toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function describeDelta(delta: EquipmentDelta): string {
  const unit = unitDisplayName(delta.unitId);
  const target = delta.modelId ? equipmentModelName(delta.modelId) : delta.categoryId ? equipmentCategoryLabel(delta.categoryId) : '装备';
  return `${unit} · ${target} ${delta.delta > 0 ? '+' : ''}${delta.delta}`;
}

/**
 * 实时同步中心：控制本地演练流，或连接用户提供的 JSON feed（轮询 / ETag / 去重）。
 * 所有操作都是前端本地状态；页面不会自动向任何第三方上传数据。
 */
export function LiveSyncModal() {
  const closeModal = useSandboxStore((state) => state.closeModal);
  const enabled = useLiveStore((state) => state.enabled);
  const mode = useLiveStore((state) => state.mode);
  const status = useLiveStore((state) => state.status);
  const appliedCount = useLiveStore((state) => state.appliedCount);
  const demoCursor = useLiveStore((state) => state.demoCursor);
  const totalDemo = useLiveStore((state) => state.totalDemo);
  const feedTitle = useLiveStore((state) => state.feedTitle);
  const sourceLabel = useLiveStore((state) => state.sourceLabel);
  const intervalMs = useLiveStore((state) => state.intervalMs);
  const lastSyncAt = useLiveStore((state) => state.lastSyncAt);
  const lastError = useLiveStore((state) => state.lastError);
  const log = useLiveStore((state) => state.log);
  const remoteUrl = useLiveStore((state) => state.remoteUrl);
  const remoteRevision = useLiveStore((state) => state.remoteRevision);
  const lastHttpStatus = useLiveStore((state) => state.lastHttpStatus);
  const pollCount = useLiveStore((state) => state.pollCount);
  const setMode = useLiveStore((state) => state.setMode);
  const setRemoteUrl = useLiveStore((state) => state.setRemoteUrl);
  const setEnabled = useLiveStore((state) => state.setEnabled);
  const applyNextDemo = useLiveStore((state) => state.applyNextDemo);
  const resetLive = useLiveStore((state) => state.resetLive);
  const [draftUrl, setDraftUrl] = useState(remoteUrl);
  const [schemaOpen, setSchemaOpen] = useState(false);

  const isDemo = mode === 'demo';
  const canConnect = draftUrl.trim().length > 0;
  const demoDone = demoCursor >= totalDemo;
  const progress = totalDemo > 0 ? Math.round((Math.min(demoCursor, totalDemo) / totalDemo) * 100) : 0;

  const handlePrimary = () => {
    if (isDemo) {
      if (status === 'complete' || demoDone) {
        resetLive();
        useLiveStore.getState().setEnabled(true);
      } else {
        setEnabled(!enabled);
      }
      return;
    }
    if (enabled) {
      setEnabled(false);
      return;
    }
    setRemoteUrl(draftUrl);
    // setRemoteUrl 会触发引擎依赖变化；等一次微任务再启用，确保使用最新 URL。
    queueMicrotask(() => useLiveStore.getState().setEnabled(true));
  };

  const handleDemoNext = () => {
    if (demoDone) return;
    const applied = applyNextDemo();
    if (!applied) return;
    const after = useLiveStore.getState();
    if (after.demoCursor >= after.totalDemo) after.markDemoComplete();
  };

  return (
    <Modal onClose={closeModal} labelledBy="live-sync-title" className="live-sync-modal">
      <button
        type="button"
        className="icon-btn modal__close"
        aria-label="关闭实时同步中心"
        title="关闭实时同步中心"
        data-autofocus
        onClick={closeModal}
      >
        <X size={18} strokeWidth={1.8} aria-hidden="true" />
      </button>

      <div className="dossier-kicker">
        <span>LIVE SYNC CENTER</span>
        <span className="dossier-kicker__line" aria-hidden="true" />
        <span>数据流 · 增量 · 审计</span>
      </div>
      <h2 id="live-sync-title" className="modal-title">
        实时同步中心
      </h2>
      <p className="modal-lede">
        把装备补充、战备状态与演练事件以增量方式同步到沙盘：右侧装备型号卡、集群卡、番号档案与地图番号牌会一起更新。
        默认使用<b>本地演练流</b>体验完整链路；也可以连接你自己提供的 JSON feed。
      </p>

      <div className="live-layout">
        <section className="live-main" aria-label="同步控制">
          <div className="live-mode-tabs" role="group" aria-label="数据源模式">
            <button
              type="button"
              className={`live-mode-tab ${isDemo ? 'is-active' : ''}`.trim()}
              aria-pressed={isDemo}
              onClick={() => {
                setMode('demo');
                setDraftUrl(remoteUrl);
              }}
            >
              <Cpu size={15} strokeWidth={1.8} aria-hidden="true" />
              <span>
                <b>本地演练流</b>
                <small>内置 4 条增量 · 非真实情报</small>
              </span>
            </button>
            <button
              type="button"
              className={`live-mode-tab ${!isDemo ? 'is-active' : ''}`.trim()}
              aria-pressed={!isDemo}
              onClick={() => setMode('remote')}
            >
              <Globe size={15} strokeWidth={1.8} aria-hidden="true" />
              <span>
                <b>远程 JSON 源</b>
                <small>轮询 + ETag · 需要你提供 URL</small>
              </span>
            </button>
          </div>

          <div className={`live-status live-status--${status}`} role="status" aria-live="polite">
            <span className="live-status__dot" aria-hidden="true" />
            <div className="live-status__copy">
              <b>{feedTitle || (isDemo ? DEMO_LIVE_FEED.title : '等待输入远程数据源地址')}</b>
              <span>
                {sourceLabel || (isDemo ? DEMO_LIVE_FEED.sourceLabel : '外部 JSON · 由连接方负责')}
              </span>
            </div>
            <span className="live-status__state">
              {isDemo ? (enabled ? '自动播放中' : STATUS_LABEL[status] ?? status) : STATUS_LABEL[status] ?? status}
            </span>
          </div>

          <dl className="live-stats">
            <div>
              <dt>已应用增量</dt>
              <dd>{appliedCount} 条</dd>
            </div>
            <div>
              <dt>最近同步</dt>
              <dd>{formatTime(lastSyncAt)}</dd>
            </div>
            <div>
              <dt>{isDemo ? '下次间隔' : '轮询次数'}</dt>
              <dd>{isDemo ? `${Math.round(intervalMs / 1000)}s` : pollCount}</dd>
            </div>
            <div>
              <dt>{isDemo ? '演练进度' : 'HTTP / 版本'}</dt>
              <dd>{isDemo ? `${Math.min(demoCursor, totalDemo)} / ${totalDemo}` : `${lastHttpStatus ?? '—'} · ${remoteRevision ? remoteRevision.slice(0, 12) : '—'}`}</dd>
            </div>
          </dl>

          {isDemo ? (
            <>
              <div className="live-progress" aria-label={`演练流进度 ${progress}%`}>
                <span style={{ width: `${progress}%` }} />
              </div>
              <div className="live-actions">
                <button type="button" className="btn btn--primary live-primary-btn" onClick={handlePrimary}>
                  {enabled ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
                  {enabled ? '暂停演练' : status === 'complete' || demoDone ? '重新开始演练' : '开始实时演练'}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={handleDemoNext}
                  disabled={demoDone}
                  title={demoDone ? '所有演练增量已应用' : '不等待计时器，立即应用下一条演练增量'}
                >
                  <Radio size={14} aria-hidden="true" />
                  应用下一条
                </button>
                <button type="button" className="btn btn--ghost" onClick={resetLive} disabled={appliedCount === 0 && log.length === 0}>
                  <RotateCcw size={14} aria-hidden="true" />
                  重置演练
                </button>
              </div>
              <p className="live-hint">
                自动模式每 {Math.round(intervalMs / 1000)} 秒应用一条演练增量，全部应用后自动停止并保留结果。重置会清除已叠加的装备与战备增量。
              </p>
            </>
          ) : (
            <>
              <div className="live-remote-form">
                <label htmlFor="live-remote-url">Feed JSON 地址（同源相对路径或 http(s)）</label>
                <div className="live-remote-row">
                  <input
                    id="live-remote-url"
                    type="url"
                    inputMode="url"
                    spellCheck={false}
                    autoComplete="off"
                    placeholder="例如 https://example.org/ukraine-feed.json 或 /api/live-feed.json"
                    value={draftUrl}
                    onChange={(event) => setDraftUrl(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && canConnect) handlePrimary();
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn--primary live-primary-btn"
                    onClick={handlePrimary}
                    disabled={!canConnect && !enabled}
                  >
                    {enabled ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
                    {enabled ? '断开远程源' : '连接远程源'}
                  </button>
                </div>
              </div>
              <p className="live-hint">
                引擎每 {Math.max(2, Math.round(intervalMs / 1000))} 秒 GET 一次 feed（或按 feed 返回的 intervalMs），带 ETag / If-None-Match；304 不重复应用，
                按 update.id 去重。跨域地址需要对方允许 CORS。失败后显示脱敏错误并退避重试，不阻塞沙盘。
              </p>
              {lastError ? (
                <div className="live-error" role="alert">
                  <AlertTriangle size={14} strokeWidth={1.8} aria-hidden="true" />
                  {lastError}
                </div>
              ) : null}
              <div className="live-actions">
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={resetLive}
                  disabled={appliedCount === 0 && log.length === 0}
                  title="清除远程源已叠加的装备与战备增量"
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  重置远程增量
                </button>
              </div>
              <button type="button" className="text-btn live-schema-toggle" onClick={() => setSchemaOpen((open) => !open)} aria-expanded={schemaOpen}>
                {schemaOpen ? '收起 Feed 格式' : '查看 Feed JSON 格式'}
              </button>
              {schemaOpen ? (
                <pre className="live-schema">{`{
  "schemaVersion": 1,
  "id": "my-feed",
  "title": "自建数据源",
  "sourceLabel": "来源与免责声明",
  "mode": "remote",
  "generatedAt": "2026-12-24T08:00:00Z",
  "intervalMs": 15000,
  "updates": [
    {
      "id": "unique-update-id",
      "title": "更新标题",
      "summary": "更新说明",
      "at": "2026-12-24T08:00:00Z",
      "equipmentDeltas": [
        { "unitId": "ua-east", "modelId": "t64", "delta": 2 }
      ],
      "formationUpdates": [
        { "formationId": "ua-1-tank", "readiness": "前沿警戒" }
      ]
    }
  ]
}`}</pre>
              ) : null}
              <p className="live-hint live-hint--warn">
                项目不内置真实实时情报接口。你提供的外部源应由你核实来源与权限；本系统会将其来源标签原样显示。
              </p>
            </>
          )}

          {lastError && isDemo ? (
            <div className="live-error" role="alert">
              <AlertTriangle size={14} strokeWidth={1.8} aria-hidden="true" />
              {lastError}
            </div>
          ) : null}

          <div className="live-flow-note">
            <Activity size={13} strokeWidth={1.8} aria-hidden="true" />
            <span>
              当前同步范围：4 个乌方集群与 4 个俄方集群的装备增量（坦克型号 / 装备类别）与 10 个公开番号的战备状态。基础战线与节点日期保持静态，不会被外部 feed 改写。
            </span>
          </div>
        </section>

        <aside className="live-log-panel" aria-label="同步日志">
          <div className="live-log-panel__head">
            <div>
              <span className="eyebrow">SYNC LOG</span>
              <h3>已应用增量</h3>
            </div>
            <span className="live-log-count">{log.length} 条</span>
          </div>
          {log.length === 0 ? (
            <div className="live-log-empty">
              <Radio size={19} strokeWidth={1.5} aria-hidden="true" />
              <p>尚未应用任何增量。</p>
              <span>点击「开始实时演练」后，演练增量会在此处留痕，并同步到装备卡、集群与番号档案。</span>
            </div>
          ) : (
            <ol className="live-log-list">
              {log.map((entry) => (
                <li key={entry.id} className={`live-log-entry live-log-entry--${entry.origin}`}>
                  <div className="live-log-entry__head">
                    <span className="live-log-entry__tag">{entry.origin === 'demo' ? '演练' : '远程'}</span>
                    <time dateTime={entry.ingestedAt}>{formatTime(entry.ingestedAt)}</time>
                  </div>
                  <b>{entry.title}</b>
                  <p>{entry.summary}</p>
                  {entry.deltas.length > 0 ? (
                    <ul className="live-log-deltas">
                      {entry.deltas.map((delta, index) => (
                        <li key={`${entry.id}-${index}`}>{describeDelta(delta)}</li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>

      <div className="modal-footnote">
        <span>演练流与外部 feed 均为演示/用户自供数据。沙盘不会把模拟增量标注为真实战况，也不会自动上传或分享你的数据。</span>
        <span>LIVE SYNC · V1</span>
      </div>
    </Modal>
  );
}
