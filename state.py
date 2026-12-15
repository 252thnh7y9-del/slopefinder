# California's land borders for the map: the Mexico border and the eastern (Arizona) border along the
# Colorado River, from the 2025 Census TIGER/Line state boundary, simplified to about 4 m.
# The coastline and the offshore maritime line are left out.
# pip install pyshp shapely; python3 state.py /path/to/tl_2025_us_state.shp
import json,sys,shapefile
from shapely.geometry import box,mapping,shape
from shapely.ops import linemerge
ca=next(shape(r.shape.__geo_interface__) for r in shapefile.Reader(sys.argv[1]).iterShapeRecords() if r.record['STUSPS']=='CA')
# East of Border Field State Park (-117.1243), where the land border meets the Pacific, up to 34° N.
lines=ca.boundary.intersection(box(-117.1243,32.13,-114,34))
if lines.geom_type=='MultiLineString':lines=linemerge(lines)
lines=lines.simplify(.00004)
m=json.loads(json.dumps(mapping(lines)),parse_float=lambda v:round(float(v),5))
json.dump({'type':'Feature','properties':{'name':'California land border'},'geometry':m},open('dist/state.json','w'),separators=(',',':'))
print(lines.geom_type,round(lines.length,2),'degrees',lines.bounds)
