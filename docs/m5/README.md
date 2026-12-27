# 开放底图、时间与来源 · M5

[三维地球](http://127.0.0.1:4173/lab/?atlas=1) · [四城示例](http://127.0.0.1:4173/lab/?atlas=1&site=kyiv&date=2023-10-14) · [影像索引](../../public/atlas/sources.json) · [相同视角对照](../../artifacts/m3/compare.html)

地图页使用独立的观测日期和影像日期。进入历史回放后，战役库及城市页可直接跳到三维地图。历史版叠加示意建筑，现代参考版隐藏历史楼体。两者都不改变模拟输入。主阅读器保留 MapLibre。三维地球入口支持 CesiumJS、光照、时刻、建筑阴影、大气和独立扫描样本。高程不足时使用概览或上一可用层，并标注来源。

## 2026-12-26 本机覆盖

| 区域 | 高程网格约米/样点 | 历史与地物 | 现代参考或退路 |
| --- | ---: | --- | --- |
| 全球 | 19,568（赤道），14,990（北纬 40°） | CesiumJS z3 高程，MapLibre 使用晕渲地球 | 2004 年 1 月及 7 月，4096²，赤道约 9.78 公里/像素 |
| 东欧 | 1578.8 | 区域晕渲、边界、水系与地名 | 缺本地细片时保留概览 |
| 喀尔巴阡山 | 50.9 | z11 地形、山地色带与水系 | 缺正射及实测控制点 |
| 第聂伯河岸 | 24.3 | 岸线、道路及水面 | 缺逐桥通行层级、桥面标高 |
| 基辅 | 24.3 | 7 章，三维样区 112 栋 | 2023-09-24，约 9.74 米/像素 |
| 巴赫穆特 | 25.3 | 7 章，三维样区 244 栋 | 2023-05-03，约 10.11 米/像素 |
| 阿夫杰耶夫卡 | 25.5 | 7 章，三维样区 127 栋 | 2023-05-03，约 10.20 米/像素 |
| 马里乌波尔 | 26.0 | 10 章，三维样区 362 栋 | 2023-08-06，约 10.41 米/像素 |
| 滑铁卢、旧包 | 依当地已有层 | 保留战役日期、来源地点和已知几何 | 标注现代底图，缺少街区时仅定位和读图 |
| 岩壁样本 | 独立坐标系 | 不绑定城市、楼体或历史日期 | 本地 3D Tiles 1.1，展示扫描纹理和几何 |

- 四城原历史资料合计 6,437 条建筑记录，三维样区有 845 栋。现有 14 米、22 米均为示意，实测高度 0%，逐栋地面基准、屋顶、桥隧拓扑与真实城市实景未获验证。选择城市只加载其对应分片。全域逐栋指情景内的所有对象。全球未取得 30 米连续高程，四城不能据此做地面测量。
- 影像仅覆盖各城市 z12 的 2 × 2 分片，源像素为 10 米，输出 1280²。先比较 2023 年 5–9 月候选，再按 20 米 SCL 检查无数据、饱和、阴影、云与雪等类别。四个选区异常占比均低于 0.0013%，使用单景，仍可能存在分类漏检。每处保留实际采集日。全球季节切换不会给城市虚构冬季影像。
- 新增 [205 个 Terrarium 校验值](./terrain.json)，含 64 片 z3 地球、100 片 z11 山地和 41 片低一级对照。原始分片保留在 data/terrain，构建只打入展示所需的分片。地球按经度环绕插值，最北、最南的无覆盖区域按椭球绘制，无高程读数。全球海底负高程按源数据保留。
- 栅格交换坐标为经度、纬度，影像重投影至 EPSG:3857，南北纬约 85.05° 以外无该纹理。纹理大小和像素间距不代表位置精度。部分楼体存在原生点选偏差，按附近列表复核编号。量化、接缝和投影检查见 [M3](../m3/README.md)。

## 高程交叉检查

同点比较 Terrarium 与 [Copernicus GLO-30](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) 地表模型。四城和河岸沿用 M3 固定网格。山地在 N48 E024 内取 6 × 5 个格心，两套数据均按像元中心双线性插值。P95 用排序后第 29 个绝对差。单位均为米。两套数据可能共享上游资料，采集时间和垂直基准未逐片核齐。以下仅为跨来源差值，无法据此认定绝对误差或精度改善。

| 样区 | 点数 | 平均差，现用减 GLO-30 | 绝对差中位 | 绝对差 P95 | 最大绝对差 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 河岸 | 30 | −1.12 | 1.62 | 6.54 | 7.22 |
| 基辅 | 30 | −1.54 | 1.77 | 5.82 | 6.54 |
| 巴赫穆特 | 30 | −1.63 | 2.10 | 4.78 | 5.11 |
| 阿夫杰耶夫卡 | 30 | −2.15 | 1.76 | 5.72 | 12.17 |
| 马里乌波尔 | 30 | −1.81 | 1.65 | 4.93 | 5.25 |
| 山地原 z8 | 30 | −5.41 | 11.76 | 28.83 | 46.30 |
| 山地现 z11 | 30 | −5.75 | 6.16 | 18.88 | 24.78 |

新旧山地对照使用相同的 30 个位置。绝对差 P95 下降 9.95 米，平均带符号差略偏负。新三维样区按更细网格覆盖山地中心及北缘，放大后的覆盖范围小于原先粗网格。原版 z8 仍在主图可用。

[统计与原始块摘要](./glo30.json) · [复算脚本](../../tests/surfaces.py)。GLO-30 含建筑及植被，未用于叠加楼高。原始块保存在本机 artifacts/m5，未编入应用。

## 来源、许可和使用范围

| 数据 | 来源与署名 | 本机用途 |
| --- | --- | --- |
| 全球影像 | NASA Earth Observatory / [Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/) | 从 21600 × 10800 约 2 公里版本重采样，供离线展示 |
| 城市参考 | Contains modified Copernicus Sentinel data 2023 · [L2A](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/S2L2A.html) · [开放分发](https://registry.opendata.aws/sentinel-2-l2a-cogs/) · [使用说明](https://documentation.dataspace.copernicus.eu/FAQ.html) | 红绿蓝真彩色数据切片和投影转换，离线展示。索引记录原始链接、云掩膜、尺寸和 SHA-256 |
| 地表对照 | [Copernicus DEM](https://registry.opendata.aws/copernicus-dem/) | 仅在本机对照分析，保留来源与校验值 |
| 历史建筑、水系与路网 | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL，2022-01-01 历史快照 | 使用本地衍生矢量，保留署名和相同方式共享要求。没有批量缓存社区标准瓦片 |
| 概览与地形 | [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) 公有领域 · [Mapzen Terrain Tiles 来源表](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) · [AWS 原始数据](https://registry.opendata.aws/terrain-tiles/) | 本地显示和网格检查。EU-DEM、USGS、NOAA 等分层署名见 M3。既有底图采集日与逐片再分发权仍待核 |
| 扫描模型 | Dario Barresi, [Rock Face 02](https://polyhaven.com/a/rock_face_02)，[CC0](https://polyhaven.com/license) | 本地浏览、离线缓存，独立展示 |
| 可选服务 | 由运营方提供来源、日期、授权、覆盖与费用说明 | 默认关闭。仅当次显示，不入离线清单、存档或计算 |

GLO-30 对照数据署名按来源要求保留。produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.

## 可选服务与复验

1. 无密钥即可使用全部基础功能。地图选项中的本地示例及额度不足选项使用受控响应。只有手动选择授权代理，才从本站根目录相对路径 provider/{城市编号}.webp 请求对应城市参考图。需覆盖同一网格，边长 256–8192，正方形 WebP，最大 16 MiB。响应须有 X-Capture-Date 与 X-Attribution，服务端自行保管凭据。未提供可靠源分辨率时标为待核。
2. 接口不带用户凭据，不跟随重定向，不写离线缓存。缺少元数据、429、损坏或断网时回到开放图层，开放图层也失败时回到示意底图。未接入真实商业服务。启用前应核对实际图层、权限、费用和服务条款。
3. 生产环境构建使用本地已处理的影像。重新制备可用 Python 3.14、rasterio 1.5.2、NumPy 2.5.5 运行 `python scripts/imagery.py world` 和 `python scripts/imagery.py cities`，新增地形可用 `python scripts/terrain-atlas.py` 补齐本地缺片。这三个制备命令首次下载需要网络和 curl。再运行 `npm run build`、`npm run test:m3`、`npm run test:atlas`。GLO-30 对照使用 `python tests/surfaces.py`，需保留原始数据和 test-results/m3/points.csv。
