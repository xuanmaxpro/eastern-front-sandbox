# 寰宇沙盘 · Atlas Sandbox

## 2.3.0-rc.4 本地版

[打开沙盘](http://127.0.0.1:4173/) · [推演工坊](http://127.0.0.1:4173/sim/) · [三维地球](http://127.0.0.1:4173/lab/?atlas=1) · [三维建筑](http://127.0.0.1:4173/lab/?layer=buildings&site=kyiv) · [山地卫星图](http://127.0.0.1:4173/lab/?atlas=1&site=mountain) · [基辅航拍](http://127.0.0.1:4173/lab/?site=kyiv&layer=comfort)

首次从仓库运行时，安装 Node.js 24，依次执行 `npm ci` 和 `npm run build`，然后双击 [启动沙盘.cmd](./启动沙盘.cmd) 或运行 `npm run preview`。地图源文件已随仓库提供，构建时会生成三维地球和离线资源。先从 [第 11 步样例](./docs/m4/fog-step11.campaign) 开始，在工坊切到回合模式并确认第 12 步。战役库和三维地球可分别下载和管理离线资源。

[推演与精度](./docs/m4/README.md) · [三维地图更新、来源与验证](./docs/m10/README.md) · [性能和真机待验项](./docs/m6/README.md) · [解压启动、迁移与恢复](./docs/m7/README.md) · [完整计划](./PLAN.md)

当前源码对应 `v2.3.0-rc.4`，适用于本地部署。下方 GitHub Pages 入口仍是 2.2 版。历史文档中的 `artifacts/` 路径指向原始完整项目中的本机产物。

**[在线打开沙盘](https://xuanmaxpro.github.io/eastern-front-sandbox/)** · [查看部署记录](https://github.com/xuanmaxpro/eastern-front-sandbox/actions)

在可缩放的地理底图上按时间回看战役。内置俄乌战争示意沙盘与 1815 年百日王朝历史回放。点击顶栏「战役库」切换战役，或将自己的 JSON / .campaign 文件拖入导入区。无需登录。

![战役库](docs/screenshots/library.png)

[滑铁卢历史回放](docs/screenshots/waterloo.png) · [手机回放](docs/screenshots/mobile-reader.png) · [战役格式和本机存档](#campaign-format)

> **数据声明（先读这一段）**
> 控制区轮廓、示意兵力、箭头、兵力归因始终是**演示用示意数据**。新增的主战坦克型号数量、部队人员/装备数与番号牌位置是**依据公开资料与公开编制模板做出的估算**，不是任何部队的真实在编数、战损清单或实时阵地。地图上的军队番号锚点是刻意选择的**后方示意锚点**，不来自、也不提供前沿或实时位置。
> **数据同步**默认提供本地模拟增量，也可以配置用户提供的 JSON 源。未内置真实战场数据流。切换战役时暂停同步。导入的战役独立存储，不会覆盖东欧内置基线。
> 节点日期、阶段名称与事件背景参考公开报道整理；2026 年部分内容（尤其 11–12 月）仍在变化，请以最新原始来源为准。页面标注数据为示意值。

![桌面沙盘](docs/screenshots/board.png)

## 2.2 · 战役全图、城市沙盘与事件近景

| 城市沙盘 | 时间范围 | 节点 | 读图重点 |
| --- | --- | ---: | --- |
| [马里乌波尔](https://xuanmaxpro.github.io/eastern-front-sandbox/#azovstal) | 2022.03.02 至 05.20 | 10 | 从围城到钢铁厂围困，两座钢厂与平民撤离 |
| [基辅](https://xuanmaxpro.github.io/eastern-front-sandbox/#kyiv) | 2022.02.24 至 04.02 | 7 | 首都与西北近郊、布查和伊尔平的不同时间线 |
| [巴赫穆特](https://xuanmaxpro.github.io/eastern-front-sandbox/#bakhmut) | 2022.12.20 至 2023.05.21 | 7 | 索列达尔、河岸分界、市区与西部近郊 |
| [阿夫杰耶夫卡](https://xuanmaxpro.github.io/eastern-front-sandbox/#avdiivka) | 2023.10.13 至 2024.02.18 | 7 | 焦化厂、城区、局部后撤与全城撤军 |

![巴赫穆特城市沙盘](docs/screenshots/bakhmut.png)

[基辅与第聂伯河](docs/screenshots/kyiv.png) · [阿夫杰耶夫卡焦化厂](docs/screenshots/avdiivka.png) · [亚速钢铁厂](docs/screenshots/azovstal.png)

1. **战役全图** 把目标城市或亚速钢铁厂移到地图中央，看到「继续放大进入」后向上滚动。也可点击「城市沙盘」，在顶部下拉框切换城市。支持搜索两种译名「阿夫杰耶夫卡」和「阿夫迪夫卡」。
2. **城市沙盘** 主时间轴会暂停。滚轮进入时若主图日期处在城市回放区间，选取截至当天最近的一个记录。其他日期从第一帧开始，直接对准亚速钢铁厂放大则优先显示厂区章节。底部可以拖动、逐帧切换或选择 0.5–4 倍播放。关闭镜头跟随可固定同一视角对照。节点等时播放，日期间隔不按真实时长折算。
3. **事件近景** 点击地名或右侧地点按钮查看本地点的关联节点。也可对准标记继续放大。持续缩小、按 Esc 或点「返回沙盘」可回到原主地图。窄屏可横向滑动日期栏。

光圈是事件标记，不表示战线、射程或占领范围。不同报告间有分歧时保留归属说明。四个案例选取公开材料可支持的时点，不推测逐日进度。各阶段的来源与镜头参数见[新增三城](src/history/scenes.ts)及[马里乌波尔](src/history/chapters.ts)。

### 导入自定义三级地图

下载 [雾河城虚构示例](public/city-template.json) 后，在「战役库」导入 JSON，也可以在战役库内直接下载「三级地图模板」。打开导入战役后使用「城市沙盘」下拉框，或对准对应城市滚轮放大。可导出为 .campaign 后再次导入。

- 在 campaign-sandbox-v2 顶层增加可选的 `cities` 数组。最多 24 座城市，各含 `name`、`center: [经度, 纬度]`、独立的 `snapshots` 与可选的 `geography`。每城 1–60 帧，按日期升序排列，沿用主战役阵营、阶段和事件格式。整个清单仍受 3 MB 限制。
- `geography` 可带最多 5,000 个地物，每项提供 `kind` 和 `points`。街道 `street` 至少两点，建筑 `building`、绿地 `park` 和水面 `water` 至少三点，自动闭合。自定义建筑采用 16 米示意高度。底图为全球概览，自定义地物由战役包提供，不自动下载当地街道或三维高程。
- 城市阶段里的 `zones`、`frontLine`、`strongpoints` 和带坐标的 `units` 随时间切换。每帧的首个地点决定镜头中心。没有独立城市的旧包按地点名称归集出现过的阶段，最多显示 60 个不同地点。只有原包提供的材料会显示在近景里。

### 历史底图

[基辅](public/geo/kyiv-2022.geojson)、[巴赫穆特](public/geo/bakhmut-2022.geojson)、[阿夫杰耶夫卡](public/geo/avdiivka-2022.geojson) 与马里乌波尔的处理后地理数据均按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供，© [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)。统一采用 [Geofabrik 乌克兰 2022 年 1 月快照](https://download.geofabrik.de/europe/ukraine/index.html)，包含简化路网与部分大型建筑，历史战损未复原。

### 亚速钢铁厂围困与地形视角

**[打开亚速钢铁厂围困专题](https://xuanmaxpro.github.io/eastern-front-sandbox/#azovstal)**　·　[两座钢厂位置](docs/screenshots/mariupol.png)　·　[手机画面](docs/screenshots/city-mobile.png)　·　[地形视角示例](docs/screenshots/mountains.png)

点击「城市沙盘」，或按 Ctrl / ⌘ + K 搜索「亚速营」「亚速钢铁厂」「马里乌波尔」。回放从 2022 年 3 月 2 日到 5 月 20 日。先选择 4 月 13 日比较两座钢厂，再向右逐章查看围困、轰炸、封锁、交火争议、平民撤离与守军放下武器的记录。可自动播放，也可用左右方向键切章。切换「全城」与「钢铁厂」只移动相机，复位按钮回到当前章节的镜头。

![城市战史](docs/screenshots/azovstal.png)

金色边界标出相关工业用地。图中街道和厂房来自战前地图，楼高分两档示意，不代表战时损毁情况。该专题独立于演练流。各章附报道和调查链接，5 月初俄军是否进入厂区的不同说法并列呈现。详见[章节与来源](src/history/chapters.ts)。

- [城市底图 GeoJSON](public/geo/mariupol-2022.geojson) 在 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 下提供。© [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)。使用 [Geofabrik 乌克兰历史存档](https://download.geofabrik.de/europe/ukraine/index.html) 2022 年 1 月快照，裁剪并简化道路、铁路、绿地、工业用地、水系和大型建筑，包含 6,837 段道路及 2,127 个大型建筑轮廓。
- [区域地名](public/geo/towns.json) 依据 [GeoNames](https://www.geonames.org/) 乌克兰地名库筛选，使用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。优先使用简体中文名称，缺少中文名时采用拉丁字母。放大地图并开启「城镇与路网」可分级查看。
- 主地图的「地形视角」可直接切换到喀尔巴阡山或第聂伯河，支持 0–65° 俯仰和 1–4 倍高程显示。1 倍保持原始起伏，放大仅用于观察。城市专题独立使用 2 倍高程，可开关建筑。

## 回看和对比

- 点击顶部放大镜或按 `Ctrl + K`（Mac 可用 `⌘ + K`），输入日期、地名或事件关键词。留空时按年份浏览 20 个节点。按 `↓` 选取结果，按 `Enter` 打开。
- 点击阶段标题下的「节点对比」，选择基准和对照阶段，也可交换两者。变化量按原始数值相减后取一位小数。损耗率之差以百分点表示。「未列入节点」仅表示该项没有出现在所选快照里。
- 点击右侧累计损耗曲线或底部圆点跳转。时间轴按节点等距排列，节点之间的连续日期和数值使用插值。阶段、据点、事件使用最近的节点。对比仅使用原始快照。
- 按 `F` 或点「专注视图」展开地图，按 `Esc` 逐层退出。缩放、拖动后，地名和番号牌会依据可见空间避让。空间不足时部分标签暂时隐藏，放大或平移可再次查看。点击菱形仍可查看据点资料。
- [节点搜索](docs/screenshots/search.png) · [对比表](docs/screenshots/compare.png) · [专注视图](docs/screenshots/focus.png) · [手机布局](docs/screenshots/mobile.png)

下面保留早期版本的功能截图，界面以本次构建为准。

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/12-formation-card.png" alt="点击番号牌打开部队详情面板" /></td>
    <td width="50%"><img src="docs/screenshots/15-live-sync.png" alt="实时同步中心：本地演练流与增量日志" /></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/13-terrain-3d-overview.png" alt="3D 地形与山体阴影" /></td>
    <td width="50%"><img src="docs/screenshots/16-campaign-preview.png" alt="战役工坊：上传战役信息并生成沙盘预览" /></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/14-terrain-3d-carpathians.png" alt="喀尔巴阡山区：本地 DEM 地形近景" /></td>
    <td width="50%"><img src="docs/screenshots/08-mobile-375.png" alt="375px 手机端：地图全屏 + 底部抽屉" /></td>
  </tr>
</table>

其余截图在 [docs/screenshots](docs/screenshots)：首次进入操作引导、装备估算口径与来源、据点卡片、阶段档案、手机底部抽屉、手机番号详情等。

---

## GitHub Pages 发布

`main` 分支保存源代码，GitHub Pages 从 `gh-pages` 分支的根目录发布。新版包含大体积离线影像，完整构建用于本地服务。只推送 `main` 不会更新线上页面。

## 快速开始

Windows 下，当前目录已安装依赖并包含构建结果时，可双击 **启动沙盘.cmd** 在浏览器预览。关闭命令窗口即可停止。修改源码后请先重新构建，开发时可直接使用下方的开发服务。

环境：Node.js ≥ 22（本项目在 Node 24.17 / npm 12 下开发与验证），现代浏览器（Chrome / Edge / Firefox / Safari，需支持 WebGL 与 Canvas 2D）。

```bash
npm ci
npm run dev        # Vite 开发服务，默认 http://127.0.0.1:5173

npm run build      # 类型检查 + 生产构建，产物在 dist/
npm run preview    # 预览生产构建，默认 http://127.0.0.1:4173
```

- **默认运行不需要后端、API key、地图服务账号**；运行期不自动向任何外部主机发请求。
- 首次进入时在阶段卡片内提供简短引导，地图可直接操作。点击右上角「操作指南」可阅读详细说明。
- 从顶栏「战役库」进入战役管理。东欧地图右上角可以切换地形晕渲与平面底图。左侧可单独开启 3D 地形、城镇与路网、铁路与枢纽、军队番号。
- 为了给默认开启的「军队番号」让出地图空间，「部队部署」集群数字标签现在**默认关闭**，需要时可一键打开；其余原有默认值保持。
- `3D 地形` 默认关闭（随视口和缩放按需加载瓦片）。开启后镜头倾斜到 42°、视图按地形起伏拉伸，可右键拖拽调整俯仰/方位；关闭即恢复正俯视。

### 数据与底图脚本

```bash
npm run geo:prepare          # Natural Earth 50m 国家/河流/湖泊/行政边界 → 50m 区域底图
npm run data:generate        # 生成 20 节点 snapshots / strongpoints / maneuvers（会覆盖 src/data/*.json）
npm run data:all             # 以上两步一起执行

npm run geo:infrastructure   # Natural Earth 1:10m 公路 / 铁路 / 机场 / 港口 → public/geo/*-region.geojson
npm run geo:detail           # 扩展高程瓦片与五幅晕渲底图，独立于基础层
# 以下仅重建地理数据时需要。原始文件分别取自 Geofabrik 和 GeoNames
# python -m pip install osmium shapely opencc-python-reimplemented
python scripts/extract-city.py artifacts/ukraine-220101.osm.pbf
python scripts/extract-city.py artifacts/ukraine-220101.osm.pbf kyiv
python scripts/extract-city.py artifacts/ukraine-220101.osm.pbf bakhmut
python scripts/extract-city.py artifacts/ukraine-220101.osm.pbf avdiivka
python scripts/city-waters.py artifacts/ukraine-220101.osm.pbf
python scripts/detail-places.py artifacts/UA.zip
npm run terrain:prepare      # 下载 z4–z6 Terrarium DEM → public/geo/dem/（约 8.2 MB，有缓存则跳过）
```

> `geo:infrastructure` 需要 1:10m 原始归档解压在 `.research/natural-earth/unzipped/`（默认目录，也可设置 `NE_RAW_DIR`）；本仓库已提交处理后的结果，日常运行不需要原始归档。`data:generate` 会覆盖 `snapshots.json` 等生成文件；若手工替换 JSON 后长期维护，请不要再运行生成器或同步修改脚本。

### 自动化验收

```bash
npm run test:e2e
```

`tests/acceptance.mjs` 使用 Playwright Core 驱动本机已安装的 Edge / Chrome（默认自动尝试 Windows / macOS / Linux 常见路径；也可 `BROWSER_PATH=...` 指定），访问 `BASE_URL`（默认 `http://127.0.0.1:4173`）。需要先启动生产预览：

```bash
# 终端 A
npm run build
npm run preview -- --port 4173
# 终端 B
npm run test:cities
npm run test:terrain
npm run test:e2e
```

当前包含 **34 组验收场景与数据不变量检查**，覆盖：原有时间轴/播放/变速/滑块与图表/排序/弹窗/地图/响应式/防回归；装备型号合计与节点切换；3D DEM、山体阴影、路网/铁路/机场港口与番号层开关；番号档案内容与关闭；本地演练流自动+手动增量、暂停、重置；远程 feed 的轮询、If-None-Match/304、去重、断开与重置；战役工坊的错误定位、示例生成、阶段切换；运行期零外部 HTTP(S) 请求与无 `console.error` / `pageerror`。

新增验收覆盖搜索、节点对比、趋势图跳转、专注视图、窗口尺寸变化，以及模拟 WebGL 失败后恢复。截图输出在 `test-results/acceptance/`。

---

## 一、本轮需求与实现对照

| 要求 | 实现 | 需要了解的边界 |
| --- | --- | --- |
| 实时数据同步与动态更新，让沙盘元素反映最新变化 | 新增「实时同步中心」：本地演练流 + 可配置远程 JSON feed；增量同步到装备型号卡、8 个集群卡、10 个番号档案与地图番号牌状态；顶栏状态、日志、同步时间、轮询次数可审计 | “最新状态”默认指**演练流状态**；真实实时状态必须由你提供并核实 feed。基础战线/节点日期不会被该 feed 改写 |
| 兵力数据体系精细化：具体坦克型号、对应数量、详细参数，优先公开渠道，无公开数据时合理估算 | 新增**主战坦克型号卡**：乌方 4 个、俄方 4 个示意集群，按 T-64/T-72/T-80/Leopard 1/Leopard 2/M1A1/Challenger 等型号拆分，另有 5 类其他装备；8 张集群卡均带坦克总数与型号行；10 份番号档案有型号、数量、人员规模、来源与置信度 | 型号数量是**以公开存量、交付记录与 Oryx 损失为依据的演示估算**；Oryx 视觉确认损失与真实损失不同，见第二节 |
| 地图：3D 地形、完整还原真实地形 | 使用本地 Terrarium DEM（Mapzen / AWS Open Data Terrain Tiles；SRTM 等公开高程源）提供真实高程网格：MapLibre terrain 网格 + hillshade 山体阴影 + 天空/雾 + 倾斜视角 | 区域覆盖至 z8，城市专题至 z12、256px Terrarium 瓦片；不是 LiDAR/全分辨率地形，地形开启时有明显真实起伏，但本系统不是测量级 GIS |
| 地图：重点城镇、公路网等基础设施 | 1:10m 城镇名（中景开始显示）；主干/次干/局部公路；铁路（虚线）；机场与港口点及 IATA/港口标签；可按“城镇与路网 / 铁路与枢纽”分别开关 | Natural Earth 1:10m 是概略公开数据，个别道路/机场/港口覆盖有限，没有实时通行或战损状态 |
| 地图直接标注军队番号，点击弹出完整详情 | 10 个公开番号示例牌（乌方 5 个旅/营 + 俄方 5 个师）；点击弹出完整 `formation-card`：番号/军衔式层级符号、上级、人员估算、战备、坦克型号数量、其他装备、活动线索、来源链接、置信度与数据边界 | 番号是代表性示例，并非完整战斗序列；**地图锚点是后方示意位置**，不代表当前驻地或阵地；装备数量为估算 |
| 导入与回放 | 打开 JSON 或 .campaign 包后进入独立地理地图，支持多阵营、阶段播放、图层开关、进度保存和导出 | 东欧定制面板与同步器仅供东欧内置战役使用 |

### 本轮新增/明确说明（避免误读）

2. **装备数据**：原有“示意兵力（万人）”与新增“在编可用坦克/装备数量（辆）”是两套相连但不同的演示口径；主战坦克数由当前剩余兵力 × 分阶段装甲密度 × 型号份额 × 集群权重推算，详细公式见第三节。它们**不应当被用于真实部队实力计算**。
3. **实时同步**：本次交付的是可运行、可验收的**同步机制**与**演练数据流**。没有内置任何真实军队的实时部署、装备或战损数据源；远程源需要你提供 URL 并对来源、许可、CORS 与真实性负责。
4. **3D 地形**：具备真正的 DEM 高程数据与地形网格渲染，不是只做 CSS 伪 3D 阴影；但属于演示级离线地形。

---

## 二、原有功能（仍保留并通过回归）

### 时间轴与播放

- 20 个节点等距排布、真实日期按毫秒在节点间插值；滑块连续拖动、20 个刻度点击、`← / →`、`Space`、播放速度 `0.5× / 1× / 2× / 4×`、末尾自动停止；末尾再次播放从起点重播。
- 顶部/底部 UI 展示当前日期、阶段名、节点序号；目标状态（日期、阶段、事件、据点徽标）即点即新，几何/数字/图表活光标由**唯一 rAF 循环**的 `displayCursor` 平滑追赶（τ=0.09s），可随时被下一步操作打断。SVG 趋势图按唯一节点序号绘制，指示点随展示光标插值移动。
- 首次引导、阶段事件弹窗、阶段档案、据点卡片与 Esc 逐层关闭（弹窗 → 侧栏/底部抽屉 → 据点/番号卡片 → 专注视图）均保留。

### 原五个基础图层与数据

- 控制区 5 个固定槽位（各 84 个重采样点 + 闭合点）、68 点接触线逐点补间；`GeoJSONSource.setData` 更新，不重建 layer/source。
- 关键据点（17 个档案）、阶段事件（40 条）、示意性攻防箭头（20 组、61 支）、8 个对称集群（4+4）及其投入/剩余/损耗/损耗率联动的指标、趋势图、单位排序与折叠均保留；节点与事件文本、控制线仍为示意数据。
- 原五层：控制区 / 接触线 / 关键据点 / 部队部署 / 攻防箭头；新增四个增强图层，共 9 个图层开关。默认开启 7 个（3D 地形与部队部署默认关闭）。
- 宽度从 1200 像素起默认显示三栏，768–1199 像素使用抽屉侧栏。手机布局将兵力和事件放入底部抽屉。

---

## 三、装备数据体系（型号、数量、口径与来源）

### 1. 新版装备面板

右侧面板在「兵力对比」下新增 **ARMOUR LEDGER · 公开资料估算 / 主战坦克型号**（`src/components/EquipmentBreakdown.tsx`）：

- 双方分别显示`在编可用主战坦克数`与按型号拆分的数量（已按数量降序排列，带相对份额条）。
- 乌方在编可用 ≥800 辆量级、俄方约 1,200 辆量级（示例：2025-11-30 节点 **乌 793 / 俄 1,251，共 2,044 辆估算**；随着时间轴前后移动，数量与型号份额同步补间）。
- 2025-11-30 节点示例：乌方约 800 辆（T-64 约 300、T-72 约 190、Leopard 1A5、Leopard 2、M1A1 SA/AIM、Challenger 2/PT-91/M-84/M-55S 等），俄方约 1,250 辆（T-72B3/B3M 约 525、T-80BV/U/BVM 约 375、T-90A/M/S 约 138、T-62M/MV 及 T-54/55 翻新约 113 等）。**这些是模型输出估算值，不是逐辆可核验统计。**
- 5 类其他装备：步兵战车、装甲输送车、身管火炮、多管火箭炮、防空系统。
- 每个集群卡（`UnitList`）新增 **主战坦克 {N} 辆** 与主要型号×数量行，和上方型号卡合计一致（四舍五入后同源同帧）。
- 展开「口径 · 损失 · 来源」可查看：方法说明、Oryx 公开视觉确认损失、来源链接列表与免责声明。

### 2. 方法（可解释、可替换）

实现位于 [`src/data/equipment.ts`](src/data/equipment.ts)：

1. **总量**：`在编可用坦克数 = 当前展示光标的示意剩余兵力（万人） × 阶段装甲密度（每万人）`。乌方阶段系数约 10.6→12.2，俄方约 17.8→19.0，均为演示系数，用于近似公开活跃存量在战区/集群中的份额。
2. **型号构成**：按 5 个阶段（2022 Q1 / 2022 夏秋 / 2023–24.2 / 2024 秋–2025 / 2026）给出乌方 8 个、俄方 6 个型号组份额；例如乌方 T-64 从约 56% 降至 34%、西方型号逐步出现；俄方 T-90 份额从 6% 升至 13%。
3. **集群分配**：每个型号在各集群之间有固定权重（乌 4 / 俄 4 个集群），并以最大余数法保证各型号合计与总数精确对齐。密度、份额在相邻快照间线性插值，数量随 `displayCursor` 连续变化。
4. **其他装备**：按每万名剩余兵力的类别系数（乌：IFV 28 / APC 25 / 火炮 21 / MLRS 7.5 / AD 6；俄：52 / 40 / 41 / 15 / 11.5）估算并分配到集群。
5. **实时增量**：`equipmentAtCursor(cursor, deltas)` 在基础估算之上叠加演练/远程 feed 的型号或类别增量（下限 0），因此装备卡、集群卡、汇总数同时变化。

> 这套方法优先使用能公开核对的**范围和比例**，避免伪造“逐旅逐辆精确数”。真实的部队在编数、战损、修复与拨补不在公开领域的可核实范围内，因此所有单位级/型号级数量均标注为估算，并给出置信度与来源链接。

### 3. 公开损失参考（Oryx，视觉确认）

Oryx 页面读取于 **2026-12-24**，其页面显示双方坦克视觉确认损失合计（有照片/视频证据的摧毁、损坏、遗弃或被缴获，实际损失更高）：

| 方 | 主战坦克合计（Oryx 页面总数） | 主要型号条目（按清单家族归并，供量级参考） |
| --- | --- | --- |
| 俄罗斯 | **4,466** | T-72 家族 1,481；T-80 家族 1,314；T-90 家族 218；T-62 家族 348；T-64 104；T-54/55 30；未分类/其他 971 |
| 乌克兰 | **1,480** | T-64 家族 711；T-72 家族 436；T-80 家族 100；Leopard 1A5 39；Leopard 2/Strv 122 50；M1A1 25；Challenger 2/PT-91/M-84/M-55S 24；未分类/其他 110 |

注意：Oryx 的型号条目在读取时按清单汇总得到，**与页面合计/实际损失可能存在归类差异**；它也只是视觉确认的下限，不是真实战损。我们仅在信息面板中作为公开参考展示，不将其混入示意兵力公式。

### 4. 公开来源与基线

| 来源 | 用途 | 链接 |
| --- | --- | --- |
| IISS · The Military Balance 2025 | 军力与装备存量基线（付费数据库；仅使用公开摘要范围） | <https://www.iiss.org/publications/the-military-balance/2025/the-military-balance-2025> |
| 日本防卫省 · 令和7年版防卫白皮书（引 MB 2025） | 俄军现役坦克约 2,730 辆（含库存约 5,630 辆） | <https://www.mod.go.jp/j/press/wp/wp2025/pdf/R07010305.pdf> |
| Oryx · Attack On Europe | 俄方视觉确认装备损失与型号分布 | <https://www.oryxspioenkop.com/2022/02/attack-on-europe-documenting-equipment.html> |
| Oryx · Ukrainian Equipment Losses | 乌方视觉确认装备损失与型号分布 | <https://www.oryxspioenkop.com/2022/02/attack-on-europe-documenting-ukrainian.html> |
| Janes · Russia regenerates its tank force（2025-10-16） | T-90M、T-80BVM、T-72B3 构成俄军现代化主力；约 20 个单位使用 T-90M | <https://www.janes.com/defence-intelligence-insights/defence-and-national-security-analysis/russia-regenerates-tank-force> |
| IFRI · Le char de combat dans la guerre en Ukraine（2025-11） | 用 Oryx 数据交叉参考：至 2025-08 中旬俄/乌坦克损失约 4,084 / 1,246 | <https://www.ifri.org/sites/default/files/2025-11/ifri_peria-peigne_char_combat_2025.pdf> |
| 英国政府（2023-02） | 向乌提供 14 辆 Challenger 2 的公开说明 | <https://www.gov.uk/government/news/ukraine-to-receive-multi-million-pound-capability-boost-from-international-fund> |
| 澳大利亚国防部（2025-07-19） | 向乌提供 49 辆 M1A1 并已交付首批的公开说明 | <https://www.minister.defence.gov.au/media-releases/2025-07-19/m1a1-abrams-tanks-delivered-ukraine> |

其余装备/番号来源（如 47.army 招募页、乌克兰陆军招募页、Defence24、Defence Industry Europe、RAND RR-A2563、GlobalSecurity、Wikipedia 等）记录在各番号档案的 `sources` 数组中，随卡片直接可点击。

> 注：部分网站对自动抓取返回 403 或需商业订阅，本项目只使用公开摘要/链接，不绕过付费墙。IISS 等来源的细节以原出版物为准。

---

## 四、公开番号示例与详情面板

数据位于 [`src/data/formations.ts`](src/data/formations.ts)；10 个示例：

| 番号 | 级别 | 军种/方向 | 坦克型号（估算数量） | 人员估计 | 置信度 |
| --- | --- | --- | --- | --- | --- |
| 第1独立坦克旅（UA） | 旅 X | 装甲兵 | T-64BV/BVK 72、T-64BM Bulat 6 | 约 2,300–2,800 | 中低 |
| 第47独立机械化旅「马古拉」（UA） | 旅 X | 机械化步兵 | M1A1 SA 28、Leopard 2A6 6、M-55S 8 | 约 2,000–2,600 | 中低 |
| 第82独立空中突击旅（UA） | 旅 X | 空中突击 | Challenger 2 12、T-64BV 4 | 约 2,000–2,500 | 低 |
| 第128独立山地突击旅（UA） | 旅 X | 山地突击 | T-64BV 20、T-72EA 8 | 约 1,800–2,300 | 中低 |
| 第425独立突击营「斯卡拉」（UA） | 营 II | 突击/新装训练 | M1A1 AIM SA（澳援）29（营级理论上限约 31） | 约 800–1,500 | 低 |
| 近卫第90坦克师（RU） | 师 XX | 坦克兵 | T-72B3 160、T-72B3M 75、T-90M 20、T-72B/BA 20 | 约 9,000–12,000 | 中低 |
| 近卫第4坦克师（RU） | 师 XX | 坦克兵 | T-80BVM 92、T-80BV/U 66、T-72B3 22 | 约 7,000–9,000 | 低 |
| 近卫第47坦克师（RU） | 师 XX | 坦克兵 | T-80BVM 70、T-90M 28、T-72B3 32 | 约 6,000–8,000 | 低 |
| 近卫第2摩托化步兵师（RU） | 师 XX | 摩托化步兵 | T-72B3/B3M 58、T-90A/M 22 | 约 8,000–10,000 | 低 |
| 近卫第150摩托化步兵师（RU） | 师 XX | 摩托化步兵 | T-72B3/B3M 62、T-90A 14、T-80BVM 8 | 约 7,000–9,000 | 低 |

- **锚点**：每枚番号牌有一个 `anchor` 经纬度与 `anchorLabel` 说明（多为“后方地域 · 示意锚点”），是人为选在地图空白区域的后方占位，**不代表部队当前驻地或前沿坐标**；在桌面/平板/手机三档视口下经过标签碰撞优化；手机上若仍拥挤会做轻度像素错位（不改变数据锚点）。宽度最靠西的第128旅在手机首屏之外，可平移地图查看。
- **交互**：点击番号牌 → `formation-card` 完整档案（层级符号、名称、军种、上级、人员规模估计及依据、当前战备状态、置信度、主战坦克型号/数量/说明、其他装备、活动线索、来源链接、更新日期）；自动地图平移避免被卡片遮挡；`Esc` 或关闭按钮收起并归还焦点。Esc 顺序：弹窗 → 据点卡 → 番号卡 → 抽屉。
- **数据更新**：实时流的 `formationUpdates` 可以更新某番号的 `readiness` 与 `liveNote`，卡片与地图番号牌上的金色脉冲点同步刷新；基础档案仍来自静态公开资料估算。
- **来源示例**：第128旅的旅方招募页面列出 T-64BV/T-72、2S1/2S3、BM-21；第47旅招募页与 Defence24/Defence Industry Europe 等列出 M-55S → Leopard 2A6 → M1A1 SA、Challenger 2 等；俄第90坦克师有 GlobalSecurity、Defence24 与 Janes 的公开分析。所有 10 份档案至少附 2–3 条来源，链接随卡片提供；部分媒体为交战方或非权威汇编，已在 `note` 标注局限性。

> 这份表是**示例性代表单位**的估算摘要：真实各师/旅的兵力、装备完好率、型号批次和部署在公开领域都不可精确获知；请勿用于真实军事判断。番号层可与「部队部署」层同时开启；默认只显示前者以避免拥挤。

---

## 五、地图升级：地形、城镇与基础设施

### 1. 3D 地形（离线 DEM）

- `scripts/prepare-terrain.mjs` 下载 **Mapzen / AWS Open Data Terrain Tiles** 的 Terrarium PNG：z4–z6，覆盖 `[8°E,36°N] – [64°E,64°N]`，共 **138 片、约 8.2 MB**，存放于 [`public/geo/dem/`](public/geo/dem)。高程来自 SRTM、GMTED2010、ETOPO1 等公开源（详见 [Terrain Tiles 注册页](https://registry.opendata.aws/terrain-tiles/)）。
- `npm run geo:detail` 追加 1,380 张瓦片。区域重点范围加入 z7、z8，四城沙盘独立载入 z10–z12。基础范围见 `public/geo/dem/manifest.json`，扩展范围见 [detailRanges.json](src/map/detailRanges.json)。新增三座城市范围见 [cityRanges.json](src/map/cityRanges.json)。共 1,518 张，约 66.3 MB，按视口请求。区域扩展瓦片取整到米，城市专题保留原始编码精度。
- 主地图使用独立的高程与阴影数据源。开启 3D 后初始俯仰为 42°，高程放大 1.6 倍。右键拖拽可调整视角。关闭后恢复俯视。
- `sandbox-dem://` 协议在覆盖范围外使用 0 米平瓦片。更高缩放级别复用最高可用的瓦片，不会产生新的高程细节。

### 2. 城镇

- 新增 1,523 个区域地名，从 z6.3 开始按缩放分级显示，优先保留原有重点标注。

- 在原有 29 个基础地名之外新增 15 个次级城镇 DOM 标签（赫梅利尼茨基、罗夫诺、捷尔诺波尔、伊万诺-弗兰科夫斯克、克列缅丘格、卢茨克、克拉马托尔斯克、尼科波尔、利西昌斯克、别尔江斯克、乌曼、科罗斯坚、科诺托普、德罗霍贝奇、伊斯梅尔；位于 [`src/map/baseLabels.ts`](src/map/baseLabels.ts)），数据来自 Natural Earth 1:10m populated places 的坐标并手工配中文名；这些标签只在放大到中/近景且「城镇与路网」开启时显示。
- 重点城市（基辅、哈尔科夫、第聂伯罗、敖德萨、利沃夫、马里乌波尔等）及据点状态仍由原有点位/据点层显示，随节点动态变化。中景下与原据点标签做过避开；没有把次级城镇误标为关键据点。

### 3. 公路 / 铁路 / 机场 / 港口

`scripts/prepare-infrastructure.mjs` 从 Natural Earth 1:10m 原始数据裁剪（[roads/railroads/airports/ports 归档](https://naciscdn.org/naturalearth/10m/cultural/)）并生成：

| 文件（`public/geo/`） | 内容 | 源 / 说明 |
| --- | --- | --- |
| `roads-region.geojson` | 446 条主干/次干/局部公路（LineString，带 `class`） | NE 1:10m `ne_10m_roads`，只保留 Major/Secondary/Road；局部道路按 1/4 抽样 |
| `railways-region.geojson` | 2,657 条铁路段（LineString，带 `class/electric/multiTrack`） | NE 1:10m `ne_10m_railroads` |
| `infrastructure-region.geojson` | 26 个点：17 个机场 + 11 个港口（带名称、中文名、IATA/类别） | NE 1:10m `ne_10m_airports` / `ne_10m_ports` |
| `ne_10m_*` 原始归档 | 处理时下载缓存于 `.research/natural-earth/`（已 gitignore，不随仓库分发） | `.research` 可删，不影响运行；重跑脚本需重新下载 |

- 地图图层：`roads-local/secondary/major`（分级透明线）、`railways-line`（虚线）、`infra-airports/ports`（圆点+halo；最小可见缩放 5.05）；DOM 标签中新增 11 个机场 IATA + 5 个港口标签（放大到中/近景显示）。
- 开关：**城镇与路网** → 公路 + 次级城镇；**铁路与枢纽** → 铁路 + 机场/港口（圆点与标签）。关闭路网不影响枢纽层，反之亦然。
- 所有基础地理数据都来自 Natural Earth 公共领域数据集；仅作地理参照，不表示补给能力、通行状态或实际基础设施运行情况。

---

## 六、实时同步中心（本地演练流 + 远程 JSON feed）

打开顶栏「实时同步」图标按钮进入 `LiveSyncModal`。

### 本地演练流（默认模式）

- 内置 `DEMO_LIVE_FEED`（`src/data/liveFeed.ts`）：**4 条演练增量**，仅在点击「开始实时演练」后应用；每 8 秒自动应用一条，首条 0.9 秒后开始。可「暂停演练」「应用下一条」「重置演练」。
- 示例内容（全部是演练脚本，不是真实事件）：
  1. 乌方装备补充：乌东部集群 T-64 +4、T-72 +2；乌北部集群 T-64 +2；第1坦克旅战备改「前沿警戒」。
  2. 俄方装备轮换：俄东部 T-72 +3、俄南部 T-80 +2、俄预备 T-90 +1；第4坦克师战备改「前沿警戒」。
  3. 火力/反炮兵：乌东部/南部与俄东部身管火炮分别 +3/+2/+4（不改变坦克数量）。
  4. 战备校准：第47机械化旅 →「整补轮换」；第90坦克师 →「高强度交战」；乌东部 M1A1 +1。
- 自动演练在应用完第 4 条后自动停止，状态改「演练完成」；「重置演练」清除全部装备与战备增量并恢复基线。
- **同步范围**：装备型号卡/5 类装备、8 个集群卡（`UnitList` 的坦克行）、10 个番号档案（`FormationCard`）与地图番号牌（金色脉冲点/`aria-label` 战备文本）、顶栏实时按钮与状态、同步日志、增量计数。**基础 20 节点时间轴、控制区几何、事件文案不受 feed 改写**。
- 实时应用是幂等的按 `update.id` 去重；装备增量 `Math.max(0, count + delta)` 防止负值。

### 远程 JSON feed

- 在「远程 JSON 源」标签填写**同源相对路径**（如 `/api/live-feed.json`）或 http(s) URL，点击「连接远程源」。引擎立即 GET，之后按 `intervalMs` 轮询（最小 2 秒）；`If-None-Match` 携带上一次 ETag/版本；**304 不重复应用**；轮询计数、HTTP 状态、版本与最近同步时间可审计；失败显示脱敏错误并每 8 秒退避重试（不阻塞 UI）。
- 同源相对地址不会产生外部请求；跨域 URL 需要对方允许 CORS。
- Feed schema 与 `DEMO_LIVE_FEED` 相同（模态内可展开查看示例）：

```json
{
  "schemaVersion": 1,
  "id": "my-feed",
  "title": "自建数据源",
  "sourceLabel": "来源与免责声明",
  "mode": "remote",
  "generatedAt": "2026-12-24T08:00:00Z",
  "intervalMs": 15000,
  "updates": [
    {
      "id": "unique-update-id",
      "title": "更新标题",
      "summary": "更新说明",
      "at": "2026-12-24T08:00:00Z",
      "equipmentDeltas": [
        { "unitId": "ua-east", "modelId": "t64", "delta": 2 }
      ],
      "formationUpdates": [
        { "formationId": "ua-1-tank", "readiness": "前沿警戒" }
      ]
    }
  ]
}
```

- 允许的 `unitId`：`ua-north/ua-east/ua-south/ua-reserve/ru-north/ru-east/ru-south/ru-reserve`；`modelId` 见 `src/data/equipment.ts` 的模型列表；`categoryId` 为 `ifv|apc|artillery|mlrs|airDefense`；`delta` 限制在 ±200 并四舍五入；`updates` 最多 200 条，每条文本/字段长度有限制。外部 JSON 经 `parseLiveFeed` 白名单校验，未校验字段不会写入状态。
- 引擎生命周期在 `useLiveSyncEngine` 中，关闭 / 切换模式 / 卸载即清理定时器和 AbortController。模态中关闭后叠加仍保留（同步是全局数据状态），可通过「重置」或在远程/本地模式再次打开后清除。
- **现实边界**：没有稳定、公开、官方且即时到部队/装备层级的 API；因此没有把任何真实开源的抓取结果伪装为实时数据。要让系统反映现实，需要你提供经核实的 feed（例如自己维护的后台把公开通报归一化后输出），系统不自动爬取或上传数据。前端对 feed 内容不作真实性担保。

---

<a id="campaign-format"></a>

## 七、战役库与工坊

在「战役库」选择「下载多阵营模板」获得可编辑的 v2 示例。旧版 JSON 同样可以直接导入。以下是 v1 的基本结构。

```json
{
  "schema": "campaign-sandbox-v1",
  "title": "战役标题",
  "subtitle": "副标题（可选）",
  "note": "免责声明或说明（可选）",
  "snapshots": [
    {
      "date": "2027-04-10",
      "phase": "D+0 · 阶段名",
      "zones": [
        { "side": "UA", "ring": [[32.25, 46.95], [32.72, 46.98], [32.78, 46.66]] }
      ],
      "frontLine": [[32.85, 47.03], [32.88, 46.86]],
      "strongpoints": [
        { "name": "渡口 A", "side": "CONTESTED", "lon": 32.82, "lat": 46.82, "status": "争夺中" }
      ],
      "units": [
        { "name": "乌方第 1 突击群", "side": "UA", "anchor": [32.46, 46.82], "strength": "约 800 人 · 演示" }
      ],
      "events": [
        { "title": "标题", "summary": "说明（可选）" }
      ]
    }
  ]
}
```

- 限制：文件 ≤ 3 MB；`snapshots` 1–60 个；每阶段 `zones` ≤ 24、`frontLine` ≤ 5000 点、`strongpoints` ≤ 100、`units` ≤ 80、`events` ≤ 30；坐标必须为合法经纬度；校验错误以中文 JSON 路径列出（最多显示 12 条），不会让页面崩溃。
- v2 将 schema 设为 `campaign-sandbox-v2`，增加 `factions` 数组。每个阵营例如 `{"id":"FR","name":"法国","color":"#88c9f2"}`。支持 1 至 12 个阵营，id 以英文字母开头，只使用英文字母、数字、下划线或连字符，最长 24 字符。区域与地点也可使用保留值 `CONTESTED`。日期以 YYYY-MM-DD 开头，按时间升序。地理坐标按经度、纬度排列，纬度限制为 ±85°。
- .campaign 是 ZIP 格式，本版读取根目录的 manifest.json，内容与完整 JSON 战役相同。包内不加载外部脚本、地图或媒体。东欧基础节点导出包含时间、区域、地点、部队摘要与事件，不含装备详情、同步增量及动态箭头。内置战役可随时从战役库恢复。
- 成功导入的包保存在本站的 IndexedDB，进度单独保存在 localStorage。使用相同浏览器重新进入战役库，点击本机收藏即可继续。换浏览器或清理网站数据前先导出备份。禁止持久存储时仅支持临时浏览。
- 1815 年示例根据拿破仑基金会的[百日行程](https://new.napoleon.org/en/young-historians/napodoc/in-the-footsteps-of-napoleon-i/)和[年表](https://www.napoleon.org/en/young-historians/napodoc/timeline-consulate1st-french-empire/)整理。现代边界和地名仅供定位。两幅封面是 AI 生成的艺术插画。
- `npm run geo:atlas` 从 [Mapzen / AWS 高程](https://registry.opendata.aws/terrain-tiles/)生成欧洲地形晕渲，从 Natural Earth 提取地名。底图资源已入库，只有重建时才需补取西欧高程瓦片。

---

## 八、数据模型与替换指南（原有 + 本轮）

### 原有三个 JSON（不变）

`src/data/snapshots.json`（20 节点，严格 Snapshot 结构）、`strongpoints.json`（17 个据点档案）、`maneuvers.json`（20 组示意箭头）。5 个控制区槽位（UA 主体 / RU 主体 / RU 北部突出部 / CONTESTED 主体 / CONTESTED 北部带）、每环 84 点 + 闭合点、接触线 68 点、双方各 4 个集群的约束与替换说明同上一版 README；当前交付未改动这些规则。

- 要替换为真实数据，可继续直接替换这三个 JSON；`controlZones` 保持 5 槽位同序、`frontLine` 点数一致、`units` 8 个 id 稳定（`ua-north/ua-east/ua-south/ua-reserve/ru-north/ru-east/ru-south/ru-reserve`），否则几何补间会回退或装备权重无法匹配。
- 手动替换 JSON 后请勿运行 `npm run data:generate`（会覆盖手写数据）。

### 本轮新增数据文件（TS 模块，可替换/扩展）

| 文件 | 作用 | 替换时注意 |
| --- | --- | --- |
| `src/data/equipment.ts` | 双方坦克型号目录、阶段份额/密度、集群权重、按光标计算装备估算、Oryx 损失参考与来源 | 可替换阶段份额/密度/型号名称；模型 id 在实时 feed 中被引用。修改权重后需保证每行权重和为 1（`allocateWhole` 仍能归一，但份额会变） |
| `src/data/formations.ts` | 10 个公开番号、锚点、人员/装备估算、来源数组 | 新增番号必须提供唯一 `id`、`anchor`、`echelonSymbol`（`X/XX/II/III`）、`tanks`、`sources`；`Formation` 类型见 `src/types.ts`；增删后地图 Marker 自动创建。地图标签密集时需重新检查锚点/标签碰撞 |
| `src/data/liveFeed.ts` | 本地演练流定义、Feed 类型、远程 JSON 白名单校验器 `parseLiveFeed` | 改演练脚本时用唯一 `id` 和合法 `unitId/modelId/categoryId`；远程模式使用相同 schema |
| `src/map/baseLabels.ts` | 61 个 DOM 基础/城镇/机场/港口标签及 `kind/title` | 新标签按 `kind` 获得显示时机；城镇/基础设施标签受图层开关与缩放桶控制 |
| `public/geo/roads-region.geojson` 等 | 生成后的路网/铁路/枢纽/地形瓦片 | 由 `npm run geo:infrastructure` / `terrain:prepare` 生成；直接替换 GeoJSON 时保留 `class/kind` 属性约定 |

### 数据目录结构（本轮新增部分）

```text
public/geo/
├─ ne_50m_*.geojson, countries-region.geojson, rivers-region.geojson, lakes-region.geojson,
│  admin1-region.geojson, ukraine.geojson, graticule.geojson    # 原有 50m 底图
├─ roads-region.geojson / railways-region.geojson / infrastructure-region.geojson
└─ dem/{4,5,6,7,8,10,11,12}/{x}/{y}.png                             # Terrarium DEM

src/data/  equipment.ts, formations.ts, liveFeed.ts                 # 本轮新增
src/components/
├─ EquipmentBreakdown.tsx   # 主战坦克型号与类别卡、口径/损失/来源
├─ FormationCard.tsx        # 番号详情面板
├─ LiveSyncModal.tsx        # 实时同步中心
└─ CampaignModal.tsx        # 战役工坊 + SVG 预览

scripts/ prepare-infrastructure.mjs, prepare-terrain.mjs
src/hooks/useLiveSyncEngine.ts
src/map/terrainProtocol.ts
src/store/useLiveStore.ts
src/utils/liveLabels.ts
```

---

## 九、技术实现要点

- **MapLibre 5.6.2**：DEM 地形、hillshade、自定义 protocol、GeoJSON sources/layers。地图样式中的 source/layer 一次创建，运行期通过 `setData`、`setLayoutProperty`、`setTerrain` 更新；不重建图层。`window.__sandboxMap` 保留为自动化验收用的只读式调试句柄（不参与业务）。
- **3D 交互**：初始化 `pitchWithRotate:true / maxPitch:55`；2D 默认禁用 `dragRotate` 与 `touchPitch`；3D 打开时启用并缓动到 42°，关闭时缓动回 0°；触控缩放/拖拽保持可用；DEM 瓦片通过 `sandbox-dem://` 自定义协议本地读取，范围外生成 0m 占位瓦片，避免 404。
- **实时引擎**：Zustand `useLiveStore` + `useLiveSyncEngine`（单例效果，effect 依赖 `enabled/mode/remoteUrl`）。`applyNextDemo` 逐条推进并记录来源；远程 `fetch` 使用 `cache:'no-store'`、ETag/If-None-Match、AbortController、常规定时器与清理；`parseLiveFeed` 严格白名单校验；`appliedIds` 去重；所有增量按不可变方式合并。
- **装备插值**：`equipmentAtCursor(displayCursor, deltas)` 每次渲染计算并叠加增量；数值采用等宽字体直接显示每一帧的计算结果。增量应用后，右栏滚动位置不重置，便于连续观察。
- **性能与打包**：地图与 React 分包，战役工坊按需加载。时间轴静止时停止播放循环，接触线采用固定亮度。DEM 按视口加载；路网/铁路等本地静态资源合计约 0.6MB。3D 地形最重的一帧仍可正常交互（1440×900 无头 Edge）。
- **可访问性/UX**：番号牌、额外图层开关、实时与战役按钮均为语义 `button`/`role=switch`，有可见焦点/标题/ARIA 标签；新模态沿用焦点陷阱与焦点归还；`prefers-reduced-motion` 下禁用脉冲与过渡动画；弹窗关闭按钮统一在右上角；地图自适应 Declutter 见第五/四节。

---

## 十、已知限制

1. **真实数据边界**：本项目不是实时军事情报系统。只有地形/路网/机场/港口/城镇坐标与公开来源链接属于真实公开数据；所有部队人数、坦克型号数量、损失、战备、番号锚点位置与演练增量均为演示估算或示意，不能用于真实作战、目标选择、战损核验或政策判断。
2. **实时同步数据源**：默认演练流是本地模拟；远程 feed 必须自备并核实。未内置自动抓取真实数据（无稳定的公开逐部队/逐型号实时 API；且抓取、真实性、许可与 CORS 风险需由接入方承担）。同步只覆盖装备与番号战备，不改基础战线/日期/控制线。
3. **装备估算**：Oryx 是视觉确认下限且有滞后与遗漏；不同机构对乌俄“在编可用坦克”的定义差异很大（库存、训练、维修、战区编制）；本模型的系数与份额是演示假设，数字只可作 UI 演示与量级参考。
4. **番号与部署**：10 个番号是公开资料中频繁出现的代表单位，不是完整 OOB；锚点是人为选择的示意后方位置（3D/平移/缩放时按坐标投影），手机端带少量避让像素偏移；不表示当前驻地、行军路线或精确坐标。各单位型号/数量有低置信度估算。
5. **地形** 使用公开高程网格，区域最高 z8、城市专题最高 z12。放大后可查看道路与建筑轮廓，无法反映微地貌。
6. **地表设施**：Natural Earth 1:10m 道路/铁路/机场/港口为概略参考，不是实时路况、设施状态或战场基础设施毁伤数据；城镇/枢纽标签在 3D 斜视和中景可能有次要拥挤。
7. **战役范围**。全球底图使用 Natural Earth 的现代地理数据，晕渲覆盖欧洲部分区域，交互式 3D 仅在东欧内置战役中提供。导入战役逐阶段回放，不自动生成相邻阶段之间的事件或历史边界。未提供多人协作和云端存档。
8. **离线与体积** 构建包包含约 66.3 MB 高程瓦片，四城矢量底图合计约 15.7 MB。自托管时请保留静态目录结构。未实现 Service Worker，在线版首次访问需要联网。
9. **有效期**：公开事件、部队装备与 2026 年 11–12 月态势信息截至 2026-12-24；之后可能过时。IISS 等付费来源只做了公开摘要引用，部分网页对自动化访问返回 403，需要用浏览器核对。
10. **其他**：右键/双指俯仰仅在 3D 模式启用；移动端图层面板较长需滚动；未做真实屏幕阅读器完整 WCAG 审计；`npm audit` 提示来自开发依赖（`shapefile` 等）的传递依赖，未在本次构建路径中被打包/运行（可用 `npm audit` 查看）。

---

## 十一、构建和测试口径

- `npm run build` 先运行 TypeScript 检查，再用 Vite 构建。战役库与通用回放页按需加载。启动生产预览后，运行 `npm run test:library` 验证跨战役切换、文件往返、损坏文件、进度恢复和手机布局。
- `npm run test:e2e` 通过 Playwright 驱动系统浏览器。主流程覆盖 1440×900、1024×768 和 375×812，另检查 1366×768、1200×720、768×1024、320×568 和 844×390 等窗口。手机交互使用浏览器触控模拟。
- 远程 JSON 源通过拦截本地相对路径模拟，覆盖轮询、条件请求、去重和重置。未连接第三方实时数据源。WebGL 测试模拟浏览器拒绝创建上下文和之后恢复。
- 3D 地形、非常小的屏幕或自定义相机姿态下仍可能出现标注拥挤，可关闭番号和部署层，或放大查看。

---

## 十二、License / Attribution 与来源清单

- 代码：可自由用于学习、演示与二次开发。
- **Natural Earth**（公共领域）：50m 国家/行政/河流/湖泊底图；1:10m 公路、铁路、机场、港口、城镇。主站：<https://www.naturalearthdata.com/>；原始 GeoJSON：<https://github.com/nvkelso/natural-earth-vector/tree/master/geojson>；10m 归档：<https://naciscdn.org/naturalearth/10m/cultural/>。
- **Terrain Tiles**（Mapzen/AWS Open Data；源数据 SRTM、GMTED2010、ETOPO1 等）：<https://registry.opendata.aws/terrain-tiles/>。
- **IISS The Military Balance 2025**、**日本防卫省白皮书 2025**、**Oryx**、**Janes**、**IFRI**、英国政府与澳大利亚国防部发布、RAND RR-A2563、Defence24、Defence Industry Europe、GlobalSecurity 等：用于装备/番号公开信息的核对与范围基线；具体引用见装备面板与番号卡片内的 `sources`。
- **MapLibre GL JS、React、Vite、Zustand、lucide-react、JetBrains Mono Variable**：各自 MIT/OFL 许可，详见 `node_modules/*/LICENSE` 与 `package-lock.json`；本项目仅使用 `shapefile`（BSD-3-Clause，开发期解析原始 Natural Earth 归档）。
- **底图边界说明**：Natural Earth 原始数据将克里米亚画在俄罗斯名下；`scripts/prepare-geo.mjs` 为保持制图连续与“乌克兰境内控制区”范围，将该半岛并回乌克兰并作说明。这是底图制作处理，不代表对主权争议或战争任何一方的政治立场。
- **再次声明**：本项目是按公开报道整理的**示意推演演示**，不构成对真实战况、伤亡、目标定位、政治立场或军事行动的专业判断；新增的型号/番号/实时流能力同样遵循这一边界。
