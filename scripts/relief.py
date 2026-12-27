"""Derive local geographic Cesium tiles and a Web Mercator mountain DEM from verified sources."""
from contextlib import ExitStack
import hashlib
import json
from pathlib import Path
import sys
import zipfile
import zlib

import numpy as np
import rasterio
from rasterio.merge import merge
from rasterio.windows import Window

root=Path('public/atlas/relief')
root.mkdir(exist_ok=True)
staging=Path('artifacts/m8')


def catalog(name, paths):
    parts={}
    for f in paths:
        data=f.read_bytes()
        assert 0<len(data)<16*1024**2
        parts[f.name]=dict(path=f.name,size=len(data),sha256=hashlib.sha256(data).hexdigest())
    (root/(name+'.json')).write_text(json.dumps(parts,indent=2)+'\n')
    print(name,len(paths),sum(p['size'] for p in parts.values()),flush=True)


def mountain():
    scenes=json.loads(Path('public/m3/manifest.json').read_bytes())['scenes']
    z,x,y,n=next(s['grid'] for s in scenes if s['id']=='mountain')
    side=512
    extent=np.pi*6378137
    span=extent*2/2**z
    bounds=(span*x-extent,extent-span*(y+n),span*(x+n)-extent,extent-span*y)
    dst=np.full((side*n,side*n),np.nan,'float32')
    with ExitStack() as stack:
        refs=json.loads(Path('docs/m8/mountain.json').read_bytes())
        assert len(refs)==6
        sources=[]
        for url,digest in refs.items():
            f=staging/Path(url).name
            if not f.exists():
                f=Path('artifacts/m5')/f.name
            assert hashlib.sha256(f.read_bytes()).hexdigest()==digest
            sources.append(stack.enter_context(rasterio.open(f)))
        dem,transform=merge(sources)
        xs=(np.arange(side*n)+.5)*span/side
        lon=(bounds[0]+xs)*180/extent
        lat=np.arctan(np.sinh((bounds[3]-xs)*np.pi/extent))*180/np.pi
        u,v=~transform*(lon,lat)
        i,j=(u-.5).astype(int),(v-.5).astype(int)
        assert i.min()>=0 and j.min()>=0 and i.max()+1<dem.shape[2] and j.max()+1<dem.shape[1]
        a,b=u-.5-i,v-.5-j
        for r in range(len(j)):
            q=dem[0,j[r]:j[r]+2]
            strip=(1-a)*q[:,i]+a*q[:,i+1]
            dst[r]=(1-b[r])*strip[0]+b[r]*strip[1]
    assert np.isfinite(dst).all() and dst.min()>0 and 1900<dst.max()<2150
    print('elevations',dst.min(),dst.max(),flush=True)
    heights=np.rint(dst).astype(np.uint16)
    out=root/'mountain.pack'
    with zipfile.ZipFile(out,'w') as store:
        for i in range(n):
            for j in range(n):
                sample=heights[j*side:(j+1)*side,i*side:(i+1)*side]
                rgb=np.stack((128+(sample>>8),sample&255,np.zeros_like(sample))).astype('uint8')
                with rasterio.io.MemoryFile() as f:
                    with f.open(driver='PNG',count=3,dtype='uint8',width=side,height=side) as tile:
                        tile.write(rgb)
                    store.writestr(zipfile.ZipInfo(f'{z}/{x+i}/{y+j}.png'),f.read())
    catalog('mountain',[out])


def globe():
    # Nodes (not pixel centres) are shared by both adjacent tiles and every coarser level.
    src=staging/'etopo60.tif'
    with src.open('rb') as file:
        assert hashlib.file_digest(file,'sha256').hexdigest() in json.loads(Path('docs/m8/global.json').read_bytes()).values()
    edge=16*84
    height=8*edge
    width=height*2
    nodes=np.empty((height+1,width+1),dtype='<i2')
    with rasterio.open(src) as grid:
        assert (grid.width,grid.height)==(21600,10800)
        assert tuple(round(t,6) for t in grid.bounds)==(-180,-90,180,90)
        u=np.arange(width+1)*(grid.width/width)-.5
        left=np.floor(u).astype(int)
        right=(left+1)%grid.width
        fx=(u-left).astype('float32')
        for row in range(0,height+1,128):
            v=np.clip(np.arange(row,min(row+128,height+1))*(grid.height/height)-.5,0,grid.height-1)
            top=int(v.min())
            raster=grid.read(1,window=Window(0,top,grid.width,min(int(v.max())+2,grid.height)-top))
            assert np.isfinite(raster).all() and raster.min()>-12000 and raster.max()<9300
            interp=raster[:,left]*(1-fx)+raster[:,right]*fx
            first=np.floor(v).astype(int)-top
            fy=(v-top-first).astype('float32')[:,None]
            nodes[row:row+len(v)]=np.rint(interp[first]*(1-fy)+interp[np.minimum(first+1,len(interp)-1)]*fy)
    nodes[[0,-1]]=np.rint(nodes[[0,-1]].mean(axis=1,keepdims=True))
    assert (nodes[:,0]==nodes[:,-1]).all()
    assert nodes[height//2,width//2]<-1000 and nodes.min()<-9000 and nodes.max()>7000
    paths=[]
    for level in range(4,8):
        stride=2**(7-level)
        field=nodes[::stride,::stride]
        for y in range(2**(level-4)):
            for x in range(2**(level-3)):
                block=field[y*edge:y*edge+edge+1,x*edge:x*edge+edge+1]
                assert block.shape==(edge+1,edge+1)
                diff=block.copy()
                diff[:,1:]-=block[:,:-1]
                f=root/f'{level}-{x}-{y}.bin'
                f.write_bytes(zlib.compress(diff.tobytes(),4))
                restored=np.frombuffer(zlib.decompress(f.read_bytes()),'<i2').reshape(block.shape)
                assert np.array_equal(restored.cumsum(1),block)
                paths.append(f)
        print(level,field.shape,flush=True)
    catalog('world',paths)


if __name__=='__main__':
    {'world':globe,'mountain':mountain}[sys.argv[1]]()
