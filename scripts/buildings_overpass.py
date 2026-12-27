"""Get dated OSM outlines. Discard user data, addresses, names and all unrelated tags before caching."""
from datetime import datetime, timezone
from pathlib import Path
import json
import math
import subprocess
import time

source = 'https://overpass-api.de/api/interpreter'
snapshot = '2022-01-01T00:00:00Z'

def grid_bounds(site):
    z,x,y,n=site['grid']
    def lat(i):
        return math.degrees(math.atan(math.sinh(math.pi*(1-2*i/2**z))))
    return [x*360/2**z-180,lat(y+n),(x+n)*360/2**z-180,lat(y)]


def grid_area(bounds, tile=None):
    w,s,e,n=bounds
    if tile:
        size,i,j=tile
        dx,dy=(e-w)/size,(n-s)/size
        w,s,e,n=w+i*dx,s+j*dy,w+(i+1)*dx,s+(j+1)*dy
    return f'({s:.7f},{w:.7f},{n:.7f},{e:.7f})'


def grid_files(root,key):
    # Prefer whole extracts. A complete quadrant also wins over its children.
    # Never use overlapping tiles or leave part of the grid uncovered.
    path = root/f'{key}.json'
    if path.is_file():
        return [(path,None)]
    parts = []
    for y in range(2):
        for x in range(2):
            parent = root/f'{key}-2-{x}-{y}.json'
            if parent.is_file():
                parts.append((parent,(2,x,y)))
            else:
                parts.extend((root/f'{key}-4-{i}-{j}.json',(4,i,j))
                             for j in (2*y,2*y+1) for i in (2*x,2*x+1))
    return parts if all(path.is_file() for path,_ in parts) else []


def download(layer, query, tags, cities, full=False, tile=None, endpoints=(source,)):
    out = Path('artifacts')/layer
    out.mkdir(parents=True, exist_ok=True)
    sites = json.loads(Path('public/m3/manifest.json').read_bytes())['scenes']
    failed = []
    for site in sites:
        key = site['id']
        if not site['city'] or cities and key not in cities:
            continue
        path = out / (key+'.json')
        if path.exists() or (full and grid_files(out,key)):
            continue
        if tile:
            size,i,j = tile
            if size==4 and (out/f'{key}-2-{i//2}-{j//2}.json').exists():
                continue
            path = out / f'{key}-{size}-{i}-{j}.json'
            if path.exists():
                continue
        x,y = site['lon'],site['lat']
        d = 2700/111320
        e = d/math.cos(math.radians(y))
        area = f'({y-d:.6f},{x-e:.6f},{y+d:.6f},{x+e:.6f})'
        if full:
            area=grid_area(grid_bounds(site),tile)
        q = f'[out:json][timeout:110][date:"{snapshot}"];({query(area)});out meta geom;'
        print(layer,key,area,flush=True)
        try:
            for attempt in range(3):
                try:
                    endpoint=endpoints[attempt%len(endpoints)]
                    response = subprocess.run(['curl.exe','--compressed','-fsSL','-G','--max-time','100' if tile else '200','--connect-timeout','15',
                                       '--max-filesize','110000000',endpoint,'-A','AtlasSandbox-OSM-2022/2.3 (+https://github.com/xuanmaxpro/eastern-front-sandbox)',
                                       '--data-urlencode','data='+q],stdout=subprocess.PIPE,stderr=subprocess.PIPE if tile else None,check=not full)
                    # A missing TLS close_notify can follow a complete response.
                    # Only accept it after decoding the entire JSON and verifying the snapshot below.
                    if response.returncode != 56:
                        response.check_returncode()
                    result = json.loads(response.stdout)
                    if tile and (result.get('remark') or not result.get('elements')):
                        raise ValueError(result.get('remark','Missing features'))
                    if response.returncode:
                        print(key,'received complete JSON despite curl code',response.returncode,flush=True)
                    break
                except (ValueError,subprocess.CalledProcessError) as cause:
                    print(key, type(cause).__name__, attempt+1, flush=True)
                    if tile:
                        print(endpoint,len(response.stdout),response.stderr.decode(errors='replace')[:100],flush=True)
                    if attempt == 2:
                        raise
                    time.sleep(65 if tile and b'error: 429' in response.stderr else 8)
            assert not result.get('remark'),result.get('remark')
            assert result['elements']
            for item in result['elements']:
                assert item['timestamp'] <= snapshot, (key,item['timestamp'])
                item['tags'] = {k:item['tags'][k] for k in tags if k in item['tags']}
                for field in list(item):
                    if field not in ['id','timestamp','version','geometry','members','tags','type']:
                        del item[field]
                if 'members' in item:
                    item['members']=[m for m in item['members'] if m.get('type')=='way' and m['role'] in ['outer','inner','']]
            result['query'] = q
            result['source'] = endpoint
            if tile:
                result['tile'] = dict(size=size,x=i,y=j)
            result['received'] = datetime.now(timezone.utc).isoformat()
            path.write_text(json.dumps(result,separators=(',',':')),encoding='utf8')
            print(key,len(result['elements']),path.stat().st_size,flush=True)
            if tile:
                time.sleep(3)
        except (AssertionError,ValueError,subprocess.CalledProcessError) as exc:
            failed.append(key)
            print('failed',key,exc,flush=True)
    if failed:
        raise SystemExit('Missing extracts: '+','.join(failed))
