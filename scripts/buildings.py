"""Build the independent historical city layer from filtered Overpass extracts."""
from collections import Counter, defaultdict
from hashlib import sha256
from pathlib import Path
from statistics import median, mean
import json
import math
import re
import sys

sys.path.insert(0, str(Path('.venv/atlas-geo').resolve()))
import shapely as geo

SNAPSHOT = '2022-01-01T00:00:00Z'
CATEGORIES = {
    'apartments': {'apartments','residential','dormitory'},
    'house': {'house','detached','terrace','bungalow','semidetached_house'},
    'garage': {'garage','garages','shed','service'},
    'industrial': {'industrial','warehouse','hangar'},
    'commercial': {'retail','office','commercial'}
}
DEFAULTS = {'apartments':15, 'house':5, 'garage':3, 'industrial':8, 'commercial':9, 'other':6}
EXCLUDED = {'no','construction','ruins','demolished','roof','bridge','underground'}

def number(value, limit, metres=False):
    units = r'\s*m?' if metres else ''
    match = re.fullmatch(r'(\d+(?:\.\d+)?)'+units, str(value).strip(), re.I)
    if match and 0 < (x := float(match[1])) <= limit:
        return int(x) if x.is_integer() else x

def dimensions(tags, kind):
    levels = number(tags.get('building:levels'), 100)
    height = number(tags.get('height'), 400, True)
    # A multistorey outline with less than 2 m per storey has conflicting tags.
    if height and height >= 1 and not (levels and levels >= 2 and height < levels*2):
        return height, levels, 'height'
    if levels:
        roof = number(tags.get('roof:height'), 100, True)
        if roof is None and 'roof:height' not in tags:
            roof = 3 * (number(tags.get('roof:levels'), 15) or 0)
        return max(1,round(levels * 3 + (roof or 0), 2)), levels, 'levels'
    return DEFAULTS[kind], None, 'estimate'

def coords(item):
    return [(p['lon'],p['lat']) for p in item.get('geometry',[]) if p]

def polygons(g):
    if g.is_empty:
        return []
    if g.geom_type == 'Polygon':
        return [g]
    return [p for part in getattr(g,'geoms',[]) for p in polygons(part)]

def footprints(item):
    if item['type'] == 'way':
        ring = coords(item)
        if len(ring) < 4 or ring[0] != ring[-1]:
            return []
        g = geo.Polygon(ring)
    else:
        # Assemble fragmented outer and inner rings separately; incomplete rings are unsafe.
        groups = [[],[]]
        for member in item['members']:
            line = coords(member)
            if len(line) < 2:
                return []
            groups[member['role']=='inner'].append(geo.LineString(line))
        shapes = []
        for group in groups:
            parts, *errors = geo.polygonize_full(group)
            if any(not e.is_empty for e in errors):
                return []
            shapes.append(geo.union_all(geo.get_parts(parts)))
        g = shapes[0].difference(shapes[1])
    return polygons(g if g.is_valid else geo.make_valid(g))

def center(p):
    point = p.centroid
    if not p.contains(point) or p.boundary.distance(point) < 0.00001:
        point = geo.maximum_inscribed_circle(p,tolerance=0.000002).coords[0]
    else:
        point = point.coords[0]
    return [round(x,9) for x in point]

def build(site, output):
    key = site['id']
    lon,lat = site['lon'],site['lat']
    scale = math.cos(math.radians(lat))
    factor = scale * 111320**2
    distance = lambda p: math.hypot((p[0]-lon)*scale,p[1]-lat)*111320
    raw = (Path('artifacts/buildings')/f'{key}.json').read_bytes()
    extract = json.loads(raw)
    items = extract['elements']
    latest = max(item['timestamp'] for item in items)
    assert f'[date:"{SNAPSHOT}"]' in extract['query'] and latest <= SNAPSHOT
    counts = Counter()
    candidates = []
    for item in items:
        tags = item['tags']
        if (tags['building'] in EXCLUDED or tags.get('location') in ('underground','indoor')
                or number(tags.get('min_height'),400,True) or number(tags.get('building:min_level'),100)):
            counts['excluded'] += 1
            continue
        kind = next((k for k,v in CATEGORIES.items() if tags['building'] in v),'other')
        h,levels,source = dimensions(tags,kind)
        parts = footprints(item)
        if not parts:
            counts['unusable'] += 1
        for p in parts:
            if p.area * factor < 8 or distance(center(p)) > 2400:
                counts['smallOrOutside'] += 1
                continue
            uid = key+'-'+item['type'][0]+str(item['id'])
            props = dict(height=h,levels=levels,source=source,kind=kind)
            if 'roof:shape' in tags:
                props['roof'] = tags['roof:shape'].lower()
            candidates.append((uid,p,props,tags))
    # Relations preserve courtyard voids. Then prefer tagged dimensions over estimates.
    candidates.sort(key=lambda c: (c[0][len(key)+1]!='r', ('height','levels','estimate').index(c[2]['source']),
                                   -c[1].area,c[0],c[1].bounds))
    tree = geo.STRtree([p for _,p,_,_ in candidates])
    accepted = {}
    copies = Counter()
    rows = []
    bins = defaultdict(list)
    errors = {}
    for i,(uid,p,props,tags) in enumerate(candidates):
        clips = [accepted[j] for j in sorted(tree.query(p)) if j in accepted and not accepted[j].touches(p)]
        clipped = p.difference(geo.union_all(clips)) if clips else p
        if clipped.area < p.area * .05:
            counts['duplicate'] += 1
            continue
        if p.area - clipped.area > 1e-6 / factor:
            counts['trimmed'] += 1
        kept = []
        for part in sorted(polygons(clipped),key=lambda g:(-g.area,g.bounds)):
            if part.area * factor < 8:
                continue
            part = geo.orient_polygons(part)
            c = center(part)
            if distance(c) > 2400 or not part.contains(geo.Point(c)):
                continue
            seq = copies[uid]
            copies[uid] += 1
            row = dict(id=uid+(f'-{seq}' if seq else ''),center=c,ring=list(part.exterior.coords),**props)
            if part.interiors:
                row['holes'] = [list(r.coords) for r in part.interiors]
            area = p.area*factor
            group = (props['kind'],sum(area >= limit for limit in (50,150,400,1000)))
            if props['source'] != 'estimate' and not seq:
                bins[group].append(props['height'])
            tagged = number(tags.get('height'),400,True)
            if tagged and props['levels'] and not seq:
                if props['source'] != 'height':
                    counts['conflictingHeight'] += 1
                # Hide the height tag when comparing the two estimation methods.
                levels_h = dimensions({**tags,'height':None},props['kind'])[0]
                old_h = 14 if p.area < .00000058 else 22
                errors[uid] = (abs(old_h-tagged), abs(levels_h-tagged))
            rows.append((row,group))
            kept.append(part)
        if kept:
            accepted[i] = geo.union_all(kept)
    for row,group in rows:
        if row['source'] == 'estimate' and len(bins[group]) >= 10:
            row['height'] = round(median(bins[group]),2)
            counts['localMedian'] += 1
    buildings = sorted((row for row,_ in rows),key=lambda b:(distance(b['center']),b['id']))
    data = json.dumps(buildings,separators=(',',':')).encode()
    (output/f'{key}.json').write_bytes(data)
    return dict(center=[lon,lat],original=site['blocks'],count=len(rows),bytes=len(data),sha256=sha256(data).hexdigest(),
                source=extract['source'],query=extract['query'],inputSha256=sha256(raw).hexdigest(),
                inputs=len(items),latestObjectTimestamp=latest,processing=counts,
                pairedHeightTags=dict(n=len(errors),maeMetres=[round(mean(e),3) for e in zip(*errors.values())]),
                sources=Counter(row['source'] for row in buildings),
                holes=sum(len(row.get('holes',())) for row in buildings),
                roofs=Counter(row['roof'] for row in buildings if 'roof' in row))

if __name__ == '__main__':
    output = Path('data/buildings')
    output.mkdir(parents=True,exist_ok=True)
    sites = json.loads(Path('public/m3/manifest.json').read_bytes())['scenes']
    cities = {}
    for site in sites:
        if site['city']:
            info = cities[site['id']] = build(site,output)
            print(site['id'],info['count'],info['bytes'],info['sources'],info['holes'],info['pairedHeightTags'],flush=True)
    meta = dict(snapshot=SNAPSHOT,license='ODbL-1.0',attribution='© OpenStreetMap contributors',
                copyright='https://www.openstreetmap.org/copyright',
                count=sum(x['count'] for x in cities.values()),cities=cities)
    (output/'manifest.json').write_text(json.dumps(meta,indent=2)+'\n',encoding='utf8',newline='\n')
