# 新增历史航拍

在地图中按[点位清单](../../data/flights/manifest.json)选择航拍。基辅东岸新增 5 处，基辅州另有 3 处。其余 2 处位于巴赫穆特西北方约 40–50 公里处。表中距离为沙盘城市默认中心至航拍焦点的球面直线距离。基辅原有的[教堂、公园、滨河公路](../sharp/aerial.md)继续保留。

| 点位与瓦片索引 | 距离 km | 采集日 | 摄影者 | 显示间距 cm | 有效面积 km² | 掩膜交并比 |
| --- | ---: | --- | --- | ---: | ---: | ---: |
| [彩色住宅区](../../data/flights/comfort/metadata.json) | 6.9 | 2018-09-22 | Artem V | 5.53 | 0.32437 | 0.99888 |
| [奥索科尔基](../../data/flights/osokorky/metadata.json) | 9.7 | 2018-09-29 | Artem V | 6.43 | 0.39919 | 0.99878 |
| [帕特里奥蒂卡](../../data/flights/patriotika/metadata.json) | 9.7 | 2018 年 8 月 7、16、18、19 日 | Artem V | 7.05 | 0.63844 | 0.99939 |
| [胜利公园](../../data/flights/peremoga/metadata.json) | 6.4 | 2021-06-08 | Peremoga | 6.00 | 0.02237 | 0.99429 |
| [胜利公园北侧](../../data/flights/northpark/metadata.json) | 6.2 | 2021-06-08 | Peremoga | 7.03 | 0.04001 | 0.99655 |
| [夏斯利韦村](../../data/flights/schaslyve/metadata.json) | 20.3 | 2018-09-30 | Artem V | 5.48 | 0.35134 | 0.99909 |
| [特里皮利亚河岸](../../data/flights/trypillia/metadata.json) | 39.3 | 2021 年 6 月 25、28 日 | And | 6.50 | 0.36981 | 0.99951 |
| [特里皮利亚光荣公园](../../data/flights/glorypark/metadata.json) | 40.8 | 2021-07-10 | And | 3.58 | 0.05412 | 0.99929 |
| [赖霍罗多克](../../data/flights/raihorodok/metadata.json) | 40.7 | 2020-07-29 | Valerii Myronov | 7.69 | 0.41648 | 0.99885 |
| [蓝湖](../../data/flights/bluelakes/metadata.json) | 48.7 | 2020-07-30 | Valerii Myronov | 5.90 | 0.22030 | 0.99831 |

10 处主图共 399 片，加上 147 片分级概览和 11 个索引，合计 365,900,066 字节。奥索科尔基与帕特里奥蒂卡两组照片拍摄日期不同，分别保留了原有边缘。在每 16 个显示像素抽样的公共网格上估算，二者重合约 0.157 km²。扣除重叠后，新增覆盖约 **2.68 km²**，与原有 3 处合计约 **4.66 km²**。

[本机总览](../../artifacts/m10/flights/contact.png)按表格顺序排列，每行 5 处，各图比例尺独立。[带原图的核验记录](../../artifacts/m10/flights/verification.txt)中的交并比为发布掩膜与独立重投影的原始掩膜在采样网格上的重合度。[只带成品的离线复检](../../artifacts/m10/flights/offline.txt)在隔离目录中运行，原始 TIFF 和项目构建文件均未放入。两次核验得到相同的覆盖面积和字节数。

## 数据来源

15 幅历史正射图合计 703,931,291 字节，由 Artem V、Peremoga、And、Valerii Myronov 通过 [OpenAerialMap / Open Imagery Network](https://openaerialmap.org/about/) 发布，逐幅依据 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 再分发。[原图清单](./sources.json)记录作者、题名、OAM 编号、下载链接、采集日、传感器、目录像元间距及 SHA-256。日期取原始记录的 UTC 采集起始日。

查询 [基辅](https://api.openaerialmap.org/meta?bbox=29.7,50.0,31.35,50.9) 得 16 幅，扣除原有 3 幅后新增 13 幅。[巴赫穆特](https://api.openaerialmap.org/meta?bbox=37.25,48.15,38.8,49.1) 得 2 幅，均在城区之外。[阿夫杰耶夫卡](https://api.openaerialmap.org/meta?bbox=37.0,47.65,38.5,48.6) 和 [马里乌波尔](https://api.openaerialmap.org/meta?bbox=36.8,46.65,38.3,47.6) 两个矩形窗口本次均返回 0 幅。查询仅反映当时的 OAM 目录。乌克兰地籍部门[说明公开地图访问受限](https://land.gov.ua/do-uvagy-rozrobnykiv-dokumentacziyi-iz-zemleustroyu-ta-oczinky-zemel/)，本次未使用该服务。

## 覆盖口径

以原图有效像素掩膜为准，投影至 EPSG:3857，双线性重采样，分为 2048 × 2048 像素 WebP，主图质量参数 97。缺口和未拍摄区域保持透明。帕特里奥蒂卡拼合 4 幅，特里皮利亚河岸拼合 3 幅。覆盖重叠时优先使用较晚的有效样本，同日按原图清单顺序取值。各来源的实际使用像素数见索引中的 `sources[].pixels`。照片的季节、光照和配准有差异，接缝附近可见色差和局部错位。

目录 `gsd` 为上传记录中的像元间距，拼接时汇总值取各原图最大值。部分源图采用 Web Mercator，其地图投影单位与当地地面距离有差别。表中显示间距按焦点纬度作余弦修正。各区面积用非透明像素数乘以显示间距的平方估算。像元间距不能代替定位精度，历史照片也无法说明其他日期的地表状况。

## 重制和核对

仅检查现成航拍时，保留 `data/flights/`、`docs/flights/sources.json` 和 `tests/extra_aerial.py` 的相对路径，在已安装 NumPy 和 Rasterio 的 Python 环境中执行最后一条命令即可。检查会逐片解码，核对主图散列、有效区域、焦点和概览层。若有整组原图，还会检查源文件散列并独立重投影掩膜。原图不齐时该组的原图比对会标为跳过。

从头制备时，在项目根目录依次执行以下命令。沿用项目内 Python 环境、Node 依赖和已生成的 `public/m3/manifest.json`。首次下载需要网络，原图按 OAM 编号缓存在 `artifacts/m10/flights/`。

```powershell
.\.venv\Scripts\python.exe -X utf8 scripts/extra_aerial.py
$flights = Get-Content -Raw -Encoding UTF8 data/flights/manifest.json | ConvertFrom-Json
node scripts/overviews.mjs ($flights | ForEach-Object { "../flights/$($_.id)" })
.\.venv\Scripts\python.exe -X utf8 tests/extra_aerial.py
```

[制备脚本](../../scripts/extra_aerial.py)和[检查脚本](../../tests/extra_aerial.py)可接一个或多个点位编号。整组核验还会估算相邻图幅重叠面积并检查总字节数。
