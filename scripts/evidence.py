"""Package local verification evidence only when the tested release matches the current build."""
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

out = Path('artifacts/m7')
read = lambda path: json.loads(Path(path).read_bytes())
catalog = read(out / 'release.json')
for path, digest in catalog['files'].items():
    if path != '.nojekyll':
        assert sha256((Path('dist') / path).read_bytes()).hexdigest() == digest, path
assert read('test-results/m3/performance.json')['version'] == catalog['lab']
assert read('test-results/m3/quality.json')['version'] == catalog['maps']
assert len(read('test-results/layers/chapters.json')) == 31
matrix = read('test-results/studio/results.json')
assert {r['id'] for r in matrix} == {f'{d}0{i}' for d in 'DP' for i in range(1,10)}
assert len(matrix) == 18 and all(not r['errors'] and r['before']['step'] == 24 for r in matrix)
for device in ['desktop', 'phone']:
    for folder, duration in [(out,180000),(Path('artifacts/m6'),1800000)]:
        soak=read(folder / f'soak-{device}.json')
        assert not soak['errors'] and soak['elapsed'] >= duration and len(soak['rounds']) == 20
        if folder == out:
            assert soak['reader'] == catalog['reader']
logs = 'types m1 m2 e2e library cities terrain rules-rc ship-build ship-archives ship-layers ship-perf ship-manage ship-m3-r2 ship-coverage ship-elevation ship-studio ship-transfers ship-atlas ship-soak ship-live-r2 ship-unpack ship-report ship-cap'.split()
paths = set()
for name in logs:
    f = out / (name+'.txt')
    assert f.read_text(encoding='utf8').strip().endswith('exit=0'), f
    paths.add(f)
for spec in ['docs/m*/*.md','docs/m*/*.campaign','docs/m*/*.csv','docs/m*/*.json','tests/*.mjs',
             'tests/*.py','tests/m0/*','artifacts/m6/*.json','artifacts/m7/*.json',
             'artifacts/m3/compare.html','test-results/m3/*.json','test-results/m3/points.csv',
             'test-results/studio/*','test-results/layers/*','test-results/coverage/*',
             'test-results/release/*/*','test-results/transfer/*','test-results/offline/*',
             'test-results/atlas/*.png','test-results/m0/cases/results.json',
             'PLAN.md','package.json','package-lock.json','scripts/*.py','scripts/*.mjs']:
    paths.update(f for f in Path('.').glob(spec) if f.is_file() and f.name not in {'error.png','failed.png','quick.json'} and '-quick.' not in f.name)
dest=out / 'Verification.zip'
sums=[]
for name in ['Atlas.zip','Maps.zip','History.zip']:
    digest=sha256((out/name).read_bytes()).hexdigest()
    assert digest+'  '+name in (out/'SHA256SUMS').read_text().splitlines()
    sums.append(digest+'  '+name)
with ZipFile(dest,'w',ZIP_DEFLATED,compresslevel=4) as z:
    for f in sorted(paths):
        z.write(f,f.as_posix())
    z.writestr('SHA256SUMS','\n'.join(sums)+'\n')
with ZipFile(dest) as z:
    assert z.testzip() is None
sums.append(sha256(dest.read_bytes()).hexdigest()+'  '+dest.name)
(out/'SHA256SUMS').write_text('\n'.join(sums)+'\n',encoding='utf8')
print('PASS',len(paths),'evidence files, 18 cases, 31 chapters, 4 stability runs, release digests and archive integrity')
