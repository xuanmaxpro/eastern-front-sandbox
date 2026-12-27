"""Terrarium for the additional off-grid aerial scenes."""
from pathlib import Path
import subprocess

for x,y,rows in [(2397,1386,2),(2476,1406,3)]:
    for i in range(2):
        for j in range(rows):
            key=f'12/{x+i}/{y+j}.png'
            path=Path('public/geo/dem')/key
            if path.exists():continue
            url='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+key
            data=subprocess.check_output(['curl.exe','--retry','3','--max-time','60','-fsSL',url])
            assert data.startswith(b'\x89PNG') and data[16:24]==bytes.fromhex('0000010000000100') and b'IEND' in data[-12:]
            path.parent.mkdir(exist_ok=True,parents=True)
            path.write_bytes(data)
            print(key,len(data),flush=True)
