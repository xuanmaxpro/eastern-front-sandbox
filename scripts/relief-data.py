"""Fetch the official ETOPO grid and the GLO-30 mountain footprint into local build staging."""
import concurrent.futures
import hashlib
import json
from pathlib import Path
import subprocess
import sys

import rasterio

folder = Path('artifacts/m8')
folder.mkdir(parents=True,exist_ok=True)
noaa = 'https://www.ngdc.noaa.gov/mgg/global/relief/ETOPO2022/data/60s/60s_surface_elev_gtif/ETOPO_2022_v1_60s_N90W180_surface.tif'
total = 465969062
chunk = 8 * 1024**2
curl = ['curl.exe','-fsSL','--connect-timeout','15','--max-time','75']


def segment(first):
    last = min(total, first+chunk)-1
    part = folder / f'etopo60-{first}.part'
    header = part.with_suffix('.headers')
    expected = f'content-range: bytes {first}-{last}/{total}'
    if (part.exists() and part.stat().st_size==last-first+1 and header.exists()
            and expected in header.read_text(encoding='latin1').lower()):
        return part
    work = part.with_suffix('.tmp')
    transfer(noaa, work, first, last, total)
    header.write_text(expected)
    work.replace(part)
    print('OK',first,flush=True)
    return part


def transfer(url,work,first,last,length):
    header=work.with_suffix('.hdr')
    failures=0
    while True:
        start=first+(work.stat().st_size if work.exists() else 0)
        if start>last:
            assert start==last+1
            break
        end=min(last,start+2*1024**2-1)
        block=work.with_suffix('.range')
        result=subprocess.run(curl+['--range',f'{start}-{end}','--max-filesize',str(end-start+1),
                              '-D',str(header),url,'-o',str(block)],capture_output=True)
        if (header.exists() and f'content-range: bytes {start}-{end}/{length}' in header.read_text(encoding='latin1').lower()
                and block.exists() and 0<block.stat().st_size<=end-start+1):
            with work.open('ab') as stream:
                stream.write(block.read_bytes())
            failures=0
        else:
            failures+=1
            if failures>=10:
                raise ValueError((url,start,result.stderr))
        block.unlink(missing_ok=True)
    header.unlink(missing_ok=True)


def degree(code):
    name=f'Copernicus_DSM_COG_10_N{code[0]}_00_E0{code[1]}_00_DEM'
    url=f'https://copernicus-dem-30m.s3.amazonaws.com/{name}/{name}.tif'
    path=Path('artifacts/m5')/(name+'.tif')
    if not path.exists():
        path=folder/(name+'.tif')
        if not path.exists():
            part=path.with_suffix('.tmp')
            head=subprocess.check_output(curl+['--retry','4','-I',url],text=True)
            length=int(head.lower().split('content-length: ')[-1].split()[0])
            assert 1000000<length<90000000
            transfer(url,part,0,length-1,length)
            with rasterio.open(part) as grid:
                grid.checksum(1)
            part.replace(path)
    print('OK',name,flush=True)
    return url,path


if __name__=='__main__':
    name=sys.argv[1]
    with concurrent.futures.ThreadPoolExecutor(10) as pool:
        if name=='global':
            dst=folder/'etopo60.tif'
            if not dst.is_file() or dst.stat().st_size!=total:
                parts=list(pool.map(segment,reversed(range(0,total,chunk))))[::-1]
                with dst.open('wb') as f:
                    for part in parts:
                        f.write(part.read_bytes())
            assert dst.stat().st_size==total
            inputs=[(noaa,dst)]
        else:
            assert name=='mountain'
            inputs=list(pool.map(degree,[(y,x) for y in (47,48) for x in (23,24,25)]))
    sources={}
    for url,f in inputs:
        with rasterio.open(f) as ds:
            assert ds.width==(21600 if url==noaa else 3600)
            ds.checksum(1)
        with f.open('rb') as reader:
            sources[url]=hashlib.file_digest(reader,'sha256').hexdigest()
    Path('docs/m8/'+name+'.json').write_text(json.dumps(sources,indent=2)+'\n')
    if name=='global' and 'parts' in locals():
        for part in parts:
            part.unlink()
            part.with_suffix('.headers').unlink()
