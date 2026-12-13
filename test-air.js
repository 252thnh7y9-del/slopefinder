const fs=require('node:fs'),assert=require('node:assert/strict')
const app=fs.readFileSync('dist/app.js','utf8')
const contains=new Function(app.slice(app.indexOf('function inside('),app.indexOf('const inspectAir='))+fs.readFileSync('dist/air.js','utf8')+';return containsAir')()
const data=require('./dist/air.json').features
function check(lat,lng,kind,match){
 const hits=data.filter(f=>contains(f,{lat,lng})).map(f=>f.properties)
 console.log(hits.map(x=>x.label))
 assert(hits.some(x=>x.kind===kind&&x.label.includes(match)))
}
check(32.7338,-117.1933,'zero','San Diego Intl')
check(33.128,-117.28,'zero','Palomar')
check(32.868,-117.142,'security','Miramar')
check(33.32,-117.39,'security','Pendleton')
assert(!data.some(f=>contains(f,{lat:0,lng:0})))
