const assert=require('node:assert/strict')
const roads=require('./dist/roads.json')
const names=roads.map(r=>r[1])
for(const expected of ['Encinitas Blvd','S Rancho Santa Fe Rd','La Bajada','Los Morros','La Granada','Lomas Santa Fe Dr','I-5','CA-78'])assert(names.includes(expected),expected)
assert(!names.includes('S9'))
const blvd=roads.filter(([rank,name])=>rank===2&&name==='Encinitas Blvd').flatMap(r=>r[2])
const west=Math.min(...blvd.map(p=>p[0])),east=Math.max(...blvd.map(p=>p[0]))
assert(Math.abs(west+117.29419)<.0001&&Math.abs(east+117.23875)<.0001)
for(const [rank,name,path] of roads){
 assert(path.length>=2)
 for(const [x,y] of path)assert(x>=-117.61&&x<=-115.96&&y>=32.5&&y<=33.56)
}
