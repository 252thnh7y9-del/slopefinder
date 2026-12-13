# County boundaries from Census TIGER/Line 2025 counties, clipped to the map's pannable area.
# pip install pyshp shapely; python3 counties.py /path/to/tl_2025_us_county.shp
import json,sys,shapefile
from shapely.geometry import box,mapping,shape
area=box(-118.19,32.13,-115.38,33.93)
features=[]
for r in shapefile.Reader(sys.argv[1]).iterShapeRecords():
 if r.record['STATEFP']!='06':continue
 g=shape(r.shape.__geo_interface__)
 if not g.intersects(area):continue
 g=g.intersection(area).simplify(.00004,preserve_topology=True)
 m=json.loads(json.dumps(mapping(g)),parse_float=lambda v:round(float(v),5))
 features.append({'type':'Feature','properties':{'name':r.record['NAMELSAD']},'geometry':m})
features.sort(key=lambda f:f['properties']['name'])
json.dump({'type':'FeatureCollection','features':features},open('dist/counties.json','w'),separators=(',',':'))
print(len(features),'counties:',', '.join(f['properties']['name'] for f in features))
