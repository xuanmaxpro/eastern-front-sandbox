# 寰宇沙盘 2.2 · M0 复现记录

2026-12-26，Windows 本地。范围仅限冻结 2.2、运行原测试和建立反例。未执行数据生成、产品修复、迁移、推送或在线发布。

## 版本与恢复点

| 输入 | 核对值 |
| --- | --- |
| main | `349804b853b1bf7f4f39a8c097aee5ff7b1ce6bd`，源码归档 1,690 个文件 |
| 本地 origin/gh-pages | `6b853756dff4474ef3d49c310b01bfc98bff9242`，1,562 个文件、94,530,424 字节（90.15 MiB） |
| 工作区构建 | 1,561 个文件、94,530,424 字节。所有共有文件逐一 SHA-256 相同，工作区少一个零字节的 `public/.nojekyll` |
| package-lock.json | `8db2b7c5532261eb63938586f177f303123a04568429ee2e1e2ef1f4a96a35be` |
| 资源 | 2.2 代码树内的历史数据、地图、图片及模板。DEM 按磁盘统计 1,518 张，z4/5/6/7/8/9/10/11/12 分别为 9/30/99/180/690/0/68/135/307。资源标识以逐文件摘要为准 |
| 测试设备 | Windows 11 家庭中文版 10.0.26300，Ryzen 7 8745H，约 31.3 GiB RAM，ANGLE D3D11 / RTX 4060 Laptop |
| 软件 | Node 24.24.0、npm 12.2.2、Vite 6.3.5、Playwright Core 1.66.1、无头 Edge 159.0.4402.78 |

启动前工作区已有 ` D public/.nojekyll` 和 `?? PLAN.md`，保留了前者及计划原稿。发布分支取自本地 Git 引用，未刷新远端。初次导出时 Windows 的 autocrlf 改写了 16 份发布文本。关闭本次归档命令的自动转换后，总字节数与 Git 对象清单相同。没有更改全局 Git 设置。

**证据路径**以项目根目录为起点。[版本与命令日志](../../artifacts/m0/logs/)、[源码清单](../../artifacts/m0/source.sha256)、[发布清单](../../artifacts/m0/pages.sha256)、[构建清单](../../artifacts/m0/dist.sha256)、[所有原版截图](../../test-results/) 和 [M0 专项证据](../../test-results/m0/) 分开保存。测试输出目录会被下次运行更新，复测前先保留本次证据包。

## 原版验证

| 命令或操作 | 实测 | 证据 |
| --- | --- | --- |
| npm ci | 退出 0，安装 263 个包。npm 12 默认拦下 esbuild 和 sharp 的安装脚本，未放宽配置 | [ci](../../artifacts/m0/logs/ci.txt) |
| npm run typecheck | 退出 0 | [类型检查](../../artifacts/m0/logs/typecheck.txt) |
| npm run build | 退出 0，Vite 转换 1,655 个模块 | [生产构建](../../artifacts/m0/logs/build.txt) |
| 本地构建 4173、发布归档 4174 | 两份首页 HTTP 200，分别验证地图可点击、可拖动和初始日期。四组原版测试只对 4173 执行 | [HTTP](../../artifacts/m0/logs/http.txt) · [发布预览](../../test-results/m0/recheck/pages.json) |
| npm run test:e2e | 退出 0，34 组通过 | [验收](../../artifacts/m0/logs/test-e2e.txt) |
| npm run test:terrain | 退出 0，观察到 4–8、10–12 级请求 | [地形](../../artifacts/m0/logs/test-terrain.txt) |
| npm run test:cities | 退出 0，四城、缩放、城市包导入导出与兼容入口通过 | [城市](../../artifacts/m0/logs/test-cities.txt) |
| npm run test:library | 退出 0，战役切换、导入、导出、进度及旧版示例通过 | [战役库](../../artifacts/m0/logs/test-library.txt) |

初次安装的 DNS 错误和本机预览的沙箱连接超时单列在 `ci-sandbox.txt`、`http-sandbox.txt`。改用官方 npm 源并在本机回环地址验证后恢复。首次换行差异见 `manifest-crlf.txt`，最终校验见 [manifest.txt](../../artifacts/m0/logs/manifest.txt)。

## 固定输入与专项观察

按计划的七类样例，将东欧主图、四城、百日王朝、雾河城、旧版 JSON、损坏归档和非法城市坐标分开。东欧 20 节点、四城 31 章，原始内容在源码归档的 `src/data`、`src/history` 和 `src/campaign`。雾河城原件为 `public/city-template.json`。原版测试导出的 [东欧基础节点](../../test-results/atlas/eastern.campaign)、[百日王朝](../../test-results/atlas/test.campaign) 和 [雾河城](../../test-results/cities/cities.campaign) 均为 v2，东欧导出不含全部装备和同步状态。[v1 示例](../../test-results/m0/cases/v1.json) 来自原版 SAMPLE_CAMPAIGN。异常文件及截图与 [专项记录](../../test-results/m0/cases/results.json) 同目录。

**R01 · 两个日期反例均已复现。** 在回放暂停时将时间滑块设为 250 或 7500（每个节点 1000 单位），地图定位到城市中心并设为 8.6 级。先选中据点，经详情卡进城并返回，再从未选中状态向上滚轮一次（−120）。

| 城市 | 主图日期 | 应选章节 | 据点卡入口 | 滚轮入口 | 返回主图 |
| --- | --- | --- | --- | --- | --- |
| 基辅 | [2022-03-04](../../test-results/m0/cases/kyiv-before.png) | 2022-03-04 | [2022-02-24](../../test-results/m0/cases/kyiv-inside.png) | [2022-02-24](../../test-results/m0/cases/kyiv-wheel.png) | [日期与镜头保留，选中丢失](../../test-results/m0/cases/kyiv-after.png) |
| 阿夫杰耶夫卡 | [2023-10-14](../../test-results/m0/cases/avdiivka-before.png) | 2023-10-13 | [2023-10-13](../../test-results/m0/cases/avdiivka-inside.png) | [2024-02-17](../../test-results/m0/cases/avdiivka-wheel.png) | [日期与镜头保留，选中丢失](../../test-results/m0/cases/avdiivka-after.png) |

详情卡入口只传城市 ID，会落到第一章。阿夫杰耶夫卡恰好命中预期。滚轮入口传入最近快照的日期。另有两项交互限制，详情卡打开时滚轮不跨层，地图下方的“继续放大进入”按钮被设为 `pointer-events: none`，点击位置实际命中画布。

**R02 · 已复现。** 按 2.2 同序顶点线性插值，比较非相邻边，叉积容差 1e−10，每个外环按问题类别只计一次。原始 20 × 5 个外环严格自交 0 个。过渡 19 × 999 × 5 个外环中有 1,165 个严格自交，全部位于第 0 槽。2022-02-24 至 03-28 有 710 个，2022-09-11 至 11-11 有 455 个。原始与过渡检查均未检出不闭合、非相邻边接触或共线重合。首例为第一个区间 0.236 处的边 38 和 40。边号从 0 开始，见 [逐环清单](../../test-results/m0/geometry.csv) 和 [汇总](../../artifacts/m0/logs/geometry.txt)。此检查只针对外环，不评价孔洞及区域间覆盖。

**R03 · 缺块与请求中断均被读为零。** 在喀尔巴阡山预设视角（24.4°E、48.18°N，缩放 8.65，俯仰 57°）拦截 `geo/dem/7/72/44.png`，其他瓦片正常。调用地图的 queryTerrainElevation 并除以夸张倍率。正常约 1,593.15 m，返回 404 或中止网络请求均读为 0。换成有效的 0 m 与 −20 m 合成 Terrarium 对照瓦片，分别读到 0 和 −20 m。撤销拦截后主动重载地形源可恢复，未证明自动重试。未直接触发 MapLibre 自身的 AbortController。参考 [正常画面](../../test-results/m0/cases/dem-normal.png) 与 [缺片画面](../../test-results/m0/cases/dem-missing.png)。

**R07 · 异常包与存储。** v1 导入后前进一章，重载保留 1 条收藏。损坏归档和纬度为 99 的城市文件均被拒绝，原战役仍可回到第二章。在独立测试上下文用浏览器将该来源配额限制到 1 字节，页面提示临时浏览，仍能翻页，重载后 0 条收藏。另将 atlas-library 写事务改成只读，IndexedDB 原生 add 报错，停在导入窗口，没有进入临时浏览。[只读截图](../../test-results/m0/cases/storage-readonly.png) · [超额截图](../../test-results/m0/cases/storage-quota.png)。这是受控故障，未修改用户浏览器配置。真实设备磁盘耗尽未测。

**R08 · 断网。** 缓存为空时正常加载，随后切为离线，已载入的时间轴仍能跳到 2023-10-14。此时刷新主图得到 ERR_INTERNET_DISCONNECTED。未验证离线启动包。

**R09 · 窄横屏和手势。** 844 × 390 可点选 2 倍速。[667 × 375](../../test-results/m0/cases/landscape-667.png) 和 [568 × 320](../../test-results/m0/cases/landscape-568.png) 的调速区均不可见。两者的现有态势抽屉都能展开、收起、重开。2.2 尚无新条件编辑面板。1024 × 768 下以浏览器双触点事件模拟基辅中心缩放，双指间距分 15 步改变，停 250 ms 后抬手。9.5 缩至约 9.07 时[误入城市](../../test-results/m0/cases/pinch-in-after.png)，8.6 放至约 9.03 时正常进入，结束后仅有一个城市视图。地形俯仰角滑杆按左键从 57 到 56，主时间轴留在 0，未复现该控件抢键。

**初测与复测分开。** [首次日志](../../artifacts/m0/logs/cases-first.txt) 保留选中后滚轮超时、z8 只命中请求却未改变查询值、人工同步抛错的结果。[第二次日志](../../artifacts/m0/logs/cases-gate.txt) 保留覆盖层按钮点击失败。最终按真正取样的 z7 瓦片、浏览器配额、只读事务及可操作入口复测，见 [最终日志](../../artifacts/m0/logs/cases.txt)。早期截图与结果分别在 `test-results/m0/first-run`、`test-results/m0/gate-run`，最终取 `test-results/m0/cases`。

## 性能基线

本地静态资源，未限速。每次新建无痕上下文，浏览器进程和操作系统文件缓存可复用。冷启动从导航开始，到地图样式与标记就绪、时间可读，并且收到真实鼠标点击和拖动事件为止。每种尺寸 5 次取中位数。手机尺寸启用触摸，但冷启动探针仍用鼠标。两端均使用本机显卡、DPR 1 和原版默认画质。首批请求按交互探针结束前发起的 HTTP 请求计，包含地图工作线程，排除 blob；字节数取响应体传输大小，不含头部。

| 视口 | 冷启动中位数 | 首批 HTTP 请求 | 地图移动帧间隔 P95，三轮 |
| --- | ---: | --- | --- |
| 桌面 1440 × 900 | 522.4 ms | 21 个，3,589,193 字节 | 12.4 / 12.4 / 12.0 ms |
| 手机模拟 390 × 844 | 513.7 ms | 21 个，3,589,193 字节 | 8.4 / 8.4 / 8.4 ms |

固定主图第 0 节点，先预热 10 秒。每轮 60 秒，按 10 秒周期移动镜头，中心经度 26–36°、纬度 47–51°，缩放 5.2–7.4，俯仰 0–40°，方位角 ±16°。每次 requestAnimationFrame 设置一次相机。P95 使用排序后第 ceil(0.95n) 项，衡量浏览器回调间隔，不能视作 GPU 绘制时间。

[第一批原始时间序列](../../test-results/m0/performance/) 中桌面冷启动与第 1 轮移动和原版测试重叠，保留原始值 613.2 ms、12.5 ms，表中以[隔离复测](../../test-results/m0/recheck/)替换。桌面运动采用原第 2、3 轮和复测 1 轮。两种尺寸的冷启动与 HTTP 明细均采用复测批次，手机运动为首批 3 轮。发布归档单测入口与请求，不计入主图五次中位数。

**未测与限制。** 没有 Android 和 iPhone 真机证据。真实双指惯性、系统键盘、后台恢复、弱网、百次输入延迟、30 分钟稳定性和后续推演组合均未验收。2.2 没有规划中的自动档/最高档组合。上述测量仅用于同机比较，不能外推到移动设备或线上网络。

## 复验与恢复

在仓库根目录打开 PowerShell。下列脚本用 Node 24 直接载入项目的 TypeScript 示例。使用系统 Edge，换用其他浏览器时标记版本。预览只绑定 127.0.0.1。

```powershell
npm.cmd ci --no-fund --no-audit --registry=https://registry.npmjs.org
npm.cmd run typecheck
npm.cmd run build
node tests/m0/manifest.mjs
node tests/m0/geometry.mjs
New-Item -ItemType Directory -Force artifacts/m0/pages
tar -xf artifacts/m0/pages.zip -C artifacts/m0/pages
npm.cmd run preview -- --strictPort
```

在第二个终端运行 `node node_modules/vite/bin/vite.js preview --outDir artifacts/m0/pages --port 4174 --strictPort`。在第三个终端确认两个端口均为 200，再串行执行下列命令。

```powershell
$env:BASE_URL = 'http://127.0.0.1:4173'
$env:BROWSER_PATH = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
npm.cmd run test:e2e
npm.cmd run test:terrain
npm.cmd run test:cities
npm.cmd run test:library
node tests/m0/performance.mjs
node tests/m0/cases.mjs
```

**结果解释。** 清单脚本要求本地 Git 保留两个基线提交。完整检出源码时 `.nojekyll` 也会存在，应与发布物完全相同。几何脚本冻结 2.2 公式，便于以后并列比较，不能作为 M1 新渲染器的通过证据。浏览器专项脚本返回 0 表示已跑完观察流程，产品是否达到预期需对照结果字段。所有故障均在新建的临时浏览器上下文内注入。性能测量时关闭其他测试，单独运行。

**恢复。** 保留当前工作区和浏览器原有站点数据。另建空目录解压 [source.zip](../../artifacts/m0/source.zip)，按锁文件安装后运行 `npm.cmd run build`，双击原有的 `启动沙盘.cmd` 或运行 `npm.cmd run preview`。也可将 [pages.zip](../../artifacts/m0/pages.zip) 单独解压到静态服务目录，本次已实测该路径。不能用 file 协议替代 HTTP。浏览器本地进度按来源隔离，换端口后需在原来源导出战役包。未执行实际工作区回退，未触碰用户存档。

**下一项。** M1 从 `src/utils/timeline.ts`、`MapStage.tsx`、`CityGate.tsx` 和 `CityHistory.tsx` 的日期与返回状态开始，按相同游标和选中对象复测。保留原始外环，以同一组 94,905 个位置复查实际画面，再验证窄横屏调速、正反向触控和焦点。M1–M7 尚未实施。
