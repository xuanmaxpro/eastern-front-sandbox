export type BaseLabelKind = 'country' | 'region' | 'water' | 'city' | 'town' | 'airport' | 'port';

export interface BaseLabel {
  text: string;
  lon: number;
  lat: number;
  kind: BaseLabelKind;
  title?: string;
}

/**
 * 地图基础地名：全部使用离线 DOM Marker 渲染，因此无需 glyphs 字体服务。
 * 关键据点（基辅、哈尔科夫等）由数据驱动的菱形 Marker 单独呈现，不在此重复。
 */
export const BASE_LABELS: BaseLabel[] = [
  { text: '乌克兰', lon: 31.15, lat: 49.0, kind: 'country' },
  { text: '俄罗斯', lon: 42.0, lat: 53.15, kind: 'country' },
  { text: '白俄罗斯', lon: 27.4, lat: 53.0, kind: 'country' },
  { text: '波兰', lon: 20.2, lat: 51.65, kind: 'country' },
  { text: '罗马尼亚', lon: 25.2, lat: 45.85, kind: 'country' },
  { text: '摩尔多瓦', lon: 28.35, lat: 47.42, kind: 'country' },
  { text: '黑海', lon: 32.4, lat: 45.15, kind: 'water' },
  { text: '亚速海', lon: 36.55, lat: 46.25, kind: 'water' },
  { text: '顿巴斯', lon: 38.9, lat: 48.35, kind: 'region' },
  { text: '克里米亚半岛', lon: 33.95, lat: 45.2, kind: 'region' },

  { text: '利沃夫', lon: 24.03, lat: 49.84, kind: 'city' },
  { text: '敖德萨', lon: 30.73, lat: 46.48, kind: 'city' },
  { text: '第聂伯罗', lon: 35.05, lat: 48.46, kind: 'city' },
  { text: '克里沃罗格', lon: 33.39, lat: 47.91, kind: 'city' },
  { text: '尼古拉耶夫', lon: 31.99, lat: 46.97, kind: 'city' },
  { text: '波尔塔瓦', lon: 34.55, lat: 49.59, kind: 'city' },
  { text: '文尼察', lon: 28.47, lat: 49.23, kind: 'city' },
  { text: '日托米尔', lon: 28.66, lat: 50.25, kind: 'city' },
  { text: '切尔诺夫策', lon: 25.94, lat: 48.29, kind: 'city' },
  { text: '乌日霍罗德', lon: 22.3, lat: 48.62, kind: 'city' },
  { text: '切尔卡瑟', lon: 32.06, lat: 49.44, kind: 'city' },
  { text: '梅利托波尔', lon: 35.37, lat: 46.84, kind: 'city' },

  { text: '罗斯托夫', lon: 39.7, lat: 47.23, kind: 'city' },
  { text: '别尔哥罗德', lon: 36.59, lat: 50.6, kind: 'city' },
  { text: '库尔斯克', lon: 36.19, lat: 51.73, kind: 'city' },
  { text: '沃罗涅日', lon: 39.2, lat: 51.66, kind: 'city' },
  { text: '戈梅利', lon: 30.98, lat: 52.44, kind: 'city' },
  { text: '基希讷乌', lon: 28.86, lat: 47.01, kind: 'city' },
  { text: '华沙', lon: 21.0, lat: 52.23, kind: 'city' },

  // 次级城镇（Natural Earth 1:10m populated places，放大至中/近景后显示）
  { text: '赫梅利尼茨基', lon: 27.0, lat: 49.42, kind: 'town' },
  { text: '罗夫诺', lon: 26.25, lat: 50.62, kind: 'town' },
  { text: '捷尔诺波尔', lon: 25.58, lat: 49.54, kind: 'town' },
  { text: '伊万诺-弗兰科夫斯克', lon: 24.71, lat: 48.93, kind: 'town' },
  { text: '克列缅丘格', lon: 33.43, lat: 49.08, kind: 'town' },
  { text: '卢茨克', lon: 25.33, lat: 50.75, kind: 'town' },
  { text: '克拉马托尔斯克', lon: 37.53, lat: 48.72, kind: 'town' },
  { text: '尼科波尔', lon: 34.41, lat: 47.57, kind: 'town' },
  { text: '利西昌斯克', lon: 38.43, lat: 48.92, kind: 'town' },
  { text: '别尔江斯克', lon: 36.79, lat: 46.76, kind: 'town' },
  { text: '乌曼', lon: 30.21, lat: 48.75, kind: 'town' },
  { text: '科罗斯坚', lon: 28.65, lat: 50.95, kind: 'town' },
  { text: '科诺托普', lon: 33.21, lat: 51.24, kind: 'town' },
  { text: '德罗霍贝奇', lon: 23.5, lat: 49.34, kind: 'town' },
  { text: '伊斯梅尔', lon: 28.84, lat: 45.35, kind: 'town' },

  // 基础设施标签（放大后与机场/港口点图层一同出现；图标 + IATA / 港口名）
  { text: 'KBP', lon: 30.9, lat: 50.34, kind: 'airport', title: '基辅·鲍里斯波尔国际机场' },
  { text: 'LWO', lon: 23.95, lat: 49.82, kind: 'airport', title: '利沃夫·达尼洛·加利茨基国际机场' },
  { text: 'ODS', lon: 30.68, lat: 46.44, kind: 'airport', title: '敖德萨国际机场' },
  { text: 'DNK', lon: 35.09, lat: 48.37, kind: 'airport', title: '第聂伯罗国际机场' },
  { text: 'OZH', lon: 35.3, lat: 47.87, kind: 'airport', title: '扎波罗热国际机场' },
  { text: 'DOK', lon: 37.74, lat: 48.07, kind: 'airport', title: '顿涅茨克国际机场' },
  { text: 'SIP', lon: 34.0, lat: 45.02, kind: 'airport', title: '辛菲罗波尔国际机场' },
  { text: 'ROV', lon: 39.8, lat: 47.26, kind: 'airport', title: '顿河畔罗斯托夫机场' },
  { text: 'VOZ', lon: 39.23, lat: 51.81, kind: 'airport', title: '沃罗涅日国际机场' },
  { text: 'MSQ', lon: 28.03, lat: 53.89, kind: 'airport', title: '明斯克国际机场' },
  { text: 'KIV', lon: 28.94, lat: 46.93, kind: 'airport', title: '基希讷乌国际机场' },
  { text: '敖德萨港', lon: 30.74, lat: 46.5, kind: 'port', title: '敖德萨海港' },
  { text: '别尔江斯克港', lon: 36.77, lat: 46.75, kind: 'port', title: '别尔江斯克港' },
  { text: '刻赤港', lon: 36.49, lat: 45.36, kind: 'port', title: '刻赤港' },
  { text: '塞瓦斯托波尔港', lon: 33.54, lat: 44.62, kind: 'port', title: '塞瓦斯托波尔港' },
  { text: '新罗西斯克港', lon: 37.8, lat: 44.72, kind: 'port', title: '新罗西斯克港' },
];
