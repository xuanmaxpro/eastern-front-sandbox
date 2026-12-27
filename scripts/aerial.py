"""Historical OpenAerialMap orthophotos. RGB with the source coverage mask in Web Mercator."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
from regions import ranged
from urllib.request import urlopen

work=Path('artifacts/m9')
catalog=work/'oam-kyiv.json'
if not catalog.exists():
    with urlopen('https://api.openaerialmap.org/meta?bbox=30.40,50.365,30.64,50.525',timeout=60) as response:
        catalog.write_bytes(response.read())
photos={item['_id']:item for item in json.loads(catalog.read_bytes())['results']}
sites={'cathedral':'6098b96d5277360006c5bf6f','park':'609aba81924d4600052699ab','riverfront':'609b55113ac764000718b29e'}

def source(site,item):
    url=item['uuid']
    assert url.startswith('https://oin-hotosm-temp.s3.amazonaws.com/') and item['properties']['license']=='CC-BY 4.0'
    assert item['provider']=='Valerii Myronov' and item['acquisition_start'].startswith('2021-05-')
    size=item['file_size']
    assert 0<size<100_000_000
    path=work/(site+'.tif')
    if not path.exists():
        step=2500000
        def get(i):
            return ranged(url,work/f'{site}-{i}.chunk',i,min(i+step,size),size)
        with ThreadPoolExecutor(6) as pool:
            parts=list(pool.map(get,range(0,size,step)))
        temp=path.with_suffix('.part')
        with temp.open('wb') as stream:
            for p in parts:
                stream.write(p.read_bytes())
        assert temp.stat().st_size==size
        temp.replace(path)
        for p in parts:
            p.unlink()
    assert path.stat().st_size==size
    print(site,path,hashlib.sha256(path.read_bytes()).hexdigest(),flush=True)
    return path

if __name__=='__main__':
    for key,id in sites.items():
        source(key,photos[id])
