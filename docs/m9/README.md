# 寰宇沙盘 2.3.0-rc.3 · 影像与街区

[同镜头对照](../../artifacts/m9/compare.html) · [四城建筑](http://127.0.0.1:4173/lab/?layer=buildings&site=mariupol) · [局部航拍](http://127.0.0.1:4173/lab/?site=kyiv&layer=cathedral) · [喀尔巴阡山](http://127.0.0.1:4173/lab/?atlas=1&site=mountain) · [全球影像](http://127.0.0.1:4173/lab/?atlas=1)

源项目双击「启动沙盘.cmd」，使用项目内的 .venv 和本地构建。独立应用包 Atlas.zip 请完整解压后双击包内「启动沙盘.cmd」，也可用 Python 3.10 以上版本执行 `python start.py`。独立版默认在 [本机 4175 端口](http://127.0.0.1:4175/lab/?layer=buildings&site=mariupol) 运行。执行 `python start.py --verify` 可检查独立版文件。Maps.zip 仅含地图资料，History.zip 仅含战役资料。旧版本保留在 artifacts/m8，恢复时使用独立目录，勿混用两个版本的 site。存档格式未变，迁移端口前请导出存档。

## 看建筑

选「三维建筑 · 2022 年 1 月」进入街区，点「浏览外围街区」跳至核心区以外，点「复位」返回中心。点屋面和立面查看编号、楼高与高度依据，重叠时可按编号切换。CesiumJS 按可视街区构建楼体，MapLibre 使用平顶简化模型。「历史地图 · 示意建筑」保留原有样本。影像参考与历史建筑分层查看。

| 城市 | 原轮廓 | 新增 | 合计 | 立体坡屋顶 | 查询窗口约 km² |
| --- | ---: | ---: | ---: | ---: | ---: |
| 基辅 | 5,574 | 27,744 | 33,318 | 427 | 154.85 |
| 巴赫穆特 | 1,702 | 1,082 | 2,784 | 37 | 167.25 |
| 阿夫杰耶夫卡 | 2,725 | 4,918 | 7,643 | 207 | 169.95 |
| 马里乌波尔 | 9,867 | 28,277 | 38,144 | 26,438 | 177.03 |
| 合计 | 19,868 | 62,021 | 81,889 | 27,109 | 669.08 |

由原先四个半径约 2.4 km 的中心样区扩至四个完整高程窗口。面积用经纬边界和半径 6,371 km 的球面近似计算，含水面与未建成区域。窗口面积仅说明检索范围，实际收录取决于当时的地图资料。一个多边形对象可能拆为多个轮廓。

- [建筑来源和处理方式](../expansion/README.md)采用 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 的 2022-01-01 UTC 历史快照，遵循 ODbL。6,126 个轮廓使用记录的楼高，53,505 个按楼层折算，22,258 个按类型等信息估算。建筑位置和高度均未经现场测量。
- CesiumJS 将几何条件合适的金字塔形顶、双坡顶、四坡顶建成可点选三角面。屋脊高度缺失时按跨度和总高估算。内院或轮廓不适于构面时保留平顶。颜色优先读 OSM 标签，一部分灰色来自批量赋值。窗框、玻璃、铺装、道路宽度和材质均为示意。
- 地表包含 74,194 个道路、水系、绿地等要素，每城 16,384 × 16,384 像素，沿用同一快照和高程边界。基辅扩展区仍有 3 处住宅道路中心线与建筑平面轮廓相交，未据此推断上下穿关系或挪动几何。底图的显示精度不能用于测绘。
- 倾斜视图中，轻量引擎会对超大建筑做瓦片裁切，陡坡上的边缘点选和描边可能仍有偏差。需要核对坡面时选 CesiumJS。

## 看影像

| 区域 | 来源和显示方式 |
| --- | --- |
| 全球一月、七月 | [NASA Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/) 2004 年月合成图。CesiumJS 各有 6 级、2,730 片，最高从 21,600 × 10,800 提高到 86,400 × 43,200，源格距从约 2 km 提高至约 500 m。[16 幅原图和校验值](./earth.json)。MapLibre 保留全球概览。 |
| 喀尔巴阡山 | [8 景 2023 年 Sentinel-2](../sharp/mountain.md)，由 20 m 概览升级为原生 10 m 数据，投影为 12,288 × 12,288，样区中心约 10.61 m/像素。SCL 异常标记约占 0.01848%。 |
| 四城与第聂伯河岸 | 2023 年 Sentinel-2 彩色图，源格距仍为 10 m。直接对原图用 Lanczos 重投影，显示网格由 1,280² 改为 2,560²，WebP 质量参数 98。约 5 m/显示像素不等于 5 m 源影像。 |
| 基辅局部航拍 | 在底图菜单中选教堂、舍甫琴科公园或滨河公路。[Valerii Myronov / OpenAerialMap](../sharp/aerial.md) 于 2021 年 5 月 9–10 日拍摄，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 重投影、降采样并分成 83 片。原图像元约 5 cm，显示约 8–10 cm/像素。仅覆盖拍摄区域，范围外默认显示 2023 年 Sentinel-2。 |

地球上显示的战役浏览日与数据采集日独立。影像记录采集时地表，不能用于判定其他日期的建筑状况。Contains modified Copernicus Sentinel data 2023。高程继续沿用 [NOAA ETOPO 2022、Copernicus GLO-30 和 Mapzen](../m8/README.md)。Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA, all rights reserved.

## 离线与复核

本机预览按需读取资源。三维地图离线清单 2b06db01fc4b 共 6,320 项，合计 1,615.6 MiB。需要关闭本地服务浏览时，先点击「缓存离线包」并等待校验完成。旧版缓存可用「校验并修复」升级。新清单全部核验成功后才切换，旧版和中断的缓存可在显示设置中管理。

- 成品已在项目内，正常构建使用 `npm run build`。配置 BROWSER_PATH 为 Edge 后运行 `npm run test:3d`、`npm run test:atlas`、`npm run test:m3`。用 `node tests/budget.mjs` 检查包含 .venv、.git、缓存、包和测试证据的整个目录，上限为 50,000,000,000 字节。
- 重制时先按分项来源说明准备原图和矢量。核心道路命令为 `python scripts/streets.py --full` 与 `node scripts/streets.mjs --full`，在全部本地高分影像和街区成品生成后执行 `node scripts/overviews.mjs`。全球增量用 `python scripts/planet-source.py` 和 `node scripts/earth-detail.mjs`，四城与河岸分别用 `python scripts/imagery.py cities` 和 `python scripts/regions.py river`。
- 本版未公开发布。Android 与 iPhone 真机仍待验收，浏览器模拟触控不能替代真机。
