"""Verify the dated ground layer without an Internet connection."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import math
import sys

import numpy as np

sys.path.insert(0,str(Path('scripts').resolve()))
import streets as s
import shapely as geo

assert s.road({'highway':'trunk_link'}) == 'main'
assert s.road({'highway':'steps'}) == 'path'
assert s.road({'highway':'pedestrian','area':'yes'}) == 'paved'
assert s.road({'highway':'service','tunnel':'yes'}) is None
assert s.road({'highway':'bus_stop'}) is None
p = geo.Polygon([(0,0),(10,0),(10,10),(0,10)],holes=[[(1,1),(1,3),(3,3),(3,1)]])
parts = list(s.without_holes(p))
assert all(not part.interiors for part in parts)
assert geo.union_all(parts).equals(p)

root = Path('data/streets')
manifest = json.loads((root/'manifest.json').read_bytes())
assert manifest['snapshot'] == '2022-01-01T00:00:00Z'
assert set(manifest['cities']) == {'kyiv','bakhmut','avdiivka','mariupol'}
for key,info in manifest['cities'].items():
    data = (root/f'{key}.json').read_bytes()
    assert sha256(data).hexdigest() == info['sha256']
    rows = json.loads(data)
    assert len(rows) == info['count'] and Counter(r['kind'] for r in rows) == info['kinds']
    assert {'main','street','path','service','green'} <= info['kinds'].keys()
    x0,y0,x1,y1 = info['bbox']
    seen = set()
    for row in rows:
        assert set(row) == {'kind','points'}
        k,points = row['kind'],row['points']
        assert k in s.ORDER and len(points) >= 2
        assert all(x0 <= x <= x1 and y0 <= y <= y1 for x,y in points)
        if k in ('green','paved') or (k=='water' and points[0]==points[-1]):
            assert points[0] == points[-1] and len(points) >= 4
            geom = geo.Polygon(points)
            assert geom.exterior.is_ccw and geom.area > 0
        else:
            geom = geo.LineString(points)
            assert geom.length > 0
        assert geom.is_valid
        token = (k,geom.normalize().wkb)
        assert token not in seen
        seen.add(token)
    for src in info['sources']:
        assert src['latestObjectTimestamp'] <= manifest['snapshot'] and manifest['snapshot'] in src['query']
    legacy = json.loads(Path(f'public/geo/{key}-2022.geojson').read_bytes())
    bbox = geo.box(x0,y0,x1,y1)
    old = [geo.geometry.shape(f['geometry']) for f in legacy['features']
           if f['properties'].get('k') in ('main','street')]
    old_n = int(geo.count_coordinates(geo.intersection(old,bbox)))
    new_n = sum(len(r['points']) for r in rows if r['kind'] in ('main','street'))
    assert new_n > old_n
    # Hold the road set and building geometry fixed, varying only line simplification.
    lon,lat = bbox.centroid.coords[0]
    metres = np.array([math.cos(math.radians(lat)),1])*111320
    def project(points):
        return (points - [lon,lat])*metres

    buildings = json.loads(Path(f'data/buildings/{key}.json').read_bytes())
    roofs = [geo.Polygon(r['ring'],r.get('holes')) for r in buildings]
    tree = geo.STRtree(geo.transform(roofs,project))
    def touches_buildings(lines):
        g = geo.transform(lines,project)
        i,j = tree.query(g,predicate='intersects')
        lengths = geo.length(geo.intersection(g[i],tree.geometries[j]))
        return int((lengths > .1).sum()),round(float(lengths.sum()),1)

    streets = [geo.LineString(r['points']) for r in rows if r['kind'] in ('main','street')]
    coarse = touches_buildings(geo.simplify(streets,.000072))
    full = touches_buildings(streets)
    assert full[0] == 0 and coarse[0] > full[0]
    if key == 'mariupol':
        water = [geo.Polygon(r['points']) for r in rows
                 if r['kind']=='water' and r['points'][0] == r['points'][-1]]
        assert geo.union_all(water).covers(geo.Point(x1,y0))
    print(key,info['count'],'street vertices',old_n,'->',new_n,
          'overlaps (pairs,metres) using the same roads',coarse,'->',full)
