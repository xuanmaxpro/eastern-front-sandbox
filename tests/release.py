"""Exercise the exact launcher and files in the local candidate. Keep originals untouched."""
import hashlib
import os
import posixpath
import re
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.request import urlopen
from zipfile import ZipFile

root = Path('artifacts/m10').resolve()
manifest = root / 'SHA256SUMS'
assert manifest.is_file(), 'Missing release archives'
for line in manifest.read_text().splitlines():
    digest, name = line.split('  ')
    archive = root / name
    with archive.open('rb') as f:
        assert hashlib.file_digest(f,'sha256').hexdigest() == digest, name
    with ZipFile(archive) as z:
        assert z.testzip() is None
        print('ZIP OK', name, len(z.infolist()), flush=True)

with tempfile.TemporaryDirectory(dir=root, prefix='clean-') as work:
    work = Path(work).resolve()
    assert work.parent == root
    with ZipFile(root / 'Atlas.zip') as z:
        entries=set(z.namelist())
        for doc in ['README.md','docs/m10/README.md','docs/flights/README.md','docs/satellite/README.md','docs/suburbs/README.md']:
            for link in re.findall(r'\]\(([^)]+)\)',z.read(doc).decode('utf8')):
                if link.startswith(('http:','https:')):continue
                target=posixpath.normpath(posixpath.join(posixpath.dirname(doc),link))
                assert target in entries or any(s.startswith(target+'/') for s in entries),(doc,target)
        z.extractall(work)
    start = [sys.executable, '-B', 'start.py']
    check = start + ['--verify']
    subprocess.run(check, cwd=work, check=True)
    for item, backup in [('site/index.html', 'Atlas.zip'), ('site/atlas/kyiv.webp', 'Maps.zip')]:
        path = work / item
        path.write_bytes(b'incomplete local test update')
        damaged = subprocess.run(check, cwd=work, capture_output=True)
        assert damaged.returncode != 0 and path.name.encode() in damaged.stderr, damaged
        with ZipFile(root / backup) as z:
            z.extract(item, work)
        subprocess.run(check, cwd=work, check=True)
        print('Recovered', item, flush=True)
    with ZipFile(root / 'History.zip') as z:
        z.extractall(work / 'history')
    with ZipFile('artifacts/m0/pages.zip') as z:
        assert 'index.html' in z.namelist()
        z.extractall(work / 'previous')
    for pages in (False, True):
        server = subprocess.Popen(start + ['--quiet', '--port', '0'] + (['--pages'] if pages else []),
                                  cwd=work, stdout=subprocess.PIPE, text=True)
        try:
            url = server.stdout.readline().strip()
            assert url.startswith('http://127.0.0.1:'), url
            print('Clean server', url, flush=True)
            assert urlopen(url, timeout=8).read() == (work / 'site/index.html').read_bytes()
            env = dict(os.environ, BASE_URL=url.rstrip('/'), RELEASE_DIR=str(work))
            for script in ('release.mjs', 'offline.mjs'):
                subprocess.run(['node', 'tests/' + script], env=env, check=True, timeout=250)
        finally:
            server.terminate()
            server.wait(timeout=8)
print('PASS clean launch, archive validation, rollback, offline root and Pages paths')
