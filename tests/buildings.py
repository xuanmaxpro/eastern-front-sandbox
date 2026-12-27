"""Offline checks for the independent dated OSM building layer."""
from pathlib import Path
import hashlib
import json
import math
import sys

sys.path.insert(0, str(Path('scripts').resolve()))
import buildings as b
import shapely as geo

assert b.dimensions({'height':'18.5 m', 'building:levels':'4'}, 'other') == (18.5, 4, 'height')
assert b.dimensions({'height':'5;8', 'building:levels':'1.5', 'roof:height':'2'}, 'house') == (6.5, 1.5, 'levels')
assert b.dimensions({'building:levels':'0'}, 'house')[1:] == (None, 'estimate')
assert b.dimensions({'building:levels':'6','height':'1'}, 'other') == (18, 6, 'levels')
assert b.dimensions({'building:levels':'10', 'roof:levels':'1'}, 'other') == (33, 10, 'levels')

def member(role, pts):
    return {'role':role, 'geometry':[{'lon':x,'lat':y} for x,y in pts]}

members = [
    member('outer', [(0,0),(4,0),(4,4)]), member('outer', [(4,4),(0,4),(0,0)]),
    member('inner', [(1,1),(1,2),(2,2),(2,1),(1,1)]),
    member('outer', [(5,0),(6,0),(6,1),(5,1),(5,0)])
]
parts = b.footprints({'type':'relation', 'members':members})
assert sorted(p.area for p in parts) == [1,15]
assert sum(len(p.interiors) for p in parts) == 1

root = Path('data/buildings')
manifest = json.loads((root/'manifest.json').read_bytes())
assert manifest['snapshot'] == '2022-01-01T00:00:00Z'
assert set(manifest['cities']) == {'kyiv','avdiivka','bakhmut','mariupol'}
ids = set()
for key, info in manifest['cities'].items():
    data = (root/f'{key}.json').read_bytes()
    assert hashlib.sha256(data).hexdigest() == info['sha256']
    rows = json.loads(data)
    assert len(rows) == info['count'] > info['original']
    lon,lat = info['center']
    scale = math.cos(math.radians(lat))
    cache = Path('artifacts/buildings')/f'{key}.json'
    originals = {}
    if cache.exists() and hashlib.sha256(cache.read_bytes()).hexdigest() == info['inputSha256']:
        source = json.loads(cache.read_bytes())
        assert info['query'] == source['query'] and manifest['snapshot'] in source['query']
        for item in source['elements']:
            assert item['timestamp'] <= manifest['snapshot']
            originals[item['type'][0]+str(item['id'])] = item['tags']
    rings = []
    last = 0
    for row in rows:
        uid = row['id']
        assert uid.startswith((key+'-w',key+'-r')) and uid not in ids
        ids.add(uid)
        if originals:
            tags = originals[uid.split('-')[1]]
            if row['source'] == 'height':
                assert row['height'] == b.number(tags['height'],400,True)
            if row['levels'] is not None:
                assert row['levels'] == float(tags['building:levels'])
            assert row.get('roof') == tags.get('roof:shape')
        assert 1 <= row['height'] <= 400
        assert row['source'] in ('height','levels','estimate')
        assert row['source'] != 'levels' or 0 < row['levels'] <= 100
        x,y = row['center']
        distance = math.hypot((x-lon)*scale,y-lat)*111320
        assert last <= distance <= 2400
        last = distance
        p = geo.Polygon(row['ring'],row.get('holes'))
        assert p.is_valid and p.exterior.is_ccw and all(not r.is_ccw for r in p.interiors)
        assert p.contains(geo.Point(x,y))
        rings.append(p)
    tree = geo.STRtree(rings)
    anchors = [geo.Point(row['center']) for row in rows]
    a,b_index = tree.query(anchors,predicate='within')
    assert len(a) == len(rows) and (a == b_index).all()
    i,j = tree.query(rings,predicate='intersects')
    areas = geo.area(geo.intersection(tree.geometries.take(i[i<j]),tree.geometries.take(j[i<j])))
    assert max(areas,default=0)*111320**2*scale < 0.001
    assert info['holes'] == sum(len(p.interiors) for p in rings)
    assert all(info['sources'][s] == sum(r['source'] == s for r in rows)
               for s in ('height','levels','estimate'))
    assert info['latestObjectTimestamp'] <= manifest['snapshot']
    print(key,len(rows),'valid, distance-sorted, non-overlapping footprints')
assert manifest['count'] == len(ids)
