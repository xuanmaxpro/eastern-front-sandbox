import { ArrowRight, BarChart3, Clock3, Info, Keyboard, Map, ShieldCheck, X } from 'lucide-react';
import { useSandboxStore } from '../store/useSandboxStore';
import { BrandMark } from './BrandMark';
import { Modal } from './Modal';

const GUIDE_STEPS = [
  {
    number: '01',
    icon: <Clock3 size={19} strokeWidth={1.7} />,
    title: '拖动或播放时间轴',
    text: '拖动滑块连续推演，点击节点圆点直接跳转；← / → 步进节点，Space 播放或暂停，支持 0.5×–4× 速度。',
  },
  {
    number: '02',
    icon: <Map size={19} strokeWidth={1.7} />,
    title: '观察沙盘的变化',
    text: '点击「地形视角」调整 3D 起伏和俯仰角。点击马里乌波尔据点或搜索「亚速钢铁厂」打开城市战史。',
  },
  {
    number: '03',
    icon: <BarChart3 size={19} strokeWidth={1.7} />,
    title: '对照双方兵力面板',
    text: '点击趋势图跳转到对应阶段。打开「节点对比」，查看两个阶段的兵力差值和据点状态变化。',
  },
];

export function GuideModal() {
  const closeModal = useSandboxStore((state) => state.closeModal);

  return (
    <Modal onClose={closeModal} labelledBy="guide-modal-title" className="guide-modal">
      <div className="guide-modal__content">
        <div className="modal__topbar">
          <span className="eyebrow">FIELD MANUAL · 操作引导</span>
          <button type="button" className="icon-btn" aria-label="关闭操作引导" title="关闭操作引导" onClick={closeModal}>
            <X size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <div className="guide-modal__intro">
          <span className="guide-modal__kicker">2022.02 — 2026.12　/　20 个关键节点</span>
          <h2 id="guide-modal-title">
            俄乌战争关键节点回看
          </h2>
          <p>
            用 Ctrl + K 搜索，按 F 专注，按 Esc 退出。点击顶栏「战役库」可切换战役或导入自己的战役包。
          </p>
        </div>

        <div className="guide-steps">
          {GUIDE_STEPS.map((step) => (
            <div className="guide-step" key={step.number}>
              <div className="guide-step__top">
                <span className="guide-step__icon" aria-hidden="true">
                  {step.icon}
                </span>
                <span className="guide-step__number">{step.number}</span>
              </div>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </div>
          ))}
        </div>

        <div className="guide-caution">
          <span className="guide-caution__icon" aria-hidden="true">
            <ShieldCheck size={17} strokeWidth={1.7} />
          </span>
          <div>
            <b>示意数据 · 先说明数据边界</b>
            <p>
              控制线为战役级概略轮廓，兵力与箭头为演示用示意设定，并非真实伤亡、真实部署或任何一方官方战报。
              事件日期与背景参考公开报道整理，仅供可视化演示与讨论，不代表对冲突各方立场的判断。
            </p>
          </div>
        </div>

        <div className="guide-modal__footer">
          <span className="guide-shortcuts">
            <Keyboard size={14} strokeWidth={1.7} aria-hidden="true" />
            <kbd>←</kbd>
            <kbd>→</kbd>
            步进
            <span className="guide-shortcuts__dot" aria-hidden="true">·</span>
            <kbd>Space</kbd>
            播放
            <span className="guide-shortcuts__dot" aria-hidden="true">·</span>
            <kbd>Esc</kbd>
            关闭
          </span>
          <button
            type="button"
            className="btn btn--primary guide-enter-btn"
            onClick={closeModal}
            data-autofocus
          >
            进入沙盘
            <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <p className="guide-modal__fineprint">
          <Info size={12} strokeWidth={1.7} aria-hidden="true" />
          之后可随时点击页面右上角「操作指南」重新打开本说明。
        </p>
      </div>

      <aside className="guide-modal__visual" aria-hidden="true">
        <div className="guide-visual__grid" />
        <div className="guide-visual__rings">
          <span />
          <span />
          <span />
        </div>
        <div className="guide-visual__cross guide-visual__cross--v" />
        <div className="guide-visual__cross guide-visual__cross--h" />
        <div className="guide-visual__mark">
          <BrandMark size={74} />
        </div>
        <div className="guide-visual__top">
          <span>EASTERN THEATRE</span>
          <span>SITUATION BOARD</span>
        </div>
        <div className="guide-visual__coord">
          <span>50.45° N</span>
          <span>30.52° E</span>
        </div>
        <div className="guide-visual__nodes">
          <span className="is-done">
            <i /> 2022
          </span>
          <span className="is-done">
            <i /> 2023
          </span>
          <span className="is-done">
            <i /> 2024
          </span>
          <span className="is-active">
            <i /> 2025
          </span>
          <span>
            <i /> 2026
          </span>
        </div>
        <div className="guide-visual__caption">
          <b>20</b>
          <span>
            个关键节点
            <small>2022.02 — 2026.12</small>
          </span>
        </div>
        <p className="guide-visual__quote">
          公开报道整理 · 示意推演
        </p>
      </aside>
    </Modal>
  );
}
