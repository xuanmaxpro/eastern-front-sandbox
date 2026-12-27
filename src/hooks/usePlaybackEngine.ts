import { useEffect } from 'react';
import { calendarSpan, elapsedDays, cursorAtDay } from '../utils/timeline';
import { SNAPSHOT_COUNT } from '../data';
import { useSandboxStore } from '../store/useSandboxStore';

/** 1× 速度下约 24 秒播完 20 个节点；播放速度只改变 cursor 的前进速率。 */
export const BASE_NODES_PER_SECOND = 0.8;
/** 展示光标追逐目标光标的指数平滑时间常数（约 0.4s 完成 99% 的节点跳转）。 */
const SMOOTHING_TAU_SECONDS = 0.09;

/**
 * 唯一的全局 requestAnimationFrame 循环：
 *  1. 播放时持续推进目标光标 cursor；
 *  2. 将 displayCursor 指数平滑到 cursor；
 *  3. 拖动 / 点击节点时 cursor 立即变化，displayCursor 从当前位置继续追赶 —— 天然可打断。
 */
export function usePlaybackEngine(): void {
  useEffect(() => {
    let raf = 0;
    let lastTime = 0;
    let inTick = false;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const tick = (now: number) => {
      raf = 0;
      // 上限取 0.2s：低帧率设备 / 切回标签页时，平滑与播放进度不会因 dt 被截断得过短而变成慢动作。
      const dt = Math.min(0.2, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      if (dt <= 0) { raf = requestAnimationFrame(tick); return; }

      const state = useSandboxStore.getState();
      let cursor = state.cursor;
      let playing = state.playing;

      if (playing) {
        const step = dt * BASE_NODES_PER_SECOND * state.speed;
        cursor = state.calendar
          ? cursorAtDay(elapsedDays(cursor) + step * calendarSpan / (SNAPSHOT_COUNT - 1))
          : Math.min(SNAPSHOT_COUNT - 1, cursor + step);
        if (cursor >= SNAPSHOT_COUNT - 1) {
          cursor = SNAPSHOT_COUNT - 1;
          playing = false;
        }
      }

      const diff = cursor - state.displayCursor;
      const displayCursor =
        motion.matches || Math.abs(diff) < 0.00025
          ? cursor
          : state.displayCursor + diff * (1 - Math.exp(-dt / SMOOTHING_TAU_SECONDS));

      const snapped = Math.abs(displayCursor - cursor) < 0.00025;
      const nextDisplay = snapped ? cursor : displayCursor;

      if (
        playing !== state.playing ||
        cursor !== state.cursor ||
        nextDisplay !== state.displayCursor
      ) {
        inTick = true;
        useSandboxStore.setState({
          cursor,
          displayCursor: nextDisplay,
          playing,
        });
        inTick = false;
      }
    };

    // 静止时不再轮询。新操作触发订阅，下一帧以操作时间为起点。
    const wake = () => {
      const { playing, displayCursor, cursor } = useSandboxStore.getState();
      if (raf || (!playing && cursor === displayCursor)) return;
      if (!inTick) lastTime = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const unsubscribe = useSandboxStore.subscribe(wake);
    wake();
    return () => {
      unsubscribe();
      cancelAnimationFrame(raf);
    };
  }, []);
}
