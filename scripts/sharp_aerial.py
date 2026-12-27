"""Reproject the three downloaded Kyiv orthophotos and preserve their coverage masks."""
from hashlib import sha256
import json
import math
from pathlib import Path
import sys
import warnings

import numpy as np
import rasterio as rio
from rasterio.enums import Resampling
from rasterio.errors import NotGeoreferencedWarning
from rasterio.transform import from_bounds
from rasterio.warp import reproject, transform_bounds
from rasterio.windows import Window

from aerial import photos,sites,work

size = 2048
mercator = 'EPSG:3857'
# Points checked on the images at the church roof, circular plaza and bridge approach.
positions = {'cathedral':[30.517616,50.426893],'park':[30.5130071,50.4417471],
             'riverfront':[30.5327905,50.45541]}


def tile(src,grid,x,y):
    dst = rio.windows.transform(Window(x*size,y*size,size,size),grid)
    box = rio.transform.array_bounds(size,size,dst)
    w = rio.windows.from_bounds(*transform_bounds(mercator,src.crs,*box),transform=src.transform)
    window = Window(math.floor(w.col_off)-8,math.floor(w.row_off)-8,
                    math.ceil(w.width)+17,math.ceil(w.height)+17).intersection(Window(0,0,src.width,src.height))
    rgba = np.empty((4,int(window.height),int(window.width)),dtype='uint8')
    src.read(window=window,out=rgba[:3])
    src.dataset_mask(window=window,out=rgba[3])
    result = np.zeros((4,size,size),dtype='uint8')
    # Only valid source samples contribute to colour near boundaries and holes.
    reproject(rgba,result,src_transform=src.window_transform(window),src_crs=src.crs,src_alpha=4,
              dst_transform=dst,dst_crs=mercator,dst_alpha=4,resampling=Resampling.bilinear)
    return result


def build(key):
    item = photos[sites[key]]
    path = work/(key+'.tif')
    assert path.stat().st_size==item['file_size']
    assert item['properties']['license']=='CC-BY 4.0'
    dest = Path('data/sharp')/key
    dest.mkdir(parents=True,exist_ok=True)
    n = {'cathedral':3,'park':5,'riverfront':7}[key]
    width = size*n
    tiles = []
    covered = 0
    with rio.open(path) as src:
        assert src.count==3 and all(abs(v-.05)<.00001 for v in src.res)
        x0,y0,x1,y1 = transform_bounds(src.crs,mercator,*src.bounds)
        cx,cy = (x0+x1)/2,(y0+y1)/2
        r = max(x1-x0,y1-y0)/2
        square = cx-r,cy-r,cx+r,cy+r
        west,south,east,north = transform_bounds(mercator,'EPSG:4326',*square)
        grid = from_bounds(*square,width,width)
        for y in range(n):
            for x in range(n):
                rgba = tile(src,grid,x,y)
                covered += int(np.count_nonzero(rgba[3]))
                p = dest/f'{x}-{y}.webp'
                with rio.open(p,'w',driver='WEBP',width=size,height=size,count=4,dtype='uint8',quality=97) as out:
                    out.write(rgba)
                data = p.read_bytes()
                tiles.append(dict(x=x,y=y,file=p.name,size=len(data),sha256=sha256(data).hexdigest()))
            print('Row',key,y,flush=True)
    date = item['acquisition_start'][:10]
    point = positions[key]
    source = dict(id=sites[key],url=item['uuid'],title=item['title'],author=item['provider'],date=date,
                  size=item['file_size'],sha256=sha256(path.read_bytes()).hexdigest())
    meta = dict(west=west,south=south,east=east,north=north,focus=point,n=n,width=width,tileSize=size,
                crs=mercator,gsd=round(item['gsd'],3),displayMetres=grid.a*math.cos(math.radians(point[1])),
                date=date,credit=item['provider']+' / OpenAerialMap (OAM) / CC BY 4.0',
                license='https://creativecommons.org/licenses/by/4.0/',source=source['url'],sources=[source],
                coverage=covered/(width*width),size=sum(t['size'] for t in tiles),tiles=tiles)
    (dest/'metadata.json').write_text(json.dumps(meta,indent=2,ensure_ascii=False)+'\n',encoding='utf8')
    print('Ready',key,point,meta['coverage'],meta['size'],flush=True)


if __name__=='__main__':
    warnings.filterwarnings('ignore',category=NotGeoreferencedWarning)
    for site in sys.argv[1:] or sites:
        build(site)

