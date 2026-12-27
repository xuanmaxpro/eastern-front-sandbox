"""Reproject NASA and Sentinel-2 regional frames. Run from the repository root."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
from http.client import HTTPException
import json
import math
from pathlib import Path
import struct
import sys
import tempfile
from urllib.request import Request, urlopen

import numpy as np
import rasterio as rio
from rasterio.transform import from_bounds
from rasterio.warp import reproject, transform_bounds, Resampling

work = Path('artifacts/regions')
out = Path('data/regions')
scenes = {s['id']:s for s in json.loads(Path('public/m3/manifest.json').read_bytes())['scenes']}
inputs = json.loads(Path('docs/regions/sentinel.json').read_bytes())
world = 20037508.342789244
work.mkdir(exist_ok=True,parents=True)
out.mkdir(exist_ok=True,parents=True)


def bounds(key):
    z,x,y,n = scenes[key]['grid']
    k = 2*world/2**z
    return x*k-world,world-(y+n)*k,(x+n)*k-world,world-y*k


def ranged(url, path, start, end, total):
    if path.exists() and path.stat().st_size == end-start:
        return path
    tmp = path.with_suffix(path.suffix+'.part')
    for _ in range(24):
        current = start + (tmp.stat().st_size if tmp.exists() else 0)
        if current == end:
            return tmp.replace(path)
        assert start <= current < end
        try:
            request = Request(url, headers={'Range': f'bytes={current}-{end-1}'})
            with urlopen(request, timeout=35) as response:
                assert response.getheader('Content-Range') == f'bytes {current}-{end-1}/{total}'
                with tmp.open('ab') as sink:
                    while block := response.read(32768):
                        sink.write(block)
                if tmp.stat().st_size == end-start:
                    return tmp.replace(path)
        except (OSError, HTTPException) as exc:
            print('retry',path.name,current-start,type(exc).__name__,flush=True)
    raise RuntimeError('Download incomplete for '+str(path))


nasa = 'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x21600x21600.C1.jpg'


def east_source():
    path = work/'east-C1.jpg'
    total = 87763762
    if path.exists() and path.stat().st_size == total:
        return path
    def part(i):
        end = min(total,i+4_000_000)
        piece = work/('east-'+str(i)+'.chunk')
        return ranged(nasa,piece,i,end,total)
    with ThreadPoolExecutor(4) as pool:
        pieces = list(pool.map(part,range(0,total,4_000_000)))
    with path.open('wb') as dst:
        for piece in pieces:
            dst.write(piece.read_bytes())
    assert path.stat().st_size == total
    return path


def fetch(asset, name, start=0, end=None):
    url = asset['href']
    assert url.startswith('https://e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com/sentinel-2-c1-l2a/')
    size = asset['file:size']
    end = size if end is None else end
    assert 0 <= start < end <= size and end-start < 25000000
    path = ranged(url,work/name,start,end,size)
    if end-start == size:
        assert '1220'+hashlib.sha256(path.read_bytes()).hexdigest() == asset['file:checksum']
    return path


def cog_options(item):
    # Use the first 20 m COG overview for the 130 km mountain frame, native 10 m for river.
    return {} if item.startswith('S2B_T36') else {'overview_level':0}


def cog_files(item):
    # Each affected COG row is contiguous. Keep the header and raw ranges for local reruns.
    visual = inputs[item]['visual']
    head = fetch(visual,item+'.header',0,16384).read_bytes()
    assert head[:4] == b'II*\0'
    first = struct.unpack_from('<I',head,4)[0]
    if cog_options(item):
        first = struct.unpack_from('<I',head,first+2+12*struct.unpack_from('<H',head,first)[0])[0]
    tags = {}
    for i in range(struct.unpack_from('<H',head,first)[0]):
        tag,kind,n,offset = struct.unpack_from('<HHII',head,first+2+12*i)
        if tag in (324,325):
            assert kind == 4
            tags[tag] = struct.unpack_from('<'+str(n)+'I',head,offset)
        elif n == 1:
            tags[tag] = offset
    assert tags[284] == 1
    key = 'river' if item.startswith('S2B_T36') else 'mountain'
    west,south,east,north = bounds(key)
    u0,v0,u1,v1 = inputs[item].get('clip',[0,0,1,1])
    box = west+u0*(east-west),north-v1*(north-south),west+u1*(east-west),north-v0*(north-south)
    with rio.open(work/(item+'.header'),**cog_options(item)) as src:
        assert src.width == tags[256] and src.height == tags[257]
        w = rio.windows.from_bounds(*transform_bounds('EPSG:3857',src.crs,*box),transform=src.transform)
        window = rio.windows.Window(math.floor(w.col_off)-4,math.floor(w.row_off)-4,
                                    math.ceil(w.width)+9,math.ceil(w.height)+9).intersection(rio.windows.Window(0,0,src.width,src.height))
    dx,dy = tags[322],tags[323]
    nx = math.ceil(tags[256]/dx)
    rows = []
    for y in range(int(window.row_off)//dy,int(window.row_off+window.height-1)//dy+1):
        a = y*nx+int(window.col_off)//dx
        b = y*nx+int(window.col_off+window.width-1)//dx
        start = tags[324][a]-4
        end = tags[324][b]+tags[325][b]+4
        rows.append((visual,item+'-'+str(start)+'.chunk',start,end))
    return key,window,head,rows


def download():
    with ThreadPoolExecutor(7) as pool:
        info = list(pool.map(cog_files,sorted(inputs)))
        jobs = [(inputs[item]['scl'],item+'-SCL.tif') for item in inputs]
        jobs.extend(row for *_,rows in sorted(info,key=lambda x:x[0],reverse=True) for row in rows)
        print('Requested',len(jobs),sum(j[-1]-j[-2] for j in jobs if len(j)==4),flush=True)
        for i, p in enumerate(pool.map(lambda args:fetch(*args),jobs),1):
            print(i,p.name,p.stat().st_size,flush=True)


def emit(key, rgb, info):
    width = rgb.shape[-1]
    west,south,east,north = bounds(key)
    metres = (east-west)*math.cos(math.radians(scenes[key]['lat']))/width
    path = out/(key+'.webp')
    with rio.open(path,'w',driver='WEBP',width=width,height=width,count=3,dtype='uint8',quality=98 if key=='river' else 90) as dst:
        dst.write(rgb)
    assert path.stat().st_size <= 16*1024*1024
    index = out/'sources.json'
    catalog = json.loads(index.read_bytes()) if index.exists() else {}
    catalog[key] = dict(info,file=path.name,width=width,size=path.stat().st_size,grid=scenes[key]['grid'],
                        source=info['sources'][0]['url'],displayMetres=metres,
                        sha256=hashlib.sha256(path.read_bytes()).hexdigest(),crs='EPSG:3857')
    temp = index.with_suffix('.tmp')
    temp.write_text(json.dumps(catalog,indent=2,sort_keys=True)+'\n',encoding='utf8')
    temp.replace(index)
    print('Ready',key,info['date'],path.stat().st_size,info['invalid'],metres,flush=True)


def tile(item, width):
    key,window,head,rows = cog_files(item)
    options = dict(dst_crs='EPSG:3857',dst_transform=from_bounds(*bounds(key),width,width))
    rgb = np.zeros((3,width,width),dtype='uint8')
    mask = np.zeros((width,width),dtype='uint8')
    with tempfile.NamedTemporaryFile(dir=work,suffix='.tif',delete_on_close=False) as partial:
        partial.write(head)
        for args in rows:
            partial.seek(args[2])
            partial.write(fetch(*args).read_bytes())
        partial.close()
        # Read exactly the selected window, never a sparse area of the temporary file.
        with rio.open(partial.name,**cog_options(item)) as src:
            pixels = src.read(window=window)
            reproject(pixels,rgb,src_transform=src.window_transform(window),src_crs=src.crs,
                      src_nodata=0,resampling=Resampling.lanczos if key=='river' else Resampling.bilinear,**options)
    with rio.open(fetch(inputs[item]['scl'],item+'-SCL.tif')) as src:
        reproject(rio.band(src,1),mask,**options)
    # Prefer clear pixels. Retain flagged pixels only where all available observations are suspect.
    rank = np.where(np.isin(mask,[1,3,8,9,10,11]),1,2).astype('uint8')
    rank[(mask==0) | ~rgb.any(axis=0)] = 0
    return rgb,rank


def halo(mask):
    # SCL boundaries can run through a bright cloud edge. Cover another eight
    # pixels and fade to the other observation over the next sixteen pixels.
    alpha = np.zeros(mask.shape,dtype='int8')
    y,x = np.where(mask)
    if y.size:
        alpha[y,x] = 24
        a = alpha[max(y.min()-24,0):y.max()+25,max(x.min()-24,0):x.max()+25]
        for _ in range(24):
            a[1:] = np.maximum(a[1:],a[:-1]-1)
            a[:-1] = np.maximum(a[:-1],a[1:]-1)
            a[:,1:] = np.maximum(a[:,1:],a[:,:-1]-1)
            a[:,:-1] = np.maximum(a[:,:-1],a[:,1:]-1)
    return np.minimum(alpha,16)


def sentinel(key):
    width = 2560 if key=='river' else 6144
    plate = np.zeros((3,width,width),dtype='uint8')
    rank = np.zeros((width,width),dtype='uint8')
    sources = []
    eastern = np.zeros_like(rank,dtype=bool)
    for item in sorted(inputs):
        if (key=='river') != item.startswith('S2B_T36'):
            continue
        print('Read',item,flush=True)
        rgb,score = tile(item,width)
        date = item.split('_')[2][:8]
        sources.append(dict(id=item,date=f'{date[:4]}-{date[4:6]}-{date[6:8]}',
                            url=inputs[item]['visual']['href'],mask=inputs[item]['scl']['href']))
        take = score>rank
        if 'clip' in inputs[item] or item.startswith('S2A_T35'):
            clear = score==2
            priority = halo(rank==1)
            if 'clip' in inputs[item]:
                y,x = np.where(clear & (priority>0))
                blend = priority[y,x]/16
            else:
                # A broad northern transition limits colour seams. Shift it eastward
                # towards the western swath edge in the cloudier southern half.
                edge = width-np.argmax(rank[:,::-1]>0,axis=1)
                y,x = np.where(clear & (rank==2) & ~eastern)
                south = np.clip((y/width-.35)/.32,0,1)
                blend = (1-south)*np.clip((x/width-.47)/.16,0,1)+south*np.clip((x-edge[y]+208)/176,0,1)
                blend = np.maximum(blend,priority[y,x]/16)
                blend = np.minimum(blend,1-halo(score==1)[y,x]/16)
                eastern |= clear
            plate[:,y,x] = (plate[:,y,x]*(1-blend)+rgb[:,y,x]*blend).round().astype('uint8')
        np.copyto(plate,rgb,where=take)
        np.maximum(rank,score,out=rank)
    assert np.all(rank>0)
    if key=='mountain':
        # Lift dark forest midtones equally in R, G and B without clipping highlights.
        tone = np.rint(255*(np.arange(256)/255)**.66).astype('uint8')
        plate = tone[plate]
    dates = sorted(set(source['date'] for source in sources))
    period = dates[0] if len(dates)==1 else dates[0]+' 至 '+dates[-1]
    emit(key,plate,dict(date=period,credit='Contains modified Copernicus Sentinel data 2023',
        license='https://documentation.dataspace.copernicus.eu/FAQ.html',gsd=10 if key=='river' else 20,
        sources=sources,mask=sources[0]['mask'],invalid=float((rank<2).mean())))


def east():
    width = 4096
    rgb = np.zeros((3,width,width),dtype='uint8')
    grid = from_bounds(0,0,90,90,21600,21600)
    path = east_source()
    assert hashlib.sha256(path.read_bytes()).hexdigest() == 'ee8490ab1eb35d620d8d1ad8e69b3234c0b050e4eddb80e7232a2d165e475aa0'
    with rio.open(path) as src:
        assert src.shape == (21600,21600)
        w = rio.windows.from_bounds(*transform_bounds('EPSG:3857','EPSG:4326',*bounds('east')),transform=grid)
        area = rio.windows.Window(math.floor(w.col_off)-4,math.floor(w.row_off)-4,
                                  math.ceil(w.width)+9,math.ceil(w.height)+9)
        reproject(src.read(window=area),rgb,src_transform=rio.windows.transform(area,grid),src_crs='EPSG:4326',
                  dst_crs='EPSG:3857',dst_transform=from_bounds(*bounds('east'),width,width),
                  resampling=Resampling.bilinear)
    emit('east',rgb,dict(date='2004-07',credit='NASA Earth Observatory / Blue Marble Next Generation',
        license='https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/',
        gsd=500,sources=[dict(url=nasa,date='2004-07')],invalid=float((rgb.max(axis=0)==0).mean())))


if __name__ == '__main__':
    for key in sys.argv[1:]:
        if key=='download':
            download()
        elif key=='east':
            east()
        elif key in ('river','mountain'):
            sentinel(key)
        else:
            raise ValueError('Use download, east, river or mountain')
