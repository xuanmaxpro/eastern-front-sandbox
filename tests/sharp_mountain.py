"""Check native Carpathian tiles, including registration against the original 20 m mosaic."""
import hashlib
import json
from pathlib import Path
import sys
import warnings

import numpy as np
import rasterio as rio
from rasterio.enums import Resampling
from rasterio.errors import NotGeoreferencedWarning

warnings.filterwarnings('ignore', category=NotGeoreferencedWarning)
folder = Path('data/sharp/mountain')
meta = json.loads((folder/'metadata.json').read_bytes())
base = json.loads(Path('data/regions/sources.json').read_bytes())['mountain']
for field in ('grid','credit','license','date','sources','crs'):
    assert meta[field] == base[field], field
n,size = meta['n'],meta['tileSize']
assert (n,size,meta['gsd'],meta['width']) == (6,2048,10,12288)
assert abs(meta['displayMetres']*2-base['displayMetres']) < .001
assert meta['invalid'] < .0003 and len(meta['tiles']) == n*n
assert meta['size'] == sum(t['size'] for t in meta['tiles'])
coarse = np.zeros((3,n*size//2,n*size//2),dtype='uint8')
edges = {}
detail = []
seams = []
for i,entry in enumerate(meta['tiles']):
    y,x = divmod(i,n)
    name = f'{x}-{y}.webp'
    assert (entry['x'],entry['y'],entry['file']) == (x,y,name)
    data = (folder/name).read_bytes()
    assert len(data) == entry['size'] < 16*1024*1024
    assert hashlib.sha256(data).hexdigest() == entry['sha256']
    with rio.MemoryFile(data) as f, f.open() as src:
        assert src.width == src.height == size and src.count == 3
        rgb = src.read()
        assert not (rgb.max(axis=0)<2).any()
        h = size//2
        coarse[:,y*h:(y+1)*h,x*h:(x+1)*h] = src.read(out_shape=(3,h,h),resampling=Resampling.average)
    # A tile boundary should not stand out relative to its two immediate neighbours.
    for axis in (1,2):
        rows = np.moveaxis(rgb,axis,0)
        key = (axis,x if axis==1 else y)
        if (y if axis==1 else x)>0:
            d = np.abs(np.diff(np.concatenate([edges[key],rows[:2]]).astype('int16'),axis=0)).mean(axis=(1,2))
            seams.append(2*d[1]/(d[0]+d[2]))
        edges[key] = rows[-2:].copy()
    detail.append(np.abs(np.diff(rgb[1].astype('int16'),axis=1)).mean())

with rio.open('data/regions/mountain.webp') as ref:
    old = ref.read()
assert len(seams)==60 and max(seams)<1.5
correlation = np.corrcoef(coarse[:,::8,::8].ravel(),old[:,::8,::8].ravel())[0,1]
assert correlation > .96
old_detail = np.abs(np.diff(old[1].astype('int16'),axis=1)).mean()/2
gain = np.mean(detail)/old_detail
assert gain > 1.1
print('tiles',n*n,'bytes',meta['size'],'invalid',meta['invalid'])
print('max seam ratio',max(seams),'correlation',correlation,'green contrast ratio',gain)

if '--native' in sys.argv:
    # A clear forest window, crossing the 0-1 / 0-2 tile boundary, inside T34UFU alone.
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
    from sharp_mountain import read
    raw,score = read('S2A_T34UFU_20230829T093038_L2A')
    assert (score[4000:4600,850:1450]==2).all()
    source = np.rint(255*(raw[:,4000:4600,850:1450]/255)**.66).astype('int16')
    with rio.open(folder/'0-1.webp') as north, rio.open(folder/'0-2.webp') as south:
        published = np.concatenate([north.read()[:,-96:,850:1450],south.read()[:,:504,850:1450]],axis=1)
    with rio.open('data/regions/mountain.webp') as ref:
        previous = ref.read(window=rio.windows.Window(425,2000,300,300),out_shape=source.shape,
                            resampling=Resampling.bilinear)
    error = np.abs(source-published).mean()
    baseline = np.abs(source-previous).mean()
    assert error < .7*baseline
    print('native sample MAE',error,'20m upsample MAE',baseline)
