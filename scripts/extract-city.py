"""Extract a historic base map from the 2022-01-01 Geofabrik Ukraine OSM snapshot.
Usage: python scripts/extract-city.py artifacts/ukraine-220101.osm.pbf
Requires osmium and shapely. Output adapted from OpenStreetMap contributors (ODbL).
Only generalized public cartography is retained. No address, access or facility tags.
"""
import osmium as osm
from pathlib import Path
import sys, json
from shapely import LineString,Polygon,box,Point,get_parts,make_valid
from shapely.geometry import mapping
from shapely.ops import polygonize, unary_union
from collections import Counter

bounds={'mariupol':[37.29,46.955,37.87,47.265], **{'kyiv': [30.04, 50.24, 30.89, 50.73], 'bakhmut': [37.82, 48.45, 38.19, 48.76], 'avdiivka': [37.54, 48.035, 37.94, 48.31]}}
city=sys.argv[2] if len(sys.argv)>2 else 'mariupol'
region=box(*bounds[city])
xmin,ymin,xmax,ymax=region.bounds
def collect():
    ways=[]
    fp=(osm.FileProcessor(sys.argv[1], osm.osm.NODE|osm.osm.WAY)
        .with_locations('sparse_mem_array')
        .with_filter(osm.filter.EntityFilter(osm.osm.WAY))
        .with_filter(osm.filter.KeyFilter('highway','landuse','building','natural','waterway','railway','leisure')))
    print('indexing',flush=True)
    for i,w in enumerate(fp):
        if i%1000000==0: print(i,flush=True)
        if len(w.nodes)<2:continue
        loc=w.nodes[0].location
        if not loc.valid():continue
        if not (xmin-.15<loc.lon<xmax+.15 and ymin-.12<loc.lat<ymax+.12): continue
        coords=[(p.lon,p.lat) for p in w.nodes if p.location.valid()]
        if len(coords)<2:continue
        ways.append((coords,dict(w.tags)))
    return ways

data=collect()
print('ways',len(data),flush=True)
out=[]
def emit(geom,kind,**props):
    for g in get_parts(geom):
        if g.is_empty or g.geom_type not in ('LineString','Polygon'):continue
        if g.geom_type=='Polygon' and g.area<0.000000017:continue
        out.append({'type':'Feature','properties':dict(k=kind,**props),'geometry':mapping(g)})
coast=[]
for coords,t in data:
    line=LineString(coords)
    if not line.intersects(region): continue
    road=t.get('highway')
    natural=t.get('natural')
    if natural=='coastline':
        coast.append(line.intersection(region))
    elif road in ('motorway','trunk','primary','secondary','tertiary','residential','unclassified'):
        emit(line.intersection(region).simplify(.000072),'main' if road in ('motorway','primary','trunk','secondary') else 'street')
    elif t.get('railway')=='rail' and not t.get('service'):
        emit(line.intersection(region).simplify(.000085),'rail')
    elif t.get('waterway') in ('river','stream','canal'):
        emit(line.intersection(region).simplify(.000065),'river')
    elif line.is_closed and len(coords)>3:
        land=t.get('landuse')
        if t.get('building'):
            # Estimate massing for the largest roofs only. Heights are illustrative.
            if city=="mariupol" and not (37.44<coords[0][0]<37.71 and 47.038<coords[0][1]<47.185):continue
            p=Polygon(coords)
            if p.area<(.00000036 if city=="kyiv" else .000000115):continue
            if not p.is_valid:continue
            emit(p.simplify(.000045),'block',h=14 if p.area<.00000058 else 22)
            continue
        if natural=='water' or t.get('waterway')=='riverbank':kind='water'
        elif land in ('forest','grass','meadow','orchard') or natural in ('wood','scrub') or t.get('leisure')=='park':kind='green'
        elif land in ('residential','commercial','retail'):kind='urban'
        elif land=='industrial':kind='industry'
        else:continue
        p=Polygon(coords)
        if not p.is_valid:p=make_valid(p)
        if kind=='industry' and p.area>.00005:print('industry',t.get('name'),p.bounds,round(p.area,5))
        site={'Авдіївський коксохімічний завод':'plant','Азовсталь':'plant','Металургійний комбінат імені Ілліча':'illich'}.get(t.get('name'))
        emit(p.intersection(region).simplify(.000085),kind,**({'site':site} if kind=='industry' and site else {}))
print('coast',len(coast))
for p in polygonize(unary_union(coast+[region.boundary])) if city=="mariupol" else []:
    if p.contains(Point(37.59,46.99)):
        print('sea',p.area,p.bounds)
        assert .015<p.area<.10
        emit(p.simplify(.000055),'sea')
assert city!='mariupol' or any(f['properties']['k']=='sea' for f in out)
print(Counter(f['properties']['k'] for f in out))
def rounded(data):
    if isinstance(data,float):return round(data,5)
    if isinstance(data,tuple):return [rounded(k) for k in data]
    return data
for f in out:f['geometry']['coordinates']=rounded(f['geometry']['coordinates'])
Path(f'public/geo/{city}-2022.geojson').write_text(json.dumps({'type':'FeatureCollection','features':out},separators=(',',':')),encoding='utf8')
