import { chapters, sites, sources } from './chapters';
import { portals, type Pt } from './portals';
import type { FeatureCollection } from 'geojson';
const docs = {
  host: [
    '卫报 · 首日战况',
    'https://www.theguardian.com/world/2022/feb/24/war-ukraine-kyiv-map-where-has-russia-attacked',
  ],
  outskirts: [
    '卫报 · 基辅外围',
    'https://www.theguardian.com/world/2022/feb/25/ukraine-invasion-explosions-in-kyiv-as-uk-reports-fierce-resistance-across-the-nation',
  ],
  bucha: [
    '人权观察 · 布查调查',
    'https://www.hrw.org/news/2022/04/21/ukraine-russian-forces-trail-death-bucha',
  ],
  irpin: [
    '人权观察 · 伊尔平撤离',
    'https://www.hrw.org/news/2022/03/08/ukraine-russian-assault-kills-fleeing-civilians',
  ],
  recap: [
    'ISW · 3 月 28 日',
    'https://understandingwar.org/wp-content/uploads/2022/03/Russian20Operations20Assessments20March2028.pdf#page=1',
  ],
  ky: [
    '卫报 · 4 月 2 日',
    'https://www.theguardian.com/world/live/2022/apr/02/russia-ukraine-war-latest-russian-troop-withdrawal-noticeable-says-zelenskiy-us-gives-kyiv-300m-more-in-live',
  ],
  visit: [
    '卫报 · 12 月 20 日',
    'https://www.theguardian.com/world/video/2022/dec/20/zelenskiy-visits-ukrainian-troops-on-the-frontline-amid-nearby-explosions-video',
  ],
  so: [
    '路透社 · 索列达尔',
    'https://uk.investing.com/news/world-news/ukraine-confirms-its-troops-have-withdrawn-from-soledar-2892550',
  ],
  east: [
    '卫报 · 3 月 11 日',
    'https://www.theguardian.com/world/live/2023/mar/11/russia-ukraine-war-live-bakhmut-fighting-escalates-as-moscows-forces-try-to-break-through-ukrainian-defences',
  ],
  time: [
    '路透社 · 战役年表',
    'https://www.investing.com/news/world-news/key-moments-in-the-battle-for-bakhmut-in-ukraines-east-3087096',
  ],
  flag: ['Global News · 4 月 3 日', 'https://globalnews.ca/news/9597521/ukraine-bakhmut-russia-battle/'],
  dispute: [
    '卫报 · 5 月 21 日',
    'https://www.theguardian.com/world/2023/may/21/ukraine-zelenskiy-denies-russian-claims-to-have-taken-bakhmut',
  ],
  oct: [
    '卫报 · 10 月 13 日',
    'https://www.theguardian.com/world/live/2023/oct/13/russia-ukraine-war-live-fighting-intensifying-around-avdiivka-officials-say-as-russia-launches-biggest-offensive-in-months',
  ],
  factory: ['乌克兰真理报 · 工人撤离', 'https://www.pravda.com.ua/eng/news/2023/11/08/7427763/'],
  damage: ['乌克兰真理报 · 工厂受损', 'https://www.pravda.com.ua/eng/news/2023/12/18/7433532/'],
  jan: [
    '法新社 · 1 月 24 日',
    'https://www.themoscowtimes.com/2024/01/24/russian-forces-enter-key-ukraine-town-then-pushed-back-mayor-a83843/pdf#page=1',
  ],
  feb: [
    '路透社 · 局部撤出',
    'https://www.investing.com/news/world-news/ukraine-sends-crack-brigade-to-town-of-avdiivka-as-russia-closes-in-3304463',
  ],
  end: [
    '路透社 · 乌军撤出',
    'https://www.investing.com/news/world-news/ukrainian-troops-withdraw-from-avdiivka-as-ammunition-shortage-bites-3306813',
  ],
} as const;
type Ref = readonly [string, string];
export type Mark = { name: string; coord: Pt; status?: string; color?: string };
export type Frame = {
  date: string;
  label: string;
  title: string;
  kind: string;
  body: string;
  context: string;
  refs: Ref[];
  where: string;
  marks: Record<string, Mark>;
  camera: [number, number, number, number];
  areas?: FeatureCollection;
};
export type Scene = {
  id: string;
  name: string;
  title: string;
  map?: 'kyiv' | 'bakhmut' | 'avdiivka' | 'mariupol';
  bounds?: [Pt, Pt];
  overview: [number, number, number, number];
  frames: Frame[];
  geography?: FeatureCollection;
  auto?: boolean;
};
const palette = { fight: '#f5ba5c', ru: '#f98570', ua: '#72c4ff', aid: '#64ddbc', report: '#d6b2ff' };
type Tone = keyof typeof palette;
type Places = Record<string, [string, number, number]>;
type Row = [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  number,
  (keyof typeof docs)[],
  number,
  Record<string, [Tone, string]>,
];
function build(
  id: Scene['map'],
  bounds: [Pt, Pt],
  overview: Scene['overview'],
  places: Places,
  rows: Row[],
): Scene {
  const info = portals.find((p) => p.point === id)!;
  return {
    ...info,
    map: id,
    bounds,
    overview,
    frames: rows.map(([date, label, title, kind, where, body, context, angle, refs, z, state]) => {
      const marks: Frame['marks'] = {};
      for (const [key, [name, x, y]] of Object.entries(places)) {
        const item = state[key];
        marks[key] = { name, coord: [x, y], color: item && palette[item[0]], status: item?.[1] };
      }
      return {
        date,
        label,
        title,
        kind,
        where,
        body,
        context,
        refs: refs.map((r) => docs[r]),
        marks,
        camera: [...(where === 'east' ? (places.core.slice(1) as Pt) : marks[where].coord), z, angle],
      };
    }),
  };
}
const mariupol: Scene = {
  ...portals[0],
  map: 'mariupol',
  bounds: [
    [37.31, 46.965],
    [37.85, 47.25],
  ],
  overview: [37.57, 47.12, 11.5, 0],
  frames: chapters.map((c, i) => {
    const marks: Frame['marks'] = structuredClone(sites);
    const tone: Tone[] = ['fight', 'fight', 'ru', 'ua', 'fight', 'fight', 'report', 'aid', 'ua', 'ru'];
    Object.assign(marks[c.where], { color: palette[tone[i]], status: c.label });
    if (i === 2) Object.assign(marks.plant, { color: palette.ua, status: '乌军坚守' });
    return { ...c, date: '2022-' + c.date.replace('.', '-'), marks, refs: c.refs.map((ref) => sources[ref]) };
  }),
};
const kyiv = build(
  'kyiv',
  [
    [30.04, 50.24],
    [30.89, 50.73],
  ],
  [30.41, 50.49, 10.55, 0],
  {
    host: ['霍斯托梅尔', 30.27, 50.59],
    bucha: ['布查', 30.21, 50.55],
    irpin: ['伊尔平', 30.25, 50.52],
    core: ['基辅', 30.523, 50.45],
    east: ['第聂伯河东岸', 30.62, 50.46],
    bro: ['布罗瓦雷', 30.79, 50.51],
  },
  [
    [
      '2022-02-24',
      '西北近郊',
      '霍斯托梅尔机场爆发战斗',
      '当日报道',
      'host',
      '全面入侵首日，俄军直升机在基辅西北郊的安东诺夫机场降落。乌方当日通报正在反击，机场的控制情况仍在变化。',
      '切到全城看霍斯托梅尔、布查和伊尔平。三座城镇在基辅西北侧，与首都市区是不同的战场。',
      -12,
      ['host'],
      11.6,
      { host: ['fight', '机场交战'], core: ['ua', '乌方守卫'] },
    ],
    [
      '2022-02-25',
      '首都外围',
      '战斗接近基辅市郊',
      '当日报道',
      'core',
      '俄军逼近首都外围，市区传出爆炸声。乌军在市内组织防御，市民进入掩蔽场所。',
      '把视角拉回第聂伯河两岸。首都遭到空袭与地面部队进入市中心是两件事。',
      0,
      ['outskirts'],
      11.2,
      { core: ['ua', '防御'], host: ['fight', '近郊战事'] },
    ],
    [
      '2022-03-04',
      '布查',
      '俄军占领布查',
      '事后调查',
      'bucha',
      '人权观察把布查被俄军占领的时期界定为 3 月 4 日至 31 日。调查记录了占领期间多起平民遇害事件。',
      '布查与伊尔平紧邻。地图分别标出两地，布查的占领日期不能套用于整个基辅州。',
      10,
      ['bucha'],
      12.3,
      { bucha: ['ru', '俄军占领'], core: ['ua', '乌方守卫'] },
    ],
    [
      '2022-03-06',
      '伊尔平',
      '疏散中的平民遭炮击',
      '人道调查',
      'irpin',
      '伊尔平居民步行离开交战区。人权观察调查发现，平民经过的路口在数小时内遭到俄军反复炮击，造成伤亡。',
      '青色标出疏散事件发生的城镇，与布查的占领标记同时保留。位置概括到城镇一级。',
      -16,
      ['irpin', 'bucha'],
      12.05,
      { irpin: ['aid', '平民撤离'], bucha: ['ru', '俄军占领'] },
    ],
    [
      '2022-03-28',
      '收复伊尔平',
      '乌方宣布重新控制伊尔平',
      '当日评估',
      'irpin',
      '乌方宣布夺回伊尔平。战争研究所当日的评估也记录了这一变化，基辅西北郊其他地方的战斗仍未全部结束。',
      '与 3 月 6 日对照，伊尔平的状态已经变化，邻近布查此时仍在占领期内。',
      7,
      ['recap', 'bucha'],
      11.8,
      { irpin: ['ua', '乌方收复'], bucha: ['ru', '俄军占领'] },
    ],
    [
      '2022-03-31',
      '俄军撤离',
      '布查的占领期结束',
      '事后调查',
      'bucha',
      '俄军在 3 月底撤离布查。居民证言和现场勘查后来成为调查占领期间平民遭遇的依据。',
      '请注意时间差。城镇撤军、记者抵达、调查报告发表发生在不同日期。',
      -9,
      ['bucha'],
      12.3,
      { bucha: ['report', '俄军撤离'], irpin: ['ua', '乌方控制'] },
    ],
    [
      '2022-04-02',
      '区域撤军',
      '乌方宣布重新控制基辅州',
      '乌方公告',
      'core',
      '乌克兰副防长宣布，伊尔平、布查、霍斯托梅尔及整个基辅州已经回到乌方控制之下。战事重心随后转移。',
      '从单个郊区切换到全城，可同时查看首都和西北侧三个城镇。此处记录该阶段的结束。',
      0,
      ['ky'],
      10.45,
      { core: ['ua', '乌方控制'], host: ['ua', '收复'], irpin: ['ua', '收复'], bucha: ['ua', '收复'] },
    ],
  ],
);
const bakhmut = build(
  'bakhmut',
  [
    [37.82, 48.45],
    [38.19, 48.76],
  ],
  [38, 48.62, 11.45, 0],
  {
    core: ['巴赫穆特', 37.999, 48.594],
    east: ['河东城区', 38.022, 48.595],
    west: ['西部城区', 37.969, 48.592],
    so: ['索列达尔', 38.09, 48.68],
    edge: ['赫罗莫韦', 37.952, 48.604],
    river: ['巴赫穆特卡河', 38.008, 48.61],
  },
  [
    [
      '2022-12-20',
      '严冬',
      '战斗延续到冬季',
      '当期影像',
      'core',
      '泽连斯基到访巴赫穆特并会见守军。城市已连续经历数月战斗，前线仍在城区附近。',
      '先看巴赫穆特与东北侧索列达尔的相对位置，再沿时间轴观察战斗重心如何转向市区。',
      0,
      ['visit', 'time'],
      11.4,
      { core: ['ua', '乌军守城'] },
    ],
    [
      '2023-01-25',
      '索列达尔',
      '乌方确认已撤出索列达尔',
      '乌方确认',
      'so',
      '乌军发言人确认部队已经离开索列达尔。俄方此前已宣布夺取该镇，两方公布消息有时间差。',
      '本节点采用乌方确认日。索列达尔是独立城镇，巴赫穆特城区当时仍在争夺。',
      -14,
      ['so', 'time'],
      12.05,
      { so: ['ru', '俄方控制'], core: ['ua', '乌军防守'] },
    ],
    [
      '2023-03-11',
      '河岸分界',
      '交战双方分处河流两岸',
      '英国国防部评估',
      'east',
      '英国国防部当日评估称，瓦格纳部队已控制东部大部分城区，乌军仍控制河西，穿城的巴赫穆特卡河一度成为双方的分界。',
      '对照河东、河西标记。评估只支持大致地域分布，未提供每一个街区的控制范围。',
      3,
      ['east'],
      12.05,
      { east: ['ru', '俄方占大部'], west: ['ua', '乌军防守'], river: ['fight', '河岸对峙'] },
    ],
    [
      '2023-03-22',
      '战事延续',
      '乌方在城郊慰问前线人员',
      '公开活动',
      'core',
      '泽连斯基再次到巴赫穆特附近看望乌军。城市战持续，双方仍未就整座城市的控制情况达成一致。',
      '与去年 12 月的到访对照。这里以城市为参照，不推测活动的具体位置。',
      -9,
      ['time'],
      12.35,
      { core: ['fight', '持续交战'] },
    ],
    [
      '2023-04-03',
      '市中心',
      '行政楼升旗引发控制权争议',
      '双方说法不一',
      'core',
      '瓦格纳负责人发布升旗影像并宣称从法律意义上拿下城市。乌方否认失去全城，表示城区交战仍在继续。',
      '中心地标的易手不能说明整个西部城区的状态。紫色表示双方对结论有分歧。',
      18,
      ['flag', 'time'],
      13.4,
      { core: ['report', '控制权争议'], west: ['fight', '仍在交战'] },
    ],
    [
      '2023-04-26',
      '西部边缘',
      '战斗延伸到西侧近郊',
      '英国国防部评估',
      'edge',
      '英国国防部的阶段评估指出，过去一周的交战已延伸至城西边缘，包括西北侧的赫罗莫韦附近。',
      '把时间轴拨回 3 月 11 日，可以比较河岸对峙与西侧近郊交战两个阶段。',
      -11,
      ['time'],
      12.55,
      { edge: ['fight', '近郊交战'], west: ['fight', '西部战事'] },
    ],
    [
      '2023-05-21',
      '全城争议',
      '俄方宣称夺城，乌方否认',
      '双方说法不一',
      'core',
      '俄方和瓦格纳宣称已完全夺取巴赫穆特，泽连斯基否认。当时外界难以独立核实双方在市区边缘的实际控制情况。',
      '本回放止于 5 月 21 日的报道。周边战斗此后仍在继续。',
      0,
      ['dispute', 'time'],
      12.1,
      { core: ['report', '俄方宣称夺城'], west: ['report', '乌方称仍坚守'] },
    ],
  ],
);
export const avdiivka = build(
  'avdiivka',
  [
    [37.54, 48.035],
    [37.94, 48.31],
  ],
  [37.74, 48.151, 12.15, 0],
  {
    core: ['阿夫杰耶夫卡', 37.747, 48.14],
    plant: ['焦化厂区', 37.708, 48.166],
    south: ['南部城区', 37.758, 48.124],
    north: ['北部城区', 37.742, 48.156],
  },
  [
    [
      '2023-10-13',
      '攻势加剧',
      '城镇周边交战升级',
      '当期报道',
      'core',
      '俄军在顿涅茨克西北的阿夫杰耶夫卡周边发起新一轮大规模攻势。当地行政负责人报告，夜间炮击和空袭十分密集。',
      '这座工业城镇也译作阿夫迪夫卡。放大后可对照西北侧工业用地与东南侧居民区。',
      0,
      ['oct'],
      12.15,
      { core: ['fight', '攻势加剧'] },
    ],
    [
      '2023-11-07',
      '工人撤离',
      '焦化厂最后一批员工撤离',
      '地方通报',
      'plant',
      '当地负责人次日通报，负责维护停产设备的最后 16 名员工已经撤离焦化厂。部分在厂区避难的居民仍然留下。',
      '工人撤离和驻军撤出是不同事件。青色仅表示此次人员疏散。',
      -16,
      ['factory'],
      13.02,
      { plant: ['aid', '工人撤离'], core: ['fight', '持续交战'] },
    ],
    [
      '2023-12-18',
      '工业损毁',
      '企业披露焦化厂受损状况',
      '企业陈述',
      'plant',
      '企业方面表示，持续战火已使工厂严重损毁，按其当时判断，战后难以恢复原有生产。',
      '底图保留 2022 年初的建筑轮廓，便于辨认工业区规模。它不能用于判断后来哪些建筑仍然存在。',
      17,
      ['damage'],
      13.45,
      { plant: ['report', '企业报告损毁'] },
    ],
    [
      '2024-01-24',
      '南部交战',
      '市长报告俄军一度进入城南',
      '地方通报',
      'south',
      '市长向法新社表示，俄军人员曾进入城区南部，随后被乌军击退。此时城镇仍未被俄方完全占领。',
      '从西北工业区转到南部住宅区。本节点以市长通报为依据，未独立核实具体街道。',
      -8,
      ['jan'],
      13.3,
      { south: ['fight', '短暂交战'], core: ['ua', '乌军防守'] },
    ],
    [
      '2024-02-15',
      '局部撤出',
      '乌方通报部分部队后撤',
      '乌方通报',
      'core',
      '乌军发言人证实部分地段的部队正在撤出，其他地段仍有交战。增援部队也已参与战斗。',
      '此时公布的是部分区域的变动。两天后发布的撤离全城决定另列一帧。',
      8,
      ['feb'],
      12.65,
      { core: ['fight', '局部后撤'] },
    ],
    [
      '2024-02-17',
      '乌军撤离',
      '乌军宣布撤出阿夫杰耶夫卡',
      '乌方公告',
      'core',
      '乌军宣布撤出，以避免部队被包围。该决定结束了对这座工业城镇持续数月的集中防守。',
      '选择上一帧可对照局部撤离与全城撤离，地图不推断每支部队离开的时间。',
      -15,
      ['end'],
      12.3,
      { core: ['ua', '乌军撤离'] },
    ],
    [
      '2024-02-18',
      '俄方通报',
      '俄方宣布控制城镇',
      '俄方公告',
      'core',
      '俄方宣布已完全控制阿夫杰耶夫卡，同时表示焦化厂内可能仍有乌军人员。乌方已确认从城镇撤离。',
      '全城控制声明与厂内残余人员的说法同时保留。厂区标记表达报道中的不确定性。',
      0,
      ['end'],
      12.1,
      { core: ['ru', '俄方宣布控制'], plant: ['report', '厂内情况未明'] },
    ],
  ],
);
export const scenes = [mariupol, kyiv, bakhmut, avdiivka];
