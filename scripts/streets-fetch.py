"""Cache only historical way types and geometry for street and surface scenes."""
from argparse import ArgumentParser
from buildings_overpass import download

def roads(area):
    return f'way["highway"]{area};way["railway"~"^(rail|tram|light_rail|narrow_gauge)$"]{area};'

def surfaces(area):
    selectors = [
        '["natural"~"^(water|wood|grassland|scrub|wetland|heath)$"]',
        '["landuse"~"^(grass|forest|meadow|village_green|recreation_ground|orchard|reservoir|basin)$"]',
        '["leisure"~"^(park|garden|common|nature_reserve)$"]',
        '["waterway"~"^(riverbank|river|canal|stream|drain)$"]',
        '["place"="square"]', '["area:highway"="pedestrian"]'
    ]
    return ''.join(f'{osm}{s}{area};' for s in selectors for osm in ('way','rel["type"="multipolygon"]'))

parser = ArgumentParser()
parser.add_argument('--full',action='store_true')
parser.add_argument('--parts',type=int,choices=[1,2,4],default=1)
layers = parser.add_mutually_exclusive_group()
layers.add_argument('--surfaces',action='store_true')
layers.add_argument('--coast',action='store_true')
parser.add_argument('cities',nargs='*')
args = parser.parse_args()
if args.parts>1 and (not args.full or args.coast):
    parser.error('--parts requires --full roads or surfaces')
prefix='m9/streets/' if args.full else 'streets/'
if args.coast:
    download(prefix+'coast',lambda area:f'way["natural"="coastline"]{area};',['natural'],['mariupol'],args.full)
else:
    if args.surfaces:
        query,tags = surfaces,['natural','landuse','leisure','waterway','place','area:highway','type','tunnel','covered']
    else:
        query,tags = roads,['highway','railway','area','tunnel','location','covered']
    layer=prefix+('surfaces' if args.surfaces else 'roads')
    if args.parts==1:
        download(layer,query,tags,args.cities,args.full)
    else:
        # Use the same historical mirrors as the surrounding building tiles.
        from expansion_fetch import SOURCES
        missing=[]
        for j in range(args.parts):
            for i in range(args.parts):
                tile=(args.parts,i,j)
                try:
                    download(layer,query,tags,args.cities,True,tile,SOURCES[1:]+SOURCES[:1])
                except SystemExit as failure:
                    missing.append((tile,str(failure)))
        if missing:
            raise SystemExit(f'Missing tiles: {missing}')
