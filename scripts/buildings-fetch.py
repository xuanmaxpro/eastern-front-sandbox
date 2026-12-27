"""Cache only historical building geometries and relevant dimensions."""
import sys
from buildings_overpass import download

tags = ['building','building:levels','height','roof:shape','roof:height','roof:levels','location','min_height','building:min_level','type']
download('buildings', lambda area: f'way["building"]{area};rel["building"]{area};', tags, sys.argv[1:])
