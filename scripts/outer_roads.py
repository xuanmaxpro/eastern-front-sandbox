"""Historic road centrelines between the old and new DEM limits."""
from pathlib import Path
import json
import time
import subprocess
from buildings_overpass import snapshot,grid_bounds,grid_area
from expansion_fetch import SOURCES,UA
from streets import road,ROADS

root=Path('artifacts/m10/roads')
root.mkdir(exist_ok=True,parents=True)
cities=json.loads(Path('data/expansion/manifest.json').read_bytes())['cities']
types='|'.join(sorted(set.union(*[ROADS[k] for k in ('main','street','service')])))


def strips(city):
    z,x,y,n=cities[city]['grid']
    assert z==12 and n==2
    for i in range(4):
        for j in range(4):
            if i in (1,2) and j in (1,2):
                continue
            yield f'{city}-{i}-{j}',[z,x+i-1,y+j-1,1]


def fetch(key,grid,start,timeout=70):
    path=root/(key+'.json')
    if path.exists():return True
    area=grid_area(grid_bounds({'grid':grid}))
    query=f'[out:json][timeout:{timeout}][date:"{snapshot}"];(way["highway"~"^({types})(_link)?$"]{area};way["railway"~"^(rail|tram|light_rail|narrow_gauge)$"]{area};);out meta geom;'
    for k in range(3):
        source=SOURCES[(start+k)%len(SOURCES)]
        try:
            result=subprocess.run(['curl.exe','-fsS','-G','--compressed','--max-time','100','--connect-timeout','15',
                                   '--max-filesize','60000000',source,'-A',UA,'--data-urlencode','data='+query],capture_output=True)
            if result.returncode!=56:result.check_returncode()
            response=json.loads(result.stdout)
            if response.get('remark') or 'elements' not in response or response['osm3s']['timestamp_osm_base']<snapshot:raise ValueError('Incomplete')
            rows=[]
            for item in response['elements']:
                assert item['timestamp']<=snapshot
                kind=road(item['tags'])
                if kind:
                    rows.append([item['id'],kind,item['timestamp'],[[v['lon'],v['lat']] for v in item['geometry']]])
            data=dict(query=query,source=source,grid=grid,rows=rows)
            path.write_text(json.dumps(data,separators=(',',':')),encoding='utf8')
            print(key,len(rows),path.stat().st_size,flush=True)
            return True
        except (ValueError,subprocess.CalledProcessError) as err:
            print(key,source,type(err).__name__,result.stderr[:65],flush=True)
            time.sleep(8 if b'429' in result.stderr else 3)
    return False

if __name__=='__main__':
    missing=[]
    for city in ('avdiivka','bakhmut','mariupol','kyiv'):
        for index,(key,grid) in enumerate(strips(city)):
            if not (root/(key+'.json')).exists():
                if not fetch(key,grid,index+1):missing.append(key)
                time.sleep(2)
    for timeout in (90,105):
        if not missing:break
        time.sleep(8)
        for city in cities:
            for key,grid in strips(city):
                if key in missing and fetch(key,grid,1,timeout):missing.remove(key)
    assert not missing,missing
