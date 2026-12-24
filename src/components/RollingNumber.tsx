interface RollingNumberProps {
  value: number;
  decimals?: number;
  unit?: string;
  tone?: 'ua' | 'ru' | 'gold' | 'neutral';
  className?: string;
  label?: string;
}

/** 直接显示当前补间值，保证高速播放时每一帧都能读到完整数字。 */
export function RollingNumber({
  value,
  decimals = 1,
  unit,
  tone = 'neutral',
  className = '',
  label,
}: RollingNumberProps) {
  const safeValue = Number.isFinite(value) ? value : 0;
  const normalized = Math.abs(safeValue) < 0.5 * 10 ** -decimals ? 0 : safeValue;
  const formatted = normalized.toFixed(decimals);

  return (
    <span
      className={`rolling rolling--${tone} ${className}`.trim()}
      role="img"
      aria-label={label ?? `${formatted}${unit ?? ''}`}
    >
      {formatted}
      {unit ? (
        <span className="rolling__unit" aria-hidden="true">
          {unit}
        </span>
      ) : null}
    </span>
  );
}
