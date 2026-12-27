"""Check the display grids against the original georeferenced rasters at shared nodes."""
import json
from math import atan, sinh, pi
from pathlib import Path
import zlib
from zipfile import ZipFile

import numpy as np
import rasterio
from rasterio.windows import Window

root=Path('public/atlas/relief')
records={}


def exact(grid,lon,lat):
    x,y=~grid.transform*(lon,lat)
    i,j=int(x-.5),int(y-.5)
    a,b=x-.5-i,y-.5-j
    assert 0<=a<1 and 0<=b<1
    q=grid.read(1,window=Window(i,j,2,2)).astype(float)
    return (1-b)*((1-a)*q[0,0]+a*q[0,1])+b*((1-a)*q[1,0]+a*q[1,1])


samples=[]
with ZipFile(root/'mountain.pack') as tiles:
    assert len(tiles.namelist())==100 and tiles.testzip() is None
    for name in tiles.namelist():
        _,x,y=map(int,name[:-4].split('/'))
        with rasterio.io.MemoryFile(tiles.read(name)) as f, f.open() as g:
            assert g.shape==(512,512)
            rgb=g.read().astype(int)
        for i,j in [(255,256),(0,0),(511,511)]:
            lon=(x+(i+.5)/512)/2048*360-180
            lat=atan(sinh(pi*(1-2*(y+(j+.5)/512)/2048)))*180/pi
            tile=f'Copernicus_DSM_COG_10_N{int(lat)}_00_E0{int(lon)}_00_DEM.tif'
            path=Path('artifacts/m8')/tile
            if not path.exists():
                path=Path('artifacts/m5')/tile
            with rasterio.open(path) as g:
                reference=exact(g,lon,lat)
            result=(rgb[0,j,i]-128)*256+rgb[1,j,i]
            samples.append([lon,lat,float(result),float(reference)])
records['mountain']=samples

if (root/'world.json').exists():
    assert len(json.loads((root/'world.json').read_bytes()))==170
    edge=1344
    samples=[]
    with rasterio.open('artifacts/m8/etopo60.tif') as original:
        for z in range(4,8):
            north={}
            n=2**(z-4)
            for y in range(n):
                for x in range(n*2):
                    raw=zlib.decompress((root/f'{z}-{x}-{y}.bin').read_bytes())
                    block=np.frombuffer(raw,'<i2').reshape(edge+1,edge+1).cumsum(1,dtype=np.int16)
                    if x:
                        assert np.array_equal(west,block[:,0])
                    else:
                        wrap=block[:,0].copy()
                    west=block[:,-1].copy()
                    if y:
                        assert np.array_equal(north[x],block[0])
                    north[x]=block[-1].copy()
                    if z==7:
                        i,j=207+x*43,566+y*53
                        lon=(x+i/edge)*180/n-180
                        lat=90-(y+j/edge)*180/n
                        samples.append([lon,lat,float(block[j,i]),float(exact(original,lon,lat))])
                assert np.array_equal(west,wrap)
    records['world']=samples

for name,samples in records.items():
    error=max(abs(a-b) for _,_,a,b in samples)
    print(name,len(samples),'max resampling delta (m)',error,flush=True)
    assert error<=.501
Path('docs/m8/reference.json').write_text(json.dumps(records,indent=2)+'\n')
