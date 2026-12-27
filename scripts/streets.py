"""Clip OSM street lines and land cover to the building extract extents."""
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
import json
import math

from buildings import SNAPSHOT, coords, footprints, polygons
from buildings_overpass import grid_area, grid_bounds, grid_files
import shapely as geo
from shapely.ops import split

ORDER = ['green','paved','water','path','service','street','main','rail']
ROADS = {
    'main': {'motorway','trunk','primary','secondary'},
    'street': {'tertiary','residential','unclassified','living_street'},
    'service': {'service','track','busway'},
    'path': {'footway','pedestrian','cycleway','bridleway','path','steps'}
}

def covered(tags):
    return (tags.get('tunnel','no') != 'no' or tags.get('location') == 'underground'
            or tags.get('covered','no') != 'no')

def road(tags):
    if covered(tags):
        return
    if tags.get('railway') in ('rail','tram','light_rail','narrow_gauge'):
        return 'rail'
    way = tags.get('highway','').removesuffix('_link')
    for k,types in ROADS.items():
        if way in types:
            return 'paved' if tags.get('area') == 'yes' else k

def surface(tags):
    if covered(tags):
        return
    if (tags.get('natural') == 'water' or tags.get('waterway')
            or tags.get('landuse') in ('reservoir','basin')):
        return 'water'
    if tags.get('place') == 'square' or tags.get('area:highway') == 'pedestrian':
        return 'paved'
    return 'green'

def without_holes(p):
    # The rasterizer accepts one ring per shape. Split across an interior point
    # of a hole rather than filling courtyards, lakeshores and islands.
    if not p.interiors:
        yield p
        return
    x0,y0,x1,y1 = p.bounds
    y = geo.Polygon(p.interiors[0]).representative_point().y
    parts = split(p,geo.LineString([(x0-1,y),(x1+1,y)])).geoms
    if any(len(part.interiors) >= len(p.interiors) for part in parts):
        yield from geo.constrained_delaunay_triangles(p).geoms
        return
    for part in parts:
        yield from without_holes(part)

def read_layer(folder,source,key,bounds,sources):
    root = folder/source
    parts = grid_files(root,key) if bounds else [(root/f'{key}.json',None)]
    if not parts:
        raise FileNotFoundError(f'Incomplete extract for {key} {source}')
    unique = {}
    for path,tile in parts:
        data = path.read_bytes()
        extract = json.loads(data)
        latest = max(e['timestamp'] for e in extract['elements'])
        assert f'[date:"{SNAPSHOT}"]' in extract['query'] and latest <= SNAPSHOT
        info = dict(type=source,source=extract['source'],query=extract['query'],
                    inputSha256=sha256(data).hexdigest(),latestObjectTimestamp=latest)
        sources.append(info)
        if bounds:
            from expansion_fetch import SOURCES
            assert extract['source'] in SOURCES and not extract.get('remark')
            assert grid_area(bounds,tile) in extract['query'],path
        if not tile:
            return extract['elements']
        size,x,y = tile
        assert extract['tile']==dict(size=size,x=x,y=y),path
        info['tile'] = extract['tile']
        # out meta geom returns complete ways spanning neighbouring tiles.
        for e in extract['elements']:
            prior = unique.setdefault((e['type'],e['id']),e)
            assert prior==e,(path,e['id'])
    return unique.values()

def build(key,site,output,folder=Path('artifacts/streets')):
    lon,lat = site['center']
    scale = math.cos(math.radians(lat))
    d = 2700/111320
    bounds = site.get('bounds') or [round(x,6) for x in (lon-d/scale,lat-d,lon+d/scale,lat+d)]
    window = geo.box(*bounds)
    sources = []
    areas = defaultdict(list)
    lines = defaultdict(list)
    seen = set()
    rows = []
    line_km = Counter()
    layers = [('roads',road),('surfaces',surface)]
    if key == 'mariupol':
        layers.append(('coast',None))
    for source, classify in layers:
        elements = read_layer(folder,source,key,site.get('bounds'),sources)
        if source == 'coast':
            # Only Mariupol reaches the sea. The SE corner lies in the Sea of Azov.
            coast = [geo.LineString(coords(e)).intersection(window) for e in elements]
            edges = geo.union_all([window.boundary,*coast])
            parts = geo.get_parts(geo.polygonize(geo.get_parts(edges)))
            assert len(parts) >= 2
            sea = next(p for p in parts if p.covers(geo.Point(bounds[2],bounds[1])))
            areas['water'].append(sea)
            continue
        for e in elements:
            kind = classify(e['tags'])
            if not kind:
                continue
            if (kind in ('green','paved') or (kind == 'water' and
                    (e['type']=='relation' or e['tags'].get('waterway') in (None,'riverbank')))):
                areas[kind].extend(footprints(e))
            else:
                points = coords(e)
                if len(points)>=2:
                    lines[kind].append(geo.LineString(points))

    def append(k,g):
        token = (k,g.normalize().wkb)
        if token in seen:
            return
        seen.add(token)
        if g.geom_type == 'Polygon':
            points = list(geo.orient_polygons(g).exterior.coords)
        else:
            points = list(g.coords)
            line_km[k] += sum(math.hypot((a-c)*scale,b-d)*111.32 for (a,b),(c,d) in zip(points,points[1:]))
        rows.append(dict(kind=k,points=points))

    for k in ORDER:
        if areas[k]:
            merged = geo.union_all(areas[k],grid_size=1e-7).intersection(window)
            for p in polygons(merged):
                for part in without_holes(p):
                    if part.area*scale*111320**2 >= .1:
                        append(k,part)
        for g in lines[k]:
            for part in geo.get_parts(g.intersection(window)):
                if part.geom_type == 'LineString' and part.length > 0:
                    append(k,part)
    raw = json.dumps(rows,separators=(',',':')).encode()
    (output/f'{key}.json').write_bytes(raw)
    return dict(bbox=bounds,count=len(rows),bytes=len(raw),sha256=sha256(raw).hexdigest(),
                sources=sources,kinds=Counter(r['kind'] for r in rows),
                lineKm={k:round(s,3) for k,s in line_km.items()})

if __name__ == '__main__':
    import sys
    full='--full' in sys.argv
    output = Path('data/districts' if full else 'data/streets')
    output.mkdir(parents=True,exist_ok=True)
    catalog = json.loads(Path('data/buildings/manifest.json').read_bytes())
    cities = {}
    for key,site in catalog['cities'].items():
        if full:
            scenes=json.loads(Path('public/m3/manifest.json').read_bytes())['scenes']
            site['bounds']=grid_bounds(next(s for s in scenes if s['id']==key))
        info = cities[key] = build(key,site,output,Path('artifacts/m9/streets' if full else 'artifacts/streets'))
        print(key,info['count'],info['bytes'],info['kinds'],flush=True)
    manifest = {k:catalog[k] for k in ('snapshot','license','attribution','copyright')}
    manifest.update(cities=cities,count=sum(s['count'] for s in cities.values()))
    (output/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n',encoding='utf8',newline='\n')
