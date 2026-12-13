import csv,json,sys
priority=['San Diego','Oceanside','Julian','Encinitas','Solana Beach','Escondido','Borrego Springs','Chula Vista','Ramona','El Cajon','Carlsbad','Fallbrook','Alpine','Del Mar','Los Pinos Mtn']
points={'Los Pinos Mtn':[32.734221,-116.57724,10]}
for row in csv.DictReader(open(sys.argv[1])):
 name=row['NAME']
 y,x=float(row['INTPTLAT']),float(row['INTPTLON'])
 if not (32.5<=y<=33.56 and -117.61<=x<=-115.96):continue
 z=8 if name in priority[:3] else 9 if name in priority[:10] else 10 if name in priority or row['LSAD']=='25' else 11
 points[name]=[round(y,6),round(x,6),z]
points['San Diego']=[32.72,-117.16,7]
points['Julian']=[33.078,-116.6,7]
points['Oceanside']=[33.2,-117.38,7]
with open('dist/places.js','w') as out:
 print('const places = [',file=out)
 for name in sorted(points,key=lambda n:priority.index(n) if n in priority else 99):
  print(json.dumps([name,*points[name]])+',',file=out)
 print(']',file=out)
