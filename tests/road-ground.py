"""Compare the decoded pavement at the three original intersections, before 3D occlusion."""
from pathlib import Path
from zipfile import ZipFile
import math
import warnings
import numpy as np
import rasterio
from rasterio.io import MemoryFile
from rasterio.errors import NotGeoreferencedWarning
from rasterio.windows import Window

warnings.filterwarnings('ignore',category=NotGeoreferencedWarning)
out=Path('test-results/m10')
sample={'west':(30.4430933,50.42481176),'street':(30.425406,50.44615868),'east':(30.56816945,50.4762434)}
with ZipFile('artifacts/m9/Atlas.zip') as z:
    for key,(lon,lat) in sample.items():
        px=int(((lon+180)*4096/360-2394)*8192)
        py=int(((1-math.asinh(math.tan(math.radians(lat)))/math.pi)*2048-1380)*8192)
        colors=[]
        for label,offset in [('before',0),('after',4)]:
            file=f'{px//2048+offset}-{py//2048+offset}.webp'
            data=(z.read('site/atlas/sharp/kyiv/'+file) if label=='before' else
                  Path('data/sharp/kyiv',file).read_bytes())
            folder=out/label
            folder.mkdir(exist_ok=True,parents=True)
            with MemoryFile(data) as mem,mem.open() as src:
                img=src.read(indexes=[1,2,3],window=Window(px%2048-128,py%2048-72,256,144))
            assert img.shape==(3,144,256)
            colors.append(img[:,72,128].astype(int))
            with rasterio.open(folder/('road-'+key+'.png'),'w',driver='PNG',height=144,width=256,count=3,dtype='uint8') as dst:
                dst.write(img)
        print(key,colors)
        assert np.linalg.norm(colors[1]-colors[0])>4
        assert colors[1][1]>colors[1][2]
