"""Group TIGER local roads into tenths of a degree for on-demand loading."""
from osgeo import ogr
from collections import defaultdict
from pathlib import Path
import json,sys,math
ogr.UseExceptions()
db=ogr.Open(sys.argv[1])
layer=db.GetLayer()
layer.SetAttributeFilter("MTFCC = 'S1400'")
groups=defaultdict(list)
seen=set()
for road in layer:
 geom=road.geometry()
 for line in (list(geom) if geom.GetGeometryCount() else [geom]):
  pts=tuple((round(x,5),round(y,5)) for x,y in line.Simplify(.000025).GetPoints())
  key=min(pts,pts[::-1])
  if key in seen or len(set(pts))<2:continue
  seen.add(key)
  xs,ys=zip(*pts)
  for x in range(math.floor(min(xs)*10),math.floor(max(xs)*10)+1):
   for y in range(math.floor(min(ys)*10),math.floor(max(ys)*10)+1):
    groups[f'{x}_{y}'].append([len(seen),road['FULLNAME'] or '',pts])
out=Path('dist/streets')
out.mkdir(exist_ok=True)
for k,rows in groups.items():
 (out/(k+'.json')).write_text(json.dumps(rows,separators=(',',':')))
(out/'index.json').write_text(json.dumps(sorted(groups)))
print(len(seen),len(groups))
