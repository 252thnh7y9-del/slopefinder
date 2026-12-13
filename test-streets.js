const assert=require('node:assert/strict')
const keys=require('./dist/streets/index.json')
const ids=new Map(),names=new Set()
for(const key of keys){
 const [x,y]=key.split('_').map(Number)
 for(const [id,name,points] of require('./dist/streets/'+key+'.json')){
  if(ids.has(id))assert.deepEqual(ids.get(id),points)
  ids.set(id,points)
  assert(points.length>=2)
  for(const [lng,lat] of points)assert(Number.isFinite(lng+lat))
  if(x===-1173&&y===330)names.add(name)
 }
}
assert(ids.size>48000)
for(const name of ['Leucadia Blvd','Birmingham Dr'])assert(names.has(name),name)
