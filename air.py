"""Build a static FAA UAS screening layer from ArcGIS GeoJSON extracts."""
import json,sys
from osgeo import ogr
from pathlib import Path
ogr.UseExceptions()
root=Path(sys.argv[1])
out=[]
box=ogr.CreateGeometryFromWkt('POLYGON((-117.61 32.5,-115.96 32.5,-115.96 33.56,-117.61 33.56,-117.61 32.5))')
def read(n):
 d=json.loads((root/(n+'0.json')).read_text())
 assert not d.get('properties',{}).get('exceededTransferLimit')
 return d['features']
def add(f,kind,label):
 g=ogr.CreateGeometryFromJson(json.dumps(f['geometry']))
 if not g.IsValid():g=g.MakeValid()
 if not box.Contains(g):g=g.Intersection(box)
 if g.IsEmpty() or not g.GetArea():return
 assert g.GetGeometryName() in ('POLYGON','MULTIPOLYGON')
 out.append(dict(type='Feature',properties=dict(kind=kind,label=label),geometry=json.loads(g.ExportToJson())))
grids=json.loads((root/'facilities.json').read_text())
assert len(set(f['properties']['OBJECTID'] for f in grids))==len(grids)==2247
for f in grids:
 p=f['properties']
 names=' / '.join(p[k] for k in ('APT1_NAME','APT2_NAME','APT3_NAME') if p[k])
 h=p['CEILING']
 assert h in range(401)
 add(f,'airport' if h else 'zero',f'{names} · FAA grid {h} ft AGL. '+('Further FAA review required.' if not h else 'Check authorization requirements.'))
for f in read('Special_Use_Airspace'):
 p=f['properties']
 if p['TYPE_CODE']=='R' and p['LOWER_CODE']=='SFC' and p['LOWER_VAL']=='0':
  add(f,'special',p['NAME']+' · Restricted from surface when active. Verify status and permission.')
for f in read('DoD_Mar_13'):
 p=f['properties']
 assert p['Floor']=='Surface' and p['Ceiling']=="400' AGL"
 # Leave out the offshore territorial waters boundary far out to sea.
 if (p['Base'] or p['Facility'] or '').startswith('US Territorial Waters Boundaries'):continue
 add(f,'security',(p['Base'] or p['Facility'] or 'National security area')+' · UAS flight prohibited from surface to 400 ft AGL unless specifically authorized.')
json.dump(dict(type='FeatureCollection',features=out),open('dist/air.json','w'),separators=(',',':'))
from collections import Counter
print(Counter(f['properties']['kind'] for f in out))
