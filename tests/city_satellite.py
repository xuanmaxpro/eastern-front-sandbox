"""Check city frames, the subpixel operator and independent held-out gradients."""
import hashlib
import json
from pathlib import Path
import sys
import warnings

import numpy as np
import rasterio as rio
from rasterio.enums import Resampling
from rasterio.errors import NotGeoreferencedWarning

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import city_satellite as sat

warnings.filterwarnings('ignore',category=NotGeoreferencedWarning)
rng = np.random.default_rng(918)
reference = rng.normal(90,36,(256,256)).astype('float32')
invalid = np.zeros_like(reference,dtype=bool)
delta = np.array([.22,-.33])
target = sat.shift(reference,-delta)
assert np.allclose(sat.register(reference,target,invalid),delta,atol=.02)
low = target[::2,::2]
assert np.allclose(np.vdot(sat.project(reference,delta),low),np.vdot(reference,sat.project(low,delta,True)))
source = np.stack([reference]*3)
changed = source.copy()
changed[:,25:50,25:50] += 70
invalid[90:100,:] = True
obs = sat.observe(source,changed,invalid,np.zeros(2))
assert obs[1][30:45,30:45].max()==0 and obs[1][invalid].max()==0 and obs[1][10,10]==1
detail,_ = sat.reconstruct(source[0].repeat(2,0).repeat(2,1),reference,invalid,[obs])
assert not detail[60:90,60:90].any() and not detail[180:200].any()

frames = json.loads((sat.out/'sources.json').read_bytes())
quality = json.loads((sat.docs/'quality.json').read_bytes())
assert set(frames)==set(quality)==set(sat.cities)
for city,entry in frames.items():
    for field in ('grid','date','crs','source','credit','license','mask','file','displayMetres'):
        assert entry[field]==sat.baseline[city][field],(city,field)
    data = (sat.out/entry['file']).read_bytes()
    assert entry['size']==len(data)<16*1024*1024 and b'VP8L'==data[12:16]
    assert hashlib.sha256(data).hexdigest()==entry['sha256']
    assert len(set(entry['sources']))==len(entry['sources'])>=3
    assert entry['holdout'] not in entry['sources'] and entry['holdout'] in sat.catalog
    info = quality[city]
    assert entry['sources'][0]==info['anchor'] and entry['holdout']==info['holdout']['scene']
    assert all(info['candidates'][k]['meanWeight']>0 for k in entry['sources'][1:])
    scores = info['holdout']
    for k in ('single','lanczos','singleBackProjection'):
        assert scores[k]['samples']==scores['fusion']['samples']>1_000_000
        assert scores[k]['correlation']<scores['fusion']['correlation']
    assert scores['single']['mae']>scores['fusion']['mae']
    views = []
    for folder in (sat.original,sat.out):
        with rio.open(folder/entry['file']) as src:
            assert src.count==3 and src.width==src.height==entry['width']==2560 and entry['gsd']==10
            views.append(sat.luma(src.read().astype('float32')))
    assert np.corrcoef(views[0][::4,::4].ravel(),views[1][::4,::4].ravel())[0,1]>.96
    print(city,len(entry['sources']),'scenes',len(data),'bytes')
    if '--native' in sys.argv:
        # A different observation model: area averaging and signed central differences.
        rgb,bad,grid = sat.read(city,entry['holdout'])
        bad |= sat.mask(city,info['anchor'])[0]
        valid = sat.blur(sat.blur(bad.astype('float32')))==0
        dy,dx = scores['shiftYX']
        shifted = grid[0]*rio.Affine.translation(-dx,-dy),grid[1]
        web = rio.transform.from_bounds(*sat.bounds(city),2560,2560),'EPSG:3857'
        aligned = [sat.warp(v,web,shifted,bad.shape,Resampling.average) for v in views]
        valid &= sat.blur(sat.blur((aligned[0]==0).astype('float32')))==0
        edges = [np.concatenate([d[valid] for d in np.gradient(a)]) for a in [sat.luma(rgb),*aligned]]
        scores = [np.corrcoef(edges[0],d)[0,1] for d in edges[1:]]
        print('  gradient correlations',*scores)
        assert valid.sum()>1_000_000 and scores[1]>scores[0]

folder = Path('data/backdrop')
records = json.loads((folder/'sources.json').read_bytes())
tiles = {}
flights = Path('data/flights')
ids = [k for rec in records.values() for k in rec['sites']]
assert sorted(ids)==sorted(i['id'] for i in json.loads((flights/'manifest.json').read_bytes()))
for city,x,y,sites,box,scenes in sat.flight_grids():
    key = f'{x}-{y}'
    rec = records[key]
    assert rec['grid']==[12,x,y,2] and rec['sources']==scenes and rec['sites']==sites
    assert all(s[11:19]==rec['date'].replace('-','') for s in scenes)
    assert rec['gsd']==10 and rec['invalid']<.001 and rec['file']==key+'.webp'
    data = (folder/rec['file']).read_bytes()
    assert hashlib.sha256(data).hexdigest()==rec['sha256'] and len(data)==rec['size']<16*1024*1024
    with rio.open(folder/rec['file']) as src:
        assert src.count==3 and src.width==src.height==rec['width']==1280
        rgb = src.read()
        assert rgb.max(axis=0).min()>0
    for dy in range(2):
        for dx in range(2):
            tile = rgb[:,dy*640:(dy+1)*640,dx*640:(dx+1)*640]
            assert np.array_equal(tile,tiles.setdefault((x+dx,y+dy),tile))
    west,south,east,north = rio.warp.transform_bounds('EPSG:3857','EPSG:4326',*box)
    for site in sites:
        meta = json.loads((flights/site/'metadata.json').read_bytes())
        assert west<meta['west']<meta['east']<east and south<meta['south']<meta['north']<north
assert len(records)==6 and len(tiles)==20 and len(ids)==10
print(len(records),'backdrops covering',len(ids),'flights with',4*len(records)-len(tiles),'identical overlaps')
