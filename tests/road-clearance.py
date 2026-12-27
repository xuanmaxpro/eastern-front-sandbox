"""Independent replay from the display vectors and the 2022 building rings."""
from pathlib import Path
from hashlib import sha256
import json
import math
import sys

import numpy as np
sys.path.insert(0,str(Path('scripts').resolve()))
from buildings import SNAPSHOT
import shapely as g


def read(path):
    return json.loads(Path(path).read_bytes())


summary={}
suburbs=read('data/suburbs/manifest.json')['cities']
for key in sys.argv[1:] or suburbs:
    info=suburbs[key]
    stats=read(f'data/cartography/{key}-audit.json')
    assert stats['snapshot']==SNAPSHOT and stats['grid']==info['grid']
    path=f'data/cartography/{key}.json'
    assert sha256(Path(path).read_bytes()).hexdigest()==stats['sha256']
    blocks=read(f'data/buildings/{key}.json')+read(f'data/expansion/{key}.json')
    for part in info['tiles']:
        blocks.extend(read('data/suburbs/'+part['file']))
    assert len(blocks)==stats['buildings']
    ground=g.box(*info['bbox'])
    x,y=ground.centroid.coords[0]
    scale=np.array([math.cos(math.radians(y)),1])*111320
    def project(points):return (points-[x,y])*scale
    footprints=g.transform([g.Polygon(b['ring'],b.get('holes')) for b in blocks],project)
    tree=g.STRtree(footprints)
    rows=read(path)
    after=0
    for kind in ['main','street','service','path','rail']:
        lines=g.transform([g.LineString(r['points']) for r in rows if r['kind']==kind],project)
        assert len(lines) and g.is_valid(lines).all()
        a,b=tree.query(lines,predicate='intersects')
        after+=int((g.length(g.intersection(lines[a],footprints[b]))>.001).sum())
    assert after==0,(key,after)
    original=g.transform([g.LineString(r['points']) for r in read(f'data/districts/{key}.json')
                          if r['kind'] in ('main','street')],project)
    a,b=tree.query(original,predicate='intersects')
    conflicts={blocks[j]['id'] for i,j in zip(a,b) if original[i].intersection(footprints[j]).length>.1}
    if key=='kyiv':
        assert conflicts=={'kyiv-w37623071','kyiv-w347961842','kyiv-w435808052'}
        assert conflicts<=set(stats['roads']['street']['buildings'])
        fixed=[g.LineString(r['points']) for r in rows if r['kind']=='street']
        # The original road endpoints on both sides must still be connected.
        for i,j in zip(a,b):
            if blocks[j]['id'] not in conflicts:continue
            end=np.asarray(original[i].coords)[[0,-1]]/scale+[x,y]
            matching=[l for l in fixed if np.max(np.abs(np.asarray(l.coords)[[0,-1]]-end))<1e-8]
            assert matching,blocks[j]['id']
            assert g.transform(matching[0],project).distance(footprints[j])>4
    else:assert not conflicts
    before=sum(item['before'] for item in stats['roads'].values())
    summary[key]=dict(buildings=len(blocks),pairsBefore=before,pairsAfter=after)
    print(key,summary[key],flush=True)
if not sys.argv[1:]:
    assert len(summary)==4
    Path('artifacts/m10/clearance.json').write_text(json.dumps(summary,indent=2)+'\n',encoding='utf8')
