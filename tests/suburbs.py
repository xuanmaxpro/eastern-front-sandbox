"""Audit dated suburban tiles, their seams, and their overlap with both older layers."""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import math
import re
import sys

sys.path.insert(0,str(Path('scripts').resolve()))
import suburbs as u
import shapely as geo

manifest = json.loads((u.OUTPUT/'manifest.json').read_bytes())
assert manifest['snapshot'] == '2022-01-01T00:00:00Z'
assert manifest['count'] == sum(c['count'] for c in manifest['cities'].values())
if len(sys.argv)==1:
    assert set(manifest['cities'])==set(u.SITES)

for city in sys.argv[1:] or u.SITES:
    info = manifest['cities'][city]
    original = u.SITES[city]
    z,x,y,n = original
    assert n==2 and info['grid']==[12,x-1,y-1,4] and info['bbox']==u.bounds(info['grid'])
    assert len(info['tiles'])==12 and info['latestObjectTimestamp']<=manifest['snapshot']
    windows = [geo.box(*u.bounds(original))]
    old = []
    for layer in ('buildings','expansion'):
        raw = (Path('data')/layer/f'{city}.json').read_bytes()
        assert sha256(raw).hexdigest() == info['originalSha256'][layer]
        old.extend(json.loads(raw))
    try:
        source,tiles = u.collect(city)
        assert len(source)==info['objects']
    except FileNotFoundError:
        source = None
    rows = []
    for tile in info['tiles']:
        name = tile['name']
        assert tile['file']==f'{city}-{name}.json' and tile['grid']==u.ring(original)[name]
        assert tile['bbox']==u.bounds(tile['grid'])
        windows.append(geo.box(*tile['bbox']))
        parts = []
        for part in tile['inputs']:
            w,s,e,north = u.bounds(part['grid'])
            parts.append(geo.box(w,s,e,north))
            assert f'({s:.8f},{w:.8f},{north:.8f},{e:.8f})' in part['query']
            assert f'[date:"{manifest["snapshot"]}"]' in part['query']
        assert windows[-1].equals(geo.union_all(parts))
        assert math.isclose(sum(p.area for p in parts),windows[-1].area)
        if source is not None:
            assert tiles[name]['inputs']==tile['inputs']
        raw = (u.OUTPUT/tile['file']).read_bytes()
        assert len(raw)==tile['bytes'] and sha256(raw).hexdigest()==tile['sha256']
        blocks = json.loads(raw)
        assert len(blocks)==tile['count']
        w,s,e,north = tile['bbox']
        for r in blocks:
            lon,lat = r['center']
            assert w<=lon<e and s<lat<=north
            assert re.fullmatch(city+r'-[wr][0-9]+(-[0-9]+)?',r['id'])
            assert 1<=r['height']<=400 and r['kind'] in u.b.DEFAULTS
            assert r['source'] in ('estimate','height','levels')
            for key in ('roofColor','wallColor'):
                if key in r:
                    assert re.fullmatch('#[a-f0-9]{6}',r[key])
            if 'roofHeight' in r:
                assert 0<r['roofHeight']<r['height']
            if source is not None:
                tags = source['-'.join(r['id'].split('-')[:2])]['tags']
                h,levels,basis = u.b.dimensions(tags,r['kind'])
                assert levels==r['levels'] and basis==r['source'] and (basis=='estimate' or h==r['height'])
                assert r.get('roof','')==tags.get('roof:shape','').lower()
                assert {k:r[k] for k in ('roofColor','wallColor','roofHeight') if k in r}==u.appearance(tags,r['height'])
        rows.extend(blocks)
    assert geo.union_all(windows).equals(geo.box(*info['bbox']))
    assert math.isclose(sum(p.area for p in windows),geo.box(*info['bbox']).area)
    assert len(rows)==info['count'] and Counter(r['source'] for r in rows)==info['sources']
    assert {k:sum(k in r for r in rows) for k in info['attributes']}==info['attributes']
    combined = old+rows
    assert len({r['id'] for r in combined})==len(combined)
    shapes = [geo.Polygon(r['ring'],r.get('holes')) for r in combined]
    assert geo.is_valid(shapes).all() and geo.is_ccw(geo.get_exterior_ring(shapes)).all()
    assert not any(h.is_ccw for p in shapes for h in p.interiors)
    tree = geo.STRtree(shapes)
    i,j = tree.query([geo.Point(r['center']) for r in combined],predicate='within')
    assert len(i)==len(combined) and (i==j).all()
    i,j = tree.query(shapes,predicate='intersects')
    shared = geo.intersection(tree.geometries.take(i[i<j]),tree.geometries.take(j[i<j]))
    area = max(geo.area(shared),default=0)*math.cos(math.radians(info['bbox'][1]))*111320**2
    assert area<.001,area
    print(city,len(old),'+',len(rows),'=',len(combined),'raw audit',source is not None,'max overlap m2',area,flush=True)
