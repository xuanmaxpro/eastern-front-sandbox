"""Add complete historical z12 tiles outside the fixed 2x2 city windows."""
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
from statistics import median
import json
import math
import sys

import buildings as b
from expansion import appearance
from suburbs_fetch import CACHE, SITES, bounds, expanded, ring
import shapely as geo

OUTPUT = Path('data/suburbs')

def collect(city):
    items = {}
    tiles = {}
    for name,grid in ring(SITES[city]).items():
        raw = (CACHE/city/f'{name}.json').read_bytes()
        data = json.loads(raw)
        assert data['grid'] == grid and f'[date:"{b.SNAPSHOT}"]' in data['query']
        inputs = [dict(grid=grid,source=data['source'],query=data['query'],count=len(data['elements']),
                       sha256=sha256(raw).hexdigest())]
        for item in data['elements']:
            assert item['timestamp'] <= b.SNAPSHOT
            uid = city+'-'+item['type'][0]+str(item['id'])
            assert uid not in items or items[uid] == item,uid
            items[uid] = item
        tiles[name] = dict(name=name,file=f'{city}-{name}.json',grid=grid,bbox=bounds(grid),inputs=inputs)
    return items,tiles

def build(city,base):
    items,tiles = collect(city)
    lon,lat = base['center']
    scale = math.cos(math.radians(lat))
    factor = scale * 111320**2
    def tile(point):
        x,y = point
        for name,info in tiles.items():
            w,s,e,n = info['bbox']
            if w <= x < e and s < y <= n:
                return name
    def group(kind,p):
        return kind,sum(p.area * factor >= l for l in (50,150,400,1000))

    # Resolve collisions across tile seams in a single city-wide pass.
    fixed = []
    copies = Counter()
    heights = defaultdict(list)
    hashes = {}
    for layer in ('buildings','expansion'):
        root = Path('data')/layer
        raw = (root/f'{city}.json').read_bytes()
        hashes[layer] = sha256(raw).hexdigest()
        assert hashes[layer] == json.loads((root/'manifest.json').read_bytes())['cities'][city]['sha256']
        for row in json.loads(raw):
            p = geo.Polygon(row['ring'],row.get('holes'))
            fixed.append(p)
            uid = '-'.join(row['id'].split('-')[:2])
            if not copies[uid] and row['source']!='estimate':
                heights[group(row['kind'],p)].append(row['height'])
            copies[uid] += 1

    candidates = []
    for uid,item in items.items():
        tags = item['tags']
        if (item['type']=='way' and uid in copies or tags['building'] in b.EXCLUDED
            or tags.get('location') in ('underground','indoor') or b.number(tags.get('min_height'),400,True)
            or b.number(tags.get('building:min_level'),100)):
            continue
        kind = next((k for k,v in b.CATEGORIES.items() if tags['building'] in v),'other')
        h,levels,source = b.dimensions(tags,kind)
        attrs = dict(height=h,levels=levels,source=source,kind=kind)
        if tags.get('roof:shape'):
            attrs['roof'] = tags['roof:shape'].lower()
        for p in b.footprints(item):
            if p.area * factor >= 8 and tile(b.center(p)):
                candidates.append((uid,p,attrs))
    candidates.sort(key=lambda c:(c[0][len(city)+1]!='r',('height','levels','estimate').index(c[2]['source']),
                                  -c[1].area,c[0],c[1].bounds))
    tree = geo.STRtree(fixed+[p for _,p,_ in candidates])
    accepted = dict(enumerate(fixed))
    rows = []
    trimmed = 0
    for i,(uid,p,attrs) in enumerate(candidates,len(fixed)):
        others = [accepted[j] for j in sorted(tree.query(p)) if j in accepted and not accepted[j].touches(p)]
        clipped = p.difference(geo.union_all(others)) if others else p
        if clipped.area < p.area * .05:
            continue
        trimmed += (p.area-clipped.area)*factor > .001
        kept = []
        for part in sorted(b.polygons(clipped),key=lambda g:(-g.area,g.bounds)):
            if part.area * factor < 8:
                continue
            part = geo.orient_polygons(part)
            c = b.center(part)
            name = tile(c)
            if not name or not part.contains(geo.Point(c)):
                continue
            seq = copies[uid]
            copies[uid] += 1
            row = dict(id=uid+(f'-{seq}' if seq else ''),center=c,ring=list(part.exterior.coords),**attrs)
            if part.interiors:
                row['holes'] = [list(r.coords) for r in part.interiors]
            bucket = group(row['kind'],p)
            if not seq and row['source']!='estimate':
                heights[bucket].append(row['height'])
            rows.append((row,bucket,uid,name))
            kept.append(part)
        if kept:
            accepted[i] = geo.union_all(kept)
    medians = {k:round(median(v),2) for k,v in heights.items() if len(v)>=10}
    by_tile = defaultdict(list)
    for r,bucket,uid,name in rows:
        if r['source']=='estimate' and bucket in medians:
            r['height'] = medians[bucket]
        r.update(appearance(items[uid]['tags'],r['height']))
        by_tile[name].append(r)
    for name,info in tiles.items():
        blocks = by_tile[name]
        blocks.sort(key=lambda r:(math.hypot((r['center'][0]-lon)*scale,r['center'][1]-lat),r['id']))
        data = json.dumps(blocks,separators=(',',':')).encode()
        path = OUTPUT/info['file']
        tmp = path.with_suffix('.tmp')
        tmp.write_bytes(data)
        tmp.replace(path)
        info.update(count=len(blocks),bytes=len(data),sha256=sha256(data).hexdigest())
    grid = expanded(SITES[city])
    return dict(grid=grid,bbox=bounds(grid),count=len(rows),tiles=list(tiles.values()),originalSha256=hashes,
                sources=Counter(r['source'] for r,*_ in rows),objects=len(items),trimmed=trimmed,
                latestObjectTimestamp=max(item['timestamp'] for item in items.values()),
                holes=sum(len(r.get('holes',[])) for r,*_ in rows),
                attributes={k:sum(k in r for r,*_ in rows) for k in ('roof','roofColor','wallColor','roofHeight')})

if __name__ == '__main__':
    OUTPUT.mkdir(parents=True,exist_ok=True)
    original = json.loads(Path('data/buildings/manifest.json').read_bytes())
    manifest = {k:original[k] for k in ('snapshot','license','attribution','copyright')}
    path = OUTPUT/'manifest.json'
    cities = json.loads(path.read_bytes())['cities'] if path.exists() else {}
    for city in sys.argv[1:] or SITES:
        info = cities[city] = build(city,original['cities'][city])
        manifest.update(count=sum(s['count'] for s in cities.values()),cities={k:cities[k] for k in SITES if k in cities})
        tmp = path.with_suffix('.tmp')
        tmp.write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8',newline='\n')
        tmp.replace(path)
        print(city,info['count'],info['sources'],info['attributes'],flush=True)
