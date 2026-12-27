"""Build the full 12288-square Carpathian mosaic from the native 10 m TCI bands."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
import math
from pathlib import Path
import sys
import tempfile
import warnings

import numpy as np
import rasterio as rio
from rasterio.errors import NotGeoreferencedWarning
from rasterio.transform import from_bounds
from rasterio.warp import reproject, transform_bounds, Resampling

from regions import bounds, halo, inputs, ranged, scenes

work = Path('artifacts/sharp/mountain')
out = Path('data/sharp/mountain')
reference = json.loads(Path('data/regions/sources.json').read_bytes())['mountain']
items = [s['id'] for s in reference['sources']]
box = bounds('mountain')
n,size = 6,2048
width = n*size
grid = from_bounds(*box,width,width)


def fetch(asset,name,start=0,end=None):
    total = asset['file:size']
    end = total if end is None else end
    assert asset['href'].startswith('https://e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com/sentinel-2-c1-l2a/')
    assert 0 <= start < end <= total and end-start < 25_000_000
    p = ranged(asset['href'],work/name,start,end,total)
    if end-start == total:
        assert '1220'+sha256(p.read_bytes()).hexdigest() == asset['file:checksum']
    return p


def native(item):
    asset = inputs[item]['visual']
    header = fetch(asset,item+'.header',0,16384)
    u,v,right,bottom = inputs[item].get('clip',[0,0,1,1])
    area = rio.windows.bounds(rio.windows.Window(u,v,right-u,bottom-v),from_bounds(*box,1,1))
    jobs = []
    with rio.open(header) as src:
        assert src.res == (10,10) and src.profile['interleave']=='pixel'
        w = rio.windows.from_bounds(*transform_bounds('EPSG:3857',src.crs,*area),transform=src.transform)
        window = rio.windows.Window(math.floor(w.col_off)-4,math.floor(w.row_off)-4,
            math.ceil(w.width)+9,math.ceil(w.height)+9).intersection(rio.windows.Window(0,0,src.width,src.height))
        dy,dx = src.block_shapes[0]
        a = int(window.col_off)//dx
        b = int(window.col_off+window.width-1)//dx
        for y in range(int(window.row_off)//dy,int(window.row_off+window.height-1)//dy+1):
            # GDAL's TIFF domain exposes offsets for the current (native) image directory.
            start = int(src.get_tag_item(f'BLOCK_OFFSET_{a}_{y}','TIFF',bidx=1))-4
            end = int(src.get_tag_item(f'BLOCK_OFFSET_{b}_{y}','TIFF',bidx=1))+4
            end += int(src.get_tag_item(f'BLOCK_SIZE_{b}_{y}','TIFF',bidx=1))
            # Preserve the single full row already used by the 20 m cross-check.
            step = end-start if start==58136143 else 4_000_000
            for offset in range(start,end,step):
                jobs.append((asset,item+'-'+str(offset)+'.chunk',offset,min(end,offset+step)))
    return header,window,jobs


def download():
    jobs = [(inputs[i]['scl'],i+'-SCL.tif') for i in items]
    jobs.extend(job for item in items for job in native(item)[2])
    with ThreadPoolExecutor(12) as pool:
        for i,path in enumerate(pool.map(lambda args:fetch(*args),jobs),1):
            print(i,path.name,path.stat().st_size,flush=True)


def read(item):
    header,window,jobs = native(item)
    dest = dict(dst_crs='EPSG:3857',dst_transform=grid)
    rgb = np.zeros((3,width,width),dtype='uint8')
    with tempfile.NamedTemporaryFile(dir=work,suffix='.tif',delete_on_close=False) as tif:
        tif.write(header.read_bytes())
        for job in jobs:
            tif.seek(job[2])
            tif.write(fetch(*job).read_bytes())
        tif.close()
        with rio.open(tif.name) as src:
            # TCI has valid black samples in SCL classes 4/5. Keep them in the
            # native bilinear kernel and use the scene mask for coverage.
            reproject(src.read(window=window),rgb,src_transform=src.window_transform(window),
                      src_crs=src.crs,resampling=Resampling.bilinear,**dest)
    mask = np.zeros((width,width),dtype='uint8')
    with rio.open(fetch(inputs[item]['scl'],item+'-SCL.tif')) as source:
        reproject(rio.band(source,1),mask,resampling=Resampling.nearest,**dest)
    score = np.array([0,1,2,1,2,2,2,2,1,1,1,1],dtype='uint8')[mask]
    score[~rgb.any(axis=0)] = 0
    return rgb,score

def fringe(score):
    # Work at the 20 m mask cadence, retaining the previous ground distance around clouds.
    return halo((score==1).reshape(width//2,2,width//2,2).any(axis=(1,3)))


def compose():
    rgb = np.zeros((3,width,width),dtype='uint8')
    rank = np.zeros((width,width),dtype='uint8')
    eastern = np.zeros_like(rank,dtype=bool)
    for item in items:
        print('Read native',item,flush=True)
        pixels,score = read(item)
        patch = 'clip' in inputs[item]
        east = item.startswith('S2A_T35')
        if patch or east:
            priority = fringe(rank)
        if east:
            haze = fringe(score)
            edge = width-np.argmax(rank[:,::-1]>0,axis=1)
        # Full scene projection before splitting. Stripes bound temporary array memory.
        for start in range(0,width,256):
            band = slice(start,start+256)
            target = rgb[:,band]
            view = pixels[:,band]
            old = rank[band]
            new = score[band]
            if patch or east:
                clear = new==2
                if patch:
                    y,x = np.where(clear)
                    blend = priority[(y+start)//2,x//2]/16
                else:
                    y,x = np.where(clear & (old==2) & ~eastern[band])
                    row = y+start
                    south = np.clip((row/width-.35)/.32,0,1)
                    blend = (1-south)*np.clip((x/width-.47)/.16,0,1)+south*np.clip((x-edge[row]+416)/352,0,1)
                    blend = np.maximum(blend,priority[row//2,x//2]/16)
                    blend = np.minimum(blend,1-haze[row//2,x//2]/16)
                    eastern[band] |= clear
                target[:,y,x] = (target[:,y,x]*(1-blend)+view[:,y,x]*blend).round().astype('uint8')
            np.copyto(target,view,where=new>old)
            np.maximum(old,new,out=old)
        del pixels,score,target,view,new
    return rgb,rank


def publish(rgb,rank):
    assert np.all(rank>0)
    invalid = float((rank==1).mean())
    assert invalid < .0003
    out.mkdir(parents=True,exist_ok=True)
    tone = np.rint(255*(np.arange(256)/255)**.66).astype('uint8')
    tiles = []
    for y in range(n):
        for x in range(n):
            chunk = tone[rgb[:,y*size:(y+1)*size,x*size:(x+1)*size]]
            path = out/f'{x}-{y}.webp'
            with rio.open(path,'w',driver='WEBP',width=size,height=size,count=3,dtype='uint8',quality=97) as dst:
                dst.write(chunk)
            data = path.read_bytes()
            tiles.append(dict(x=x,y=y,file=path.name,size=len(data),sha256=sha256(data).hexdigest()))
        print('Encoded row',y,flush=True)
    meta = {k:reference[k] for k in ('credit','date','license','grid','sources','crs','source')}
    assert meta['grid']==scenes['mountain']['grid']
    spacing = (box[2]-box[0])*math.cos(math.radians(scenes['mountain']['lat']))/width
    meta.update(n=n,tileSize=size,width=width,gsd=10,displayMetres=spacing,invalid=invalid,
                size=sum(t['size'] for t in tiles),tiles=tiles)
    (out/'metadata.json').write_text(json.dumps(meta,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print('Ready',meta['size'],invalid,spacing)


if __name__=='__main__':
    warnings.filterwarnings('ignore',category=NotGeoreferencedWarning)
    work.mkdir(parents=True,exist_ok=True)
    if 'download' in sys.argv:
        download()
    if 'build' in sys.argv:
        publish(*compose())


