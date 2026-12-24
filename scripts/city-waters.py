"""Complete water bodies stored as OSM multipolygon relations after extract-city.py.
Usage: python scripts/city-waters.py artifacts/ukraine-220101.osm.pbf
Data © OpenStreetMap contributors, ODbL 1.0.
"""
from pathlib import Path
from shapely import box, get_parts, from_wkb, make_valid
from shapely.geometry import mapping
import osmium as osm
import sys, json

bounds = {'kyiv': [30.04,50.24,30.89,50.73], 'bakhmut': [37.82,48.45,38.19,48.76],
          'avdiivka': [37.54,48.035,37.94,48.31], 'mariupol': [37.29,46.955,37.87,47.265]}
regions = {k:box(*v) for k,v in bounds.items()}
features = {k:[] for k in bounds}
factory = osm.geom.WKBFactory()
stream = (osm.FileProcessor(sys.argv[1]).with_locations('sparse_mem_array')
          .with_areas(osm.filter.KeyFilter('natural','waterway','water'))
          .with_filter(osm.filter.EntityFilter(osm.osm.AREA))
          .with_filter(osm.filter.KeyFilter('natural','waterway','water')))
def reduced(item):
    if isinstance(item,float): return round(item,5)
    return [reduced(x) for x in item]

for a in stream:
    if a.from_way(): continue
    if a.tags.get('natural')!='water' and a.tags.get('waterway')!='riverbank' and a.tags.get('water')!='river': continue
    try:
        g=from_wkb(factory.create_multipolygon(a))
    except (RuntimeError,osm.InvalidLocationError): continue
    for k,region in regions.items():
        if not g.intersects(region): continue
        for p in get_parts(make_valid(g).intersection(region).simplify(.00006)):
            if p.geom_type!='Polygon' or p.area<.00000002: continue
            features[k].append({'type':'Feature','properties':{'k':'water','multi':1},
                                'geometry':{'type':'Polygon','coordinates':reduced(mapping(p)['coordinates'])}})
for k,items in features.items():
    print(k,len(items))
    path=Path(f'public/geo/{k}-2022.geojson')
    data=json.loads(path.read_text(encoding='utf8'))
    data['features']=[f for f in data['features'] if not f['properties'].get('multi')]+items
    path.write_text(json.dumps(data,separators=(',',':')),encoding='utf8')
