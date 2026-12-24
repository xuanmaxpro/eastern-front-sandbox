import { useEffect } from 'react';
import { useSandboxStore } from '../store/useSandboxStore';

/**
 * 全局键盘约定：
 *  ← / → 上一节点 / 下一节点；空格 播放/暂停；Esc 逐层关闭弹窗 → 据点卡片 → 抽屉。
 * 弹窗打开时不响应时间轴快捷键，避免在阅读档案时误触播放。
 */
export function useKeyboardShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.defaultPrevented) return;
      const state = useSandboxStore.getState();

      if (event.key === 'Escape') {
        if (state.activeModal) {
          state.closeModal();
        } else if (state.leftPanelOpen || state.rightPanelOpen) {
          state.closePanels();
        } else if (state.sheetOpen) {
          state.setSheetOpen(false);
        } else if (state.selectedStrongpointId) {
          state.selectStrongpoint(null);
        } else if (state.selectedFormationId) {
          state.selectFormation(null);
        } else if (state.focused) {
          state.toggleFocus();
        }
        return;
      }

      if (state.activeModal) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        state.openSearch();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if(target?.closest('.terrain-tools')) return;
      const tagName = target?.tagName?.toLowerCase() ?? '';
      const isTextEntry =
        tagName === 'textarea' ||
        tagName === 'select' ||
        (tagName === 'input' && target?.getAttribute('type') !== 'range') ||
        target?.isContentEditable === true;
      if (isTextEntry) return;

      if (event.key === 'f' || event.key === 'F') {
        if (!event.repeat) state.toggleFocus();
        return;
      }
      if (event.code === 'Space' || event.key === ' ') {
        if (target?.closest('button, a, summary')) return;
        event.preventDefault();
        if (!event.repeat) state.togglePlay();
        return;
      }

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (!event.repeat) state.step(-1);
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (!event.repeat) state.step(1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
