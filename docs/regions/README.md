# 三个样区的离线卫星影像

[成品和索引](../../data/regions/) · [Sentinel-2 场景清单](./sentinel.json) · [制备脚本](../../scripts/regions.py) · [离线检查](../../tests/regions.py)

| 样区 | 观测时间 | 实际采用的源图层 | 输出尺寸 | 站点纬度处的显示间距 |
| --- | --- | --- | ---: | ---: |
| 东欧 | 2004 年 7 月合成 | NASA Blue Marble C1，标称 500 米 | 4096 × 4096 | 约 395 米 |
| 喀尔巴阡山 | 2023 年 8 月 14 日至 9 月 10 日 | Sentinel-2 L2A，20 米概览层 | 6144 × 6144 | 约 21.23 米 |
| 第聂伯河岸 | 2023 年 9 月 24 日 | Sentinel-2 L2A，10 米原图 | 1280 × 1280 | 约 9.73 米 |

三张图按三维样区的瓦片范围重投影到 EPSG:3857。显示间距随纬度变化。插值后的像素数不能证明更高的源分辨率或绝对定位精度。卫星参考图与历史战役日期独立，不能直接判读单栋建筑的高度、出入口或桥面标高。

## 处理和核验

- 东欧使用 21600 × 21600 的 C1 图幅。原图含地形和海深着色。将结果缩回全球七月纹理的同一窗口，RGB 相关系数为 0.9893。
- 河岸与基辅采用相同的源观测。两幅图重叠 640 × 1280 像素，解码后的 RGB 平均绝对差为 1.23 个灰度级，相关系数为 0.9986。
- 山地以 8 月 29 日西部四景及 8 月 26 日东部两景为主。北部在画面宽度的 47% 至 63% 区间渐变拼接，南部拼接区随西部影像的边缘向东移，减少东南部积云影响。若主景均受影响，就在西侧使用 8 月 14 日、东侧使用 9 月 10 日的清晰观测。云边界向外延伸 8 像素，再渐变 16 像素。最后对三个通道统一应用 0.66 次幂曲线，提亮森林暗部。图上真实地物可能在不同采集日之间发生变化。
- Sentinel-2 真彩色纹理采用双线性重采样。20 米 SCL 分类采用最近邻，排除无数据像素，并优先避开 1、3、8、9、10、11 类。缺少更清晰备选时保留可见原始纹理。索引中的 `invalid` 是合成后仍被分类标记的像素比例，NASA 图单独记录全黑像素比例。分类可能漏检，未做地面控制点测量。

## 复核与重建

在项目目录使用项目虚拟环境中的 Python 3.14、rasterio 1.5.2 和 NumPy 2.5.5。

```powershell
.\.venv\Scripts\python.exe tests/regions.py
```

离线检查读取现有成品、网格清单、基辅及全球七月参考图。需要重新制备时运行以下命令，首次执行要联网。

```powershell
.\.venv\Scripts\python.exe scripts/regions.py download river mountain east
```

可用 `python tests/regions.py --native` 复算一次源图对照。缓存缺失时，另下载约 19 MB 的 T34UGU 北部原图条带。将 10 米真彩色每 2 × 2 像素取均值，与 20 米概览逐像素比较。2,674,000 个共同有效像素的通道平均绝对差为 0.25，P95 为 0.50，相关系数为 0.99994。这个样本仅验证选定概览的降采样保真度。

`artifacts/regions/` 缓存输入，`data/regions/` 保存发布用 WebP 和来源索引。脚本核对 NASA 图和完整 SCL 的 SHA-256。真彩色 COG 仅按范围读取相交块，目录给出的原文件哈希只用于溯源。输出图另有独立的 SHA-256、字节数及源地址。重建沿用固定场景，首批真彩色范围请求约 163 MB、SCL 约 11 MB、NASA 约 88 MB。

## 来源与署名

- Contains modified Copernicus Sentinel data 2023. [AWS 开放数据目录](https://registry.opendata.aws/sentinel-2-l2a-cogs/) · [Copernicus 使用说明](https://documentation.dataspace.copernicus.eu/FAQ.html) · [L2A 波段和分类](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/S2L2A.html)
- [NASA Earth Observatory / Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/)，2004 年 7 月，含地形和海深的 500 米 C1 图幅。

