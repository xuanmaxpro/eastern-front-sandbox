const pad2 = (value: number): string => String(value).padStart(2, '0');

/** 所有日期都按 UTC 正午处理，避免浏览器时区造成日期偏移。 */
export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
}

export function toIsoDate(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function formatDateDot(iso: string): string {
  return iso.replaceAll('-', '.');
}

export function formatDateCn(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}年${m}月${d}日`;
}

export function formatShortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${Number(m)}月${Number(d)}日`;
}

export function formatWan(raw: number, decimals = 1): string {
  return (raw / 10000).toFixed(decimals);
}

export function formatWanValue(raw: number): string {
  return `${formatWan(raw)} 万`;
}

export function formatPercent(rate: number, decimals = 1): string {
  return `${(rate * 100).toFixed(decimals)}%`;
}

export function formatSignedWan(deltaRaw: number): string {
  const sign = deltaRaw > 0 ? '+' : deltaRaw < 0 ? '−' : '±';
  return `${sign}${formatWan(Math.abs(deltaRaw))} 万`;
}

export function formatSignedPercent(deltaRate: number): string {
  const sign = deltaRate > 0 ? '+' : deltaRate < 0 ? '−' : '±';
  return `${sign}${(Math.abs(deltaRate) * 100).toFixed(1)} 个百分点`;
}

export { pad2 };
