import { useEffect } from 'react';
import { parseLiveFeed } from '../data/liveFeed';
import { useLiveStore } from '../store/useLiveStore';

function isSafeFeedUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const url = new URL(value, window.location.href);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * 实时同步引擎：
 *  - demo：按 intervalMs 顺序应用本地演练增量（不是真实数据）；结束时自动停止。
 *  - remote：对用户提供的同源相对地址或 http(s) JSON 地址定时拉取，支持 ETag/If-None-Match、
 *    304、按 update.id 去重、错误退避重试。外部接口只需要返回与 DEMO_LIVE_FEED 相同的 JSON schema。
 * 只在这个 hook 内处理定时器与 AbortController；React 卸载 / 关闭 / 切换模式时都会清理。
 */
export function useLiveSyncEngine(): void {
  const enabled = useLiveStore((state) => state.enabled);
  const mode = useLiveStore((state) => state.mode);
  const remoteUrl = useLiveStore((state) => state.remoteUrl);

  useEffect(() => {
    if (!enabled) return undefined;

    if (mode === 'demo') {
      let intervalId = 0;
      const tick = () => {
        const store = useLiveStore.getState();
        const applied = store.applyNextDemo();
        if (!applied) {
          store.markDemoComplete();
          if (intervalId) window.clearInterval(intervalId);
          intervalId = 0;
          return;
        }
        const after = useLiveStore.getState();
        if (after.demoCursor >= after.totalDemo && after.enabled) {
          after.markDemoComplete();
          if (intervalId) window.clearInterval(intervalId);
          intervalId = 0;
        }
      };
      const firstId = window.setTimeout(tick, 900);
      intervalId = window.setInterval(tick, Math.max(2000, useLiveStore.getState().intervalMs));
      return () => {
        window.clearTimeout(firstId);
        if (intervalId) window.clearInterval(intervalId);
      };
    }

    // remote 模式
    let stopped = false;
    let timerId = 0;
    let abort: AbortController | null = null;
    let etag: string | null = null;

    if (!isSafeFeedUrl(remoteUrl)) {
      useLiveStore.getState().setLiveError('请输入同源相对路径（如 /api/live-feed.json）或 http(s) 地址。');
      return undefined;
    }

    const schedule = (delay: number) => {
      if (stopped) return;
      timerId = window.setTimeout(() => void poll(), Math.max(2000, delay));
    };

    const poll = async () => {
      if (stopped) return;
      abort?.abort();
      abort = new AbortController();
      try {
        const response = await fetch(remoteUrl, {
          method: 'GET',
          cache: 'no-store',
          signal: abort.signal,
          headers: etag ? { 'If-None-Match': etag } : undefined,
        });
        if (stopped) return;
        if (response.status === 304) {
          useLiveStore.getState().markRemotePoll(304, etag);
          schedule(useLiveStore.getState().intervalMs);
          return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json: unknown = await response.json();
        const feed = parseLiveFeed(json);
        etag = response.headers.get('etag') ?? feed.generatedAt;
        useLiveStore.getState().ingestRemoteFeed(feed, response.status, etag);
        schedule(feed.intervalMs);
      } catch (error) {
        if (stopped || (error instanceof DOMException && error.name === 'AbortError')) return;
        const message = error instanceof Error ? error.message : '未知错误';
        useLiveStore.getState().setLiveError(`同步失败：${message}`);
        schedule(Math.max(8000, useLiveStore.getState().intervalMs));
      }
    };

    void poll();
    return () => {
      stopped = true;
      if (timerId) window.clearTimeout(timerId);
      abort?.abort();
    };
  }, [enabled, mode, remoteUrl]);
}
