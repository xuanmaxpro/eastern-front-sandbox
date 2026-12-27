import { ChevronLeft, ChevronRight, Info, Pause, Play } from 'lucide-react';
import { useMemo, type CSSProperties } from 'react';
import { snapshots, SNAPSHOT_COUNT } from '../data';
import { useSandboxStore } from '../store/useSandboxStore';
import { formatDateDot, pad2 } from '../utils/format';
import { SPEED_OPTIONS } from '../utils/labels';
import { calendarSpan, cursorAtDay, elapsedDays, cursorToDate, asOfIndex } from '../utils/timeline';

const YEAR_MARKERS = (() => {
  const seen = new Set<string>();
  const markers: { year: string; index: number }[] = [];
  snapshots.forEach((snap, index) => {
    const year = snap.date.slice(0, 4);
    if (!seen.has(year)) {
      seen.add(year);
      markers.push({ year, index });
    }
  });
  return markers;
})();

export function Timeline() {
  const cursor = useSandboxStore((state) => state.cursor);
  const playing = useSandboxStore((state) => state.playing);
  const speed = useSandboxStore((state) => state.speed);
  const setCursor = useSandboxStore((state) => state.setCursor);
  const jumpTo = useSandboxStore((state) => state.jumpTo);
  const step = useSandboxStore((state) => state.step);
  const togglePlay = useSandboxStore((state) => state.togglePlay);
  const setSpeed = useSandboxStore((state) => state.setSpeed);

  const calendar = useSandboxStore(s => s.calendar);
  const toggleCalendar = useSandboxStore(s => s.toggleCalendar);
  const targetIndex = asOfIndex(cursor);
  const targetSnapshot = snapshots[targetIndex];
  const dateIso = cursorToDate(cursor);
  const dateLabel = formatDateDot(dateIso);
  const position = (c: number) => calendar ? elapsedDays(c) / calendarSpan : c / (SNAPSHOT_COUNT - 1);
  const progress = position(cursor) * 100;
  const atStart = cursor <= 0.0001;
  const atEnd = cursor >= SNAPSHOT_COUNT - 1 - 0.0001;

  const ticks = useMemo(
    () =>
      snapshots.map((snap, index) => ({
        index,
        date: snap.date,
        phase: snap.phase,
        position: position(index) * 100,
      })),
    [calendar],
  );

  return (
    <footer className="timeline" aria-label="推演时间轴">
      <div className="timeline__current">
        <div className="timeline__eyebrow">
          <span className="eyebrow">{Math.abs(cursor - targetIndex) < 0.001 ? '关键节点' : '节点间插值'}</span>
          <span className="timeline__counter">
            <b>{pad2(targetIndex + 1)}</b> / {SNAPSHOT_COUNT}
          </span>
        </div>
        <div className="timeline__headline">
          <time className="timeline__date" dateTime={dateIso}>
            {dateLabel}
          </time>
          <span className="timeline__phase" title={targetSnapshot.phase}>
            {targetSnapshot.phase}
          </span>
        </div>
      </div>

      <div className="timeline__center">
        <div className="timeline__controls">
          <div className="timeline__transport" role="group" aria-label="节点步进与播放">
            <button
              type="button"
              className="icon-btn tip"
              data-tip="上一节点 · ←"
              aria-label="上一节点"
              disabled={atStart}
              onClick={() => step(-1)}
            >
              <ChevronLeft size={19} strokeWidth={1.8} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`play-btn tip ${playing ? 'is-playing' : ''}`.trim()}
              data-tip={playing ? '暂停播放 · Space' : '播放推演 · Space'}
              aria-label={playing ? '暂停播放' : '播放推演'}
              aria-pressed={playing}
              onClick={togglePlay}
            >
              {playing ? (
                <Pause size={18} strokeWidth={0} fill="currentColor" aria-hidden="true" />
              ) : (
                <Play
                  size={18}
                  strokeWidth={0}
                  fill="currentColor"
                  aria-hidden="true"
                  className="play-btn__icon"
                />
              )}
            </button>
            <button
              type="button"
              className="icon-btn tip"
              data-tip="下一节点 · →"
              aria-label="下一节点"
              disabled={atEnd}
              onClick={() => step(1)}
            >
              <ChevronRight size={19} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>

          <div className="timeline__speed" role="group" aria-label="播放速度">
            <button className="time-scale" aria-label="按日历时间播放" aria-pressed={calendar}
              title="切换等距节点与真实日历" onClick={toggleCalendar}>{calendar ? '日历' : '等距'}</button>
            {SPEED_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                className={`speed-btn ${speed === option ? 'is-active' : ''}`.trim()}
                aria-pressed={speed === option}
                aria-label={`${option} 倍速`}
                title={`${option}× 播放速度`}
                onClick={() => setSpeed(option)}
              >
                {option}×
              </button>
            ))}
          </div>

          <span className="timeline__shortcuts" aria-hidden="true">
            <kbd>←</kbd>
            <kbd>→</kbd>
            <span>步进</span>
            <kbd className="kbd--wide">Space</kbd>
            <span>播放</span>
          </span>
        </div>

        <div className="timeline__track-area">
          <div className="timeline__slider-wrap">
            <input
              type="range"
              className="timeline__range"
              aria-label="推演时间轴：拖动切换日期节点"
              aria-valuemin={0}
              aria-valuemax={calendar ? calendarSpan : SNAPSHOT_COUNT - 1}
              aria-valuenow={calendar ? Math.round(elapsedDays(cursor)) : Number(cursor.toFixed(2))}
              aria-valuetext={`${dateLabel}，${targetSnapshot.phase}`}
              min={0}
              max={calendar ? calendarSpan : (SNAPSHOT_COUNT - 1) * 1000}
              step={1}
              value={Math.round(calendar ? elapsedDays(cursor) : cursor * 1000)}
              style={{ '--progress': `${progress}%` } as CSSProperties}
              onChange={(event) => setCursor(calendar ? cursorAtDay(+event.target.value) : +event.target.value / 1000)}
              onPointerDown={() => {
                // 按住滑块的瞬间暂停播放，防止播放引擎与手动拖动“抢”光标。
                if (useSandboxStore.getState().playing) {
                  setCursor(useSandboxStore.getState().cursor);
                }
              }}
            />
          </div>

          <div className="timeline__ticks" aria-label="关键节点列表">
            {ticks.map((tick) => (
              <button
                key={tick.date}
                type="button"
                className={`timeline__tick ${tick.index === targetIndex ? 'is-active' : ''} ${
                  Math.abs(cursor - tick.index) < 0.02 ? 'is-current' : ''
                }`.trim()}
                style={{ '--pos': `${tick.position}%` } as CSSProperties}
                aria-label={`跳转到节点 ${tick.index + 1}：${formatDateDot(tick.date)}，${tick.phase}`}
                aria-current={tick.index === targetIndex ? 'date' : undefined}
                data-tip={`${formatDateDot(tick.date)} · ${tick.phase}`}
                onClick={() => jumpTo(tick.index)}
              >
                <span className="timeline__tick-dot" aria-hidden="true" />
              </button>
            ))}
          </div>

          <div className="timeline__years" aria-hidden="true">
            {YEAR_MARKERS.map((marker, index) => (
              <span
                key={marker.year}
                className={`timeline__year ${index === 0 ? 'is-first' : ''}`.trim()}
                style={{ '--pos': `${position(marker.index) * 100}%` } as CSSProperties}
              >
                {marker.year}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="timeline__side">
        <div className="timeline__meta">
          <span className="timeline__meta-key">推演进度</span>
          <span className="timeline__meta-value">
            {Math.round(progress)}% <i>/</i> {SNAPSHOT_COUNT} 个节点
          </span>
        </div>
        <p className="timeline__note">
          <Info size={12} strokeWidth={1.7} aria-hidden="true" />
          <span>公开报道整理 · 示意数据仅供参考</span>
        </p>
        <p className="timeline__micro">控制区、箭头和兵力均为演示设定</p>
      </div>
    </footer>
  );
}
