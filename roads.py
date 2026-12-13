"""Match local street aliases before simplifying the major-road geometry."""
import json,re,sys
from osgeo import ogr
from itertools import groupby
from collections import defaultdict
ogr.UseExceptions()
def edge(a,b):
 return (a,b) if a<b else (b,a)

routes=[]
aliases=defaultdict(set)
for f in json.load(open(sys.argv[1]))['features']:
 p,g=f['properties'],f['geometry']
 name=p['FULLNAME'] or ''
 rank={'I':0,'S':1,'C':2}.get(p['RTTYP'],3)
 name=re.sub(r'^(State (?:Rte|Hwy) |Co (?:Hwy|Rd) |I- )', ['I-','CA-','',''][rank],name)
 for pts in ([g['coordinates']] if g['type']=='LineString' else g['coordinates']):
  coords=list(map(tuple,pts))
  routes.append((rank,name,coords))
  for a,b in zip(coords,coords[1:]):
   names=aliases[edge(a,b)]
   if rank==3 and name:names.add(name)

db=ogr.Open(sys.argv[2])
layer=db.GetLayer()
layer.SetAttributeFilter("RTTYP = 'M' AND MTFCC IN ('S1100','S1200','S1400') AND FULLNAME IS NOT NULL")
for f in layer:
 geom=f.geometry()
 for line in (list(geom) if geom.GetGeometryCount() else [geom]):
  pts=line.GetPoints()
  for a,b in zip(pts,pts[1:]):
   key=edge(a,b)
   if key in aliases:aliases[key].add(f['FULLNAME'])

def street(names,fallback):
 valid=[n for n in names if not re.match(r'^(?:San Diego County Road|County|Co |Hwy |Highway |State |Interstate |I-)',n,re.I)]
 return min(valid,key=lambda n:(len(n),n),default=fallback)

seen=set()
rows=[]
for rank,name,pts in sorted(routes):
 def label(i):
  k=edge(pts[i],pts[i+1])
  if k in seen:return None
  seen.add(k)
  return street(aliases[k],name) if rank>=2 else name
 for text,indices in groupby(range(len(pts)-1),label):
  ids=list(indices)
  if text is None:continue
  line=ogr.Geometry(ogr.wkbLineString)
  for a,b in pts[ids[0]:ids[-1]+2]:line.AddPoint_2D(a,b)
  path=[[round(x,5),round(y,5)] for x,y in line.Simplify(.00004).GetPoints()]
  if len(set(map(tuple,path)))>1:rows.append([rank,text,path])
json.dump(rows,open('dist/roads.json','w'),separators=(',',':'))
