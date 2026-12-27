"""Build Web Mercator overlays from public map rasters. Run from the repository root."""
import hashlib
import json
import math
import struct
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlencode

import numpy as np
import rasterio as rio
from rasterio.transform import from_bounds
from rasterio.warp import reproject, transform_bounds, Resampling
from rasterio.windows import from_bounds as window

work = Path('artifacts/m5')
out = Path('public/atlas')
for folder in (work,out):
    folder.mkdir(exist_ok=True,parents=True)
index = out/'sources.json'
world = 20037508.342789244

def get(url, name, cap, byte_range=None):
    path = work/name
    if path.exists() and path.stat().st_size and not byte_range:
        return path
    parts = ['curl.exe','-fsSL','--retry','2','--max-time','80','--max-filesize',str(cap)]
    if byte_range:
        parts += ['--range',byte_range]
    temp = path.with_suffix(path.suffix+'.part')
    subprocess.run(parts+[url,'-o',str(temp)],check=True)
    temp.replace(path)
    return path

def emit(key, arr, info, quality=90):
    path = out/(key+'.webp')
    with rio.open(path,'w',driver='WEBP',width=arr.shape[2],height=arr.shape[1],
                  count=3,dtype='uint8',quality=quality) as result:
        result.write(arr)
    catalog = json.loads(index.read_text()) if index.exists() else {}
    catalog[key] = dict(info,file=path.name,size=path.stat().st_size,width=arr.shape[2],
                        sha256=hashlib.sha256(path.read_bytes()).hexdigest(),crs='EPSG:3857')
    index.write_text(json.dumps(catalog,indent=2,sort_keys=True)+'\n')
    print('Ready',key,info['date'],path.stat().st_size,flush=True)

def global_raster(month,num):
    url = 'https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/'+month+'/world.topo.bathy.2004'+num+'.3x21600x10800.jpg'
    path = get(url,month+'.jpg',100_000_000)
    with rio.open(path) as src:
        assert src.shape==(10800,21600)
        # Output pixel centres in Web Mercator, inverse projection to NASA's geographic grid.
        width=4096
        data=src.read(out_shape=(3,2700,5400),resampling=Resampling.bilinear)
        t=(np.arange(width)+.5)/width
        y=(.5-np.arctan(np.sinh(np.pi*(1-2*t)))/np.pi)*2700-.5
        x=5400*t-.5
        cols=np.floor(x).astype(int)
        rows=np.floor(y).astype(int)
        fx=(x-cols).astype('float32')
        fy=(y-rows).astype('float32')
        a=data[:,:,cols]*(1-fx)+data[:,:,cols+1]*fx
        result=(a[:,rows,:]*(1-fy[:,None])+a[:,rows+1,:]*fy[:,None]).round().astype('uint8')
        emit(month,result,dict(source=url,credit='NASA Earth Observatory / Blue Marble Next Generation',
             date='2004-'+num,gsd=2000,displayMetres=2*world/width,
             license='https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/'))

if 'world' in sys.argv:
    for month,num in [('january','01'),('july','07')]:
        global_raster(month,num)

def extract(asset,key,bbox,mask,width=1280,reuse=False):
    url=asset['href']
    if not url.startswith('https://e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com/sentinel-2-c1-l2a/'):
        raise ValueError('Unexpected raster host')
    size=asset['file:size']
    assert 0<size<=480_000_000
    path=work/(key+'.tif')
    if mask:
        get(url,path.name,24_000_000)
        assert hashlib.sha256(path.read_bytes()).hexdigest()==asset['file:checksum'][4:]
    else:
        # Read just the intersecting COG blocks. Missing blocks must never be read as zero elevation or colour.
        def read(name,start,end):
            target=work/name
            if reuse and target.exists() and target.stat().st_size==end-start+1:
                return target.read_bytes()
            return get(url,name,end-start+1,f'{start}-{end}').read_bytes()
        head=read(key+'.header',0,16383)
        assert head[:4]==b'II*\x00'
        ifd=struct.unpack_from('<I',head,4)[0]
        tags={}
        for i in range(struct.unpack_from('<H',head,ifd)[0]):
            tag,kind,n,offset=struct.unpack_from('<HHII',head,ifd+2+12*i)
            if tag in (324,325):
                assert kind==4
                tags[tag]=struct.unpack_from('<'+str(n)+'I',head,offset)
            elif n==1:
                tags[tag]=offset
        assert tags[284]==1
        path.write_bytes(head)
    with rio.open(path) as src:
        w=window(*transform_bounds('EPSG:3857',src.crs,*bbox),transform=src.transform)
        x0,y0=math.floor(w.col_off)-3,math.floor(w.row_off)-3
        x1,y1=math.ceil(w.col_off+w.width)+3,math.ceil(w.row_off+w.height)+3
        if x0<0 or y0<0 or x1>src.width or y1>src.height:
            raise ValueError('outside source tile')
    if not mask:
        dx,dy=tags[322],tags[323]
        nx=math.ceil(tags[256]/dx)
        with path.open('r+b') as f:
            for y in range(y0//dy,(y1-1)//dy+1):
                a=y*nx+x0//dx
                b=y*nx+(x1-1)//dx
                start=tags[324][a]-4
                end=tags[324][b]+tags[325][b]+3
                assert 0<=start<end<size and end-start<32_000_000
                name=key+'-'+str(y)+'.chunk'
                chunk=read(name,start,end)
                assert len(chunk)==end-start+1
                f.seek(start)
                f.write(chunk)
    count=1 if mask else 3
    result=np.zeros((count,width,width),dtype='uint8')
    with rio.open(path) as src:
        section=rio.windows.Window(x0,y0,x1-x0,y1-y0)
        data=src.read(window=section)
        reproject(data,result,src_transform=src.window_transform(section),src_crs=src.crs,
                  dst_crs='EPSG:3857',dst_transform=from_bounds(*bbox,width,width),
                  resampling=Resampling.nearest if mask else Resampling.lanczos if width>1280 else Resampling.bilinear)
    if not mask:
        path.unlink()  # Only the temporary, deliberately incomplete COG. Keep downloaded blocks and provenance.
    return result

def city(s):
    key=s['id']
    z,x,y,n=s['grid']
    k=2*world/2**z
    bbox=[k*x-world,world-k*(y+n),k*(x+n)-world,world-k*y]
    west,south,east,north=transform_bounds('EPSG:3857','EPSG:4326',*bbox)
    params=dict(collections='sentinel-2-c1-l2a',bbox=','.join('%.5f'%v for v in [west,south,east,north]),
                datetime='2023-05-01T00:00:00Z/2023-09-30T23:59:59Z',limit=100)
    path=get('https://earth-search.aws.element84.com/v1/search?'+urlencode(params),key+'-search.json',16_000_000)
    items=sorted(json.loads(path.read_text())['features'],key=lambda f:f['properties']['eo:cloud_cover'])
    for item in items[:14]:
        assets=item['assets']
        item_id=item['id']
        if not item_id.replace('_','').isalnum():
            raise ValueError('unexpected scene id')
        print(key,item_id,flush=True)
        try:
            mask=extract(assets['scl'],key+'-mask-'+item_id,bbox,True)
            invalid=float(np.isin(mask,[0,1,3,8,9,10,11]).mean())
            print('excluded fraction',invalid,flush=True)
            if invalid>.03:
                continue
            # Reuse original COG blocks only for the same dated visual asset.
            width=2560
            same=index.exists() and json.loads(index.read_bytes()).get(key,{}).get('source')==assets['visual']['href']
            rgb=extract(assets['visual'],key+'-rgb',bbox,False,width,reuse=same)
            if np.all(rgb==0,axis=0).mean()>.005:
                continue
            emit(key,rgb,dict(date=item['properties']['datetime'][:10],credit='Contains modified Copernicus Sentinel data 2023',
                license='https://documentation.dataspace.copernicus.eu/FAQ.html',gsd=10,
                source=assets['visual']['href'],mask=assets['scl']['href'],invalid=invalid,grid=s['grid'],
                displayMetres=(east-west)*111320*math.cos(math.radians(s['lat']))/width),quality=98 if width>1280 else 90)
            return
        except (ValueError,subprocess.CalledProcessError,AssertionError,rio.errors.RasterioError) as exc:
            print('skip',type(exc).__name__,str(exc)[:220],flush=True)
    raise ValueError('No clear coverage for '+key)

if 'cities' in sys.argv:
    for s in json.loads(Path('public/m3/manifest.json').read_text(encoding='utf8'))['scenes']:
        if s['city'] and (len(sys.argv)==2 or s['id'] in sys.argv):
            city(s)

