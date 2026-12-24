import type { PointStatus, Side } from '../types';

export const SIDE_META: Record<Side, { name: string; short: string; adjective: string }> = {
  UA: { name: '乌克兰', short: '乌方', adjective: '乌克兰方面' },
  RU: { name: '俄罗斯', short: '俄方', adjective: '俄罗斯方面' },
  CONTESTED: { name: '争夺中', short: '争夺', adjective: '争夺区' },
};

export const STATUS_META: Record<PointStatus, { label: string; long: string }> = {
  held: { label: '控制', long: '控制中' },
  besieged: { label: '被围', long: '遭围攻 / 激烈争夺' },
  captured: { label: '易手', long: '近期易手' },
};

export const SPEED_OPTIONS = [0.5, 1, 2, 4] as const;
export type PlaybackSpeed = (typeof SPEED_OPTIONS)[number];

export const UNIT_SHORT_NAMES: Record<string, string> = {
  'ua-north': '北部',
  'ua-east': '东部',
  'ua-south': '南部',
  'ua-reserve': '预备',
  'ru-north': '北部',
  'ru-east': '东部',
  'ru-south': '南部',
  'ru-reserve': '预备',
};

export const UNIT_ANCHORS: Record<string, [number, number]> = {
  'ua-north': [27.45, 50.72],
  'ua-east': [33.35, 49.18],
  'ua-south': [30.35, 47.32],
  'ua-reserve': [24.35, 49.52],
  'ru-north': [36.7, 52.08],
  // 东 / 南两个俄方集群标签移到罗斯托夫方向的后方空域，避免压住顿巴斯据点名称。
  'ru-east': [40.45, 50.15],
  'ru-south': [40.45, 45.85],
  'ru-reserve': [40.15, 51.35],
};
