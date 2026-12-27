"""Check aerial tile hashes, transparent coverage, photo focus and native mask registration."""
from hashlib import sha256
import json
from pathlib import Path
import sys
import warnings

import numpy as np
import rasterio as rio
from rasterio.enums import Resampling
from rasterio.errors import NotGeoreferencedWarning
from rasterio.transform import from_bounds
from rasterio.warp import reproject, transform, transform_bounds

warnings.filterwarnings('ignore',category=NotGeoreferencedWarning)
for key in sys.argv[1:] or ('cathedral','park','riverfront'):
    folder = Path('data/sharp')/key
    meta = json.loads((folder/'metadata.json').read_bytes())
    credit = meta['credit']
    assert all(word in credit for word in ('Valerii Myronov','OAM','CC BY 4.0'))
    assert meta['license']=='https://creativecommons.org/licenses/by/4.0/'
    assert meta['gsd']==.05 and .08 < meta['displayMetres'] < .105
    assert meta['date'] in ('2021-05-09','2021-05-10')
    n,k = meta['n'],meta['tileSize']
    assert k==2048 and len(meta['tiles'])==n*n and meta['width']==n*k
    bounds = [meta[part] for part in ('west','south','east','north')]
    box = transform_bounds('EPSG:4326','EPSG:3857',*bounds)
    x,y = transform('EPSG:4326','EPSG:3857',[meta['focus'][0]],[meta['focus'][1]])
    grid = from_bounds(*box,n*k,n*k)
    u,v = map(int,(~grid)*(x[0],y[0]))
    assert 0 <= u < n*k and 0 <= v < n*k
    valid = np.zeros((n*128,n*128),dtype='uint8')
    covered = 0
    for i,tile in enumerate(meta['tiles']):
        y,x = divmod(i,n)
        assert (tile['x'],tile['y'],tile['file'])==(x,y,f'{x}-{y}.webp')
        data = (folder/tile['file']).read_bytes()
        assert len(data)==tile['size']<16*1024*1024
        assert sha256(data).hexdigest()==tile['sha256']
        with rio.MemoryFile(data) as f, f.open() as photo:
            assert photo.shape==(k,k)
            alpha = photo.dataset_mask()
            assert np.all((alpha==0) | (alpha==255))
            covered += np.count_nonzero(alpha)
            valid[128*y:128*(y+1),128*x:128*(x+1)] = alpha[8::16,8::16]
            if (x,y)==(u//k,v//k):
                assert alpha[v%k,u%k]==255
                assert photo.read(2)[alpha>0].std() > 8
    assert abs(covered/(n*k)**2-meta['coverage'])<1e-9
    assert 0<covered<(n*k)**2
    assert sum(t['size'] for t in meta['tiles'])==meta['size']
    source = Path('artifacts/m9')/(key+'.tif')
    if source.exists():
        assert sha256(source.read_bytes()).hexdigest()==meta['sources'][0]['sha256']
        # Independent direct check of the original internal mask at a reduced resolution.
        with rio.open(source) as src:
            sampled = src.dataset_mask(out_shape=(src.height//8,src.width//8),resampling=Resampling.nearest)
            expected = np.zeros_like(valid)
            reproject(sampled,expected,src_crs=src.crs,src_transform=from_bounds(*src.bounds,*sampled.shape[::-1]),
                      dst_crs='EPSG:3857',dst_transform=from_bounds(*box,*valid.shape),resampling=Resampling.nearest)
        overlap = np.count_nonzero(expected & valid)/np.count_nonzero(expected | valid)
        assert overlap > .98, overlap
        print(key,'mask intersection / union',round(overlap,5))
    print(key,len(meta['tiles']),meta['coverage'],meta['size'],meta['focus'])
