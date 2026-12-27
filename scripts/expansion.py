"""Extend the fixed 2.4 km sample to the four complete historical DEM windows."""
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
from statistics import median
import json
import math
import re
import sys

import buildings as b
from expansion_fetch import CACHE, bounds, cache_plan
import shapely as geo

CORE = Path('data/buildings')
OUTPUT = Path('data/expansion')
COLOURS = {
    'black':'000000','white':'ffffff','grey':'808080','gray':'808080','silver':'c0c0c0',
    'red':'ff0000','darkred':'8b0000','maroon':'800000','brown':'a52a2a','orange':'ffa500',
    'green':'008000','darkgreen':'006400','olive':'808000','yellow':'ffff00','beige':'f5f5dc',
    'blue':'0000ff','lightblue':'add8e6','navy':'000080','purple':'800080','pink':'ffc0cb',
    'lightgrey':'d3d3d3','lightgray':'d3d3d3','darkgrey':'a9a9a9','darkgray':'a9a9a9',
    'lightsteelblue':'b0c4de','teal':'008080'
}

def colour(value):
    key = value.lower().strip()
    named = key.replace('_','').replace(' ','')
    if named in COLOURS:
        return '#'+COLOURS[named]
    if re.fullmatch('#[a-f0-9]{3}',key):
        return '#'+''.join(c+c for c in key[1:])
    if re.fullmatch('#[a-f0-9]{6}',key):
        return key

def appearance(tags,height):
    style = {}
    for tag,key in [('roof:colour','roofColor'),('building:colour','wallColor')]:
        value = colour(tags.get(tag,''))
        if value:
            style[key] = value
    roof = b.number(tags.get('roof:height'),100,True)
    if roof and roof < height:
        style['roofHeight'] = roof
    return style

def write(name,rows):
    data = json.dumps(rows,separators=(',',':')).encode()
    tmp = OUTPUT/f'{name}.tmp'
    tmp.write_bytes(data)
    tmp.replace(OUTPUT/f'{name}.json')
    return dict(count=len(rows),bytes=len(data),sha256=sha256(data).hexdigest())

def collect(key,grid):
    folder = CACHE/key
    chunks = cache_plan(key,grid)
    items = {}
    inputs = []
    for name,g in chunks.items():
        data = (folder/f'{name}.json').read_bytes()
        record = json.loads(data)
        assert record['grid'] == g and f'[date:"{b.SNAPSHOT}"]' in record['query']
        inputs.append(dict(grid=g,source=record['source'],query=record['query'],
                           count=len(record['elements']),sha256=sha256(data).hexdigest()))
        for e in record['elements']:
            uid = key+'-'+e['type'][0]+str(e['id'])
            assert e['timestamp'] <= b.SNAPSHOT
            if uid in items:
                assert items[uid] == e
            items[uid] = e
    return items,inputs

def build(site,base):
    key = site['id']
    grid = site['grid']
    west,south,east,north = bounds(grid)
    lon,lat = base['center']
    scale = math.cos(math.radians(lat))
    factor = scale*111320**2
    distance = lambda p: math.hypot((p[0]-lon)*scale,p[1]-lat)*111320
    def outside_core(c):
        return west < c[0] < east and south < c[1] < north and distance(c)>2400
    def group(kind,p):
        return kind,sum(p.area*factor >= limit for limit in (50,150,400,1000))

    items,inputs = collect(key,grid)
    original = (CORE/f'{key}.json').read_bytes()
    assert sha256(original).hexdigest() == base['sha256']
    core = json.loads(original)
    fixed = [geo.Polygon(r['ring'],r.get('holes')) for r in core]
    next_part = Counter()
    styles = {}
    heights = defaultdict(list)
    for r,p in zip(core,fixed):
        uid = '-'.join(r['id'].split('-')[:2])
        props = appearance(items[uid]['tags'],r['height'])
        if props:
            styles[r['id']] = props
        if not next_part[uid] and r['source']!='estimate':
            heights[group(r['kind'],p)].append(r['height'])
        next_part[uid] += 1

    candidates = []
    for uid,item in items.items():
        tags = item['tags']
        if ((uid in next_part and item['type']=='way') or tags['building'] in b.EXCLUDED
            or tags.get('location') in ('underground','indoor') or b.number(tags.get('min_height'),400,True)
            or b.number(tags.get('building:min_level'),100)):
            continue
        kind = next((k for k,v in b.CATEGORIES.items() if tags['building'] in v),'other')
        h,levels,source = b.dimensions(tags,kind)
        attrs = dict(height=h,levels=levels,source=source,kind=kind)
        if tags.get('roof:shape'):
            attrs['roof'] = tags['roof:shape'].lower()
        for p in b.footprints(item):
            if p.area*factor >= 8 and outside_core(b.center(p)):
                candidates.append((uid,p,attrs))
    candidates.sort(key=lambda c:(c[0][len(key)+1]!='r',('height','levels','estimate').index(c[2]['source']),
                                  -c[1].area,c[0],c[1].bounds))
    # Original geometry always wins. Use a spatial index across both generations.
    tree = geo.STRtree(fixed+[p for _,p,_ in candidates])
    accepted = dict(enumerate(fixed))
    rows = []
    trimmed = 0
    for i,(uid,p,attrs) in enumerate(candidates,len(fixed)):
        others = [accepted[j] for j in sorted(tree.query(p)) if j in accepted and not accepted[j].touches(p)]
        clipped = p.difference(geo.union_all(others)) if others else p
        if clipped.area < p.area*.05:
            continue
        if (p.area-clipped.area)*factor > .001:
            trimmed += 1
        kept = []
        for part in sorted(b.polygons(clipped),key=lambda g:(-g.area,g.bounds)):
            if part.area*factor < 8:
                continue
            part = geo.orient_polygons(part)
            c = b.center(part)
            if not outside_core(c) or not part.contains(geo.Point(c)):
                continue
            seq = next_part[uid]
            next_part[uid] += 1
            row = dict(id=uid+(f'-{seq}' if seq else ''),center=c,ring=list(part.exterior.coords),**attrs)
            if part.interiors:
                row['holes'] = [list(r.coords) for r in part.interiors]
            bucket = group(row['kind'],p)
            if not seq and row['source']!='estimate':
                heights[bucket].append(row['height'])
            rows.append((row,bucket,uid))
            kept.append(part)
        if kept:
            accepted[i] = geo.union_all(kept)
    medians = {k:round(median(v),2) for k,v in heights.items() if len(v)>=10}
    for r,bucket,uid in rows:
        if r['source']=='estimate' and bucket in medians:
            r['height'] = medians[bucket]
        r.update(appearance(items[uid]['tags'],r['height']))
    blocks = sorted((r for r,_,_ in rows),key=lambda r:(distance(r['center']),r['id']))
    info = write(key,blocks)
    return dict(**info,grid=grid,bbox=bounds(grid),center=base['center'],
                original=len(core),originalSha256=base['sha256'],style=write(key+'-style',styles),
                inputs=inputs,objects=len(items),latestObjectTimestamp=max(e['timestamp'] for e in items.values()),
                sources=Counter(r['source'] for r in blocks),trimmed=trimmed,
                holes=sum(len(r.get('holes',[])) for r in blocks),
                attributes={tag:sum(tag in r for r in blocks) for tag in ('roof','roofColor','wallColor','roofHeight')})

if __name__ == '__main__':
    OUTPUT.mkdir(parents=True,exist_ok=True)
    original = json.loads((CORE/'manifest.json').read_bytes())
    scenes = json.loads(Path('public/m3/manifest.json').read_bytes())['scenes']
    sites = {s['id']:s for s in scenes if s['city']}
    path = OUTPUT/'manifest.json'
    cities = json.loads(path.read_bytes())['cities'] if path.exists() else {}
    for key in sys.argv[1:] or sites:
        info = cities[key] = build(sites[key],original['cities'][key])
        manifest = {k:original[k] for k in ('snapshot','license','attribution','copyright')}
        manifest.update(count=sum(s['count'] for s in cities.values()),cities={k:cities[k] for k in sites if k in cities})
        tmp = OUTPUT/'manifest.tmp'
        tmp.write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8',newline='\n')
        tmp.replace(path)
        print(key,info['count'],info['bytes'],info['sources'],info['attributes'],info['style']['count'],flush=True)
