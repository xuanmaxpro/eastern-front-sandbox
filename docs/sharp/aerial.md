# 基辅历史航拍

三幅无人机正射影像来自 OpenAerialMap。归属为 **Valerii Myronov / OpenAerialMap (OAM) / [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)**。原始目录记录的设备为 DJI Mavic Mini，原图坐标系为 EPSG:32636，像元间距约 5 厘米。

| 原始题名及来源元数据 | 采集日 | 原图像素 | 发布尺寸 | 索引 |
| --- | --- | ---: | ---: | --- |
| [St. Nicholas Roman Catholic Cathedral](https://oin-hotosm-temp.s3.amazonaws.com/6098b9105277360006c5bf6d/0/6098b9105277360006c5bf6e_meta.json) | 2021-05-09 | 9725 × 9502 | 6144 × 6144 | [教堂](../../data/sharp/cathedral/metadata.json) |
| [Park Tarasa Shevchenka](https://oin-hotosm-temp.s3.amazonaws.com/609ab900924d4600052699a9/0/609ab900924d4600052699aa_meta.json) | 2021-05-10 | 19757 × 19854 | 10240 × 10240 | [公园](../../data/sharp/park/metadata.json) |
| [Naberezhnoye Shosse](https://oin-hotosm-temp.s3.amazonaws.com/609b53603ac764000718b29c/0/609b53603ac764000718b29d_meta.json) | 2021-05-10 | 27122 × 27946 | 14336 × 14336 | [滨河公路](../../data/sharp/riverfront/metadata.json) |

处理方式为重投影到 EPSG:3857、按实际覆盖掩膜做双线性重采样、在外接正方形中按 2048 × 2048 切片并压缩为 WebP，质量参数 97。空白区和内部缺口保留透明。画面内可见屋顶与街面，未重建建筑网格。显示像元间距不等于实测定位精度。影像反映采集时的局部状况，不代表当前地貌或历史回放当日状况。

索引中的 `west,south,east,north` 给出整个正方形的经纬度外界。`focus` 给出覆盖内的一组经纬度。`coverage` 是非透明像素占比。`n` 为每边瓦片数，`{x}-{y}.webp` 从西北角起，x 向东、y 向南递增。每片有字节数与 SHA-256，原图网址和 SHA-256 位于 `sources`。

## 制备与复查

在项目目录中运行。首次下载需要网络。原 TIFF 及 OAM 目录缓存在 `artifacts/m9/`，部署只需要各自的瓦片和索引。

```powershell
.\.venv\Scripts\python.exe scripts/aerial.py
.\.venv\Scripts\python.exe scripts/sharp_aerial.py
.\.venv\Scripts\python.exe tests/sharp_aerial.py
```

[制备脚本](../../scripts/sharp_aerial.py)和[检查脚本](../../tests/sharp_aerial.py)支持在命令末尾指定 `cathedral`、`park` 或 `riverfront`。检查逐片验证解码、散列、掩膜和首屏焦点。若本机保留原 TIFF，还会核对源图散列，独立投影原始掩膜，再与发布版按 16 像素步长采样的有效范围比较交并比。

## 成品核验

| 样区及本机总览 | 首屏焦点 | 瓦片数 | 显示间距 | 有效覆盖率 | 掩膜交并比 | WebP 字节 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [教堂](../../artifacts/m9/overview-cathedral.png) | 教堂屋顶 | 9 | 8.15 厘米 | 66.35% | 0.99481 | 8,015,256 |
| [公园](../../artifacts/m9/overview-park.png) | 圆形广场 | 25 | 10.02 厘米 | 62.55% | 0.99680 | 27,028,976 |
| [滨河公路](../../artifacts/m9/overview-riverfront.png) | 桥头 | 49 | 10.06 厘米 | 55.37% | 0.99755 | 38,677,686 |

合计 83 片，共 73,721,918 字节。有效覆盖率以完整外接正方形为分母，包括图幅四周的透明区域。

