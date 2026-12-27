"""Fetch the 500 m Blue Marble geographic quadrants. The 2 km overview remains available."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import hashlib
import json
from urllib.request import Request, urlopen
from regions import nasa, ranged, east_source
import rasterio

folder=Path('artifacts/m9/earth')
folder.mkdir(parents=True,exist_ok=True)


def frame(item,pool):
    month,part=item
    url=nasa.replace('C1',part)
    if month=='january':
        url=url.replace('july','january').replace('200407','200401')
    path=folder/(month+'-'+part+'.jpg')
    if month=='july' and part=='C1':
        path=east_source()
    if not path.is_file():
        for attempt in range(6):
            try:
                with urlopen(Request(url,headers={'Range':'bytes=0-127'}),timeout=25) as response:
                    size=int(response.headers['Content-Range'].split('/')[-1])
                    assert 1000000<size<250000000
                    break
            except (OSError,AttributeError):
                if attempt==5:raise
        print(month,part,'start',size,flush=True)
        step=4_000_000
        requests=[pool.submit(ranged,url,folder/(path.stem+'-'+str(i)+'.chunk'),i,min(i+step,size),size)
                  for i in range(0,size,step)]
        pieces=[job.result() for job in requests]
        temp=path.with_suffix('.part')
        with temp.open('wb') as output:
            for block in pieces:
                output.write(block.read_bytes())
        assert temp.stat().st_size==size
        temp.replace(path)
        for block in pieces:
            block.unlink()
    with rasterio.open(path) as r:
        assert r.width==r.height==21600 and r.count==3
    print(month,part,'OK',path.stat().st_size,flush=True)
    return dict(month=month,part=part,source=url,size=path.stat().st_size,sha256=hashlib.sha256(path.read_bytes()).hexdigest())


if __name__=='__main__':
    order=[(m,x+y) for m in ('july','january') for y in '12' for x in 'CDAB']
    with ThreadPoolExecutor(12) as pool, ThreadPoolExecutor(3) as images:
        frames=list(images.map(lambda item:frame(item,pool),order))
    Path('docs/m9/earth.json').write_text(json.dumps(frames,indent=2)+'\n')
