# Incorporated city boundaries from Census TIGER/Line 2025 California places (CLASSFP C1).
# pip install pyshp shapely; python3 cities.py /path/to/tl_2025_06_place.shp
import json,sys,shapefile
from shapely.geometry import shape,box,mapping
area=box(-117.61,32.5,-115.96,33.56)
features=[]
for r in shapefile.Reader(sys.argv[1]).iterShapeRecords():
 if r.record['CLASSFP']!='C1':continue
 g=shape(r.shape.__geo_interface__)
 if not g.intersects(area):continue
 g=g.simplify(.00004,preserve_topology=True)
 m=json.loads(json.dumps(mapping(g)),parse_float=lambda v:round(float(v),5))
 features.append({'type':'Feature','properties':{'name':r.record['NAME']},'geometry':m})
features.sort(key=lambda f:f['properties']['name'])
json.dump({'type':'FeatureCollection','features':features},open('dist/cities.json','w'),separators=(',',':'))
print(len(features),'cities:',', '.join(f['properties']['name'] for f in features))
