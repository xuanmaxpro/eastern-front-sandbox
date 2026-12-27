"""Check registration, attribution and real pixel coverage of all regional plates."""
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import warnings

import numpy as np
import rasterio
from rasterio.errors import NotGeoreferencedWarning
from rasterio.enums import Resampling

warnings.filterwarnings('ignore', category=NotGeoreferencedWarning)
folder = Path('data/regions')
catalog = json.loads((folder/'sources.json').read_text(encoding='utf8'))
scenes = {s['id']:s for s in json.loads(Path('public/m3/manifest.json').read_bytes())['scenes']}
stac = json.loads(Path('docs/regions/sentinel.json').read_bytes())
for key, minimum, gsd in [('river',2560,10), ('mountain',6144,20), ('east',4096,500)]:
    info = catalog[key]
    assert info['crs'] == 'EPSG:3857' and info['grid'] == scenes[key]['grid']
    assert info['date'] and info['license'].startswith('https://') and info['credit']
    assert info['gsd'] == gsd and 0 < info['displayMetres'] < 1.1*gsd
    assert info['invalid'] < .003 and all(s['url'].startswith('https://') for s in info['sources'])
    dates = sorted(set(s['date'] for s in info['sources']))
    assert info['date'] == (dates[0] if len(dates)==1 else dates[0]+' 至 '+dates[-1])
    if key != 'east':
        for source in info['sources']:
            scene = stac[source['id']]
            assert source['url'] == scene['visual']['href'] and source['mask'] == scene['scl']['href']
            assert source['date'].replace('-','') == source['id'].split('_')[2][:8]
    data = (folder / info['file']).read_bytes()
    assert len(data) == info['size'] <= 16*1024*1024
    assert hashlib.sha256(data).hexdigest() == info['sha256']
    with rasterio.MemoryFile(data) as f, f.open() as image:
        assert image.width == image.height == info['width'] >= minimum
        channels = image.read(out_shape=(3, 512, 512),resampling=Resampling.bilinear)
        if key == 'river':
            # Adjacent Kyiv and river grids overlap by exactly half the image width.
            kyiv = json.loads(Path('public/atlas/sources.json').read_bytes())['kyiv']
            z,x,y,n = info['grid']
            assert kyiv['grid']==[z,x-1,y,n] and n==2 and kyiv['source']==info['source']
            with rasterio.open('public/atlas/kyiv.webp') as reference:
                assert reference.width == reference.height == image.width
                mid=image.width//2
                river = image.read()[:,:,:mid].astype('float32')
                city = reference.read()[:,:,mid:].astype('float32')
                delta = river-city
                if len(kyiv.get('sources',[]))<2:
                    assert np.abs(delta).mean() < 3
                else:
                    # Compare colours at 4x4 scale and require a unique full-resolution gradient peak.
                    coarse = delta.reshape(3,image.height//4,4,mid//4,4).mean(axis=(2,4))
                    assert np.abs(coarse).mean(axis=(1,2)).max() < 3
                    edges = np.stack(np.gradient(river.mean(axis=0)))[:,2:-2,2:-2].ravel()
                    other = np.stack(np.gradient(city.mean(axis=0)))
                    def correlation(dy,dx):
                        shifted = other[:,2+dy:image.height-2+dy,2+dx:mid-2+dx]
                        return np.corrcoef(edges,shifted.ravel())[0,1]
                    aligned = correlation(0,0)
                    offset = max(correlation(*d) for d in [(0,1),(0,-1),(1,0),(-1,0)])
                    assert aligned>.97 and aligned>offset+.10
                    print('Kyiv overlap RGB MAE (4x4)',np.abs(coarse).mean(),'gradient correlations',aligned,offset)
        if key == 'east':
            # Check the C1 hemisphere, orientation and registration against the existing July globe.
            z,x,y,n = info['grid']
            with rasterio.open('public/atlas/july.webp') as reference:
                k = reference.width//(2**z)
                window = rasterio.windows.Window(x*k,y*k,n*k,n*k)
                reference_rgb = reference.read(window=window)
                detail = image.read(out_shape=reference_rgb.shape,resampling=Resampling.bilinear)
                assert np.corrcoef(reference_rgb.ravel(),detail.ravel())[0,1] > .90
    assert np.all(channels.std(axis=(1,2)) > 8)
    assert (channels.max(axis=0) < 2).mean() < .001
    assert (channels.min(axis=0) > 250).mean() < .015
    print(key, info['width'], info['date'], info['size'], info['invalid'])


if '--native' in sys.argv:
    # Spot check a full 10 m row against the first overview of this fixed version of T34UGU.
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
    from scripts.regions import cog_files, fetch, work
    item = 'S2A_T34UGU_20230829T093038_L2A'
    _,_,head,rows = cog_files(item)
    original = (stac[item]['visual'],item+'-58136143.chunk',58136143,76698028)
    with tempfile.NamedTemporaryFile(dir=work,suffix='.tif',delete_on_close=False) as f:
        f.write(head)
        for part in [original,rows[0]]:
            f.seek(part[2])
            f.write(fetch(*part).read_bytes())
        f.close()
        with rasterio.open(f.name) as source:
            native = source.read(window=rasterio.windows.Window(0,0,10980,1024))
        with rasterio.open(f.name,overview_level=0) as source:
            small = source.read(window=rasterio.windows.Window(0,0,5490,512))
    average = native.reshape(3,512,2,5490,2).mean(axis=(2,4))
    valid = small.any(axis=0) & average.any(axis=0)
    delta = np.abs(average[:,valid]-small[:,valid])
    corr = np.corrcoef(average[:,valid].ravel(),small[:,valid].ravel())[0,1]
    assert valid.sum()==2674000 and np.quantile(delta,.95)<=.5 and corr>.999
    print('T34UGU',valid.sum(),delta.mean(),np.quantile(delta,.95),corr)
