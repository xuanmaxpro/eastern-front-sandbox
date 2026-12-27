"""Supplement the M3 sample grid with public Mapzen tiles and their comparison parents."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import math
from pathlib import Path
import subprocess
import struct

root = Path('data/terrain')
source = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'
tiles = set()
for z, lon, lat, size in [(3,0,0,8),(11,24.5,48.36,10)]:
    x = round((lon+180)/360*2**z) - size//2
    y = round((1-math.asinh(math.tan(math.radians(lat)))/math.pi)*2**(z-1)) - size//2
    for i in range(x,x+size):
        for j in range(y,y+size):
            tiles.update([(z,i,j),(z-1,i//2,j//2)])


def tile(key):
    name = '/'.join(map(str,key))+'.png'
    path = root/name
    path.parent.mkdir(exist_ok=True,parents=True)
    tmp = path.with_suffix('.part')
    if not path.is_file():
        subprocess.run(['curl.exe','-fsSL','--retry','3','--retry-all-errors','--max-time','45',
                        '--max-filesize','512000',source+name,'-o',str(tmp)],check=True)
    data = (path if path.is_file() else tmp).read_bytes()
    assert data.startswith(b'\x89PNG\r\n\x1a\n') and struct.unpack_from('>II',data,16)==(256,256), name
    assert data[-8:-4]==b'IEND', name
    if not path.exists():
        tmp.rename(path)
    return name, hashlib.sha256(data).hexdigest()


with ThreadPoolExecutor(4) as workers:
    hashes = dict(workers.map(tile,sorted(tiles)))
index = {'source':source, 'attribution':'https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
         'format':'Terrarium RGB, XYZ, 256 px', 'sha256':hashes}
Path('docs/m5/terrain.json').write_text(json.dumps(index,indent=2)+'\n',encoding='utf8')
print(len(hashes), 'verified tiles')
