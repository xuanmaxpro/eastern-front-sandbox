export type Pt = [number, number];
export interface Portal {
  id: string;
  name: string;
  center: Pt;
  focus?: Pt;
}
export const portals = [
  {
    id: 'azovstal',
    point: 'mariupol',
    name: '马里乌波尔',
    title: '亚速钢铁厂围困',
    center: [37.55, 47.1],
    focus: [37.6, 47.098],
    years: '2022',
    aliases: ['亚速营钢铁厂', '亚速团', '马里乌波尔'],
  },
  {
    id: 'kyiv',
    point: 'kyiv',
    name: '基辅',
    title: '基辅保卫战',
    center: [30.523, 50.45],
    focus: [30.25, 50.53],
    years: '2022',
    aliases: ['布查', '伊尔平', '霍斯托梅尔'],
  },
  {
    id: 'bakhmut',
    point: 'bakhmut',
    name: '巴赫穆特',
    title: '巴赫穆特争夺战',
    center: [38, 48.6],
    years: '2022–2023',
    aliases: ['索列达尔', '巴赫姆特'],
  },
  {
    id: 'avdiivka',
    point: 'avdiivka',
    name: '阿夫杰耶夫卡',
    title: '阿夫杰耶夫卡战役',
    center: [37.75, 48.14],
    years: '2023–2024',
    aliases: ['阿夫迪夫卡', '焦化厂'],
  },
] satisfies (Portal & { point: string; title: string; years: string; aliases: string[] })[];
export type Entry = { id: string; date?: string; viaZoom?: boolean; anchor?: Pt };
export function portalFromHash() {
  return portals.find((p) => '#' + p.id === location.hash);
}
