import { BookOpen, FilePlus2, Radio, Search } from 'lucide-react';
import { useSandboxStore } from '../store/useSandboxStore';
import { useLiveStore } from '../store/useLiveStore';
import { BrandMark } from './BrandMark';

export function Header() {
  const openSearch = useSandboxStore((state) => state.openSearch);
  const openGuide = useSandboxStore((state) => state.openGuide);
  const openLive = useSandboxStore((state) => state.openLive);
  const openCampaign = useSandboxStore((state) => state.openCampaign);
  const liveEnabled = useLiveStore((state) => state.enabled);
  const liveMode = useLiveStore((state) => state.mode);
  const liveAppliedCount = useLiveStore((state) => state.appliedCount);
  const liveStatus = useLiveStore((state) => state.status);
  const liveLabel = liveEnabled
    ? liveMode === 'demo'
      ? '演练同步中'
      : '远程源同步中'
    : liveMode === 'demo'
      ? '数据同步'
      : '远程源待机';

  return (
    <header className="app-header">
      <div className="app-header__brand">
        <span className="app-header__mark" aria-hidden="true">
          <BrandMark size={34} />
        </span>
        <div className="app-header__titles">
          <div className="app-header__title-row">
            <h1>东欧态势沙盘</h1>
            <span className="app-header__subtitle">俄乌战争关键节点推演</span>
          </div>
        </div>
      </div>

      <button type="button" className="search-trigger" onClick={openSearch} aria-label="搜索节点与事件" title="搜索节点与事件 (Ctrl + K)">
        <Search size={17} /><span>搜索节点、日期或事件</span><kbd>Ctrl K</kbd>
      </button>
      <div className="app-header__actions">
        <span
          className="status-chip status-chip--warning"
          title="控制线、示意兵力基线与箭头为演示设定；实时流为本地演练或用户自供数据，不是真实军情"
        >
          <span className="status-chip__dot" aria-hidden="true" />
          <span className="status-chip__text">
            {liveEnabled ? (liveMode === 'demo' ? '演练同步 · 非情报' : '用户自供源 · 非情报') : '示意数据 · 非实时'}
          </span>
        </span>
        <button
          type="button"
          className={`header-action-btn header-live-btn ${liveEnabled ? 'is-live' : ''} ${
            liveStatus === 'error' ? 'is-error' : ''
          }`.trim()}
          aria-label="打开实时同步中心"
          title={`实时同步中心 · ${liveLabel}${liveAppliedCount > 0 ? ` · 已应用 ${liveAppliedCount} 条增量` : ''}`}
          onClick={openLive}
        >
          <Radio size={15} strokeWidth={1.7} aria-hidden="true" />
          <span>{liveLabel}</span>
          <i className="header-live-btn__dot" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="header-action-btn header-campaign-btn"
          aria-label="打开战役工坊"
          title="战役工坊 · 上传战役信息，一键生成自定义战役沙盘"
          onClick={openCampaign}
        >
          <FilePlus2 size={15} strokeWidth={1.7} aria-hidden="true" />
          <span>战役工坊</span>
        </button>
        <button
          type="button"
          className="header-guide-btn tip tip--bottom"
          data-tip="重新查看操作引导"
          onClick={openGuide}
          aria-label="打开操作指南"
        >
          <BookOpen size={15} strokeWidth={1.7} aria-hidden="true" />
          <span>操作指南</span>
        </button>
      </div>
    </header>
  );
}
