"""Fetch the outer z12 tiles with at most one active request per Overpass mirror."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Lock
import json
import subprocess
import sys
import time

from expansion_fetch import SOURCES, TAGS, UA, bounds, snapshot, tiles

CACHE = Path('artifacts/m10/suburbs')
SITES = {k:s['grid'] for k,s in json.loads(Path('data/expansion/manifest.json').read_bytes())['cities'].items()}

def expanded(grid):
    z,x,y,n = grid
    return [z,x-1,y-1,n+2]

def ring(grid):
    original = list(tiles(grid).values())
    return {name:t for name,t in tiles(expanded(grid)).items() if t not in original}

def fetch(source, city, name, grid):
    path = CACHE/city/f'{name}.json'
    w,s,e,n = bounds(grid)
    area = f'({s:.8f},{w:.8f},{n:.8f},{e:.8f})'
    query = f'[out:json][timeout:90][date:"{snapshot}"];(way["building"]{area};rel["building"]{area};);out meta geom;'
    print(city,name,source,flush=True)
    response = subprocess.run(['curl.exe','--compressed','-fsS','-G','--connect-timeout','15','--max-time','105',
                               '--max-filesize','95000000',source,'-A',UA,'--data-urlencode','data='+query],
                              stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    try:
        if response.returncode != 56:
            response.check_returncode()
        data = json.loads(response.stdout)
        # Some coastal tiles are entirely at sea. Require a complete dated result even for empty tiles.
        if data.get('remark') or data['osm3s']['timestamp_osm_base'] < snapshot:
            raise ValueError(data.get('remark','Stale base'))
        rows = []
        for item in data['elements']:
            if item['timestamp'] > snapshot:
                raise ValueError('Wrong snapshot')
            row = {k:item[k] for k in ('type','id','timestamp','version','geometry') if k in item}
            row['tags'] = {k:item['tags'][k] for k in TAGS if k in item['tags']}
            if 'members' in item:
                row['members'] = [m for m in item['members'] if m['type']=='way' and m['role'] in ('','inner','outer')]
            rows.append(row)
    except (subprocess.CalledProcessError,ValueError,KeyError) as err:
        print(city,name,type(err).__name__,response.stderr.decode(errors='replace')[:100] or str(err)[:100],flush=True)
        if b'error: 429' in response.stderr:
            time.sleep(65)
        return False
    path.parent.mkdir(parents=True,exist_ok=True)
    temp = path.with_suffix('.partial')
    temp.write_text(json.dumps(dict(grid=grid,source=source,query=query,elements=rows),separators=(',',':')),encoding='utf8')
    temp.replace(path)
    print(city,name,len(rows),path.stat().st_size,flush=True)
    return True

locks = {source:Lock() for source in SOURCES}

def run(task):
    index,(city,name,grid) = task
    for attempt in range(len(SOURCES)):
        source = SOURCES[(index+attempt+1)%len(SOURCES)]
        with locks[source]:
            ok = fetch(source,city,name,grid)
            time.sleep(3 if ok else 7)
        if ok:
            return []
    return [f'{city}/{name}']

if __name__ == '__main__':
    tasks = [(city,name,g) for city in sys.argv[1:] or SITES for name,g in ring(SITES[city]).items()
             if not (CACHE/city/f'{name}.json').exists()]
    with ThreadPoolExecutor(2) as pool:
        missing = [f for result in pool.map(run,enumerate(tasks)) for f in result]
    if missing:
        raise SystemExit('Missing tiles: '+','.join(missing))
