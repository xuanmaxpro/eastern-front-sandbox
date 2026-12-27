"""Check flight coverage, attribution, checksums, registration and non-duplicated area."""
from hashlib import sha256
import json
import math
from pathlib import Path
import sys
import warnings

import numpy as np
import rasterio as rio
from rasterio.errors import NotGeoreferencedWarning
from rasterio.transform import from_bounds
from rasterio.warp import reproject, transform, transform_bounds, Resampling

warnings.filterwarnings('ignore',category=NotGeoreferencedWarning)
root = Path('data/flights')
records = json.loads(Path('docs/flights/sources.json').read_bytes())
sites = json.loads((root/'manifest.json').read_bytes())
assert len(sites)==len(records)==10 and {s['id'] for s in sites}==records.keys()
assert all(s['city'] in ('kyiv','bakhmut') and 0<s['distanceKm']<50 and s['label'] for s in sites)
assert len({r['id'] for group in records.values() for r in group})==15
assert all(r['license']=='CC-BY 4.0' and r['url'].startswith('https://oin-hotosm-temp.s3.amazonaws.com/')
           for group in records.values() for r in group)
areas = {}
samples = {}
for key in sys.argv[1:] or records:
    folder = root/key
    meta = json.loads((folder/'metadata.json').read_bytes())
    assert meta['license']=='https://creativecommons.org/licenses/by/4.0/'
    assert all(s in meta['credit'] for s in ('OAM','CC BY 4.0','Open Imagery Network',records[key][0]['author']))
    assert meta['source']==records[key][0]['url'] and meta['crs']=='EPSG:3857'
    assert [{k:v for k,v in s.items() if k!='pixels'} for s in meta['sources']]==records[key]
    dates = sorted({s['date'] for s in records[key]})
    assert meta['date']==(dates[0] if len(dates)==1 else dates[0]+' ~ '+dates[-1])
    n,k = meta['n'],meta['tileSize']
    assert 1<=n<=8 and k==2048 and len(meta['tiles'])==n*n and meta['width']==n*k
    bounds = [meta[s] for s in ('west','south','east','north')]
    box = transform_bounds('EPSG:4326','EPSG:3857',*bounds)
    grid = from_bounds(*box,n*k,n*k)
    lon,lat = meta['focus']
    px,py = transform('EPSG:4326','EPSG:3857',[lon],[lat])
    u,v = map(int,(~grid)*(px[0],py[0]))
    assert 0<=u<n*k and 0<=v<n*k
    metres = grid.a*math.cos(math.radians(lat))
    assert abs(metres-meta['displayMetres'])<1e-8 and meta['gsd']-1e-5<=metres<.09
    valid = np.zeros((n*128,n*128),dtype='uint8')
    covered = 0
    for i,tile in enumerate(meta['tiles']):
        y,x = divmod(i,n)
        assert (tile['x'],tile['y'],tile['file'])==(x,y,f'{x}-{y}.webp')
        data = (folder/tile['file']).read_bytes()
        assert len(data)==tile['size']<16*1024*1024 and sha256(data).hexdigest()==tile['sha256']
        with rio.MemoryFile(data) as f, f.open() as photo:
            green = photo.read(2)
            assert green.shape==(k,k)
            alpha = photo.dataset_mask()
            assert np.all((alpha==0) | (alpha==255))
            covered += int(np.count_nonzero(alpha))
            valid[128*y:128*(y+1),128*x:128*(x+1)] = alpha[8::16,8::16]
            if (x,y)==(u//k,v//k):
                assert alpha[v%k,u%k]==255 and green[alpha>0].std()>8
    assert 0<covered==sum(s['pixels'] for s in meta['sources'])<(n*k)**2
    assert abs(covered/(n*k)**2-meta['coverage'])<1e-9
    assert sum(t['size'] for t in meta['tiles'])==meta['size']
    depth = math.ceil(math.log2(n))
    assert len(list(folder.rglob('*.webp')))==sum(math.ceil(n/2**z)**2 for z in range(depth+1))
    for z in range(depth):
        count = math.ceil(n/2**(depth-z))
        for y in range(count):
            for x in range(count):
                with rio.open(folder/str(z)/f'{x}-{y}.webp') as overview:
                    assert overview.shape==(k,k) and overview.read(2).shape==(k,k)
                    if z==0:
                        assert overview.dataset_mask()[v//2**depth,u//2**depth]>0
    areas[key] = covered*metres**2
    small = from_bounds(*box,*valid.shape)
    samples[key] = valid,small,metres
    paths = [Path('artifacts/m10/flights')/(s['id']+'.tif') for s in records[key]]
    iou = 'source check skipped (incomplete set)'
    if all(p.is_file() for p in paths):
        expected = np.zeros_like(valid)
        for source,item in zip(paths,records[key]):
            assert source.stat().st_size==item['size'] and sha256(source.read_bytes()).hexdigest()==item['sha256']
            with rio.open(source) as src:
                mask = src.dataset_mask(out_shape=(src.height//4,src.width//4),resampling=Resampling.nearest)
                dst = np.zeros_like(valid)
                reproject(mask,dst,src_crs=src.crs,src_transform=from_bounds(*src.bounds,*mask.shape[::-1]),
                          dst_crs='EPSG:3857',dst_transform=small,resampling=Resampling.nearest)
                expected |= dst
        iou = round(np.count_nonzero(expected & valid)/np.count_nonzero(expected | valid),5)
        assert iou>.98,(key,iou)
    print(key,n*n,'tiles',meta['size'],'bytes',round(metres*100,2),'cm',round(areas[key]),'m²','IoU',iou,flush=True)

if not sys.argv[1:]:
    # Only these two published frames intersect. Measure the overlap on a shared 16-pixel sampling grid.
    a,ga,metres = samples['osokorky']
    b,gb,_ = samples['patriotika']
    aligned = np.zeros_like(a)
    reproject(b,aligned,src_crs='EPSG:3857',src_transform=gb,dst_crs='EPSG:3857',dst_transform=ga,
              resampling=Resampling.nearest)
    overlap = np.count_nonzero(a & aligned)*(16*metres)**2
    assert 140000<overlap<180000
    total = sum(p.stat().st_size for p in root.rglob('*') if p.is_file())
    assert total<650_000_000
    print('Approximate overlap',round(overlap),'m², union',round(sum(areas.values())-overlap),'m², bytes',total)
