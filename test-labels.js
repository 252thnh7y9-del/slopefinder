const fs=require('node:fs'),assert=require('node:assert/strict')
const {layout,all}=new Function(fs.readFileSync('dist/places.js','utf8')+'\n'+fs.readFileSync('dist/labels.js','utf8')+'\nreturn {layout:townLayout,all:places}')()
for(let z=7;z<=16;z++){
 const size=256*2**z
 const labels=layout(z,(lat,lng)=>({x:(lng+180)/360*size,y:(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*size/2}),s=>s.length*9)
 if(z>=9)for(const name of ['Encinitas','Solana Beach'])assert(labels.some(a=>a.name===name))
 for(const a of labels)for(const b of labels)if(a!==b)assert(Math.abs(a.y-b.y)>=20||Math.abs(a.x-b.x)>=(a.width+b.width)/2)
 if(z===16)assert.equal(labels.length,all.length)
 console.log(z,labels.length)
}
