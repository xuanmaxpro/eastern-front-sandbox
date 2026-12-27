"""Compare locally available Terrarium and GLO-30 DSMs. No ground control is implied."""
import csv
from hashlib import sha256
import json
import math
from pathlib import Path
import warnings
import numpy as np
import rasterio
from rasterio.errors import NotGeoreferencedWarning

folder = Path('artifacts/m5')
output = Path('docs/m5')
points = list(csv.DictReader(open('test-results/m3/points.csv', encoding='utf8')))
records = {}
inputs = {}


def sample(data, u, v):
    i, j = math.floor(u), math.floor(v)
    assert 0 <= i < data.shape[1]-1 and 0 <= j < data.shape[0]-1
    cell = data[j:j+2, i:i+2]
    assert not np.ma.is_masked(cell) and np.isfinite(cell).all()
    return float(np.array([1-v+j, v-j]) @ cell @ np.array([1-u+i, u-i]))


def add(area, lon, lat, value):
    key = f'Copernicus_DSM_COG_10_N{int(lat)}_00_E{int(lon):03}_00_DEM'
    if key not in inputs:
        path = folder / (key+'.tif')
        with rasterio.open(path) as grid:
            assert grid.crs.to_epsg() == 4326
            grid.checksum(1)
            inputs[key] = (grid.read(1, masked=True), ~grid.transform, sha256(path.read_bytes()).hexdigest())
    data, transform, _ = inputs[key]
    u, v = transform * (lon, lat)
    records.setdefault(area, []).append(value - sample(data, u-.5, v-.5))


for row in points:
    if row['scene'] not in ('river','kyiv','bakhmut','avdiivka','mariupol'):
        continue
    n = 256 << int(row['zoom'])
    lon = float(row['x_px'])/n*360-180
    lat = math.degrees(math.atan(math.sinh(math.pi*(1-2*float(row['y_px'])/n))))
    add(row['scene'], lon, lat, float(row['detail_m']))

# Restrict the mountain sample to the single GLO tile available locally.
warnings.filterwarnings('ignore', category=NotGeoreferencedWarning)
for i in range(6):
    for j in range(5):
        lon, lat = 24+(i+.5)/6, 48+(j+.5)/5
        for z in [8, 11]:
            x = (lon+180)/360*(256 << z)
            y = (1-math.asinh(math.tan(math.radians(lat)))/math.pi)*(128 << z)
            root = 'public/geo/dem' if z == 8 else 'data/terrain'
            with rasterio.open(f'{root}/{z}/{int(x//256)}/{int(y//256)}.png') as tile:
                r,g,b = tile.read([1,2,3]).astype(float)
                add('mountain-z'+str(z), lon, lat, sample(r*256+g+b/256-32768, x%256-.5, y%256-.5))

assert len(records) == 7 and all(len(row) == 30 for row in records.values())
report = {'tiles':{k:v[2] for k,v in inputs.items()},'terrariumMinusGlo30Metres':{}}
for area, row in records.items():
    absolute = np.abs(row)
    stats = dict(n=len(row), mean=round(np.mean(row),2), medianAbs=round(np.median(absolute),2),
                 p95Abs=round(np.quantile(absolute,.95,method='inverted_cdf'),2), maxAbs=round(max(absolute),2))
    print(area, *stats.values())
    report['terrariumMinusGlo30Metres'][area]=stats
(output / 'glo30.json').write_text(json.dumps(report, indent=2)+'\n', encoding='utf8')
