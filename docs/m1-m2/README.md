# 寰宇沙盘 M1、M2 本地版

2026-12-26 在 Windows 上基于 2.2 的 `349804b` 验证。[打开本机沙盘](http://127.0.0.1:4173/) · [启动脚本](../../启动沙盘.cmd) · [雾河城第 11 步存档](./fog-river-step11.campaign) · [M0 恢复点](../m0/README.md)

## 运行

双击项目根目录的 `启动沙盘.cmd`。脚本优先使用本项目的 `.venv\Scripts\node.exe`。若 4173 已提供相同构建，脚本会直接打开页面。没有现成服务时会启动 Vite 本地预览。仅监听 127.0.0.1，浏览器存储按访问地址和用户配置隔离，重开请沿用同一个地址。

项目使用 React 和 Vite。本机 `.venv` 内有 Python 3.14.0、Node 24.24.0 和 npm 12.2.2。前端依赖在项目自己的 `node_modules`，沿用原锁文件。下列 PowerShell 命令从项目根目录执行。在修改源码后重新构建，刷新页面即可读取更新。

```powershell
$env:Path = "$PWD\.venv\Scripts;$env:Path"
npm.cmd run typecheck
npm.cmd run build
```

[部署记录](../../artifacts/m1-m2/deployment.txt)含运行进程路径、监听地址和 9 项本地服务响应与本地文件的逐字节比对。[构建日志](../../artifacts/m1-m2/build-final.txt)和[类型检查](../../artifacts/m1-m2/typecheck-final.txt)记录了本次退出码。运行环境与构建目录只在本机保留。

## M1 回放

浏览日期由相邻节点的 UTC 日差计算，按日取整。时间轴的“等距 / 日历”可切换节点等距和按日历天数推进。平滑光标仅控制过渡画面。事件以发生日为准。城市有当天记录时优先使用当天记录，否则显示当时最近章节和浏览日。超出城市档案覆盖期时标出范围提示和跳转入口。

| 输入与操作 | 实测 | 证据 |
| --- | --- | --- |
| 主图滑块 250，选中基辅，从卡片和滚轮分别进城 | 主图和城市均为 2022-03-04。返回后恢复选中、镜头及已关闭的控制区图层 | [主图](../../test-results/replay/kyiv-main.png) · [进城](../../test-results/replay/kyiv-inside.png) · [返回](../../test-results/replay/kyiv-return.png) |
| 滑块 7500，进入阿夫杰耶夫卡 | 浏览日 2023-10-14，显示第 1 章 2023-10-13。卡片、滚轮和入口按钮一致。快速切城后仍为第 1 章 | [进城](../../test-results/replay/avdiivka-inside.png) · [返回](../../test-results/replay/avdiivka-return.png) |
| 横屏调速、反复开合抽屉、双指缩放 | 667×375、568×320 可选 2 倍速。9.5 级向外缩小留在主图，8.6 级向内放大可进城 | [667](../../test-results/replay/landscape-667.png) · [568](../../test-results/replay/landscape-568.png) · [缩小](../../test-results/replay/pinch-9.5.png) |
| 原始 20 节点、100 个外环及 20 条线，19 段各抽样 999 次 | 原节点未变。94,905 个过渡外环中 93,740 个正常补间，1,165 个回退。18,981 条过渡线全部通过，无漏画，未检出自交、接触或重叠 | [独立判定](../../tests/inspect.mjs) · [生产函数抽样](../../tests/geometry.mjs) · [结果](../../artifacts/m1-m2/m1-final.txt) |

回退只影响异常轮廓，保留上一节点轮廓并在界面提示。第一个区域在 2022-02-24 至 03-28 的 0.236–0.945 区间和 2022-09-11 至 11-11 的 0.180–0.634 区间触发。抽样结果只覆盖上述位置。原版和新版使用相同采样密度。[2.2 原始反例](../../artifacts/m1-m2/baseline-replay.txt)及[原始几何结果](../../artifacts/m1-m2/geometry-before.txt)可用于对照。

## M2 战役和存档

1. 在“战役库”导入旧战役，或打开“百日王朝与滑铁卢”或“查看东欧节点并创建情景”。在阅读器展开“创建假设情景”，核对起始节点和缺省假设，点击“创建情景副本”。原文件和原收藏不会被覆盖。
2. 将[样例存档](./fog-river-step11.campaign)拖入战役库。展开“假设情景”，按编号选中建筑 `b1` 和 `b2`，库存分别为 3 和 7 份。第 11 步已完成，日志有 2 项，第 12 步有 1 项待执行。样例的地物、对象和库存表均已重排。
3. 选中 `b1`，输入 3，点击“另存为分支”。新分支有 2 项待执行操作，原存档仍为 1 项。可从阅读器或收藏列表导出。回放只改变阅读进度，M2 不执行 M4 的逐步推演。
4. 本机存储只读或空间不足时会显示“临时浏览”，请在离开前导出。清除网站数据会移除本机收藏。旧版本已经丢掉的字段只能从原始文件重新导入。

### 格式与边界

- `campaign-sandbox-v1` 和 `campaign-sandbox-v2` 继续回放。原清单和显示用的规范化记录分开保存，重新导出按原字段值保留。缺失的楼高按 16 米示意。历史或模板中的兵力说明不会转成计算数值。
- `atlas-scenario-v1` 将带编号的历史副本放在 `history`，独立保存来源、数据版本、起始日、规则、种子与地图依赖。`checkpoint` 记录步号、随机状态、库存、在途、等待、未分配量、已执行与待执行操作、已完成试验编号。分支记录父编号和分叉步。操作编号跨日志和队列唯一，按对象编号复算库存。镜头、图层、动画、选中项及阅读进度均不参与结算。
- 无编号的地物在复制时分配编号。缺少编号的地点按同域同名关联，部队再区分阵营。同阶段编号冲突会中止迁移。无数值初态的量默认假设为零。旧包无数据版本时，首份副本的版本设为 `1`。当前只支持本地 `atlas-base@2.2` 和 `ledger-v1`，库存单位为份。缺失地图包会列出所需编号和版本，不自动下载。
- 输入单文件上限 4 MiB、清单 3 MiB、声明解压总量 6 MiB。仅允许一个 `manifest.json`，实际输出不得超过声明大小和清单限制。校验目录、CRC、UTF-8 及内容后再写入。清单最多 100,000 个对象或数组，嵌套不超过 32 层，情景对象最多 10,000 个，日志和队列共限 10,000 项。
- 历史未知字段和 `extensions` 中的可选扩展原样保存并提示，未知核心情景字段拒绝导入。外部 HTTPS 链接作为文字保留。不会按导入信息自动请求外部资源。

[格式和异常测试](../../tests/state.mjs)覆盖 32 组无效情景及旧版复制、对象重排、整包逐字段比较和分支隔离。[浏览器测试](../../tests/storage.mjs)覆盖上传、导出、重新导入、重开、只读和配额不足。[结果](../../artifacts/m1-m2/m2-final.txt) · [被拒绝的导入](../../test-results/packages/blocked.png) · [桌面分支](../../test-results/packages/queue.png) · [移动分支](../../test-results/packages/mobile.png) · [只读](../../test-results/packages/readonly.png) · [配额不足](../../test-results/packages/quota.png)

## 复验

桌面使用 Windows 版无头 Edge 159.0.4402.78 和 Playwright Core 1.66.1。移动视口和双指手势使用 Chromium 模拟，Android 与 iPhone 实机未测。保持本地预览运行，在上述 PowerShell 环境继续执行。测试使用独立浏览器上下文，本机收藏不会参与测试。

```powershell
$env:BASE_URL = 'http://127.0.0.1:4173'
$env:BROWSER_PATH = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
npm.cmd run test:m1
npm.cmd run test:m2
npm.cmd run test:e2e
npm.cmd run test:cities
npm.cmd run test:terrain
npm.cmd run test:library
```

[34 组界面验收](../../artifacts/m1-m2/e2e-final.txt) · [城市](../../artifacts/m1-m2/cities-final.txt) · [地形](../../artifacts/m1-m2/terrain-final.txt) · [战役库](../../artifacts/m1-m2/library-final.txt)。测试会重新生成工作区中的截图及临时样例。固定交付样例使用种子 `1018659341`，SHA-256 为 `3ee92e82551e4acc08af6e3f86f9dfc6a9c433e1aa2e3eb1d0c92047d08333a4`。

需要回到 2.2 时，在独立目录按 [M0 恢复步骤](../m0/README.md)使用原版包，保留当前工作区和情景存档。旧版只能回放原始战役，请勿把新情景覆盖写回旧版。
