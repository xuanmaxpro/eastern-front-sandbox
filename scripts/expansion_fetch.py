"""Cache historical buildings in a DEM window, falling back to individual tiles."""
from pathlib import Path
import json
import math
import subprocess
from argparse import ArgumentParser
import time

from buildings_overpass import snapshot

SOURCES = ('https://overpass-api.de/api/interpreter','https://maps.vk.com/osm/tools/overpass/api/interpreter',
           'https://overpass.private.coffee/api/interpreter')

CACHE = Path('artifacts/expansion')
TAGS = ['building','building:levels','height','roof:shape','roof:height','roof:levels',
        'location','min_height','building:min_level','type','roof:colour','building:colour']
UA = 'AtlasSandbox-OSM-2022/2.3 (+https://github.com/xuanmaxpro/eastern-front-sandbox)'

def bounds(grid):
    z,x,y,n = grid
    lon = lambda u: u/2**z*360-180
    lat = lambda v: math.degrees(math.atan(math.sinh(math.pi*(1-2*v/2**z))))
    return [lon(x),lat(y+n),lon(x+n),lat(y)]

def tiles(grid):
    z,x,y,n = grid
    return {f'{i}-{j}':[z,x+i,y+j,1] for j in range(n) for i in range(n)}

def quarters(name,tile):
    z,x,y,n = tile
    return {name+'-'+part:g for part,g in tiles([z+1,x*2,y*2,n*2]).items()}

def cache_plan(city,grid):
    folder = CACHE/city
    if (folder/'all.json').exists():
        return {'all':grid}
    plan = {}
    def add(name,tile):
        if not (folder/f'{name}.json').exists() and any(folder.glob(f'{name}-*.json')):
            for part,g in quarters(name,tile).items():
                add(part,g)
        else:
            plan[name] = tile
    for name,tile in tiles(grid).items():
        add(name,tile)
    return plan

def fetch(city,name,grid):
    out = CACHE/city/f'{name}.json'
    if out.exists():
        return True
    west,south,east,north = bounds(grid)
    area = f'({south:.8f},{west:.8f},{north:.8f},{east:.8f})'
    query = f'[out:json][timeout:60][date:"{snapshot}"];(way["building"]{area};rel["building"]{area};);out meta geom;'
    print(city,name,area,flush=True)
    for attempt in range(1 if name=='all' else 3):
        source = SOURCES[attempt % len(SOURCES)]
        request = ['curl.exe','--compressed','-fsS','-G','--connect-timeout','15','--max-time','120',
                   '--max-filesize','180000000',source,'-A',UA,'--data-urlencode','data='+query]
        if attempt:
            time.sleep(7)
        try:
            response = subprocess.run(request,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
            if b'error: 429' in response.stderr:
                print(city,name,'rate limited, cooling down',flush=True)
                time.sleep(65)
                continue
            # Schannel may report a missing TLS close_notify after a complete JSON response.
            if response.returncode != 56:
                response.check_returncode()
            result = json.loads(response.stdout)
            if result.get('remark') or not result['elements']:
                raise ValueError(result.get('remark','Missing features'))
        except (subprocess.CalledProcessError,ValueError) as err:
            print(city,name,type(err).__name__,attempt+1,response.stderr.decode(errors='replace')[:90],len(response.stdout),flush=True)
            continue
        rows = []
        for e in result['elements']:
            assert e['timestamp'] <= snapshot
            row = {k:e[k] for k in ('type','id','timestamp','version','geometry') if k in e}
            row['tags'] = {k:e['tags'][k] for k in TAGS if k in e['tags']}
            if 'members' in e:
                row['members'] = [m for m in e['members'] if m['type']=='way' and m['role'] in ('','inner','outer')]
            rows.append(row)
        data = dict(grid=grid,source=source,query=query,elements=rows)
        out.parent.mkdir(parents=True,exist_ok=True)
        if out.exists():
            return True
        tmp = out.with_suffix('.partial')
        tmp.write_text(json.dumps(data,separators=(',',':')),encoding='utf8')
        tmp.replace(out)
        print(city,name,len(rows),out.stat().st_size,flush=True)
        return True
    return False

if __name__ == '__main__':
    scenes = json.loads(Path('public/m3/manifest.json').read_bytes())['scenes']
    sites = {s['id']:s['grid'] for s in scenes if s['city']}
    parser = ArgumentParser()
    parser.add_argument('--tiles',action='store_true')
    parser.add_argument('--refine',help='subdivide a z12 or z13 tile, e.g. 1-1 or 1-1-0-0')
    parser.add_argument('cities',nargs='*')
    args = parser.parse_args()
    missing = []
    for key in args.cities or sites:
        grid = sites[key]
        cached = any((CACHE/key).glob('*.json'))
        if not args.tiles and not args.refine and not cached and fetch(key,'all',grid):
            continue
        plan = cache_plan(key,grid)
        if args.refine:
            if args.refine not in plan or plan[args.refine][0] >= 14:
                parser.error('Select an existing z12 or z13 tile key from the cache plan')
            plan = quarters(args.refine,plan[args.refine])
        while plan:
            name = next(iter(plan))
            tile = plan.pop(name)
            if fetch(key,name,tile):
                continue
            if tile[0] < 14:
                plan.update(quarters(name,tile))
            else:
                missing.append(key+'/'+name)
    if missing:
        raise SystemExit('Missing tiles: '+','.join(missing))
