# 喀尔巴阡山 10 米影像

[成品清单](../../data/sharp/mountain/metadata.json) · [源影像清单](../regions/sentinel.json) · [重建脚本](../../scripts/sharp_mountain.py) · [检查脚本](../../tests/sharp_mountain.py)

## 范围与来源

与[原区域图](../regions/README.md)同一范围，西界约 23.5547°E，东界约 25.3125°E，纬度约 47.7541°N 至 48.9225°N。原图使用 20 米概览，这一版从 Sentinel-2 L2A 真彩色 COG 的原生 10 米图层读取相交块。投影后站点纬度处约 10.61 米/像素。图层包含多个观测日期，不能用于判定历史战役时的地表状态或单栋建筑高度。没有实测地面控制点，像素间距不能代表绝对定位误差。

- 数据采用 2023 年 8 月 26 日和 29 日六景，西部与东部的局部补充观测分别采自 8 月 14 日和 9 月 10 日。每景日期、来源地址及分类图地址均写入索引。
- 使用 20 米 SCL 分类图，最近邻重投影。优先避开分类 1、3、8、9、10、11，并剔除无数据像素。按地面距离保留原来的云边缓冲和渐变。南侧主景重合时，优先使用卷云较少的西部观测。北部用更宽的渐变带。仅在主景受影响的局部及缓冲区使用补充观测。`invalid` 是仍被分类为异常的像素比例，无法反映分类漏检。
- 先在 EPSG:3857 统一网格双线性重投影，拼接后对三个通道施加相同的 0.66 次幂曲线，再切成 36 片 WebP，质量参数 97。整幅为 12288 × 12288，每片 2048 × 2048。`grid=[11,1158,704,10]` 指原样区的地图范围。`n=6` 指成品每边瓦片数。文件名 `{x}-{y}.webp` 自西北角起，x 向东、y 向南增加，均从 0 到 5。索引按先行后列排列。
- Contains modified Copernicus Sentinel data 2023. [AWS 开放数据目录](https://registry.opendata.aws/sentinel-2-l2a-cogs/) · [Copernicus 使用说明](https://documentation.dataspace.copernicus.eu/FAQ.html) · [SCL 类别](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/S2L2A.html)

## 重建与检查

从项目根目录运行，沿用项目虚拟环境中的 Python、NumPy 和 rasterio。首次重建按范围下载约 613 MB 真彩色块，另含 SCL 和文件头，网络中断后可重跑。缓存位于 `artifacts/sharp/mountain/`，发布文件位于 `data/sharp/mountain/`。

```powershell
.\.venv\Scripts\python.exe scripts/sharp_mountain.py download build
.\.venv\Scripts\python.exe tests/sharp_mountain.py --native
```

省略 `--native` 时仅检查本地成品，覆盖文件散列、行列顺序、可解码尺寸、空像素、60 条内接缝和与原区域图的配准。加上 `--native` 时另用 T34UFU 的真彩色原图做对照，缓存缺失会联网。取 x=850 至 1449、y=4000 至 4599 的 600 × 600 无云窗口，跨越两个相邻瓦片。用相同的重投影和亮度曲线处理原图，以其 RGB 作为参考，比较本次成品及旧图双线性放大的逐通道平均绝对差。

## 实测结果

- 共 54,697,956 字节，每片为 1,249,180 至 1,875,628 字节。全幅无空像素，剩余 SCL 异常标记约 0.01848%。部分有效观测的原始 RGB 为零，已保留这些样本参与双线性插值。
- 新图缩小一半后与旧图的抽样 RGB 相关系数为 0.9890。60 条分片边界与紧邻两行或两列相比，平均通道差的最大比值为 1.22，低于检查阈值 1.5。
- 在指定窗口内，旧图放大与原生重投影的平均绝对差为 3.503，新版为 1.610，通道值范围 0 至 255。此对照检验影像细节保留情况，未量测地面位置误差。

[本机局部对照，左侧为旧图放大，右侧为新版](../../artifacts/sharp/mountain/comparison.png)

