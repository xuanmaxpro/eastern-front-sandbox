export const sources = {
  hrw: ['人权观察等 · 城市调查', 'https://www.hrw.org/feature/russia-ukraine-war-mariupol'],
  march: [
    '人权观察 · 3 月 21 日',
    'https://www.hrw.org/news/2022/03/21/ukraine-ensure-safe-passage-aid-mariupol-civilians',
  ],
  industry: ['路透社 · 厂区规模', 'https://www.euronews.com/2022/04/15/uk-ukraine-crisis-mariupol'],
  city: [
    '卫报 · 马里乌波尔纪事',
    'https://www.theguardian.com/world/ng-interactive/2023/feb/23/mariupol-the-ruin-of-a-city',
  ],
  illich: [
    'MIHR · 海军陆战队调查',
    'https://mipl.org.ua/en/disappearing-of-the-501st-marine-battalion-unknown-circumstances-of-captivity/',
  ],
  marines: [
    '卫报 · 4 月 20 日',
    'https://www.theguardian.com/world/2022/apr/20/humanitarian-corridor-out-of-mariupol-agreed-with-russia-says-ukraine',
  ],
  order: [
    '卫报 · 4 月 21 日',
    'https://www.theguardian.com/world/2022/apr/21/putin-blockade-mariupol-ukraine-forces-steelworks',
  ],
  clash: [
    '卫报 · 5 月 5 日',
    'https://www.theguardian.com/world/2022/may/05/russia-opens-artillery-barrages-in-south-and-east-ukraine',
  ],
  passage: [
    '红十字国际委员会 · 5 月 8 日',
    'https://www.icrc.org/en/document/more-150-civilians-evacuated-azovstal-and-mariupol-area-third-safe-passage-operation',
  ],
  prisoners: [
    '红十字国际委员会 · 战俘登记',
    'https://ir.icrc.org/en/2022/05/ukraine-icrc-registers-hundreds-of-prisoners-of-war-from-azovstal-plant/',
  ],
  end: [
    '卫报 · 5 月 20 日',
    'https://www.theguardian.com/world/2022/may/20/russian-army-takes-control-of-mariupols-azovstal-steel-plant',
  ],
} as const;

export const sites = {
  center: { name: '市中心', coord: [37.548, 47.098] },
  illich: { name: '伊里奇钢铁厂', coord: [37.557, 47.168] },
  plant: { name: '亚速钢铁厂', coord: [37.6, 47.098] },
  shore: { name: '亚速海', coord: [37.584, 47.057] },
  left: { name: '左岸区', coord: [37.64, 47.109] },
  port: { name: '马里乌波尔港', coord: [37.502, 47.061] },
  river: { name: '卡利米乌斯河', coord: [37.567, 47.117] },
} satisfies Record<string, { name: string; coord: [number, number] }>;
export type Site = keyof typeof sites;
export type Chapter = {
  date: string;
  label: string;
  title: string;
  kind: string;
  where: Site;
  body: string;
  context: string;
  refs: Array<keyof typeof sources>;
  camera: [number, number, number, number];
};
export const chapters: Chapter[] = [
  {
    date: '03.02',
    label: '城市被围',
    title: '围攻从整座港城开始',
    kind: '调查回溯',
    where: 'center',
    body: '到 3 月 2 日，俄军与来自顿巴斯的亲俄武装已经围困马里乌波尔。炮击、空袭和地面推进同时发生，供电、供水和通信先后中断。',
    context: '南面是亚速海。市中心、北部工业区和东南沿海厂区相距数公里。此时的战斗尚未集中到亚速钢铁厂。',
    refs: ['hrw', 'city'],
    camera: [37.57, 47.105, 11.9, 0],
  },
  {
    date: '03.21',
    label: '市区交战',
    title: '战斗进入市中心',
    kind: '当期报道',
    where: 'center',
    body: '3 月中下旬，人权观察记录到市中心出现交战的消息。受访居民在居住区看到了俄乌两军人员和车辆。俄军及其盟军逐步向中心城区推进。',
    context:
      '卡利米乌斯河穿过城区，在钢铁厂附近入海。中心城区与东南厂区是不同的战斗空间，市区受到攻击并不等于钢铁厂已经失守。',
    refs: ['march', 'city'],
    camera: [37.559, 47.1, 12.85, -10],
  },
  {
    date: '04.13',
    label: '两座钢厂',
    title: '守军分散在不同工业区',
    kind: '调查回溯',
    where: 'illich',
    body: '到 4 月 13 日，俄军及其盟军已控制城市大部分地区。北面的伊里奇钢铁厂有乌军第 36 海军陆战旅等部队作战，4 月中旬部分人员被俘。',
    context: '同期报道中的两座钢厂常被混淆。北部伊里奇厂的战斗结束时，东南临海的亚速钢铁厂仍有乌军坚守。',
    refs: ['hrw', 'illich'],
    camera: [37.58, 47.127, 11.96, 4],
  },
  {
    date: '04.15',
    label: '集中厂区',
    title: '亚速钢铁厂成为主要据守点',
    kind: '历史回溯',
    where: 'plant',
    body: '乌方在 4 月中旬要求剩余守军向亚速钢铁厂集中。厂内有乌克兰国民警卫队亚速团，也有海军陆战队等部队。亚速团在这里是防守方。',
    context:
      '这片工业区面积约 11 平方公里，分布着大型厂房和铁路。地下避难空间内还有平民。厂区遭到轰炸后，地面建筑损毁与守军继续抵抗同时存在。',
    refs: ['industry', 'city', 'marines'],
    camera: [37.593, 47.091, 13.35, -19],
  },
  {
    date: '04.20',
    label: '持续轰炸',
    title: '空袭和炮击仍未结束抵抗',
    kind: '乌方陈述',
    where: 'plant',
    body: '俄方要求守军放下武器。4 月 20 日的报道记述，乌军称重型炸弹击中厂区，临时救治点受到波及。第 36 海军陆战旅指挥官公开请求协助撤出。',
    context: '当时守军仍在厂区。报道可以说明轰炸和补给困境，无法据此还原每一栋建筑的损毁程度或控制权。',
    refs: ['marines', 'industry'],
    camera: [37.594, 47.092, 13.7, -7],
  },
  {
    date: '04.21',
    label: '封锁命令',
    title: '俄方宣布取消强攻，改为封锁',
    kind: '公开命令',
    where: 'plant',
    body: '普京在公开会议上要求绍伊古取消对厂区的强攻，转为封锁，并宣称已拿下马里乌波尔。此时厂内的乌军并未放下武器。',
    context: '“控制全市”的政治表述、封锁厂区的命令和厂内实际交战情况要分开看。此后仍有轰炸和地面战斗的报道。',
    refs: ['order', 'clash'],
    camera: [37.59, 47.092, 13.1, 12],
  },
  {
    date: '05.05',
    label: '交火争议',
    title: '俄军是否已进入厂区？',
    kind: '双方说法不一',
    where: 'plant',
    body: '5 月 4 日至 5 日，乌方官员与守军称俄军已进入厂区，内部发生激烈交火。克里姆林宫否认正在强攻，并援引此前下达的封锁命令。',
    context:
      '两方对俄军是否进入厂区存在分歧。这里保留双方原有说法，仅高亮争议涉及的区域，不绘制未经核实的突破路线或逐栋占领过程。',
    refs: ['clash', 'order'],
    camera: [37.593, 47.09, 13.65, 24],
  },
  {
    date: '05.08',
    label: '平民撤离',
    title: '平民分批离开厂区',
    kind: '人道行动记录',
    where: 'plant',
    body: '联合国与红十字国际委员会等协调安全通行。5 月 5 日开始的第三次行动中，51 名平民从钢铁厂撤出。到 5 月 8 日，来自厂区及周边的逾 170 人抵达扎波罗热。',
    context: '51 人是厂内撤出者，逾 170 人还包括沿途接走的其他平民。人道撤离与守军结束抵抗发生在不同时间。',
    refs: ['passage'],
    camera: [37.581, 47.096, 12.68, 2],
  },
  {
    date: '05.16',
    label: '停止抵抗',
    title: '乌方下令结束抵抗',
    kind: '事后核对',
    where: 'plant',
    body: '5 月 16 日，乌军指挥层下令厂内剩余守军放下武器，人员分批离开。红十字国际委员会从 17 日起登记了数百名来自厂区的乌克兰战俘，包括伤员。',
    context: '登记用于追踪被俘人员、帮助他们与亲属保持联系。该机构明确说明，它没有负责把战俘运往关押地点。',
    refs: ['city', 'prisoners'],
    camera: [37.6, 47.098, 13.25, -12],
  },
  {
    date: '05.20',
    label: '围困结束',
    title: '最后一批守军离开',
    kind: '俄方公告与回溯',
    where: 'plant',
    body: '5 月 20 日，俄罗斯国防部宣布最后一批乌方守军投降，厂区由俄方控制。持续数周的钢铁厂围困至此结束。',
    context:
      '回到全城视角，战事从大范围包围和街巷交战，缩小到工业区的封锁、轰炸和局部地面交火，最后以守军分批放下武器告终。',
    refs: ['end', 'city', 'hrw'],
    camera: [37.57, 47.105, 11.95, 0],
  },
];
