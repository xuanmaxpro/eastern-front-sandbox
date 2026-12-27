# 寰宇沙盘 2.3.0-rc.2 · 三维地图

[基辅三维建筑](http://127.0.0.1:4173/lab/?layer=buildings&site=kyiv) · [喀尔巴阡山](http://127.0.0.1:4173/lab/?atlas=1&site=mountain) · [全球](http://127.0.0.1:4173/lab/?atlas=1) · [离线截图对照](../../artifacts/m8/compare.html)

## 在本机打开

- 源项目中双击「启动沙盘.cmd」，使用项目内的 .venv，地址为 http://127.0.0.1:4173/ 。进入四城战史后可从地图下方打开「三维建筑」和「卫星参考」。
- 独立包 Atlas.zip 请先完整解压，再双击包内「启动沙盘.cmd」或用 Python 3.10 及以上执行 `python start.py`。包内服务使用 [4175 端口](http://127.0.0.1:4175/lab/?layer=buildings&site=kyiv)，仅监听本机。运行 `python start.py --verify` 可单独核验文件。Maps.zip 是地图数据包，History.zip 是历史资料包。
- 三维地图可单独缓存。版本 06ca31bce0c0 含 674 个文件，共约 416.3 MiB。浏览时按场景取用，只有手动点「缓存离线包」才下载完整清单。旧版离线用户在本地服务开启时重新校验即可。不同端口的浏览器存储相互独立，迁移前先导出存档。
- 这次更新没有改动战役存档格式。项目中保留了 artifacts/m7 的上一个独立包，回退时解压到单独目录，关闭当前独立包后用原端口启动。不要将两套 site 文件混放。

## 在地图中核对

四城底图菜单保留「历史地图 · 示意建筑」，可与「三维建筑 · 2022 年 1 月」独立切换。原有 845 个样本和编号保持不变。新层覆盖各样区中心半径约 2.4 千米，使用 19,868 个历史建筑轮廓与 26,343 个道路、绿地、水系等线面要素。一个 OSM 对象可能拆成多个轮廓。建筑资料与道路范围见[建筑说明](../buildings/README.md)和[街巷说明](../buildings/streets.md)。

| 楼高依据 | 轮廓数 | 如何理解 |
| --- | ---: | --- |
| OSM 高度 | 1,860 | 数据库记录，不保证经过实测 |
| 楼层换算 | 14,215 | 由地上层数等信息换算 |
| 估算 | 3,793 | 缺少可用的高度和楼层数 |

点屋顶或外墙可看编号与高度依据。内院和空地不吸附到最近楼体。倾斜时先按视线交点判断前后，真重叠位置可在编号菜单里切换。历史样本里完全嵌套的小轮廓优先，金色轮廓标记当前选择。建筑位置由 WGS84 轮廓投影得到。外立面、四边形坡屋顶的明暗、道路宽度和标线都是示意绘制，未还原每栋楼的真实外观。2023 年参考影像与 2022 年楼体分开显示。

| 区域 | 采用的数据和显示方式 |
| --- | --- |
| 全球 | CesiumJS 使用 NASA 一月、七月 21,600 × 10,800 像素源图，各 4 级 170 片，覆盖两极。NOAA ETOPO 2022 地形源格距 60 角秒，4 级共 170 块，最高一级 21,505 × 10,753 个共边节点。全球放大到街区尺度仍会模糊。MapLibre 保留轻量全球概览。 |
| 东欧 | NASA Blue Marble 2004 年 7 月 C1，约 500 米源影像。 |
| 山地 | 6 幅 Copernicus GLO-30 地表模型，约 30 米，可包括植被。按 5,120 × 5,120 栅格重投影。2023 年 8 至 9 月的 Sentinel-2 影像采用 20 米概览层。 |
| 河岸及四城 | Sentinel-2 参考影像的源格距约 10 米。城市地形保留基础高程，避免再次叠加楼高。 |

在 CesiumJS 打开显示设置可调整日照、阴影、大气。轻量画质使用基础地形。新增高程或建筑资源校验失败时可回退到基础样区，全球局部高程块失败时使用较粗网格。[区域影像日期与拼接](../regions/README.md)及[基础数据说明](../m5/README.md)列出了覆盖范围和使用限制。

## 核验和复现

- 同一批 640 个旧样本的目标编号直接命中从 636 增至 640。详细层另测 640 个目标，630 个单独命中，10 个涉及多楼遮挡，其中 4 个目标在最前，6 个需切换。两种引擎均检查了真实画布点击、内院、空白和触控仿真。Android 与 iPhone 真机保留待验项。
- 山地抽取 300 个像素中心，全球抽取 128 个网格节点，与原始栅格在相同坐标的双线性插值相差均不超过 0.50 米，主要来自整米存储。该核验不代表实地绝对误差。[参考坐标与读数](./reference.json)按经度、纬度、显示网格值、源插值排列。
- 在已配置的项目虚拟环境中执行 `npm run build` 后使用 4173 预览。指定 BROWSER_PATH 为 Edge 可执行文件，运行 `npm run test:3d`、`npm run test:atlas` 与 `npm run test:m3`。截图和点选原始结果位于 test-results/m8，构建和验收日志位于 artifacts/m8。用 `npm run size` 统计整个项目，按 50,000,000,000 字节检查上限。
- 已生成的地图可直接构建。重制时以项目目录为工作目录，使用项目内 Python、NumPy、Rasterio、Shapely 和 Node。先按建筑、街巷和影像说明准备数据，再运行 `node scripts/streets.mjs`、`node scripts/earth-tiles.mjs`。后者使用 artifacts/m5 的两张 NASA 原图。高程来源可用 `python scripts/relief-data.py global` 与 `python scripts/relief-data.py mountain` 获取。运行 `npm run geo:m3` 准备样区清单，再执行 `python scripts/relief.py world`、`python scripts/relief.py mountain`、`python tests/relief.py`，最后重建站点。原始下载缓存仅留在项目中。

## 数据署名

- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL 1.0，UTC 2022-01-01 快照。独立包和地图包保留 data/buildings、data/streets 的可读数据和处理清单。
- [NOAA National Centers for Environmental Information, ETOPO 2022](https://doi.org/10.25921/fd45-gt74) · [下载文件与 SHA-256](./global.json)。
- [NASA Earth Observatory, Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/) · Contains modified Copernicus Sentinel data 2023。
- [Copernicus DEM](https://registry.opendata.aws/copernicus-dem/) · [源文件与 SHA-256](./mountain.json)。Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA, all rights reserved.
