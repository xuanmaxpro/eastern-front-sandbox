"""Build local zip archives from the verified dist and the checked-in source data."""
from hashlib import sha256, file_digest
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZIP_STORED
import json

out = Path('artifacts/m10')
out.mkdir(parents=True, exist_ok=True)
dist = Path('dist')
read = lambda path: json.loads(Path(path).read_bytes())
digest = lambda data: sha256(data).hexdigest()
files = {f.relative_to(dist).as_posix(): f for f in sorted(dist.rglob('*')) if f.is_file()}
files['.nojekyll'] = b''
def checksum(file):
    if isinstance(file,bytes):return digest(file)
    with file.open('rb') as stream:return file_digest(stream,'sha256').hexdigest()
hashes={k:checksum(v) for k,v in files.items()}
for manifest in ['reader.json', 'lab/install.json']:
    for part in read(dist / manifest)['parts']:
        assert hashes[part['path']] == part['sha256'], part
catalog = dict(app=read('package.json')['version'], baseline='349804b', previousPages='6b85375',
               reader=read('dist/reader.json')['version'], lab=read('dist/lab/install.json')['version'],
               maps=read('dist/m3/manifest.json')['version'], atlas=hashes['atlas/sources.json'],
               engine='fog-1', save='atlas-run-v1', files=hashes)
info = json.dumps(catalog, indent=2).encode()
(out / 'release.json').write_bytes(info)
licenses = {}
deps = []
for key, package in read('package-lock.json')['packages'].items():
    if not key or package.get('dev') or not Path(key).is_dir():
        continue
    deps.append([key, package['version'], package.get('license','see package')])
    for item in Path(key).iterdir():
        if item.is_file() and item.stem.lower() in ['license','licence','copyright','notice','ofl']:
            licenses['licenses/'+key.replace('node_modules/','')+'/'+item.name] = item.read_bytes()
licenses['licenses/dependencies.json'] = json.dumps(deps, indent=2).encode()
licenses['licenses/Cesium-ThirdParty.json'] = Path('node_modules/cesium/ThirdParty.json').read_bytes()
launcher = b"""@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  python start.py
) else (
  py -3 start.py
)
if errorlevel 1 pause
""".replace(b'\n',b'\r\n')
sums = []
def write(name, contents):
    dest = out / name
    with ZipFile(dest, 'w', ZIP_DEFLATED, compresslevel=4) as z:
        for entry, data in contents.items():
            if isinstance(data,Path):
                packed=data.suffix in {'.webp','.png','.jpg','.pack','.zip','.woff2'}
                z.write(data,entry,compress_type=ZIP_STORED if packed else ZIP_DEFLATED)
            else:
                z.writestr(entry, data)
    with dest.open('rb') as f:
        sums.append(file_digest(f,'sha256').hexdigest()+'  '+name)
    print(name, len(contents), dest.stat().st_size, 'bytes', flush=True)

guides = {str(f.as_posix()):f.read_bytes() for f in Path('docs').glob('m*/*.md')}
for topic in ['buildings','streets','regions','districts','expansion','sharp','suburbs','cartography','flights','satellite','backdrop']:
    for f in Path('docs',topic).glob('*'):
        if f.suffix in ['.md','.json']:
            guides[f.as_posix()] = f.read_bytes()
guides['docs/m5/sources.json'] = files['atlas/sources.json']
guides['docs/m5/manifest.json'] = files['m3/manifest.json']
extras = {str(f.as_posix()):f.read_bytes() for f in Path('docs').glob('m*/*') if f.suffix in ['.csv','.json','.campaign']}
# Include the source vector layers and attribution alongside their converted textures.
vectors = {f.as_posix():f for topic in ['buildings','streets','regions','districts','expansion','sharp','suburbs','cartography','flights','satellite','backdrop']
           for f in Path('data',topic).glob('*.json')}
for folder in ('data/sharp','data/flights'):
    for f in Path(folder).glob('*/metadata.json'):
        vectors[f.as_posix()] = f
for folder in ('artifacts/m10/satellite','artifacts/m10/flights'):
    for f in Path(folder).glob('*.png'):
        vectors[f.as_posix()] = f
for name in ['verification.txt','offline.txt']:
    f = Path('artifacts/m10/flights',name)
    vectors[f.as_posix()] = f
for f in Path('artifacts/m10/roads').glob('*.json'):
    vectors[f.as_posix()] = f
for f in ['scripts/cartography.py','scripts/outer_roads.py','scripts/metro.mjs','scripts/overviews.mjs',
          'scripts/flight_dem.py','scripts/extra_aerial.py','scripts/city_satellite.py','scripts/suburbs_fetch.py','scripts/suburbs.py',
          'scripts/sharp_mountain.py','scripts/sharp_aerial.py','scripts/regions.py','scripts/aerial.py',
          'scripts/streets.py','scripts/buildings.py','scripts/buildings_overpass.py','scripts/expansion_fetch.py','scripts/expansion.py',
          'tests/extra_aerial.py','tests/city_satellite.py','tests/suburbs.py','tests/road-clearance.py',
          'tests/sharp_mountain.py','tests/sharp_aerial.py','artifacts/sharp/mountain/comparison.png']:
    if Path(f).is_file():
        vectors[f] = Path(f).read_bytes()
readme = Path('docs/m10/README.md').read_text(encoding='utf8')
readme = readme.replace('http://127.0.0.1:4173/', 'http://127.0.0.1:4175/')
readme = readme.replace('](../../artifacts/m10/compare.html)', '](compare.html)').replace('](../../', '](').replace('](../', '](docs/').replace('](./', '](docs/m10/')
common = {'release.json':info, 'README.md':readme.encode(), **guides}
comparison = out / 'compare.html'
if comparison.is_file():
    vectors['compare.html'] = comparison.read_bytes()
    common['docs/m10/README.md'] = guides['docs/m10/README.md'].replace(b'../../artifacts/m10/compare.html', b'../../compare.html')
site = {'site/'+k:v for k,v in files.items()}
write('Atlas.zip', {**common, **licenses, **extras, **vectors, 'start.py':Path('scripts/start.py').read_bytes(),
                    '启动沙盘.cmd':launcher, 'public/city-template.json':files['city-template.json'], **site})
maps = {k:v for k,v in site.items() if k.split('/')[1] in {'atlas','geo','m3','scan'} or k=='site/lab/install.json'}
write('Maps.zip', {**common, **vectors, **maps,
                   **{k:v for k,v in extras.items() if k.startswith('docs/m10/')}})
history = {p.as_posix():p.read_bytes() for folder in ['src/history','src/data','src/campaign'] for p in Path(folder).rglob('*') if p.is_file()}
write('History.zip', {**common, **extras, **history, 'public/city-template.json':files['city-template.json'],
                      **{k:v for k,v in site.items() if k.startswith('site/art/')}})
(out/'SHA256SUMS').write_text('\n'.join(sums)+'\n', encoding='utf8')
