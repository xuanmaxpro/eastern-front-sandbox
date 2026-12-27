"""Build historical aerial mosaics from the licensed OAM sources listed in docs/flights."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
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
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_bounds
from rasterio.windows import Window

from regions import ranged, scenes

work = Path('artifacts/m10/flights')
index = Path('docs/flights/sources.json')
root = Path('data/flights')
size = 2048
mercator = 'EPSG:3857'
sites = {
    'comfort':    ('kyiv','彩色住宅区',8,[30.6168388,50.4354257]),
    'osokorky':   ('kyiv','奥索科尔基',8,[30.6240313,50.3879446]),
    'patriotika': ('kyiv','帕特里奥蒂卡',7,[30.6283187,50.3909764]),
    'peremoga':   ('kyiv','胜利公园',2,[30.607142,50.4616634]),
    'northpark':  ('kyiv','胜利公园北侧',2,[30.6018725,50.46549]),
    'schaslyve':  ('kyiv','夏斯利韦村',7,[30.787,50.379]),
    'trypillia':  ('kyiv','特里皮利亚河岸',7,[30.7638384,50.1280886]),
    'glorypark':  ('kyiv','特里皮利亚光荣公园',4,[30.784,50.119]),
    'raihorodok': ('bakhmut','赖霍罗多克',8,[37.728,48.919]),
    'bluelakes':  ('bakhmut','蓝湖',6,[37.70856,48.99392]),
}


def download(item):
    work.mkdir(parents=True,exist_ok=True)
    path = work / (item['id']+'.tif')
    url,total = item['url'],item['size']
    assert url.startswith('https://oin-hotosm-temp.s3.amazonaws.com/') and url.endswith('.tif')
    assert 0 < total < 200_000_000 and item['license']=='CC-BY 4.0'
    if not path.exists():
        step = 2_500_000
        def part(i):
            return ranged(url,path.with_suffix(f'.{i}.chunk'),i,min(i+step,total),total)
        with ThreadPoolExecutor(6) as pool:
            pieces = list(pool.map(part,range(0,total,step)))
        tmp = path.with_suffix('.part')
        with tmp.open('wb') as output:
            for piece in pieces:
                output.write(piece.read_bytes())
        assert tmp.stat().st_size==total and sha256(tmp.read_bytes()).hexdigest()==item['sha256']
        tmp.replace(path)
        for piece in pieces:
            piece.unlink()
    else:
        assert path.stat().st_size==total and sha256(path.read_bytes()).hexdigest()==item['sha256']
    print('TIFF',item['title'],item['sha256'],flush=True)
    return path


def save(path,data):
    path.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n',encoding='utf8')


def manifest():
    rows = []
    for key,(city,label,_,point) in sites.items():
        lon,lat,x,y = map(math.radians,(*point,scenes[city]['lon'],scenes[city]['lat']))
        a = math.sin((lat-y)/2)**2+math.cos(lat)*math.cos(y)*math.sin((lon-x)/2)**2
        distance = 12742*math.asin(math.sqrt(a))
        rows.append(dict(id=key,city=city,label=label,distanceKm=round(distance,1)))
    root.mkdir(exist_ok=True)
    save(root/'manifest.json',rows)


def build(key,items):
    _,_,n,point = sites[key]
    width = size*n
    dest = root/key
    dest.mkdir(parents=True,exist_ok=True)
    dates = sorted({s['date'] for s in items})
    assert [s['date'] for s in items]==sorted((s['date'] for s in items),reverse=True)
    assert len({s['author'] for s in items})==1
    tiles = []
    counts = [0]*len(items)
    with ExitStack() as stack:
        inputs = [stack.enter_context(rio.open(download(item))) for item in items]
        assert all(src.count==3 and src.dtypes==('uint8',)*3 for src in inputs)
        boxes = [transform_bounds(s.crs,mercator,*s.bounds) for s in inputs]
        w,b,e,t = [fn(axis) for fn,axis in zip((min,min,max,max),zip(*boxes))]
        cx,cy = (w+e)/2,(b+t)/2
        scale = math.cos(math.radians(point[1]))
        gsd = max(s['gsd'] for s in items)
        # Pad the two smallest airphotos to avoid displaying finer pixels than their source.
        r = max(e-w,t-b,width*gsd/scale)/2
        square = cx-r,cy-r,cx+r,cy+r
        west,south,east,north = transform_bounds(mercator,'EPSG:4326',*square)
        grid = from_bounds(*square,width,width)
        # Use internal validity masks even on RGB files that also declare nodata=0.
        photos = [stack.enter_context(WarpedVRT(src,crs=mercator,transform=grid,width=width,height=width,
                  src_nodata=None,add_alpha=True,resampling=Resampling.bilinear)) for src in inputs]
        for y in range(n):
            for x in range(n):
                window = Window(x*size,y*size,size,size)
                rgba = photos[0].read(window=window)
                counts[0] += int(np.count_nonzero(rgba[3]))
                for i,photo in enumerate(photos[1:],1):
                    layer = photo.read(window=window)
                    fill = (rgba[3]==0) & (layer[3]>0)
                    counts[i] += int(np.count_nonzero(fill))
                    np.copyto(rgba,layer,where=fill)
                p = dest/f'{x}-{y}.webp'
                with rio.open(p,'w',driver='WEBP',width=size,height=size,count=4,dtype='uint8',quality=97) as out:
                    out.write(rgba)
                data = p.read_bytes()
                tiles.append(dict(x=x,y=y,file=p.name,size=len(data),sha256=sha256(data).hexdigest()))
            print(key,'row',y+1,'of',n,flush=True)
    sources = [dict(item,pixels=count) for item,count in zip(items,counts)]
    date = dates[0] if len(dates)==1 else dates[0]+' ~ '+dates[-1]
    meta = dict(west=west,south=south,east=east,north=north,focus=point,n=n,width=width,tileSize=size,
                crs=mercator,gsd=round(gsd,5),displayMetres=grid.a*scale,date=date,
                credit=items[0]['author']+' / OpenAerialMap (OAM) / Open Imagery Network / CC BY 4.0',
                license='https://creativecommons.org/licenses/by/4.0/',source=items[0]['url'],sources=sources,
                coverage=sum(counts)/width**2,size=sum(t['size'] for t in tiles),tiles=tiles)
    save(dest/'metadata.json',meta)
    print('Ready',key,meta['size'],counts,flush=True)


if __name__=='__main__':
    warnings.filterwarnings('ignore',category=NotGeoreferencedWarning)
    records = json.loads(index.read_bytes())
    assert records.keys()==sites.keys()
    manifest()
    with rio.Env(GDAL_CACHEMAX=256*1024*1024):
        for site in sys.argv[1:] or sites:
            build(site,records[site])
