"""Reconstruct four historical city views from registered Sentinel-2 observations."""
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

from regions import bounds, ranged, world

work = Path('artifacts/m10/satellite')
out = Path('data/satellite')
docs = Path('docs/satellite')
catalog = json.loads((docs/'scenes.json').read_bytes())
original = Path('artifacts/m10/rc3/atlas')
baseline = json.loads((original/'sources.json').read_bytes())
cities = ('kyiv','bakhmut','avdiivka','mariupol')
bad = [0,1,3,8,9,10,11]
holdout = dict(kyiv='0927',bakhmut='0602',avdiivka='0602',mariupol='0727')
limit = .30


def fetch(asset,name,start=0,end=None):
    size = asset['file:size']
    end = size if end is None else end
    if not asset['href'].startswith('https://e84-earth-search-sentinel-data.s3.us-west-2.amazonaws.com/sentinel-2-c1-l2a/'):
        raise ValueError('Unexpected COG host')
    if not 0 <= start < end <= size or end-start > 25_000_000 or Path(name).name != name:
        raise ValueError('Unexpected COG range or name')
    path = ranged(asset['href'],work/name,start,end,size)
    scene = asset['href'].split('/')[-2]
    digest = asset['file:checksum'][4:] if end-start==size else asset['pieces'][name.removeprefix(scene)]
    if sha256(path.read_bytes()).hexdigest()!=digest:
        raise ValueError(f'Unexpected checksum for {name}')
    return path


def candidates(city):
    anchor = baseline[city]['source'].split('/')[-2]
    return [anchor]+sorted(s for s in catalog if s[4:10]==anchor[4:10] and s!=anchor)


def mask(city,scene,box=None):
    path = fetch(catalog[scene]['scl'],scene+'-SCL.tif')
    with rio.open(path) as src:
        area = rio.windows.from_bounds(*transform_bounds('EPSG:3857',src.crs,*(box or bounds(city))),transform=src.transform)
        win = rio.windows.Window(math.floor(area.col_off)-6,math.floor(area.row_off)-6,
                                 math.ceil(area.width)+13,math.ceil(area.height)+13)
        clipped = win.intersection(rio.windows.Window(0,0,*src.shape[::-1]))
        assert src.res==(20,20) and (box or clipped==win)
        win = clipped
        scl = src.read(1,window=win).repeat(2,0).repeat(2,1)
    return np.isin(scl,bad),rio.windows.Window(*(2*i for i in win.flatten()))


def blocks(scene,win):
    asset = catalog[scene]['visual']
    header = fetch(asset,scene+'.header',0,16384)
    with rio.open(header) as src:
        assert src.res==(10,10) and src.profile['interleave']=='pixel'
        dy,dx = src.block_shapes[0]
        a = win.col_off//dx
        b = (win.col_off+win.width-1)//dx
        for y in range(win.row_off//dy,(win.row_off+win.height-1)//dy+1):
            start = int(src.get_tag_item(f'BLOCK_OFFSET_{a}_{y}','TIFF',bidx=1))-4
            end = int(src.get_tag_item(f'BLOCK_OFFSET_{b}_{y}','TIFF',bidx=1))+4
            end += int(src.get_tag_item(f'BLOCK_SIZE_{b}_{y}','TIFF',bidx=1))
            yield asset,f'{scene}-{start}.chunk',start,end


def download():
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda s:fetch(catalog[s]['scl'],s+'-SCL.tif'),catalog))
        jobs = []
        for city in cities:
            for s in candidates(city):
                invalid,win = mask(city,s)
                print(city,s,round(invalid.mean(),5),flush=True)
                if invalid.mean()<limit:
                    jobs.append((s,win))
        list(pool.map(lambda s:fetch(catalog[s]['visual'],s+'.header',0,16384),set(s for s,_ in jobs)))
        parts = [job for s,w in jobs for job in blocks(s,w)]
        for i,p in enumerate(pool.map(lambda job:fetch(*job),parts)):
            print(i+1,len(parts),p.name,flush=True)


def read(city,scene,box=None):
    invalid,win = mask(city,scene,box)
    with tempfile.NamedTemporaryFile(dir=work,suffix='.tif',delete_on_close=False) as tif:
        tif.write(fetch(catalog[scene]['visual'],scene+'.header',0,16384).read_bytes())
        for job in blocks(scene,win):
            tif.seek(job[2])
            tif.write(fetch(*job).read_bytes())
        tif.close()
        with rio.open(tif.name) as src:
            rgb = src.read(window=win)
            grid = src.window_transform(win),src.crs
        return rgb.astype('float32'),invalid,grid


def luma(rgb):
    return (rgb[0]+2*rgb[1]+rgb[2])*.25


def blur(a):
    for axis in (-1,-2):
        a = a*.5 + .25*(np.roll(a,1,axis)+np.roll(a,-1,axis))
    return a


def shift(a,delta):
    for axis,d in zip((-2,-1),delta):
        k = math.floor(d)
        t = float(d-k)
        a = (1-t)*np.roll(a,-k,axis)+t*np.roll(a,-k-1,axis)
    return a


def register(y,other,invalid):
    # Fit the translation on well-defined edges, with less weight for changed features.
    ref = blur(y)
    dy,dx = np.gradient(ref)
    good = (~invalid) & (dy*dy+dx*dx>16)
    good[:8] = good[-8:] = False
    good[:,:8] = good[:,-8:] = False
    if good.sum()<5000:
        raise ValueError('Insufficient edges')
    gy,gx = dy[good],dx[good]
    ref = ref[good]
    target = blur(other)
    delta = np.zeros(2)
    for _ in range(6):
        diff = ref-shift(target,delta)[good]
        diff -= np.median(diff)
        w = 1/(1+(diff/9)**2)
        xy = (gx*gy*w).sum()
        update = np.linalg.solve([[(gy*gy*w).sum(),xy],[xy,(gx*gx*w).sum()]],
                                 [(gy*diff*w).sum(),(gx*diff*w).sum()])
        delta += update
        if np.max(np.abs(update))<.005:
            break
    if np.max(np.abs(delta))>1.2 or not np.isfinite(delta).all():
        raise ValueError('Unreliable registration')
    return delta


def observe(base,rgb,invalid,delta):
    # Keep the anchor colour. Only import consistent local luminance residuals.
    error = rgb-shift(base,-delta)
    y = luma(rgb)
    local = blur(blur(luma(error)))
    error -= np.median(error[:,::8,::8][:,~invalid[::8,::8]],axis=1)[:,None,None]
    change = np.max(np.abs(blur(error)),axis=0)
    edge = np.abs(luma(error)-blur(blur(luma(error))))
    weight = np.maximum(0,1-(change/22)**2)**2 * np.maximum(0,1-(edge/15)**2)**2
    weight[blur(blur(invalid.astype('float32')))>0] = 0
    return y-local,weight,delta


def axis_filter(image,delta,transpose):
    # Approximate the optical and detector footprint by a Gaussian in the 2x grid.
    kernel = np.exp(-.5*((np.arange(-3,5)-.5+2*delta)/1.1)**2)
    kernel = (kernel/kernel.sum()).astype('float32')
    h,w = image.shape
    if transpose:
        target = np.zeros((2*h+7,w),dtype='float32')
        for i,k in enumerate(kernel):
            target[i:i+2*h:2] += k*image
        return target[3:3+2*h]
    target = np.zeros((h//2,w),dtype='float32')
    source = np.pad(image,((3,4),(0,0)))
    for i,k in enumerate(kernel):
        target += k*source[i:i+h:2]
    return target


def project(image,delta,transpose=False):
    return axis_filter(axis_filter(image,delta[0],transpose).T,delta[1],transpose).T


def reconstruct(seed,y,invalid,observations):
    support = sum(project(w,d,True) for _,w,d in observations)
    anchor = np.full_like(y,1.5)
    normal = support+project(anchor,(0,0),True)
    confidence = np.clip(4*support,0,1) if observations else np.ones_like(seed)
    reject = invalid.copy()
    if observations:
        reject |= np.maximum.reduce([shift(w,d) for _,w,d in observations])<.2
    confidence[reject.repeat(2,0).repeat(2,1)] = 0
    frames = [(y,anchor,(0,0))]+observations
    estimate = seed.copy()
    for _ in range(4):
        update = np.zeros_like(seed)
        for measurement,weight,delta in frames:
            residual = np.clip(measurement-project(estimate,delta),-14,14)
            update += project(weight*residual,delta,True)
        estimate += .9*update/normal
    return np.clip(estimate-seed,-24,24)*confidence,confidence


def warp(data,src,dst,shape,mode=Resampling.lanczos):
    output = np.zeros((*data.shape[:-2],*shape),dtype=data.dtype)
    reproject(data,output,src_transform=src[0],src_crs=src[1],dst_transform=dst[0],dst_crs=dst[1],
              resampling=mode,num_threads=3)
    return output


def evaluate(city,base,invalid,grid,high,web,path,raw,control):
    scene = next(s for s in candidates(city) if s[15:19]==holdout[city])
    rgb,cloud,other = read(city,scene)
    assert grid==other
    y = luma(rgb)
    delta = register(luma(base),y,invalid|cloud)
    clear = blur(blur((invalid|cloud).astype('float32')))==0
    highshape = tuple(v*2 for v in y.shape)
    outside = warp(np.ones(raw.shape[1:],dtype='uint8'),web,high,highshape,Resampling.nearest)==0
    valid = clear & (blur(blur(project(outside.astype('float32'),delta)))==0)
    target = y-blur(y)
    report = dict(scene=scene,shiftYX=delta.tolist())
    images = dict(lanczos=raw,singleBackProjection=control)
    for label,file in [('single',original/path.name),('fusion',path)]:
        with rio.open(file) as src:
            images[label] = src.read()
    for label,image in images.items():
        visual = luma(image.astype('float32'))
        fine = warp(visual,web,high,highshape,Resampling.bilinear)
        prediction = project(fine,delta)
        detail = prediction-blur(prediction)
        report[label] = dict(samples=int(valid.sum()),
            correlation=float(np.corrcoef(detail[valid],target[valid])[0,1]),
            mae=float(np.abs(detail-target)[valid].mean()),
            gradient=float(np.hypot(*np.gradient(visual)).mean()))
    with rio.open(work/(city+'.png'),'w',driver='PNG',height=480,width=960,count=3,dtype='uint8') as dst:
        dst.write(np.concatenate([images[k][:,1040:1520,1040:1520] for k in ('single','fusion')],axis=2))
    return report


def encode(path,result):
    _,height,width = result.shape
    with rio.open(path,'w',driver='WEBP',height=height,width=width,count=3,dtype='uint8',lossless=True) as dst:
        dst.write(result)
    with rio.open(path) as src:
        assert np.array_equal(src.read(),result)
    data = path.read_bytes()
    assert len(data)<16*1024*1024
    return dict(size=len(data),sha256=sha256(data).hexdigest())


def city_build(city):
    info = baseline[city].copy()
    assert info['file']==city+'.webp' and sha256((original/info['file']).read_bytes()).hexdigest()==info['sha256']
    anchor,*others = candidates(city)
    base,invalid,grid = read(city,anchor)
    y = luma(base)
    scenes = [anchor]
    report = {}
    observations = []
    for scene in others:
        if scene[15:19]==holdout[city]:
            continue
        cloud,_ = mask(city,scene)
        record = report[scene] = dict(invalid=float(cloud.mean()))
        if cloud.mean()>=limit:
            record['skipped'] = 'cloud'
            continue
        rgb,_,other = read(city,scene)
        assert grid==other
        try:
            delta = register(y,luma(rgb),invalid|cloud)
        except (ValueError,np.linalg.LinAlgError) as exc:
            record['skipped'] = str(exc)
            continue
        item = observe(base,rgb,invalid|cloud,delta)
        record.update(shiftYX=delta.tolist(),meanWeight=float(item[1].mean()))
        observations.append(item)
        scenes.append(scene)
    print(city,len(scenes),'inputs',flush=True)
    assert observations
    high = grid[0]*rio.Affine.scale(.5),grid[1]
    seed = warp(y,grid,high,tuple(v*2 for v in y.shape))
    detail,confidence = reconstruct(seed,y,invalid,observations)
    side = info['width']
    shape = (side,side)
    web = from_bounds(*bounds(city),side,side),'EPSG:3857'
    primary = warp(base,grid,web,shape)
    def render(residual):
        change = warp(residual,high,web,shape)
        return np.clip(np.rint(primary+change),0,255).astype('uint8')
    raw = np.clip(np.rint(primary),0,255).astype('uint8')
    control = render(reconstruct(seed,y,invalid,[])[0])
    result = render(detail)
    fallback = warp(confidence,high,web,shape,Resampling.nearest)==0
    result[:,fallback] = raw[:,fallback]
    path = out/info['file']
    info.update(encode(path,result))
    test = evaluate(city,base,invalid,grid,high,web,path,raw,control)
    print(city,info['size'],test,flush=True)
    info.update(sources=scenes,
                method='Sentinel-2 L2A TCI, registered multi-frame back-projection',holdout=test['scene'])
    metrics = dict(anchor=anchor,anchorOnly=float(fallback.mean()),candidates=report,holdout=test)
    return info,metrics


def flight_grids():
    flights = Path('data/flights')
    groups = {}
    for row in json.loads((flights/'manifest.json').read_bytes()):
        key,city = row['id'],row['city']
        lon,lat = json.loads((flights/key/'metadata.json').read_bytes())['focus']
        x = round((lon+180)*4096/360)-1
        y = round((1-math.asinh(math.tan(math.radians(lat)))/math.pi)*2048)-1
        groups.setdefault((city,x,y),[]).append(key)
    for (city,x,y),ids in groups.items():
        k = 2*world/4096
        box = (x*k-world,world-(y+2)*k,(x+2)*k-world,world-y*k)
        if city=='kyiv':
            scenes = [candidates(city)[0]]
        else:
            assert city=='bakhmut'
            scenes = [s for s in catalog if s[4:10] in ('T37UCQ','T37UDQ')]
        yield city,x,y,ids,box,scenes


def backdrop():
    folder = Path('data/backdrop')
    folder.mkdir(parents=True,exist_ok=True)
    records,tiles = {},{}
    side = 1280
    shape = side,side
    for city,x,y,ids,box,scenes in flight_grids():
        key = f'{x}-{y}'
        assert len({scene[11:26] for scene in scenes})==1
        web = from_bounds(*box,*shape),'EPSG:3857'
        total = np.zeros(shape,dtype='float32')
        rgb = np.zeros((3,*shape),dtype='float32')
        invalid = np.ones(shape,dtype=bool)
        for scene in scenes:
            pixels,cloud,grid = read(city,scene,box)
            _,window = mask(city,scene,box)
            # Feather the two simultaneous MGRS tiles across their 9.84 km overlap.
            col = np.arange(window.width,dtype='float32')+window.col_off+.5
            distance = np.minimum(col,10980-col)
            weight = warp(np.broadcast_to(distance,cloud.shape).copy(),grid,web,shape,Resampling.bilinear)
            invalid &= (weight==0) | (warp(cloud.astype('uint8'),grid,web,shape,Resampling.nearest)>0)
            rgb += warp(pixels,grid,web,shape)*weight
            total += weight
        assert total.min()>0 and invalid.mean()<.001
        image = np.clip(np.rint(rgb/total),0,255).astype('uint8')
        for dy in range(2):
            for dx in range(2):
                tile = image[:,dy*640:(dy+1)*640,dx*640:(dx+1)*640]
                tile[:] = tiles.setdefault((x+dx,y+dy),tile)
        path = folder/(key+'.webp')
        asset = catalog[scenes[0]]
        ref = baseline[city]
        latitude = math.atan(math.sinh(math.pi*(1-(y+1)/2048)))
        records[key] = dict(encode(path,image),file=path.name,width=side,crs='EPSG:3857',
            date=ref['date'],credit=ref['credit'],license=ref['license'],gsd=10,grid=[12,x,y,2],
            displayMetres=(box[2]-box[0])*math.cos(latitude)/side,invalid=float(invalid.mean()),
            source=asset['visual']['href'],mask=asset['scl']['href'],sources=scenes,sites=ids)
        print(key,ids,records[key]['size'],records[key]['invalid'],flush=True)
    (folder/'sources.json').write_text(json.dumps(records,indent=2,sort_keys=True)+'\n')


if __name__=='__main__':
    warnings.filterwarnings('ignore',category=NotGeoreferencedWarning)
    work.mkdir(parents=True,exist_ok=True)
    out.mkdir(parents=True,exist_ok=True)
    if 'download' in sys.argv:
        download()
    if 'build' in sys.argv:
        result = {}
        quality = {}
        for city in cities:
            result[city],quality[city] = city_build(city)
        (out/'sources.json').write_text(json.dumps(result,indent=2,sort_keys=True)+'\n')
        (docs/'quality.json').write_text(json.dumps(quality,indent=2,sort_keys=True)+'\n')
    if 'backdrop' in sys.argv:
        backdrop()
