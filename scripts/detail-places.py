"""Build the offline place-name index from https://download.geonames.org/export/dump/UA.zip.
GeoNames, Creative Commons Attribution 4.0. Dependency: opencc-python-reimplemented.
Usage: python scripts/detail-places.py path/to/UA.zip
"""
from pathlib import Path
from zipfile import ZipFile
from opencc import OpenCC
import sys, json, re

cc = OpenCC('t2s')
known = [(float(x),float(y)) for x,y in re.findall(r'lon: ([0-9.]+), lat: ([0-9.]+)',Path('src/map/baseLabels.ts').read_text(encoding='utf8'))]
known += [(p['lon'],p['lat']) for p in json.loads(Path('src/data/strongpoints.json').read_text(encoding='utf8'))]
places = []
with ZipFile(sys.argv[1]) as z:
    for row in z.read('UA.txt').decode().splitlines():
        p = row.split('\t')
        if p[6]!='P' or p[7] not in ('PPL','PPLA','PPLA2','PPLA3','PPLA4','PPLC') or int(p[14])<2500:
            continue
        x,y = round(float(p[5]),4),round(float(p[4]),4)
        if any((a-x)**2+(b-y)**2 < .0008 for a,b in known):
            continue
        zh = next((cc.convert(s) for s in p[3].split(',') if re.fullmatch('[一-鿿]{2,12}',s)),None)
        places.append([int(p[14]), x, y, zh or p[2]])
places.sort(reverse=True)
labels = [[x,y,name,6.3 if pop>40000 else 7 if pop>15000 else 7.85 if pop>6000 else 8.7] for pop,x,y,name in places]
print(len(labels))
Path('public/geo/towns.json').write_text(json.dumps(labels,ensure_ascii=False,separators=(',',':')),encoding='utf8')
