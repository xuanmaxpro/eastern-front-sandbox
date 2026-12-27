"""Build the display-only road layer. Keep the historic extracts intact."""
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
import json
import math
import sys

import numpy as np
from outer_roads import root, cities, strips, snapshot
from streets import without_holes
import shapely as g
from shapely.ops import substring


def read(path):
    return json.loads(Path(path).read_bytes())


def lines(geom):
    for item in g.get_parts(geom):
        if item.geom_type=='LineString' and item.length>0:
            yield item
        elif item.geom_type in ('MultiLineString','GeometryCollection'):
            yield from lines(item)


def detour(line, polygon, clearance):
    # Follow the shorter side of a small obstacle. Do not invent a through
    # connection for a driveway, a complex junction or an interior endpoint.
    zone=polygon.buffer(clearance,quad_segs=4)
    if zone.geom_type!='Polygon' or zone.interiors:return line
    edge=g.LineString(zone.exterior)
    cross=edge.intersection(line)
    if cross.geom_type!='MultiPoint' or len(cross.geoms)!=2:return line
    p,q=sorted(cross.geoms,key=line.project)
    a,b=line.project(p),line.project(q)
    if a<.01 or b>line.length-.01:return line
    u,v=edge.project(p),edge.project(q)
    lo,hi=sorted((u,v))
    arc=list(substring(edge,lo,hi).coords)
    if hi-lo>edge.length/2:
        arc=list(substring(edge,lo,0).coords)+list(substring(edge,edge.length,hi).coords)[1:]
    if u>v:arc.reverse()
    if g.LineString(arc).length>b-a+45:return line
    path=g.LineString([*substring(line,0,a).coords,*arc[1:-1],*substring(line,b,line.length).coords])
    return path if path.is_simple else line


def overlaps(paths,tree):
    a,b=tree.query(paths,predicate='intersects')
    size=g.length(g.intersection(paths[a],tree.geometries[b]))
    return [(int(i),int(j),round(d,3)) for i,j,d in zip(a,b,size,strict=True) if d>.001]


def correct(paths,tree,kind,ids):
    hits=overlaps(paths,tree)
    affected=defaultdict(list)
    for i,j,_ in hits:affected[i].append(j)
    fixed=[]
    moved=0
    for i,original in enumerate(paths):
        line=original
        if i in affected:
            if kind in ('street','main'):
                for j in affected[i]:
                    line=detour(line,tree.geometries[j],7.5 if kind=='main' else 4.5)
            if line!=original:moved+=1
            nearby=tree.query(line,predicate='intersects')
            if len(nearby):
                line=line.difference(g.union_all(tree.geometries[nearby]).buffer(.2,quad_segs=3))
            fixed.extend(lines(line))
        else:fixed.append(line)
    remaining=overlaps(np.array(fixed,dtype=object),tree)
    assert not remaining,remaining[:3]
    stats=dict(before=len(hits),after=len(remaining),metres=round(sum(d for _,_,d in hits),2),rerouted=moved)
    if kind in ('street','main'):stats['buildings']=[ids[j] for i,j,d in hits]
    return fixed,stats


def city(key):
    info=read('data/suburbs/manifest.json')['cities'][key]
    old=g.box(*cities[key]['bbox'])
    fringe=g.box(*info['bbox']).difference(old)
    blocks=read(f'data/buildings/{key}.json')+read(f'data/expansion/{key}.json')
    for tile in info['tiles']:
        blocks.extend(read('data/suburbs/'+tile['file']))
    origin=np.array(old.centroid.coords[0])
    scale=np.array([math.cos(math.radians(origin[1])),1])*111320
    def project(xy):return (xy-origin)*scale
    def unproject(xy):return xy/scale+origin
    tree=g.STRtree(g.transform([g.Polygon(b['ring'],b.get('holes')) for b in blocks],project))
    ids=[b['id'] for b in blocks]
    paths=defaultdict(list)
    rows=[]
    for r in read(f'data/districts/{key}.json'):
        if r['kind'] in ('main','street','rail','service','path'):
            paths[r['kind']].append(g.LineString(r['points']))
        else:rows.append(r)
    for f in read(f'public/geo/{key}-2022.geojson')['features']:
        kind=f['properties']['k']
        if kind not in ('green','water','sea','river','urban','industry'):continue
        item=g.geometry.shape(f['geometry'])
        if not item.is_valid:item=g.make_valid(item)
        for part in g.get_parts(item.intersection(fringe)):
            if part.is_empty:continue
            if part.geom_type=='Polygon':
                for p in without_holes(part):
                    rows.append(dict(kind='water' if kind=='sea' else kind,points=list(g.orient_polygons(p).exterior.coords)))
            elif kind=='river' and part.geom_type=='LineString':
                rows.append(dict(kind='water',points=list(part.coords)))
    seen=set()
    for name,grid in strips(key):
        src=read(root/(name+'.json'))
        assert src['grid']==grid and snapshot in src['query']
        for uid,kind,timestamp,pts in src['rows']:
            assert timestamp<=snapshot
            if uid in seen:continue
            seen.add(uid)
            paths[kind].extend(lines(g.LineString(pts).intersection(fringe)))
    stats={}
    for kind,items in paths.items():
        clean,stats[kind]=correct(g.transform(items,project),tree,kind,ids)
        rows.extend(dict(kind=kind,points=np.round(np.asarray(line.coords),10).tolist())
                    for line in g.transform(clean,unproject))
    dest=Path('data/cartography')
    dest.mkdir(exist_ok=True)
    content=json.dumps(rows,separators=(',',':')).encode()
    (dest/(key+'.json')).write_bytes(content)
    meta=dict(snapshot=snapshot,grid=info['grid'],buildings=len(blocks),sha256=sha256(content).hexdigest(),roads=stats)
    (dest/(key+'-audit.json')).write_text(json.dumps(meta,indent=2)+'\n',encoding='utf8')
    print(key,len(blocks),len(rows),stats,flush=True)


if __name__=='__main__':
    for key in sys.argv[1:] or cities:city(key)
