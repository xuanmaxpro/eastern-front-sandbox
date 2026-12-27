import type { CampaignPackage } from './model';

// Fondation Napoléon, In the footsteps of Napoleon I & Timeline: Consulate / 1st French Empire.
export const references = [
  ['百日行程', 'https://new.napoleon.org/en/young-historians/napodoc/in-the-footsteps-of-napoleon-i/'],
  ['帝国年表', 'https://www.napoleon.org/en/young-historians/napodoc/timeline-consulate1st-french-empire/'],
];

const places = [
  { name: '儒昂湾', lon: 7.074, lat: 43.565, side: 'FR' },
  { name: '巴黎', lon: 2.35, lat: 48.856, side: 'FR' },
  { name: '滑铁卢', lon: 4.412, lat: 50.68, side: 'CONTESTED' },
];
const chapters = [
  ['03-01', '重返法国', '地中海沿岸登陆', '结束厄尔巴岛的流放后，拿破仑在法国南部儒昂湾登陆。'],
  ['03-20', '进入巴黎', '重掌政权', '拿破仑抵达巴黎，返回杜伊勒里宫。欧洲各国再度联合。'],
  [
    '06-18',
    '滑铁卢会战',
    '百日王朝的转折',
    '在今天比利时境内的滑铁卢附近，拿破仑败于威灵顿和布吕歇尔率领的联军。',
  ],
  ['06-22', '第二次退位', '从战场回到巴黎', '滑铁卢战败四天后，拿破仑再次宣布退位。'],
];
export const hundredDays: CampaignPackage = {
  schema: 'campaign-sandbox-v2',
  id: 'waterloo',
  dataVersion: '2.2',
  source: '拿破仑基金会 · 百日行程与帝国年表',
  title: '百日王朝与滑铁卢',
  subtitle: '1815 · 西欧历史回放',
  note: '据拿破仑基金会年表整理。地名按现代坐标概略标示，边界仅供定位。地点标记代表事件，未复原控制区或部队位置。',
  factions: [
    { id: 'FR', name: '法国', color: '#88c9f2' },
    { id: 'GB', name: '威灵顿联军', color: '#ef937b' },
    { id: 'PR', name: '普鲁士', color: '#9ad2b1' },
  ],
  snapshots: chapters.map(([day, phase, title, summary], i) => ({
    date: '1815-' + day,
    phase,
    events: [{ title, summary }],
    zones: [],
    frontLine: [],
    strongpoints: places
      .slice(0, i + 1)
      .map((p, j) => ({ ...p, status: j === [0, 1, 2, 1][i] ? '本期事件' : '' })),
    units:
      i === 2
        ? [
            { name: '法国军队', side: 'FR' },
            { name: '威灵顿所部', side: 'GB' },
            { name: '布吕歇尔所部', side: 'PR' },
          ]
        : [],
  })),
};
