"""Check independent urban expansion against the immutable core and scene DEMs."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import math
import re
import sys

sys.path.insert(0,str(Path('scripts').resolve()))
import expansion as e
import shapely as geo

assert e.colour('#ABc') == '#aabbcc'
assert e.colour('grey') == '#808080'
assert e.colour('red;yellow') is None
assert e.colour('#abcxyz') is None
core = Path('data/buildings')
root = Path('data/expansion')
manifest = json.loads((root/'manifest.json').read_bytes())
base = json.loads((core/'manifest.json').read_bytes())
scenes = json.loads(Path('public/m3/manifest.json').read_bytes())['scenes']
sites = {s['id']:s for s in scenes if s['city']}
assert base['count'] == 19868
assert manifest['snapshot'] == base['snapshot'] == '2022-01-01T00:00:00Z'
if len(sys.argv) == 1:
    assert set(manifest['cities']) == set(sites)
assert manifest['count'] == sum(s['count'] for s in manifest['cities'].values())

def rows(path,info):
    data = path.read_bytes()
    assert sha256(data).hexdigest() == info['sha256'] and len(data) == info['bytes']
    items = json.loads(data)
    assert len(items) == info['count']
    return items

def check_style(row,style):
    for k in ('roofColor','wallColor'):
        if k in style:
            assert re.fullmatch('#[a-f0-9]{6}',style[k])
    if 'roofHeight' in style:
        assert 0 < style['roofHeight'] < row['height']

for key in sys.argv[1:] or sites:
    info = manifest['cities'][key]
    assert info['grid'] == sites[key]['grid']
    assert info['bbox'] == e.bounds(info['grid'])
    grid_box = geo.box(*info['bbox'])
    footprints = [geo.box(*e.bounds(part['grid'])) for part in info['inputs']]
    assert grid_box.equals(geo.union_all(footprints))
    assert math.isclose(grid_box.area,sum(p.area for p in footprints))
    for record in info['inputs']:
        w,s,east,n = e.bounds(record['grid'])
        assert f'({s:.8f},{w:.8f},{n:.8f},{east:.8f})' in record['query']
    assert info['originalSha256'] == base['cities'][key]['sha256']
    assert info['latestObjectTimestamp'] <= manifest['snapshot']
    assert all(manifest['snapshot'] in entry['query'] for entry in info['inputs'])
    original = rows(core/f'{key}.json',base['cities'][key])
    additions = rows(root/f'{key}.json',info)
    style = rows(root/f'{key}-style.json',info['style'])
    core_ids = {r['id']:r for r in original}
    for uid,props in style.items():
        assert props and set(props) <= {'roofColor','wallColor','roofHeight'}
        check_style(core_ids[uid],props)
    assert additions and Counter(r['source'] for r in additions) == info['sources']
    lon,lat = base['cities'][key]['center']
    scale = math.cos(math.radians(lat))
    x0,y0,x1,y1 = info['bbox']
    last = 2400
    for row in additions:
        x,y = row['center']
        assert x0 < x < x1 and y0 < y < y1
        distance = math.hypot((x-lon)*scale,y-lat)*111320
        assert distance > 2400 and distance >= last
        last = distance
        assert 1 <= row['height'] <= 400
        assert re.fullmatch(key+r'-[wr][0-9]+(-[0-9]+)?',row['id'])
        check_style(row,row)
    # Optional raw cache lets us audit each exported material against the dated source.
    folder = e.CACHE/key
    if all((folder/f'{name}.json').exists() for name in e.cache_plan(key,info['grid'])):
        source,inputs = e.collect(key,info['grid'])
        if inputs == info['inputs']:
            for row in original + additions:
                uid = '-'.join(row['id'].split('-')[:2])
                tags = source[uid]['tags']
                props = style.get(row['id'],row)
                expected = e.appearance(tags,row['height'])
                assert {k:props[k] for k in ('roofColor','wallColor','roofHeight') if k in props} == expected
                assert row.get('roof','') == tags.get('roof:shape','').lower()
            del source
    all_rows = original + additions
    assert len({r['id'] for r in all_rows}) == len(all_rows)
    shapes = [geo.Polygon(r['ring'],r.get('holes')) for r in all_rows]
    assert geo.is_valid(shapes).all()
    assert geo.is_ccw(geo.get_exterior_ring(shapes)).all()
    assert not any(r.is_ccw for p in shapes for r in p.interiors)
    tree = geo.STRtree(shapes)
    anchors = [geo.Point(r['center']) for r in all_rows]
    i,j = tree.query(anchors,predicate='within')
    assert len(i) == len(all_rows) and (i == j).all()
    i,j = tree.query(shapes,predicate='intersects')
    shared = geo.intersection(tree.geometries.take(i[i<j]),tree.geometries.take(j[i<j]))
    assert max(geo.area(shared),default=0) * scale * 111320**2 < .001
    print(key,len(original),'+',len(additions),'=',len(all_rows),'appearance records',len(style),flush=True)
